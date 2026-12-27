import { useEffect, useState } from 'react'
import { Aperture, Camera, Check, ChevronLeft, ChevronRight, Eye, EyeOff, RotateCcw, X } from 'lucide-react'
import { type Composition, winds } from './photograph'
import type { Backdrop } from '../summon/cast'
import { android } from '../android'

type Props = {
  frame: Composition
  change: (next: Composition) => void
  leave: () => void
  reset: () => void
  save: () => Promise<void>
  name: string
}
const controls = {
  t: ['动作', 0.88, 5.56],
  zoom: ['远近', 0.42, 1.24],
  lift: ['高低', -0.45, 0.45],
} as const
type Knob = keyof typeof controls
const keys = Object.keys(controls) as Knob[]
const skies = Object.keys(winds) as Backdrop[]
const poses = [
  ['出阵', 1.2],
  ['蓄势', 2.08],
  ['交锋', 2.58],
  ['收势', 3.08],
  ['立定', 4.38],
] as const
export function Studio({ frame, change, leave, reset, save, name }: Props) {
  const [knob, setKnob] = useState<Knob>('t')
  const [saving, busy] = useState(false)
  const [clear, cover] = useState(false)
  const [notice, say] = useState('')
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => say(''), 2200)
    return () => clearTimeout(timer)
  }, [notice])
  const value = frame[knob]
  const [label, min, max] = controls[knob]
  const position = Math.round((100 * (value - min)) / (max - min))
  const display =
    knob === 't'
      ? value.toFixed(2) + ' 秒'
      : knob === 'zoom'
        ? Math.round(100 / value) + '%'
        : Math.round(value * 100) + ''
  const next = (step: number) =>
    change({ ...frame, ground: skies[(skies.indexOf(frame.ground) + skies.length + step) % skies.length] })
  async function capture() {
    if (saving) return
    busy(true)
    say('')
    try {
      await save()
      say(android ? '请选择保存位置' : '已请求下载')
    } catch {
      say('留影失败，请重试')
    } finally {
      busy(false)
    }
  }
  return (
    <div
      className={'photoStudio' + (clear ? ' uncluttered' : '')}
      role="group"
      aria-label="武将留影"
      onPointerDown={() => say('')}
    >
      <div className="studioHead">
        <div className="studioSeal">
          <Aperture size={18} />
          {name}
          <i />
          留影
        </div>
        <div>
          <button aria-label="重置取景" onClick={reset}>
            <RotateCcw />
          </button>
          <button aria-label={clear ? '显示取景工具' : '隐藏取景工具'} onClick={() => cover(!clear)}>
            {clear ? <Eye /> : <EyeOff />}
          </button>
          <button aria-label="退出留影" onClick={leave}>
            <X />
          </button>
        </div>
      </div>
      <div className="studioNotes" aria-live="polite">
        {notice && <span>{notice}</span>}
      </div>
      <div className="studioDesk">
        <div className="studioPoses">
          {poses.map(([label, t]) => (
            <button
              key={label}
              aria-pressed={frame.t === t}
              onClick={() => {
                setKnob('t')
                change({ ...frame, t })
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="studioScale">
          <input
            type="range"
            min={min}
            max={max}
            step=".01"
            value={value}
            style={{ backgroundSize: position + '% 100%' }}
            aria-label={'调节' + label}
            aria-valuetext={display}
            onChange={(event) => change({ ...frame, [knob]: Number(event.target.value) })}
          />
          <output>{display}</output>
        </div>
        <div className="studioSettings">
          <div className="studioKnobs">
            {keys.map((k) => (
              <button key={k} aria-pressed={k === knob} onClick={() => setKnob(k)}>
                {controls[k][0]}
              </button>
            ))}
          </div>
          <div className="studioWinds">
            <button aria-label="上一处景色" onClick={() => next(-1)}>
              <ChevronLeft />
            </button>
            <span>{winds[frame.ground]}</span>
            <button aria-label="下一处景色" onClick={() => next(1)}>
              <ChevronRight />
            </button>
          </div>
          <button className="studioSave" aria-label="保存留影" disabled={saving} onClick={capture}>
            {saving ? <Check /> : <Camera />}
            <span>{saving ? '生成中' : '保存'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
