import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Expand, BookOpen, Scroll, Check } from 'lucide-react'
import { seasons, calendar, raiment, silkWallet, type Atmosphere, type Raiment } from '../engine/solar'
import { historyMark, treasures } from '../engine/treasures'
import { heroes } from '../engine/roster'
import { Btn, Drawer, IconBtn, Panel, Portrait, useGame } from './shared'

// Atmospheric layers only. The painting always stays intact and remains readable with effects disabled.
export function Sky({ air }: { air?: Atmosphere }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const {
    settings: { motion },
  } = useGame()
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !air || !motion) return
    let handle = 0,
      last = 0,
      w = 0,
      h = 0
    const rain = air === 'rain',
      glow = air === 'firefly' || air === 'stars',
      leaf = air === 'willow' || air === 'petal'
    const ink = {
      rain: '#c9eff7',
      gold: '#ffcf70',
      snow: '#faffff',
      stars: '#deeeff',
      firefly: '#e0ff88',
      spray: '#b5ebfa',
      willow: '#cbec91',
      petal: '#ffd1c9',
    }[air]
    const count = rain ? 88 : leaf ? 15 : glow ? 28 : 42
    const seeds = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      z: 0.38 + Math.random() * 0.64,
      a: Math.random() * Math.PI * 2,
    }))
    function resize() {
      if (!canvas || !ctx) return
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = Math.floor(w * ratio)
      canvas.height = Math.floor(h * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    const tick = (now: number) => {
      handle = requestAnimationFrame(tick)
      if (document.hidden || w < 1 || h < 1 || now - last < 33) return
      last = now
      const t = now * 0.001
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = ctx.strokeStyle = ink
      ctx.shadowColor = ink
      ctx.shadowBlur = glow ? 8 : 0
      for (const s of seeds) {
        const k = t * s.z,
          phase = k * 1.6 + s.a
        const y =
          air === 'stars'
            ? s.y * h
            : ((((s.y + 1 + (rain ? k * 1.08 : glow ? -k * 0.035 : air === 'spray' ? -k * 0.17 : k * 0.093)) %
                1) +
                1) %
                1) *
                (h + 28) -
              14
        const x = rain
          ? s.x * (w + h * 0.19) - y * 0.19
          : s.x * w + (air === 'stars' ? 0 : Math.sin(phase) * (leaf ? 32 : 15))
        const dim = x > w * 0.3 && x < w * 0.7 && y < h * 0.46 && y > h * 0.1 ? 0.22 : 1
        ctx.globalAlpha =
          dim * s.z * (rain ? 0.5 : glow ? 0.48 + 0.45 * Math.sin(phase * 2) : 0.55 + 0.22 * Math.sin(phase))
        ctx.beginPath()
        if (rain) {
          ctx.lineWidth = s.z + 0.18
          ctx.moveTo(x, y)
          ctx.lineTo(x - 3.3 * s.z, y + 17 * s.z)
          ctx.stroke()
        } else if (leaf) {
          ctx.ellipse(
            x,
            y,
            (air === 'willow' ? 7 : 4.5) * s.z,
            0.7 + 1.5 * Math.abs(Math.cos(phase)),
            phase,
            0,
            Math.PI * 2,
          )
          ctx.fill()
        } else {
          ctx.arc(x, y, s.z * (air === 'stars' ? 1.5 : 2.3), 0, Math.PI * 2)
          ctx.fill()
          if (glow) {
            ctx.globalAlpha *= 0.19
            ctx.beginPath()
            ctx.arc(x, y, s.z * 5.4, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
    }
    handle = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(handle)
      observer.disconnect()
    }
  }, [air, motion])
  return air && motion ? <canvas ref={ref} className="solarSky" aria-hidden="true" /> : null
}

export function SilkAction({ id, wardrobe = false }: { id: number; wardrobe?: boolean }) {
  const { p, send, open, confirm } = useGame()
  const officer = p.roster[id],
    look = raiment(id)!
  const { available } = silkWallet(p)
  if (!officer)
    return (
      <Btn primary onClick={() => open('hero', { id })}>
        {wardrobe ? '武将详情' : '查看' + heroes[id].name}
      </Btn>
    )
  if (officer.styles.includes('solar'))
    return (
      <Btn
        primary
        disabled={officer.dress === 'solar'}
        onClick={() => send({ type: 'style', id, style: 'solar' }, true)}
      >
        {officer.dress === 'solar' ? '正在穿戴' : '穿戴'}
      </Btn>
    )
  if (!available)
    return (
      <Btn
        primary
        onClick={() => {
          const stage = treasures.find((t) => t.id <= p.stage && historyMark(p, t.id) < 3)
          open('story', { id: stage?.id ?? 0 })
        }}
      >
        <BookOpen size={17} />
        前往列传
      </Btn>
    )
  return (
    <Btn
      primary
      className="wearSolar"
      onClick={() =>
        confirm(
          '解锁「' + look.title + '」',
          <>
            <div className="silkConfirm">
              <Portrait id={id} dress="solar" />
              <div>
                <b>
                  {heroes[id].name} · {look.term}
                </b>
                <p>消耗 1 张绣笺，现有 {available} 张。</p>
              </div>
            </div>
            <p>解锁后立即穿戴，跨赛季保留，无战斗加成。</p>
          </>,
          () => send({ type: 'style', id, style: 'solar', buy: true }, true),
          '解锁并穿戴',
        )
      }
    >
      解锁并穿戴 <small>绣笺 ×1</small>
    </Btn>
  )
}

function FullArt({ look, go, close }: { look: Raiment; go: (delta: number) => void; close: () => void }) {
  const pos = useRef<number | null>(null)
  const index = calendar.indexOf(look)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        go(e.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [go])
  return (
    <Drawer title={look.term + ' · ' + heroes[look.id].name + ' · ' + look.title} close={close}>
      <div
        className="artZoom"
        onTouchStart={(e) => (pos.current = e.touches.length === 1 ? e.touches[0].clientX : null)}
        onTouchCancel={() => (pos.current = null)}
        onTouchEnd={(e) => {
          if (pos.current === null || e.touches.length) return
          const dx = e.changedTouches[0].clientX - pos.current
          pos.current = null
          if (Math.abs(dx) > 48) go(dx < 0 ? 1 : -1)
        }}
      >
        <div className="solarPrint">
          <img
            key={look.id}
            src={'./art/solar' + look.id + '.webp'}
            alt={heroes[look.id].name + ' · ' + look.title + ' 全幅'}
            draggable={false}
          />
          <Sky air={look.air} />
        </div>
        <div className="artTurn">
          <IconBtn title="上一幅" onClick={() => go(-1)}>
            <ChevronLeft />
          </IconBtn>
          <span aria-live="polite">
            {String(index + 1).padStart(2, '0')} / {calendar.length}
          </span>
          <IconBtn title="下一幅" onClick={() => go(1)}>
            <ChevronRight />
          </IconBtn>
        </div>
      </div>
    </Drawer>
  )
}

export function SolarGallery() {
  const { page, p, open } = useGame()
  const [id, setId] = useState(raiment(page?.id ?? 0)?.id ?? 0)
  const [zoom, expand] = useState(false)
  const { available, spent, stars, next } = silkWallet(p)
  const look = raiment(id)!,
    index = calendar.indexOf(look),
    season = Math.floor(index / 6)
  const o = p.roster[id]
  const line = useRef<HTMLDivElement>(null)
  const go = useCallback(
    (d: number) =>
      setId(
        (old) =>
          calendar[(calendar.findIndex((t) => t.id === old) + calendar.length + d) % calendar.length].id,
      ),
    [],
  )
  useEffect(() => {
    const row = line.current,
      cell = row?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!row || !cell || row.scrollWidth <= row.clientWidth) return
    const x = cell.offsetLeft - row.clientWidth / 2 + cell.offsetWidth / 2
    row.scrollLeft = x
  }, [id])
  return (
    <Panel
      wide
      title="四时衣冠"
      sub="二十四节气"
      className={'seasonGallery air' + season}
      head={
        <div className="solarCount" aria-live="polite">
          <span>已集 {spent} / 24</span>
          <b>
            <Scroll size={17} />
            绣笺 {available}
          </b>
        </div>
      }
    >
      <div className="solarPainting">
        <Portrait key={id} id={id} dress="solar" />
        {!zoom && <Sky air={look.air} />}
        <button className="fullLook" onClick={() => expand(true)}>
          <Expand size={17} />
          全幅鉴赏
        </button>
        <div className="solarTitle" aria-live="polite">
          <div>
            <b>{look.term}</b>
            <span>{heroes[id].name}</span>
          </div>
          <h2>{look.title}</h2>
          <p>{look.line}</p>
        </div>
      </div>
      <div className="solarChoice">
        <div className="solarMonths" role="group" aria-label="四季">
          {seasons.map((s, n) => (
            <button key={s} aria-pressed={n === season} onClick={() => setId(calendar[6 * n].id)}>
              {s}
            </button>
          ))}
        </div>
        <div className="solarSix" ref={line}>
          {calendar.slice(season * 6, season * 6 + 6).map((t) => (
            <button
              key={t.id}
              aria-pressed={id === t.id}
              aria-label={heroes[t.id].name + ' · ' + t.title}
              onClick={() => setId(t.id)}
            >
              <Portrait id={t.id} dress="solar" />
              <b>{t.term}</b>
              {p.roster[t.id]?.styles.includes('solar') && <Check size={18} aria-label="已解锁" />}
              <span>{heroes[t.id].name}</span>
            </button>
          ))}
        </div>
        <div className="solarWallet">
          <div>
            <b>{stars} 星</b>
            <span>列传累计每 2 星得 1 张绣笺</span>
            <i>{next ? '还差 ' + next + ' 星' : '已领齐'}</i>
          </div>
          <div className="solarMeter" aria-hidden="true">
            <i style={{ width: Math.min((stars / 48) * 100, 100) + '%' }} />
          </div>
        </div>
        <div className="solarActions" aria-live="polite">
          {o ? (
            <button className="link" onClick={() => open('outfit', { id, tab: 'solar' })}>
              {heroes[id].name}的衣装 ›
            </button>
          ) : (
            <span>招募后可解锁</span>
          )}
          <SilkAction id={id} />
        </div>
      </div>
      {zoom &&
        createPortal(
          <FullArt look={look} go={go} close={() => expand(false)} />,
          document.querySelector('.application')!,
        )}
    </Panel>
  )
}
