// Both map scales share the same painted regions and world coordinates.
type C = CanvasRenderingContext2D
const cache = new Map<string, HTMLImageElement>()
export function img(name: string) {
  if (!cache.has(name)) {
    const image = new Image()
    image.decoding = 'async'
    image.src = './art/' + name + '.webp'
    cache.set(name, image)
  }
  return cache.get(name)!
}
export const available = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0
export const regions = Array.from({ length: 9 }, (_, i) => (i === 7 ? 'valley' : 'province' + i))
export function ready(names: string[], onload: () => void) {
  let alive = true
  for (const name of names)
    img(name)
      .decode()
      .then(() => {
        if (alive) onload()
      })
      .catch(() => {})
  return () => {
    alive = false
  }
}
function paint(c: C, n: number, w: number, h: number) {
  const im = img(regions[n])
  const tex = available(im) ? im : img('valley')
  if (!available(tex)) return
  const x = n % 3,
    y = Math.floor(n / 3)
  c.save()
  c.translate((x + (x % 2)) * w, y * h)
  c.scale(x % 2 ? -1 : 1, 1)
  c.drawImage(tex, -0.6, -0.6, w + 1.2, h + 1.2)
  c.restore()
}
type WindowRect = { x: number; y: number; dx: number; dy: number }
/** Blend along the border of a region. The source images remain independent textures.
 * The mask is cached on a narrow strip, never the full world at native resolution. */
const strips = new Map<string, HTMLCanvasElement>()
function seam(a: number, b: number, vertical: boolean) {
  const key = a + '_' + b
  const left = img(regions[a]),
    right = img(regions[b])
  if (!available(left) || !available(right)) return null
  const previous = strips.get(key)
  if (previous) return previous
  const w = 1536,
    h = 1024,
    extent = vertical ? 135 : 103
  const output = document.createElement('canvas')
  output.width = vertical ? extent * 2 : w
  output.height = vertical ? h : extent * 2
  const c = output.getContext('2d')!
  function side(n: number, neg: boolean) {
    c.save()
    if (vertical) {
      c.translate(extent, 0)
      if (neg) c.scale(-1, 1)
      c.translate((-n % 3) * w, -Math.floor(n / 3) * h)
      if (n === a) c.translate(-w, 0)
    } else {
      c.translate(0, extent)
      // Reflect only the transition band across its edge.
      if (neg) c.scale(1, -1)
      c.translate(-(n % 3) * w, -Math.floor(n / 3) * h)
      if (n === a) c.translate(0, -h)
    }
    paint(c, n, w, h)
    c.restore()
  }
  side(a, false)
  side(a, true)
  const gradient = c.createLinearGradient(0, 0, vertical ? extent * 2 : 0, vertical ? 0 : extent * 2)
  gradient.addColorStop(0, '#000')
  gradient.addColorStop(0.14, '#000e')
  gradient.addColorStop(0.5, '#0008')
  gradient.addColorStop(0.86, '#0002')
  gradient.addColorStop(1, '#0000')
  c.globalCompositeOperation = 'destination-in'
  c.fillStyle = gradient
  c.fillRect(0, 0, output.width, output.height)
  c.globalCompositeOperation = 'destination-over'
  side(b, false)
  side(b, true)
  strips.set(key, output)
  return output
}
export function landscape(c: C, width: number, height: number, view?: WindowRect) {
  const w = width / 3,
    h = height / 3
  const on = (x: number, y: number, dx: number, dy: number) =>
    !view || (Math.abs(x - view.x) < dx + view.dx && Math.abs(y - view.y) < dy + view.dy)
  for (let n = 0; n < 9; n++) {
    const x = n % 3,
      y = Math.floor(n / 3)
    if (on((x + 0.5) * w, (y + 0.5) * h, w * 0.5 + 1, h * 0.5 + 1)) paint(c, n, w, h)
  }
  for (let n = 0; n < 9; n++) {
    const x = n % 3,
      y = Math.floor(n / 3)
    const dx = (135 * w) / 1536,
      dy = (103 * h) / 1024
    if (x < 2 && on((x + 1) * w, (y + 0.5) * h, dx, h / 2)) {
      const strip = seam(n, n + 1, true)
      if (strip) c.drawImage(strip, (x + 1) * w - dx, y * h, dx * 2, h)
    }
    if (y < 2 && on((x + 0.5) * w, (y + 1) * h, w / 2, dy)) {
      const strip = seam(n, n + 3, false)
      if (strip) c.drawImage(strip, x * w, (y + 1) * h - dy, w, dy * 2)
    }
  }
}
