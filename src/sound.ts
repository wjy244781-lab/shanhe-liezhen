import { readSetting, saveSetting, prefsKey } from './client'
export interface Prefs {
  music: boolean
  sfx: boolean
  volume: number
  motion: boolean
  grid: boolean
  markers: boolean
  autoplay: boolean
}
export const preferences = (): Prefs => ({
  ...{
    music: true,
    sfx: true,
    volume: 52,
    motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    grid: true,
    markers: true,
    autoplay: true,
  },
  ...readSetting(prefsKey, {}),
})
class Mixer {
  bg = new Audio('./music/valley.mp3')
  ctx?: AudioContext
  options = preferences()
  started = false
  constructor() {
    this.bg.loop = true
    this.bg.preload = 'none'
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.bg.pause()
      else if (this.started) this.resume()
    })
  }
  change(v: Partial<Prefs>) {
    this.options = { ...this.options, ...v }
    saveSetting(prefsKey, this.options)
    if (!this.options.music) this.bg.pause()
    else this.resume()
    this.bg.volume = this.options.volume / 100
    return this.options
  }
  resume() {
    this.started = true
    if (this.options.music && this.bg.paused) {
      this.bg.volume = this.options.volume / 100
      void this.bg.play().catch(() => {})
    }
    if (this.options.sfx && window.AudioContext) {
      this.ctx ??= new AudioContext()
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    }
  }
  fx(kind: 'tap' | 'march' | 'turn' | 'scroll' | 'win' | 'rare') {
    if (!this.options.sfx || !this.ctx || document.hidden) return
    const c = this.ctx,
      vol = this.options.volume * 0.005
    const strike = (
      type: OscillatorType | 'noise',
      from: number,
      to: number,
      len: number,
      weight: number,
      delay = 0,
    ) => {
      const start = c.currentTime + delay,
        g = c.createGain()
      let source: AudioScheduledSourceNode
      if (type === 'noise') {
        const b = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate)
        const out = b.getChannelData(0)
        for (let i = 0; i < out.length; i++) out[i] = Math.random() * 2 - 1
        const s = c.createBufferSource(),
          filter = c.createBiquadFilter()
        filter.type = 'bandpass'
        filter.frequency.setValueAtTime(from, start)
        filter.frequency.exponentialRampToValueAtTime(to, start + len)
        s.buffer = b
        s.connect(filter)
        filter.connect(g)
        source = s
      } else {
        const s = c.createOscillator()
        s.type = type
        s.frequency.setValueAtTime(from, start)
        s.frequency.exponentialRampToValueAtTime(to, start + len)
        s.connect(g)
        source = s
      }
      g.gain.setValueAtTime(0, start)
      g.gain.linearRampToValueAtTime(weight * vol, start + 0.006)
      g.gain.exponentialRampToValueAtTime(0.00001, start + len)
      g.connect(c.destination)
      source.start(start)
      source.stop(start + len)
    }
    if (kind === 'tap') {
      strike('sine', 780, 450, 0.065, 0.24)
      strike('noise', 2800, 2200, 0.04, 0.16)
    }
    if (kind === 'scroll') {
      strike('noise', 400, 3600, 0.26, 0.45)
      strike('noise', 2700, 450, 0.22, 0.35, 0.05)
    }
    if (kind === 'march' || kind === 'turn') {
      strike('noise', 2500, 150, 0.24, 0.5)
      strike('sine', 190, 42, 0.36, 0.7, 0.03)
      if (kind === 'march') strike('sine', 140, 35, 0.6, 0.8, 0.18)
    }
    if (kind === 'win' || kind === 'rare') {
      strike('noise', 1900, 5500, 0.65, 0.65)
      strike('sine', kind === 'rare' ? 1000 : 620, kind === 'rare' ? 984 : 612, 1.1, 0.28)
      strike('sine', 92, 44, 0.85, 0.7)
    }
  }
}
export const sound = new Mixer()
