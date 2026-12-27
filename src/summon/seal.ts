import * as T from 'three'
import { PI, tau, sin, cos } from './loom'
type Brush = CanvasRenderingContext2D
// The markings on the celestial dial are cut with a compass in texture space.
// The moving sky, the dial and the horizontal dais use separate coordinates.
function sheet(size: number, draw: (p: Brush) => void) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const p = c.getContext('2d')!
  p.translate(size / 2, size / 2)
  p.scale(size / 1000, size / 1000)
  p.lineCap = 'round'
  p.lineJoin = 'round'
  draw(p)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 2
  return map
}
function circle(p: Brush, r: number, w: number, from = 0, to = tau) {
  p.beginPath()
  p.lineWidth = w
  p.arc(0, 0, r, from, to)
  p.stroke()
}
function star(p: Brush, x: number, y: number, r: number) {
  p.beginPath()
  p.moveTo(x - r, y)
  for (let k = 0; k < 4; k++) {
    const a = PI + k * PI * 0.5,
      b = a + PI * 0.5
    p.quadraticCurveTo(x, y, x + r * cos(b), y + r * sin(b))
  }
  p.fill()
}
function orbit(p: Brush, n: number, fn: (i: number) => void) {
  for (let i = 0; i < n; i++) {
    p.save()
    p.rotate((tau * i) / n)
    fn(i)
    p.restore()
  }
}
function golden(p: Brush) {
  p.strokeStyle = '#ffdd8a'
  p.fillStyle = '#ffecaf'
}
export function dial(mobile: boolean) {
  return sheet(mobile ? 1024 : 2048, (p) => {
    golden(p)
    const dim = p.createRadialGradient(0, 0, 190, 0, 0, 454)
    dim.addColorStop(0, '#e4b95d00')
    dim.addColorStop(0.75, '#ffb44123')
    dim.addColorStop(0.775, '#ff9d2838')
    dim.addColorStop(1, '#ffa65100')
    p.fillStyle = dim
    p.fillRect(-500, -500, 1000, 1000)
    golden(p)
    circle(p, 392, 2)
    circle(p, 386, 0.9)
    circle(p, 365, 0.7)
    circle(p, 342, 2.3)
    circle(p, 337, 0.7)
    orbit(p, 120, (i) => {
      p.beginPath()
      p.moveTo(0, -385)
      p.lineTo(0, i % 10 === 0 ? -352 : i % 5 === 0 ? -361 : -374)
      p.lineWidth = i % 5 ? 1.08 : 2.4
      p.stroke()
    })
    p.globalAlpha = 0.61
    orbit(p, 36, (i) => {
      const a = 0.011
      circle(p, 414, 1.2, a, PI / 18 - a)
      if (i % 3) star(p, 0, -416, 4)
      if (i % 2 === 0) circle(p, 431, 0.92, a, PI / 18 - a)
    })
    orbit(p, 12, () => {
      p.beginPath()
      p.moveTo(0, -283)
      p.lineTo(145, -251)
      p.lineTo(296, 0)
      p.stroke()
      p.beginPath()
      p.moveTo(0, -271)
      p.lineTo(145, -242)
      p.stroke()
      star(p, 0, -280, 9)
      circle(p, 294, 1.5, 0.016, 0.51)
      circle(p, 302, 0.8, 0.08, 0.45)
      for (const s of [-1, 1]) {
        p.save()
        p.scale(s, 1)
        p.beginPath()
        p.moveTo(0, -349)
        p.bezierCurveTo(28, -375, 63, -304, 89, -317)
        p.bezierCurveTo(66, -282, 20, -347, 0, -320)
        p.bezierCurveTo(10, -338, 21, -324, 24, -310)
        p.stroke()
        p.restore()
      }
    })
    p.globalAlpha = 1
    orbit(p, 12, (i) => {
      const h = i % 3 ? 34 : 59
      p.beginPath()
      p.moveTo(0, -403 - h)
      p.lineTo(12, -396)
      p.lineTo(0, -368)
      p.lineTo(-12, -396)
      p.closePath()
      p.lineWidth = 1.9
      p.stroke()
      star(p, 0, -396, 12)
      if (i % 3 === 0) {
        p.beginPath()
        p.moveTo(0, -488)
        p.lineTo(0, -324)
        p.lineWidth = 1.2
        p.stroke()
        for (const s of [-1, 1]) {
          p.save()
          p.scale(s, 1)
          p.beginPath()
          p.moveTo(0, -478)
          p.quadraticCurveTo(20, -406, 69, -407)
          p.bezierCurveTo(51, -398, 34, -407, 25, -417)
          p.quadraticCurveTo(18, -422, 20, -428)
          p.lineWidth = 2.4
          p.stroke()
          p.restore()
        }
      }
    })
  })
}
export function veil() {
  return sheet(256, (p) => {
    const g = p.createRadialGradient(0, 0, 0, 0, 0, 500)
    for (const [n, c] of [
      [0, '#ffffff'],
      [0.057, '#ffffffeb'],
      [0.23, '#ffffff77'],
      [0.62, '#ffffff21'],
      [1, '#ffffff00'],
    ] as const)
      g.addColorStop(n, c)
    p.fillStyle = g
    p.fillRect(-500, -500, 1000, 1000)
  })
}
export function paving(mobile: boolean) {
  return sheet(mobile ? 768 : 1536, (p) => {
    const g = p.createRadialGradient(0, 0, 0, 0, 0, 500)
    g.addColorStop(0, '#35565f')
    g.addColorStop(0.67, '#203e4a')
    g.addColorStop(0.93, '#112032')
    g.addColorStop(1, '#53412d')
    p.fillStyle = g
    p.fillRect(-500, -500, 1000, 1000)
    let seed = 45272
    const gen = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < 9000; i++) {
      p.fillStyle = gen() > 0.5 ? '#080e1a23' : '#dfffff13'
      p.fillRect(gen() * 1000 - 500, gen() * 1000 - 500, gen() * 7, gen() * 2.7)
    }
    p.strokeStyle = '#081824'
    for (const r of [141, 264, 392, 469, 493]) circle(p, r, 6)
    orbit(p, 24, (i) => {
      p.beginPath()
      p.moveTo(0, -(i % 2 ? 265 : 140))
      p.lineTo(0, -495)
      p.lineWidth = 3
      p.stroke()
    })
    p.strokeStyle = '#bc985c'
    p.fillStyle = '#ceb07c'
    for (const r of [120, 128, 145, 254, 272, 285, 374, 385, 396, 449, 464, 478, 490]) circle(p, r, 1.7)
    orbit(p, 12, () => {
      p.beginPath()
      p.moveTo(0, -119)
      p.lineTo(33, -163)
      p.lineTo(0, -221)
      p.lineTo(-33, -163)
      p.closePath()
      p.stroke()
      star(p, 0, -160, 23)
      circle(p, 234, 3, 0.076, 0.43)
      p.beginPath()
      p.moveTo(0, -290)
      p.bezierCurveTo(4, -345, 38, -385, 85, -319)
      p.bezierCurveTo(74, -352, 33, -361, 44, -321)
      p.bezierCurveTo(67, -292, 123, -296, 141, -342)
      p.stroke()
    })
    orbit(p, 72, () => {
      p.beginPath()
      p.moveTo(-15, -411)
      p.lineTo(-15, -438)
      p.lineTo(14, -438)
      p.lineTo(14, -420)
      p.lineTo(-5, -420)
      p.lineTo(-5, -429)
      p.lineWidth = 4
      p.stroke()
    })
  })
}
