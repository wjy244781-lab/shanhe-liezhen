import { Studio } from './Studio'
import { type Composition, printPhoto, landscapeFor } from './photograph'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  ChevronDown,
  Camera,
  Shirt,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  SkipForward,
  X,
  ZoomIn,
  ZoomOut,
  MoveHorizontal,
  Eye,
  EyeOff,
} from 'lucide-react'
import { heroes, pools } from '../engine/roster'
import { type ResultCard } from '../engine/types'
import { stylesFor } from '../engine/recruit'
import { raiment } from '../engine/solar'
import type { Look } from '../summon/cast'
import { Btn, Drawer, Portrait, useGame } from './shared'
import { sound } from '../sound'
import type * as Stage from '../summon/stage'
type Scene = Awaited<ReturnType<typeof Stage.theatre>>
type Status = 'waiting' | 'enter' | 'pose' | 'still' | 'art'
type Act = 'skip' | 'replay' | 'zoom' | 'photo' | 'reset' | 'leave'
type Library = typeof Stage
type WindowWithStage = Window & { ShanheStage?: Library }
let incoming: Promise<Library> | undefined
function library() {
  const ready = (window as WindowWithStage).ShanheStage
  if (ready) return Promise.resolve(ready)
  if (!incoming) {
    incoming = new Promise<Library>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = './summon.js'
      script.async = true
      const fail = () => {
        script.remove()
        incoming = undefined
        reject(new Error('登场资源未就绪'))
      }
      script.onerror = fail
      script.onload = () => {
        const content = (window as WindowWithStage).ShanheStage
        if (content?.theatre) resolve(content)
        else fail()
      }
      document.head.append(script)
    })
  }
  return incoming
}
export function warmStage() {
  if (window.WebGL2RenderingContext) {
    void library().catch(() => {})
    sound.prepareCue()
  }
}
type Props = {
  id: number
  record?: ResultCard
  actions?: ReactNode
  count?: number
  number?: number
  onNext?: () => void
  onAll?: () => void
  onPrev?: () => void
}
const numbers = '〇一二三四五六七八九十'
function Inlay() {
  return (
    <div className="fiveSuns" aria-label="5星">
      {Array.from({ length: 5 }, (_, k) => (
        <svg key={k} viewBox="0 0 40 40" aria-hidden="true">
          <path
            fill="#ffce63"
            stroke="#ffefb1"
            d="M20 1 25.5 13 39 15 29 24 32 38 20 31 8 38 11 24 1 15 14.5 13Z"
          />
          <path
            fill="#fffadd"
            d="M20 1V20L14.5 13Zm0 19 5.5-7L39 15Zm0 0 9 4 3 14Zm0 0v11L8 38Zm0 0-9 4L1 15Z"
          />
          <path fill="#ce7728" d="M20 20 39 15 29 24Zm0 0v11l12 7Zm0 0L8 38 11 24Z" />
        </svg>
      ))}
    </div>
  )
}
export function Entrance({ id, record, actions, count = 1, number = 1, onNext, onAll, onPrev }: Props) {
  const { settings, back, p, page } = useGame()
  const owner = p.roster[id]
  const options = stylesFor(id)
  const [selected, choose] = useState<string | undefined>(() =>
    !record && page?.name === 'summon' && page.id === id ? page.tab : undefined,
  )
  const attire = options.find((s) => s.id === (selected ?? owner?.dress ?? '')) ?? options[0]
  const look = attire.id as Look
  const [chooser, setChooser] = useState(false)
  const fittingRoom = useRef<HTMLButtonElement>(null)
  const previous = useRef({ orbit: 0, zoom: 1 })
  const changeLook = useRef(false)
  const [status, phase] = useState<Status>('waiting')
  const [zoom, enlarge] = useState(false)
  const [hidden, hide] = useState(false)
  const clear = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const control = useRef<(act: Act) => void>(() => {})
  const print = useRef<() => Promise<void>>(async () => {
    throw new Error('还未就绪')
  })
  const lens = useRef<Composition | null>(null)
  const [photo, setPhoto] = useState<Composition | null>(null)
  const changePhoto = (frame: Composition | null) => {
    lens.current = frame
    setPhoto(frame)
    if (frame && root.current) root.current.dataset.ground = frame.ground
  }
  const done = useRef(onNext)
  done.current = onNext
  const h = heroes[id],
    batch = !!onAll
  const posed = status === 'pose' || status === 'still' || status === 'art'
  const isMotion = settings.motion
  useEffect(() => {
    const surface = canvas.current!,
      scene = root.current!
    const abort = new AbortController()
    let engine: Scene | undefined,
      raf = 0,
      timeout = 0,
      last = -1,
      playing = false,
      elapsed = 0
    let orbit = 0,
      want = 0,
      magnification = 1,
      target = 1,
      drag: number | undefined,
      prevX = 0
    let progress: Status = 'waiting'
    let currentWidth = 0,
      currentHeight = 0,
      ratio = 1,
      frames = 0
    let nextAt = Infinity,
      background = false
    let spent = 0,
      budget = 0,
      fullResolution = 1,
      cinematic = 0
    let composed: Composition | null = null
    let lastOrbit = 0
    let startSkipped = false
    let asleep = false
    const inactive = () => asleep || document.hidden || !scene.offsetWidth
    function pause() {
      if (!background && playing) sound.pauseCue()
      background = true
      last = -1
    }
    function sleep() {
      asleep = true
      pause()
    }
    function wake() {
      asleep = false
      last = -1
    }
    function visibility() {
      if (document.hidden) pause()
      else last = -1
    }
    const mobile = matchMedia('(pointer:coarse)').matches || Math.min(innerHeight, innerWidth) < 550
    const muted = !isMotion
    const interrupted = () => abort.signal.aborted
    const show = (value: Status) => {
      if (progress === value || interrupted()) return
      progress = value
      phase(value)
    }
    function fit() {
      const width = surface.clientWidth,
        height = surface.clientHeight
      if (!width || !height || !engine) return false
      if (width !== currentWidth || height !== currentHeight) {
        currentWidth = width
        currentHeight = height
        ratio = Math.min(
          devicePixelRatio,
          mobile ? 2.15 : 1.58,
          Math.sqrt((mobile ? 880000 : 2130000) / (width * height)),
        )
        fullResolution = ratio
        engine.resize(width, height, ratio)
        return true
      }
      return false
    }
    function endSound() {
      playing = false
      sound.stopCue()
    }
    const finish = () => {
      nextAt = Infinity
      endSound()
      done.current?.()
    }
    function frame(at: number) {
      if (interrupted()) return
      raf = requestAnimationFrame(frame)
      if (inactive()) {
        pause()
        return
      }
      if (background && playing && frames > 0) sound.resumeCue(elapsed)
      background = false
      const dt = last < 0 ? 0 : Math.max(0, (at - last) * 0.001)
      if (last >= 0 && dt < 0.014) return
      last = at
      if (!lens.current) elapsed += dt
      if (elapsed >= nextAt) {
        finish()
        return
      }
      if (!engine) return
      if (!muted && progress === 'enter' && elapsed >= 2.963) show('pose')
      if (!muted && progress === 'pose' && elapsed >= 3.792) show('still')
      if (elapsed >= 5.625 && playing) endSound()
      const fitted = fit()
      if (lens.current) {
        const setup = lens.current
        if (fitted || composed !== setup || lastOrbit !== want) {
          orbit = lastOrbit = want
          composed = setup
          try {
            engine.render(setup.t, orbit, setup.zoom, 1, setup.lift)
          } catch {
            fallback()
          }
        }
        return
      }
      const resume = !!composed
      composed = null
      const view = clear.current && target === 1 ? 1 : 0
      const moving =
        Math.abs(cinematic - view) > 0.001 ||
        Math.abs(orbit - want) > 0.001 ||
        Math.abs(target - magnification) > 0.0002
      const easing = muted ? 1 : 1 - Math.exp(-13 * dt)
      orbit += (want - orbit) * easing
      magnification += (target - magnification) * easing
      cinematic += (view - cinematic) * easing
      if (muted && !moving && !fitted && !resume && frames > 0) return
      if (!moving && !resume && elapsed > 5.64 && !fitted && (spent += dt) < 0.032) return
      spent = 0
      if (frames < 14 && frames > 2) budget += dt
      if (frames === 14 && budget > 0.486 && ratio > 0.55 && elapsed < 3.65) {
        ratio *= budget > 0.947 ? 0.57 : 0.75
        engine.resize(currentWidth, currentHeight, ratio)
      }
      if (elapsed >= 3.68 && ratio < fullResolution) {
        ratio = fullResolution
        engine.resize(currentWidth, currentHeight, ratio)
      }
      frames++
      try {
        engine.render(muted ? 4.38 : elapsed, orbit, magnification, cinematic)
        if (frames === 1 && playing) {
          sound.startCue()
          last = -1
        }
      } catch {
        fallback()
      }
    }
    function start(staticPose: boolean, restore = false) {
      endSound()
      last = -1
      elapsed = staticPose ? 4.38 : 0
      target = magnification = restore ? previous.current.zoom : 1
      want = orbit = restore ? previous.current.orbit : 0
      enlarge(target !== 1)
      hide(false)
      clear.current = false
      frames = 0
      budget = 0
      nextAt = batch ? (staticPose ? 6.62 : 5.62) : Infinity
      show(staticPose ? 'still' : 'enter')
      if (!staticPose) playing = true
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(frame)
    }
    function fallback() {
      if (interrupted() || progress === 'art') return
      clearTimeout(timeout)
      endSound()
      if (lens.current) {
        changePhoto(null)
        if (engine) scene.dataset.ground = engine.scene
      }
      show('art')
      engine?.dispose()
      engine = undefined
      elapsed = 0
      last = -1
      nextAt = batch ? 2.8 : Infinity
      hide(false)
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(frame)
    }
    function down(e: PointerEvent) {
      if (progress !== 'still' && progress !== 'pose') return
      drag = e.pointerId
      prevX = e.clientX
      surface.setPointerCapture(drag)
    }
    function move(e: PointerEvent) {
      if (drag !== e.pointerId) return
      want += ((prevX - e.clientX) * 5.5) / Math.max(260, scene.clientWidth)
      prevX = e.clientX
    }
    function up() {
      drag = undefined
    }
    function key(e: KeyboardEvent) {
      if (!scene.offsetWidth || !engine || progress !== 'still' || scene.querySelector('.legendPick')) return
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        want += e.key === 'ArrowLeft' ? -0.32 : 0.32
        e.preventDefault()
      }
    }
    function lost(e: Event) {
      e.preventDefault()
      fallback()
    }
    surface.addEventListener('pointerdown', down)
    surface.addEventListener('pointermove', move)
    surface.addEventListener('lostpointercapture', up)
    surface.addEventListener('webglcontextlost', lost)
    window.addEventListener('keydown', key)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('shanhe:sleep', sleep)
    window.addEventListener('shanhe:wake', wake)
    print.current = async () => {
      const where = lens.current
      if (!where || !engine) throw new Error('未开始留影')
      const shot = want
      const background = await landscapeFor(where.ground)
      if (interrupted() || where !== lens.current || !engine) throw new Error('已经离开留影')
      return printPhoto({
        stage: engine,
        background,
        surface,
        where,
        orbit: shot,
        look,
        title: h.name + '_' + attire.label,
        scale: ratio,
        mobile,
      })
    }
    control.current = (act) => {
      if (act === 'photo' || act === 'reset') {
        if (!engine || progress !== 'still') return
        endSound()
        if (act === 'reset') want = orbit = 0
        changePhoto({ ground: engine.scene, t: 4.38, zoom: act === 'reset' ? 1 : target, lift: 0 })
      } else if (act === 'leave') {
        changePhoto(null)
        if (engine) scene.dataset.ground = engine.scene
        last = -1
      } else if (act === 'zoom') {
        target = target === 1 ? 0.513 : 1
        enlarge(target !== 1)
      } else if (act === 'skip' && !engine) {
        startSkipped = true
      } else if (engine) start(act === 'skip' || muted)
    }
    sound.prepareCue()
    timeout = window.setTimeout(fallback, 7500)
    async function init() {
      if (!window.WebGL2RenderingContext) {
        fallback()
        return
      }
      try {
        const stage = await library()
        if (interrupted() || progress === 'art') return
        const rendered = await stage.theatre(
          surface,
          id,
          mobile,
          abort.signal,
          look,
          look === 'solar' ? raiment(id)?.air : undefined,
        )
        if (interrupted() || scene.dataset.mode === 'art') {
          rendered.dispose()
          return
        }
        engine = rendered
        scene.dataset.ground = rendered.scene
        scene.dataset.visage = String(rendered.visage)
        clearTimeout(timeout)
        fit()
        const restore = changeLook.current
        start(muted || startSkipped || restore, restore)
        changeLook.current = false
      } catch {
        fallback()
      }
    }
    void init()
    return () => {
      previous.current = { orbit: want, zoom: target }
      abort.abort()
      clearTimeout(timeout)
      cancelAnimationFrame(raf)
      surface.removeEventListener('pointerdown', down)
      surface.removeEventListener('pointermove', move)
      surface.removeEventListener('lostpointercapture', up)
      surface.removeEventListener('webglcontextlost', lost)
      window.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('shanhe:sleep', sleep)
      window.removeEventListener('shanhe:wake', wake)
      if (playing) endSound()
      engine?.dispose(surface.isConnected)
    }
  }, [batch, id, isMotion, look])
  return (
    <div
      ref={root}
      className={
        'legendScene' + (posed ? ' named' : '') + (hidden ? ' minimal' : '') + (photo ? ' photographing' : '')
      }
      role="dialog"
      aria-modal="true"
      aria-label={h.name + ' · 五星登场'}
      data-mode={status}
      data-actor={h.id}
      data-outfit={look || 'base'}
    >
      <div className="legendSky" />
      <canvas ref={canvas} className="legendCanvas" aria-label={h.name + '的三维形象'} />
      {status === 'art' && <Portrait id={h.id} dress={look} detail className="legendArt" />}
      <div className="legendInk" />
      <div className="legendBar">
        <div className="legendSource">
          <i />
          {batch
            ? '五星入阵　' + numbers[number] + ' / ' + numbers[count]
            : onPrev
              ? '群英鉴赏　' + number + ' / ' + count
              : record
                ? '名将来投'
                : '群英鉴赏'}
        </div>
        <div className="legendTools">
          {batch ? (
            <>
              {number < count && (
                <button onClick={onNext} className="legendNext">
                  <SkipForward />
                  跳过此将
                </button>
              )}
              <button onClick={onAll} className="legendSkipAll">
                {number === count ? '查看结果' : '全部跳过'}
              </button>
            </>
          ) : (
            <>
              {!posed && (
                <button className="legendForward" onClick={() => control.current('skip')}>
                  <SkipForward />
                  跳过
                </button>
              )}
              {posed && status !== 'art' && (
                <>
                  <button onClick={() => control.current('zoom')} aria-label={zoom ? '全身' : '近观'}>
                    {zoom ? <ZoomOut /> : <ZoomIn />}
                    <span>{zoom ? '全身' : '近观'}</span>
                  </button>
                  {isMotion && (
                    <button onClick={() => control.current('replay')} aria-label="重播">
                      <RotateCcw />
                      <span>重播</span>
                    </button>
                  )}
                  <button
                    onClick={() => {
                      clear.current = !hidden
                      hide(!hidden)
                    }}
                    aria-label={hidden ? '显示界面' : '隐藏界面'}
                  >
                    {hidden ? <Eye /> : <EyeOff />}
                  </button>
                </>
              )}
              <button onClick={back} aria-label="返回">
                <X />
              </button>
            </>
          )}
        </div>
      </div>
      {photo && (
        <Studio
          frame={photo}
          change={changePhoto}
          reset={() => control.current('reset')}
          name={h.name}
          save={() => print.current()}
          leave={() => control.current('leave')}
        />
      )}
      {status === 'still' && !record && !photo && (
        <button className="legendShoot" aria-label="留影" onClick={() => control.current('photo')}>
          <Camera size={16} />
          留影
        </button>
      )}
      {status === 'waiting' && (
        <div className="legendLoading">
          <i />
          <span>星 辰 凝 聚</span>
        </div>
      )}
      {posed && (
        <>
          {(!record || look) && (
            <div className="legendRaiment">
              {!record ? (
                <button
                  ref={fittingRoom}
                  onClick={() => setChooser(true)}
                  aria-expanded={chooser}
                  aria-label={'试穿衣装 · ' + attire.label}
                >
                  <Shirt size={16} />
                  <span>{attire.label}</span>
                  <ChevronDown size={14} />
                </button>
              ) : (
                <span>
                  <Shirt size={15} />
                  {attire.label}
                </span>
              )}
            </div>
          )}
          {chooser && (
            <Drawer
              title={h.name + ' · 试穿衣装'}
              close={() => {
                setChooser(false)
                fittingRoom.current?.focus()
              }}
            >
              <div className="legendPick">
                <div className="legendRack">
                  {options.map((s) => (
                    <button
                      key={s.id}
                      aria-pressed={s.id === look}
                      aria-label={'试穿' + s.label}
                      onClick={() => {
                        setChooser(false)
                        if (s.id !== look) {
                          changeLook.current = true
                          phase('waiting')
                          choose(s.id)
                        } else fittingRoom.current?.focus()
                      }}
                    >
                      <Portrait id={id} dress={s.id} />
                      <span>
                        <b>{s.label}</b>
                        <small>
                          {s.id === 'paint'
                            ? '典藏'
                            : s.id === 'solar'
                              ? raiment(id)?.term
                              : s.id
                                ? '绘卷'
                                : '初见'}
                        </small>
                      </span>
                      {owner?.dress === s.id ? (
                        <em>穿戴中</em>
                      ) : owner?.styles.includes(s.id) ? (
                        <em>已拥有</em>
                      ) : null}
                      {s.id === look && <Check size={19} />}
                    </button>
                  ))}
                </div>
                <p>自由试穿，不消耗资源。要保留外观，请在武将衣装中穿戴。</p>
              </div>
            </Drawer>
          )}
          <div className="legendCaption">
            <div className="legendHeading">
              <span>{h.clan}</span>
              <b>
                {h.arm}兵　·　{h.role}
              </b>
            </div>
            <h2 className={'length' + h.name.length}>{h.name}</h2>
            <Inlay />
            <div className="legendArtName">
              <i />
              {h.skill}
              <i />
            </div>
            {record && (
              <div className={'legendGain' + (record.fresh ? ' first' : '')}>
                {record.fresh ? '初遇 · 已入麾下' : '同名信物 +1　功勋 +3'}
              </div>
            )}
          </div>
          {!batch && (
            <div className="legendHands">
              {status !== 'art' && (
                <span className="legendTouch">
                  <MoveHorizontal size={18} />
                  拖动转身
                </span>
              )}
              {actions || (
                <div className="legendButtons">
                  {onPrev && (
                    <button aria-label="上一位" onClick={onPrev}>
                      <ChevronLeft />
                    </button>
                  )}
                  <Btn primary onClick={back}>
                    返回
                  </Btn>
                  {onNext && (
                    <button aria-label="下一位" onClick={onNext}>
                      <ChevronRight />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
export function Exhibition() {
  const { page } = useGame()
  const [index, select] = useState(Math.max(0, pools[2].indexOf(page!.id!)))
  const move = (step: number) => select((v) => (v + step + pools[2].length) % pools[2].length)
  return (
    <Entrance
      key={index}
      id={pools[2][index]}
      count={pools[2].length}
      number={index + 1}
      onPrev={() => move(-1)}
      onNext={() => move(1)}
    />
  )
}
