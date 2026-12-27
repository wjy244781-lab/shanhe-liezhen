import { android, portraitToDevice } from '../android'
import type { Backdrop } from '../summon/cast'
import type { theatre } from '../summon/stage'
import type { Look } from '../summon/cast'

export type Composition = { t: number; zoom: number; lift: number; ground: Backdrop }
export const winds: Record<Backdrop, string> = {
  summit: '云海',
  peachisle: '桃洲',
  tiderise: '潮生',
  frostgate: '雪关',
  lightcourt: '金庭',
}
const lights: Record<Backdrop, [string, string, string]> = {
  summit: ['#08132477', '#19334426', '#0312197d'],
  frostgate: ['#040e2678', '#11214743', '#081327b8'],
  lightcourt: ['#1a142852', '#15122242', '#0b0d1dcc'],
  tiderise: ['#0d16217d', '#19334446', '#031219c8'],
  peachisle: ['#100f2273', '#191b2c38', '#111320bd'],
}
type Stage = Awaited<ReturnType<typeof theatre>>
type Props = {
  background: HTMLImageElement
  stage: Stage
  surface: HTMLCanvasElement
  where: Composition
  orbit: number
  look: Look
  title: string
  scale: number
  mobile: boolean
}
type LocalSheet = HTMLScriptElement & { shanheImage?: string }
// A raw file loaded from a neighbouring directory has an opaque origin.
// Only the standalone file player needs the bundled copy as a data URL.
async function localSky(id: Backdrop) {
  return new Promise<string>((resolve, reject) => {
    const script: LocalSheet = document.createElement('script')
    const timeout = window.setTimeout(done, 6000)
    function done() {
      clearTimeout(timeout)
      script.remove()
      script.onload = script.onerror = null
      const data = script.shanheImage
      if (data?.startsWith('data:image/webp;base64,')) resolve(data)
      else reject(new Error('无法读取景色'))
    }
    script.src = './studio/' + id + '.js'
    script.onload = done
    script.onerror = done
    document.head.append(script)
  })
}
export async function landscapeFor(id: Backdrop) {
  const image = new Image()
  image.src = location.protocol === 'file:' ? await localSky(id) : './art/' + id + '.webp'
  await image.decode()
  return image
}
export function printPhoto({ background, stage, surface, where, orbit, look, title, scale, mobile }: Props) {
  const w = surface.clientWidth,
    h = surface.clientHeight
  if (!w || !h) throw new Error('场景已关闭')
  const size = Math.min(
    (mobile ? 1920 : 2560) / Math.max(w, h),
    Math.sqrt((mobile ? 2170000 : 3700000) / (w * h)),
  )
  const el = document.createElement('canvas')
  const width = (el.width = Math.floor(w * size)),
    height = (el.height = Math.floor(h * size))
  const g = el.getContext('2d', { alpha: false })
  if (!g) throw new Error('设备不支持留影')
  const k = Math.max(width / background.naturalWidth, height / background.naturalHeight)
  const x = k * background.naturalWidth,
    y = k * background.naturalHeight
  const [top, mid, end] = lights[where.ground]
  const wash = g.createLinearGradient(0, 0, 0, height)
  wash.addColorStop(0, top)
  wash.addColorStop(0.52, mid)
  wash.addColorStop(1, end)
  if (look === 'ink') g.filter = 'grayscale(1) sepia(.43) brightness(.94)'
  g.drawImage(background, (width - x) / 2, (height - y) / 2, x, y)
  g.fillStyle = wash
  g.fillRect(0, 0, width, height)
  g.filter = look === 'ink' ? 'saturate(.66)' : 'none'
  const draw = () => stage.render(where.t, orbit, where.zoom, 1, where.lift)
  // Copy in the same frame before WebGL clears the drawing buffer. Keep
  // preserving the drawing buffer off during normal play on mobile.
  try {
    stage.resize(w, h, size)
    draw()
    g.drawImage(surface, 0, 0, width, height)
  } finally {
    stage.resize(w, h, scale)
    draw()
  }
  g.filter = 'none'
  g.save()
  g.scale(width, height)
  const edge = g.createRadialGradient(0.46, 0.4, 0.24, 0.46, 0.4, 0.8)
  edge.addColorStop(0, '#04101900')
  edge.addColorStop(0.6, '#03131d21')
  edge.addColorStop(1, '#041019ae')
  g.fillStyle = edge
  g.fillRect(0, 0, 1, 1)
  g.restore()
  const key = title.replace(/[^\p{L}\p{N}_-]/gu, '')
  const name = '山河列阵_' + key + '_' + String(Date.now()) + '.jpg'
  if (android) {
    const data = el.toDataURL('image/jpeg', 0.94)
    if (!data.startsWith('data:image/jpeg;base64,')) throw new Error('留影失败')
    portraitToDevice(name, data.split(',')[1])
    return Promise.resolve()
  }
  return new Promise<void>((resolve, reject) => {
    el.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('留影失败'))
          return
        }
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = name
        link.hidden = true
        document.body.append(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(link.href), 30000)
        resolve()
      },
      'image/jpeg',
      0.94,
    )
  })
}
