import { useState, useEffect, useRef } from 'react'
import { W, H, DX, DY, tileID, tiles, towns, throne, ally, zones } from '../engine/map'
import { useGame } from '../ui/shared'
import { ready, regions, landscape } from './terrain'
import type { Viewpoint } from '../ui/Hud'

export function Mini({
  view,
  path: preview,
  big = false,
  onPick,
}: {
  view?: Viewpoint
  path?: number[]
  big?: boolean
  onPick?: (id: number) => void
}) {
  const { w, l, expansion } = useGame()
  const path = preview ?? expansion?.path
  const routeKey = path?.join(',')
  const ref = useRef<HTMLCanvasElement>(null),
    backdrop = useRef<HTMLCanvasElement | null>(null)
  const [texture, refresh] = useState(0)
  const d = big ? 20 : 6,
    k = big ? 14 : 4,
    width = d * W,
    height = k * H
  useEffect(() => {
    let timer = 0
    const unsubscribe = ready(regions, () => {
      cancelAnimationFrame(timer)
      timer = requestAnimationFrame(() => refresh((n) => n + 1))
    })
    return () => {
      unsubscribe()
      cancelAnimationFrame(timer)
    }
  }, [])
  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const c = canvas.getContext('2d')!
    c.fillStyle = '#847044'
    c.fillRect(0, 0, width, height)
    landscape(c, width, height)
    c.fillStyle = big ? 'rgba(33,29,12,.2)' : 'rgba(24,35,27,.21)'
    c.fillRect(0, 0, width, height)
    const shade = c.createRadialGradient(
      width * 0.5,
      height * 0.5,
      50,
      width * 0.5,
      height * 0.5,
      width * 0.77,
    )
    shade.addColorStop(0, '#ffbb5a06')
    shade.addColorStop(1, '#0a0f07b3')
    c.fillStyle = shade
    c.fillRect(0, 0, width, height)
    c.setLineDash(big ? [7, 6] : [3, 3])
    c.strokeStyle = '#fbe6a673'
    c.lineWidth = big ? 2 : 1
    for (let i = 1; i < 3; i++) {
      c.beginPath()
      c.moveTo((i * width) / 3, 0)
      c.lineTo((i * width) / 3, height)
      c.moveTo(0, (i * height) / 3)
      c.lineTo(width, (i * height) / 3)
      c.stroke()
    }
    backdrop.current = canvas
  }, [width, height, big, texture])
  useEffect(() => {
    const c = ref.current!.getContext('2d')!
    if (backdrop.current) c.drawImage(backdrop.current, 0, 0)
    const shade = (id: string) => (id === l.id ? '#32ffee' : ally(w, l.id, id) ? '#70a9ff' : '#fc6d42')
    for (const [n, o] of Object.entries(w.land)) {
      const t = tiles[Number(n)],
        x = t.x * d,
        y = t.y * k
      c.fillStyle = shade(o.by) + 'bd'
      c.fillRect(x, y, d + 0.5, k + 0.5)
    }
    for (const t of towns) {
      const x = (t.x + 0.5) * d,
        y = (t.y + 0.5) * k
      const imperial = t.id === throne,
        capital = imperial || t.kind === '州府'
      const r = (big ? 7 : 2) * (imperial ? 2.1 : capital ? 1.4 : 1)
      c.fillStyle = imperial ? '#ffe88b' : w.land[t.id] ? shade(w.land[t.id].by) : '#34281a'
      c.strokeStyle = imperial ? '#7a330c' : '#e9ca88'
      c.lineWidth = big ? 2 : 1
      c.save()
      c.translate(x, y)
      if (capital) c.rotate(Math.PI / 4)
      c.beginPath()
      c.rect(-r, -r, r * 2, r * 2)
      c.fill()
      c.stroke()
      c.restore()
      if (imperial && big) {
        c.fillStyle = '#632717'
        c.fillRect(x - 6, y - 6, 12, 12)
      }
    }
    for (const lord of Object.values(w.lords)) {
      const t = tiles[lord.home],
        x = (t.x + 0.5) * d,
        y = (t.y + 0.5) * k
      c.fillStyle = shade(lord.id)
      c.strokeStyle = '#32230b'
      c.lineWidth = big ? 3 : 1.4
      c.beginPath()
      c.arc(x, y, k * (big ? 0.84 : 1.4), 0, Math.PI * 2)
      c.fill()
      c.stroke()
      if (lord.id === l.id) {
        c.strokeStyle = '#fff8cc'
        c.lineWidth = big ? 2 : 1
        c.beginPath()
        c.arc(x, y, k * (big ? 1.22 : 1.8), 0, Math.PI * 2)
        c.stroke()
      }
    }
    if (big) {
      zones.forEach((name, i) => {
        const x = ((i % 3) * 18 + 9) * d,
          y = (Math.floor(i / 3) * 20 + 7) * k
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = '47px "Ma Shan Zheng",serif'
        c.lineJoin = 'round'
        c.lineWidth = 6
        c.strokeStyle = '#352310d4'
        c.fillStyle = '#fff2c0'
        c.strokeText(name, x, y)
        c.fillText(name, x, y)
      })
    }
    if (path?.length) {
      c.save()
      const point = (n: number): [number, number] => [(tiles[n].x + 0.5) * d, (tiles[n].y + 0.5) * k]
      c.lineJoin = 'round'
      c.lineCap = 'round'
      c.beginPath()
      path.forEach((n, i) => {
        const [x, y] = point(n)
        if (i) c.lineTo(x, y)
        else c.moveTo(x, y)
      })
      c.lineWidth = big ? 9 : 6
      c.strokeStyle = '#34200ad9'
      c.stroke()
      c.lineWidth = big ? 5 : 3
      c.strokeStyle = '#ffdc79'
      c.stroke()
      path.forEach((n, i) => {
        const last = i === path.length - 1,
          first = i === 0
        if (!big && !last && !first) return
        const [x, y] = point(n)
        c.beginPath()
        c.arc(x, y, first || last ? (big ? 10 : 6) : 4, 0, Math.PI * 2)
        c.fillStyle = last ? '#cc3717' : first ? '#248e81' : '#fff2a6'
        c.fill()
        c.strokeStyle = first || last ? '#fff5c4' : '#5a400d'
        c.lineWidth = first || last ? 2.5 : 1.4
        c.stroke()
        if (last) {
          c.beginPath()
          c.arc(x, y, big ? 18 : 10, 0, Math.PI * 2)
          c.strokeStyle = '#813211'
          c.lineWidth = big ? 5 : 3
          c.stroke()
          c.strokeStyle = '#ffdb81'
          c.lineWidth = big ? 3 : 1.6
          c.stroke()
        }
      })
      c.restore()
    }
    if (view) {
      const a = (window.innerWidth / view.z / DX) * d,
        b = (window.innerHeight / view.z / DY) * k
      const x = (view.x / DX) * d - a / 2,
        y = (view.y / DY) * k - b / 2
      c.lineWidth = 6
      c.strokeStyle = '#1f1c19ac'
      c.strokeRect(x, y, a, b)
      c.lineWidth = 3
      c.strokeStyle = '#fffad1'
      c.strokeRect(x, y, a, b)
    }
  }, [texture, w.serial, l.power, w.season, view, big, routeKey])
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      className={big ? 'atlas' : 'mini'}
      aria-label="九州形势图"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect(),
          x = Math.floor(((e.clientX - r.left) / r.width) * W),
          y = Math.floor(((e.clientY - r.top) / r.height) * H)
        onPick?.(tileID(Math.min(x, W - 1), Math.min(y, H - 1)))
      }}
    />
  )
}
