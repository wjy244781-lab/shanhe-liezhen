import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, GalleryHorizontal, PanelsTopLeft, Shirt } from 'lucide-react'
import { heroes, costumeSeries, panelColumns } from '../engine/roster'
import { stylesFor } from '../engine/recruit'
import { raiment } from '../engine/solar'
import { Drawer, IconBtn, Portrait } from './shared'

const styles = [
  ['paint', '典藏'],
  ['ink', '水墨'],
  ['foil', '流光'],
  ['solar', '节气'],
] as const

// Inspection is local. Passing back an outfit only selects a preview and never buys it.
export function Diptych({
  start,
  dress,
  close,
  preview,
}: {
  start: number
  dress: string
  close: () => void
  preview: (id: number, style: string) => void
}) {
  const [id, select] = useState(start)
  const [selected, switchStyle] = useState(dress || 'paint')
  const [view, setView] = useState<'pair' | 'base' | 'variant'>('pair')
  const press = useRef<{ x: number; y: number } | undefined>(undefined)
  const slid = useRef(false)
  const frame = useRef<HTMLDivElement>(null)
  const h = heroes[id]
  const n = panelColumns(h.panel)
  const looks = stylesFor(id)
  const chosen = looks.find((s) => s.id === selected) ?? looks[1]
  const caption =
    chosen.id === 'solar' ? raiment(id)?.term : chosen.id === 'paint' ? costumeSeries[id] : '绘卷特效'
  const turn = useCallback((delta: number) => {
    select((i) => (i + delta + heroes.length) % heroes.length)
  }, [])
  useEffect(() => {
    const active = document.activeElement
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        turn(e.key === 'ArrowRight' ? 1 : -1)
      }
    }
    frame.current?.closest('.drawer')?.querySelector<HTMLButtonElement>('header button')?.focus()
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      if (active instanceof HTMLElement && active.isConnected) active.focus({ preventScroll: true })
    }
  }, [turn])
  const only = view !== 'pair'
  const visible = view === 'base' ? '' : chosen.id
  return createPortal(
    <Drawer title={h.name + ' · ' + (view === 'base' ? '本相' : chosen.label)} close={close}>
      <div
        className={'diptych' + (only ? ' single' : '')}
        ref={frame}
        style={{ '--ratio': (n - 1) / n } as CSSProperties}
      >
        <div className="silkLabel">
          <span>
            {h.clan} · {h.arm}兵
          </span>
          <b aria-live="polite">{caption}</b>
          <span>
            {String(id + 1).padStart(3, '0')} / {heroes.length}
          </span>
        </div>
        <div
          className="silkView"
          onPointerDown={(e) => {
            if (e.isPrimary && !e.button) {
              slid.current = false
              press.current = { x: e.clientX, y: e.clientY }
            }
          }}
          onPointerCancel={() => {
            press.current = undefined
          }}
          onPointerUp={(e) => {
            const start = press.current
            press.current = undefined
            if (!start || !e.isPrimary) return
            const dx = e.clientX - start.x
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.4) {
              slid.current = true
              turn(dx < 0 ? 1 : -1)
            }
          }}
        >
          {(['base', 'variant'] as const).map((side) => {
            if (only && side !== view) return null
            const base = side === 'base',
              label = base ? '本相' : chosen.label
            return (
              <button
                key={side}
                className="silkPiece"
                aria-label={only ? '恢复并排' : '单幅查看' + label}
                onClick={(e) => {
                  if (e.detail && slid.current) return
                  setView(only ? 'pair' : side)
                }}
              >
                <Portrait
                  key={id + '-' + label}
                  detail
                  id={id}
                  dress={base ? '' : chosen.id}
                  className={id < 24 ? 'whole' : ''}
                />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
        <div className="silkTypes">
          {styles
            .filter(([code]) => code !== 'solar' || raiment(id))
            .map(([code, title]) => (
              <button
                key={code}
                aria-pressed={code === chosen.id && view !== 'base'}
                onClick={() => {
                  switchStyle(code)
                  if (only) setView('variant')
                }}
              >
                {title}
              </button>
            ))}
        </div>
        <div className="silkNav">
          <IconBtn title="上一位武将" onClick={() => turn(-1)}>
            <ChevronLeft />
          </IconBtn>
          <button onClick={() => setView(only ? 'pair' : 'variant')}>
            {only ? <GalleryHorizontal size={17} /> : <PanelsTopLeft size={17} />}
            {only ? '并排' : '单幅'}
          </button>
          <button onClick={() => preview(id, visible)}>
            <Shirt size={17} />
            试穿
          </button>
          <IconBtn title="下一位武将" onClick={() => turn(1)}>
            <ChevronRight />
          </IconBtn>
        </div>
      </div>
    </Drawer>,
    document.querySelector('.application')!,
  )
}
