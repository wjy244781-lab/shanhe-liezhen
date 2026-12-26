import { forwardRef, useEffect, useRef, useImperativeHandle } from 'react'
import { tiles, dist, center, tileID, ally, W, H, BW, BH, DX, DY, weather, connection } from '../engine/map'
import { mix, heroes } from '../engine/roster'
import { clamp, type Tile, type World, type Order } from '../engine/types'
import type { Prefs } from '../sound'
import { useGame } from '../ui/shared'
import { img, available, ready, regions, landscape } from './terrain'
import { arms } from '../engine/roster'

type C = CanvasRenderingContext2D
type XY = [number, number]
type Props = {
  selected?: number
  paused?: boolean
  onPick: (id: number) => void
  onViewport: (id: number, x: number, y: number, z: number) => void
  path?: number[]
}
export type BoardHandle = {
  center: (id: number, adjust?: boolean) => void
  zoom: (ratio: number) => void
  reset: () => void
}
type Camera = { x: number; y: number; z: number }
const gold = '#ffdb86'
const terrain: Record<string, number> = { 沃野: 0, 林地: 1, 丘陵: 2, 矿脉: 3, 营寨: 4, 古迹: 5 }
const points = Array.from({ length: 6 }, (_, i) => [
  (Math.sin((i * Math.PI) / 3) * DX) / Math.sqrt(3),
  (-Math.cos((i * Math.PI) / 3) * DY * 2) / 3,
])
function atlas(
  c: C,
  im: HTMLImageElement,
  n: number,
  x: number,
  y: number,
  size: number,
  cols = 3,
  rows = 2,
) {
  if (!available(im)) return
  const w = im.naturalWidth / cols,
    h = im.naturalHeight / rows
  c.drawImage(
    im,
    w * (n % cols) + 2,
    h * Math.floor(n / cols) + 2,
    w - 4,
    h - 4,
    x - size / 2,
    y - size / 2,
    size,
    size,
  )
}
const hex = (c: C, x: number, y: number, s = 1) => {
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    const X = x + points[i][0] * s,
      Y = y + points[i][1] * s
    if (i === 0) c.moveTo(X, Y)
    else c.lineTo(X, Y)
  }
  c.closePath()
}
function nearest(x: number, y: number) {
  const row = clamp(Math.floor(y / DY), 0, H - 1)
  let best = Infinity,
    id = 0
  for (let r = Math.max(0, row - 1); r < Math.min(H, row + 2); r++) {
    const col = clamp(Math.floor(x / DX - (r % 2) * 0.5), 0, W - 1)
    const k = tileID(col, r),
      [tx, ty] = center(k),
      d = ((tx - x) / DX) ** 2 + ((ty - y) / DY) ** 2 * 0.75
    if (d < best) {
      best = d
      id = k
    }
  }
  return id
}
function pill(
  c: C,
  x: number,
  y: number,
  text: string,
  bg: string,
  fg: string,
  font = 14,
  outline = 'rgba(255,230,170,.6)',
  bold = true,
) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = (bold ? 'bold ' : '') + font + 'px "Noto Serif SC","Songti SC",serif'
  const w = c.measureText(text).width + font * 1.6,
    h = font * 1.7
  c.fillStyle = bg
  c.lineWidth = 1.2
  c.strokeStyle = outline
  c.beginPath()
  c.moveTo(x - w / 2 - h * 0.18, y)
  c.lineTo(x - w / 2, y - h / 2)
  c.lineTo(x + w / 2, y - h / 2)
  c.lineTo(x + w / 2 + h * 0.18, y)
  c.lineTo(x + w / 2, y + h / 2)
  c.lineTo(x - w / 2, y + h / 2)
  c.closePath()
  c.fill()
  c.stroke()
  c.fillStyle = fg
  c.fillText(text, x, y + 0.4)
}
function flag(c: C, x: number, y: number, color: string, text: string, time: number) {
  c.save()
  c.translate(x, y)
  c.strokeStyle = '#48351d'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(0, 3)
  c.lineTo(0, -51)
  c.stroke()
  c.fillStyle = '#ffdf9d'
  c.beginPath()
  c.arc(0, -52, 2.6, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.moveTo(1, -48)
  const v = Math.sin(time * 0.003 + x) * 3
  c.bezierCurveTo(11, -53, 18, -40, 31 + v, -48 + v)
  c.lineTo(28, -35 + v)
  c.lineTo(31 + v, -21 + v)
  c.bezierCurveTo(21, -14, 14, -28, 1, -22)
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.lineWidth = 1
  c.strokeStyle = '#efca89'
  c.stroke()
  c.fillStyle = '#ffe7b2'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '20px "Ma Shan Zheng", serif'
  c.fillText(text, 15, -34 + v * 0.18)
  c.restore()
}
function ground(
  c: C,
  cam: Camera,
  width: number,
  height: number,
  visible: Tile[],
  w: World,
  id: string,
  prefs: Prefs,
) {
  c.fillStyle = '#5e774c'
  c.fillRect(0, 0, W * DX, H * DY)
  landscape(c, W * DX, H * DY, { x: cam.x, y: cam.y, dx: width / 2 / cam.z, dy: height / 2 / cam.z })
  const woods = img('woodline')
  for (const t of visible) {
    const value = mix(t.id * 741 + 5)
    const [x, y] = center(t.id)
    if (t.kind === '山脊') {
      if (value % 100 < 37) atlas(c, woods, 0, x, y - 28, 106 + (value % 50))
      continue
    }
    if (
      t.blocked ||
      t.town ||
      w.land[t.id] ||
      t.kind === '渡口' ||
      t.kind === '营寨' ||
      t.kind === '古迹' ||
      mix(t.id * 39) % 100 < 16
    )
      continue
    const border = t.x % BW === 0 || t.y % BH === 0
    if (
      ((border && value % 100 < 63) || (t.kind === '林地' && value % 100 < 22)) &&
      !connection(w, id, t.id)
    ) {
      const sprite = [5, 1, 5, 3, 2, 5, 4, 1, 4][t.zone]
      atlas(c, woods, sprite, x + ((value % 29) - 14), y - 5, 48 + (value % 38) + (border ? 28 : 0))
    }
  }
  const homes = new Map(Object.values(w.lords).map((l) => [l.home, l]))
  const personal = w.lords[id],
    guild = w.leagues[personal.guild],
    [homeX, homeY] = center(personal.home)
  const low = cam.z < 0.57
  if (prefs.grid && !low) {
    c.beginPath()
    for (const t of visible) {
      const [x, y] = center(t.id)
      c.moveTo(x + points[0][0], y + points[0][1])
      for (let a = 1; a <= 3; a++) c.lineTo(x + points[a][0], y + points[a][1])
    }
    c.strokeStyle = 'rgba(255,248,189,.22)'
    c.lineWidth = 1 / cam.z
    c.stroke()
  }
  const colors = (owner: string) =>
    owner === id
      ? ['#3be1cf', '#126c69']
      : ally(w, id, owner)
        ? ['#78b2ff', '#254883']
        : ['#fe7a57', '#8a2917']
  const labels: (() => void)[] = []
  for (const t of visible) {
    const [x, y] = center(t.id),
      a = w.land[t.id]
    if (a) {
      const [color, darker] = colors(a.by)
      hex(c, x, y, 0.99)
      c.fillStyle = darker + '76'
      c.fill()
      c.lineWidth = 1.6
      c.strokeStyle = color + 'b5'
      c.stroke()
      const N = t.y % 2
      const ids = [
        [-1 + N, -1],
        [N, -1],
        [1, 0],
        [N, 1],
        [-1 + N, 1],
        [-1, 0],
      ]
      for (let k = 0; k < 6; k++) {
        const [px, py] = ids[(k + 1) % 6]
        if (t.x + px >= 0 && t.x + px < W && w.land[tileID(t.x + px, t.y + py)]?.by === a.by) continue
        c.beginPath()
        c.moveTo(x + points[k][0], y + points[k][1])
        c.lineTo(x + points[(k + 1) % 6][0], y + points[(k + 1) % 6][1])
        c.lineWidth = 3
        c.strokeStyle = color
        c.stroke()
      }
    } else if (!low && !t.blocked && connection(w, id, t.id)) {
      hex(c, x, y, 0.97)
      c.fillStyle = '#ffffb21d'
      c.fill()
      c.lineWidth = 1.5
      c.strokeStyle = '#fff2b388'
      c.stroke()
    } else if (t.blocked && prefs.grid && cam.z > 1.15) {
      hex(c, x, y)
      c.fillStyle = '#0a1e241f'
      c.fill()
    }
  }
  const buildings = img('cities'),
    fields = img('fields')
  for (const t of visible) {
    const a = w.land[t.id],
      home = homes.get(t.id),
      [x, y] = center(t.id),
      special = ['古迹', '营寨'].includes(t.kind)
    if (home || t.town || a?.fort) {
      const me = home?.id === id
      const n = home
        ? me
          ? 1
          : 2
        : t.kind === '帝都' || t.kind === '州府'
          ? 0
          : t.kind === '要关'
            ? 5
            : t.town
              ? 3
              : 4
      const size =
        (home ? (me ? 130 : 122) : t.kind === '帝都' ? 165 : t.kind === '州府' ? 132 : t.town ? 108 : 89) *
        (low ? 1.26 : 1)
      const fy = y - size * 0.18
      c.fillStyle = '#1d281066'
      c.beginPath()
      c.ellipse(x, y + size * 0.04, size * 0.45, size * 0.17, 0, 0, Math.PI * 2)
      c.fill()
      atlas(c, buildings, n, x, fy, size)
      const name = home
        ? me
          ? '主城 · ' + home.name
          : home.name
        : t.town
          ? t.name + '  ' + t.lv
          : '要塞 ' + a.fort
      const color = a ? colors(a.by)[1] : t.kind === '帝都' ? '#8b3321' : '#302819'
      const font = low
        ? clamp(11 / cam.z, 17, 30)
        : clamp((me || t.kind === '帝都' ? 17 : 14) / cam.z ** 0.55, 12, 23)
      labels.push(() => {
        pill(
          c,
          x,
          y + size * 0.19,
          name,
          color + 'f4',
          me ? '#fff5ce' : gold,
          font,
          me ? '#ffe3a2' : '#c89d64',
        )
        if (a && a.by === id && !home && !low) flag(c, x - size * 0.32, y - size * 0.16, '#105955', '我', 0)
      })
    } else if (!t.blocked && !low) {
      const near = dist(t.id, personal.home) === 1,
        marked = !!a || near || special
      const tx = near ? x + Math.sign(x - homeX) * (y < homeY ? 15 : 7) : x
      const ty = near ? y + (y < homeY ? -10 : y > homeY ? 9 : 0) : y
      const stamp = terrain[t.kind],
        draw = marked || mix(t.id * 39) % 100 < 16
      if (stamp !== undefined && draw) {
        const size = special ? 66 : marked ? 57 : 49
        atlas(c, fields, stamp, tx, ty - 6, size)
      }
      if (t.kind === '渡口' && prefs.markers)
        labels.push(() => pill(c, x, y, '渡', '#143e41db', '#ffe5a0', 11))
      if (prefs.markers && (marked || draw || cam.z > 1.23) && stamp !== undefined) {
        const f = cam.z < 0.9 ? 13 : 11
        if (special) labels.push(() => pill(c, x, y + 18, t.name + ' ' + t.lv, '#3d251ce8', '#ffdfa1', f))
        else if (draw) {
          c.save()
          c.translate(tx + (near && tx < homeX ? -17 : 17), ty + 14)
          c.beginPath()
          c.arc(0, 0, 9.5, 0, 2 * Math.PI)
          c.fillStyle = a ? colors(a.by)[1] : '#2c2d1ad9'
          c.fill()
          c.lineWidth = 1
          c.strokeStyle = '#f2d696b2'
          c.stroke()
          c.fillStyle = t.lv >= 6 ? '#ffce78' : '#fff3d4'
          c.font = 'bold ' + f + 'px sans-serif'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText(String(t.lv), 0, 0.5)
          c.restore()
        } else if (cam.z > 1.23) {
          c.fillStyle = '#171d16ac'
          c.textAlign = 'center'
          c.font = 'bold 10px "Noto Serif SC",serif'
          c.fillText(t.name[0] + ' ' + t.lv, x, y + 2)
        }
      }
    }
    if (guild?.target === t.id)
      labels.push(() => {
        flag(c, x + 20, y - 5, '#8b1d18', '令', 0)
        pill(c, x, y - 65, '盟军集结', '#781f18', '#ffebca')
      })
  }
  for (const draw of labels) draw()
}
function marchPos(o: Order, now: number): XY {
  const path = o.path,
    n = clamp((now - o.begin) / Math.max(1, o.end - o.begin), 0, 1) * (path.length - 1),
    i = Math.floor(n)
  const a = center(path[i]),
    b = center(path[Math.min(i + 1, path.length - 1)])
  return [a[0] + (b[0] - a[0]) * (n - i), a[1] + (b[1] - a[1]) * (n - i)]
}
function trace(c: C, path: number[], color: string, phase: number) {
  c.beginPath()
  path.forEach((n, i) => {
    const [x, y] = center(n)
    if (i === 0) c.moveTo(x, y)
    else c.lineTo(x, y)
  })
  c.strokeStyle = '#35260c96'
  c.lineCap = 'round'
  c.lineWidth = 5
  c.stroke()
  c.setLineDash([8, 10])
  c.lineDashOffset = -phase / 45
  c.strokeStyle = color
  c.lineWidth = 3
  c.stroke()
  c.setLineDash([])
}
function effects(
  c: C,
  cam: Camera,
  dim: XY,
  w: World,
  id: string,
  prefs: Prefs,
  t: number,
  epoch: number,
  sel?: number,
  hover?: number,
  path?: number[],
) {
  const own = w.lords[id],
    clock = prefs.motion ? t : 0
  c.save()
  c.translate(dim[0] / 2, dim[1] / 2)
  c.scale(cam.z, cam.z)
  c.translate(-cam.x, -cam.y)
  if (hover !== undefined && sel !== hover) {
    const [x, y] = center(hover)
    hex(c, x, y)
    c.fillStyle = '#fffbd62a'
    c.fill()
    c.strokeStyle = '#fffadaae'
    c.lineWidth = 2
    c.stroke()
  }
  if (sel !== undefined) {
    const [x, y] = center(sel)
    hex(c, x, y, 0.98)
    c.strokeStyle = '#fff89f'
    c.lineWidth = 3
    c.shadowColor = '#b94f00'
    c.shadowBlur = 7
    c.stroke()
    c.shadowBlur = 0
    c.fillStyle = 'rgba(255,214,68,' + (0.15 + 0.08 * Math.sin(clock * 0.004)) + ')'
    c.fill()
    hex(c, x, y, 0.84)
    c.strokeStyle = '#fffacf'
    c.lineWidth = 1
    c.stroke()
  }
  if (path?.length) {
    c.save()
    trace(c, path, '#ffed84', clock)
    for (const [i, id] of path.entries()) {
      const [px, py] = center(id)
      if (
        px < cam.x - dim[0] / (2 * cam.z) - DX ||
        px > cam.x + dim[0] / (2 * cam.z) + DX ||
        py < cam.y - dim[1] / (2 * cam.z) - DY ||
        py > cam.y + dim[1] / (2 * cam.z) + DY
      )
        continue
      const last = i === path.length - 1
      if (!last && !i) continue
      const next = i === 1
      if (next || last) {
        hex(c, px, py, 0.9)
        c.lineWidth = 5
        c.strokeStyle = '#351c0f9a'
        c.stroke()
        c.lineWidth = 2.8
        c.strokeStyle = last ? '#ffc49c' : '#ffef82'
        c.stroke()
        const text = last ? (path.length === 1 ? '已占领' : '目标') : '下一格'
        pill(
          c,
          px,
          py - (tiles[id].town ? 57 : 36) + Math.sin(clock * 0.003) * 2,
          text,
          last ? '#822918ed' : '#584014ed',
          '#fff2b0',
          cam.z < 0.7 ? 19 : 13,
        )
      } else if (cam.z >= 0.73) {
        c.beginPath()
        c.moveTo(px, py - 15)
        c.lineTo(px + 16, py)
        c.lineTo(px, py + 15)
        c.lineTo(px - 16, py)
        c.closePath()
        c.fillStyle = '#ffe184'
        c.fill()
        c.strokeStyle = '#563a15'
        c.lineWidth = 1.8
        c.stroke()
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillStyle = '#3a2206'
        c.font = 'bold 12px sans-serif'
        c.fillText(String(i), px, py + 0.5)
      }
    }
    c.restore()
  }
  const [hx, hy] = center(own.home)
  if (cam.z >= 0.57) flag(c, hx - 26, hy - 19, '#106763', own.name[0], clock)
  for (const m of w.marches) {
    const o = m.order,
      [x, y] = marchPos(o, epoch)
    if (Math.abs(x - cam.x) > dim[0] / cam.z / 2 + 200 && Math.abs(y - cam.y) > dim[1] / cam.z / 2 + 200)
      continue
    const mine = m.lord === id,
      col = mine ? '#73fff0' : '#ffa77e'
    trace(c, o.path, col, clock)
    const towardRight = center(o.to)[0] >= center(o.from)[0]
    const sprite = arms.indexOf(heroes[m.face].arm) + (mine ? 0 : 4)
    c.save()
    c.translate(x, y)
    if (towardRight !== mine) c.scale(-1, 1)
    c.fillStyle = '#1616125e'
    c.beginPath()
    c.ellipse(0, 3, 32, 11, 0, 0, Math.PI * 2)
    c.fill()
    atlas(c, img('soldiers'), sprite, 0, -12 + Math.sin(clock * 0.016) * 1.1, 69, 4, 2)
    c.restore()
    flag(
      c,
      x + (towardRight ? -28 : 20),
      y - 18,
      mine ? '#175b58' : '#7c2110',
      w.lords[m.lord].name[0],
      clock,
    )
    pill(c, x, y + 16, heroes[m.face].name + ' · ' + o.kind, '#15241fe6', '#fff3cf', 12)
  }
  c.restore()
  if (!prefs.motion) return
  const [width, height] = dim
  const wt = weather(w)
  if (wt === '雨') {
    c.fillStyle = '#234b6329'
    c.fillRect(0, 0, width, height)
    c.beginPath()
    for (let i = 0; i < 130; i++) {
      const x = (i * 167 + width - ((clock * 0.13) % width)) % width,
        y = (i * 277 + clock * 0.67) % height
      c.moveTo(x, y)
      c.lineTo(x - 3, y + 14)
    }
    c.strokeStyle = '#d4f5ff77'
    c.lineWidth = 1
    c.stroke()
  } else {
    for (let i = 0; i < 6; i++) {
      const radius = width * 0.21 + 80
      const x = (((i + 1) * 591 + clock * (wt === '风' ? 0.03 : 0.009)) % (width + radius * 2)) - radius
      const y = height * (i % 2 === 0 ? 0.08 : 0.92) + Math.sin(i * 378 + clock * 0.0003) * height * 0.13
      const grad = c.createRadialGradient(x, y, 0, x, y, radius)
      grad.addColorStop(0, wt === '雾' ? '#fffae577' : '#fffdf433')
      grad.addColorStop(1, '#ffffff00')
      c.fillStyle = grad
      c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
    c.strokeStyle = '#1e2a2fb5'
    c.lineWidth = 1.4
    for (let i = 0; i < 5; i++) {
      const x = ((clock * 0.028 + width * 0.3) % (width + 200)) - 100 - 12 * i,
        y = height * 0.2 + Math.sin(clock * 0.0005) * 25 + (i % 3) * 8
      const dy = Math.sin(clock * 0.006 + i) * 4
      c.beginPath()
      c.moveTo(x - 5, y + dy)
      c.quadraticCurveTo(x - 2, y - 3, x, y)
      c.quadraticCurveTo(x + 2, y - 3, x + 5, y + dy)
      c.stroke()
    }
  }
}
export const Board = forwardRef<BoardHandle, Props>(function Board(props, ref) {
  const { w, p, l, settings } = useGame()
  const dom = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ w, p, l, settings, props, gameTime: w.now, time: Date.now() })
  latest.current = {
    w,
    p,
    l,
    settings,
    props,
    gameTime: w.now,
    time: latest.current.gameTime === w.now ? latest.current.time : Date.now(),
  }
  const handle = useRef<BoardHandle>(null!)
  useImperativeHandle(ref, () => ({
    center: (i, a) => handle.current?.center(i, a),
    zoom: (r) => handle.current?.zoom(r),
    reset: () => handle.current?.reset(),
  }))
  useEffect(() => {
    const canvas = dom.current!,
      base = document.createElement('canvas'),
      ctx = canvas.getContext('2d', { alpha: false })!,
      bc = base.getContext('2d', { alpha: false })!
    const [x, y] = center(l.home)
    let width = 0,
      height = 0,
      dpr = 1
    const initial = () => (innerWidth < 680 ? 0.92 : innerWidth > 1700 ? 1.25 : 1.04)
    const cam: Camera = { x, y, z: initial() }
    let dirty = true,
      key = '',
      hover: number | undefined,
      dimensions = false,
      last = 0,
      raf = 0,
      lastPoint = 0
    const pointers = new Map<number, XY>()
    let pinch = 0,
      down: XY = [0, 0],
      moved = false,
      animate: { start: number; from: XY; to: XY } | undefined
    function bound() {
      const a = width / cam.z / 2,
        b = height / cam.z / 2
      cam.x = clamp(cam.x, Math.min(a, (W * DX) / 2), Math.max((W * DX) / 2, W * DX - a))
      cam.y = clamp(cam.y, Math.min(b, (H * DY) / 2), Math.max((H * DY) / 2, H * DY - b))
      dirty = true
    }
    function resize() {
      width = canvas.clientWidth
      height = canvas.clientHeight
      dpr = Math.min(2, devicePixelRatio || 1)
      if (!width || !height) return
      canvas.width = base.width = Math.round(width * dpr)
      canvas.height = base.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      bc.setTransform(dpr, 0, 0, dpr, 0, 0)
      dimensions = true
      bound()
    }
    const zoom = (r: number, px = width / 2, py = height / 2) => {
      const prev = cam.z
      cam.z = clamp(cam.z * r, Math.max(0.43, width / (W * DX), height / (H * DY)), 1.85)
      cam.x += (px - width / 2) * (1 / prev - 1 / cam.z)
      cam.y += (py - height / 2) * (1 / prev - 1 / cam.z)
      animate = undefined
      bound()
    }
    function move(id: number, adjust = false) {
      const [tx, ty] = center(id)
      const to: XY = [
        tx + (adjust && (width > 780 || (height <= 550 && width > height)) ? 165 / cam.z : 0),
        ty + (adjust && width <= 780 && (height > 550 || height >= width) ? 110 / cam.z : 0),
      ]
      if (latest.current.settings.motion) animate = { from: [cam.x, cam.y], to, start: performance.now() }
      else {
        cam.x = to[0]
        cam.y = to[1]
        bound()
      }
    }
    handle.current = {
      center: move,
      zoom,
      reset() {
        cam.z = initial()
        move(latest.current.l.home)
      },
    }
    function paint(time: number) {
      raf = requestAnimationFrame(paint)
      if (!dimensions || document.hidden || latest.current.props.paused) return
      const { w, l, settings, props, time: stamp } = latest.current
      if (animate) {
        const f = 1 - Math.pow(1 - clamp((time - animate.start) / 430, 0, 1), 3)
        cam.x = animate.from[0] + (animate.to[0] - animate.from[0]) * f
        cam.y = animate.from[1] + (animate.to[1] - animate.from[1]) * f
        bound()
        if (f >= 1) animate = undefined
      }
      if (!dirty && time - last < (settings.motion ? 33 : 160)) return
      last = time
      const token = [
        w.serial,
        w.season,
        l.power,
        settings.grid,
        settings.markers,
        Object.keys(w.land).length,
        w.leagues[l.guild]?.target,
      ].join('.')
      if (key !== token) {
        key = token
        dirty = true
      }
      if (dirty) {
        dirty = false
        bc.save()
        bc.fillStyle = '#31483c'
        bc.fillRect(0, 0, width, height)
        bc.translate(width / 2, height / 2)
        bc.scale(cam.z, cam.z)
        bc.translate(-cam.x, -cam.y)
        const visible: Tile[] = []
        const halfW = width / (2 * cam.z) + 175,
          halfH = height / (2 * cam.z) + 175
        const ax = Math.max(0, Math.floor((cam.x - halfW) / DX) - 1),
          bx = Math.min(W - 1, Math.ceil((cam.x + halfW) / DX))
        for (
          let j = Math.max(0, Math.floor((cam.y - halfH) / DY));
          j <= Math.min(H - 1, Math.ceil((cam.y + halfH) / DY));
          j++
        )
          for (let i = ax; i <= bx; i++) visible.push(tiles[tileID(i, j)])
        ground(bc, cam, width, height, visible, w, l.id, settings)
        bc.restore()
        if (time - lastPoint > 60 || (!animate && !pointers.size)) {
          lastPoint = time
          props.onViewport(nearest(cam.x, cam.y), cam.x, cam.y, cam.z)
        }
      }
      ctx.drawImage(base, 0, 0, width, height)
      effects(
        ctx,
        cam,
        [width, height],
        w,
        l.id,
        settings,
        time,
        w.now + (Date.now() - stamp),
        props.selected,
        hover,
        props.path,
      )
    }
    function pos(e: PointerEvent | WheelEvent): XY {
      const r = canvas.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    const hit = ([px, py]: XY) => nearest((px - width / 2) / cam.z + cam.x, (py - height / 2) / cam.z + cam.y)
    function gap() {
      const [a, b] = Array.from(pointers.values())
      return Math.hypot(a[0] - b[0], a[1] - b[1])
    }
    function start(e: PointerEvent) {
      if (e.button !== 0) return
      const q = pos(e)
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, q)
      animate = undefined
      hover = undefined
      if (pointers.size === 1) {
        down = q
        moved = false
      } else if (pointers.size === 2) {
        moved = true
        pinch = gap()
      }
    }
    function drag(e: PointerEvent) {
      const q = pos(e),
        prev = pointers.get(e.pointerId)
      if (!prev) {
        if (e.pointerType === 'mouse') hover = hit(q)
        return
      }
      pointers.set(e.pointerId, q)
      if (Math.hypot(down[0] - q[0], down[1] - q[1]) > 5) moved = true
      if (pointers.size === 2) {
        const d = gap(),
          [a, b] = Array.from(pointers.values())
        if (pinch > 0 && d > 0) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        pinch = d
      } else if (moved) {
        cam.x -= (q[0] - prev[0]) / cam.z
        cam.y -= (q[1] - prev[1]) / cam.z
        bound()
      }
    }
    function end(e: PointerEvent) {
      if (!pointers.has(e.pointerId)) return
      pointers.delete(e.pointerId)
      if (e.type === 'pointerup' && !moved && !pointers.size) latest.current.props.onPick(hit(pos(e)))
    }
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const [a, b] = pos(e)
      zoom(Math.exp(-e.deltaY * 0.0014), a, b)
    }
    function leave() {
      hover = undefined
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()
    const stopLoading = ready(
      ['valley', 'fields', 'cities', 'soldiers', 'woodline', ...regions],
      () => (dirty = true),
    )
    document.fonts.ready.then(() => (dirty = true))
    canvas.addEventListener('pointerdown', start)
    canvas.addEventListener('pointermove', drag)
    canvas.addEventListener('pointerup', end)
    canvas.addEventListener('pointercancel', end)
    canvas.addEventListener('pointerleave', leave)
    canvas.addEventListener('wheel', wheel, { passive: false })
    raf = requestAnimationFrame(paint)
    return () => {
      stopLoading()
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', start)
      canvas.removeEventListener('pointermove', drag)
      canvas.removeEventListener('pointerup', end)
      canvas.removeEventListener('pointercancel', end)
      canvas.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('wheel', wheel)
    }
  }, [l.id, l.home, w.season])
  return <canvas className="board" aria-label="九州沙盘，拖拽移动、滚轮或双指缩放，点选地块" ref={dom} />
})
