import { useRef, useLayoutEffect } from 'react'
import { seeded, clamp, type Battle, type Hit, type Turn } from '../engine/types'
import { heroes, arts } from '../engine/roster'
import { isSkill } from '../engine/replay'
type C = CanvasRenderingContext2D
type Pt = { x: number; y: number }
const tau = 2 * Math.PI
const limit = (n: number) => clamp(n, 0, 1)
const flame = '#ff7934',
  ice = '#8dcfff',
  life = '#79ffc1',
  gold = '#ffd779',
  violet = '#d8afff'
function stroke(c: C, p: Pt, q: Pt, color: string, width: number) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(p.x, p.y)
  c.lineTo(q.x, q.y)
  c.stroke()
}
function glow(c: C, p: Pt, r: number, tint: string) {
  if (r < 0.2) return
  const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
  g.addColorStop(0, tint)
  g.addColorStop(0.25, tint + 'ac')
  g.addColorStop(0.72, tint + '32')
  g.addColorStop(1, tint + '00')
  c.fillStyle = g
  c.fillRect(p.x - r, p.y - r, 2 * r, 2 * r)
}
function arc(c: C, p: Pt, r: number, tint: string, width: number, flat = 1) {
  c.beginPath()
  c.ellipse(p.x, p.y, r, r * flat, 0, 0, tau)
  c.strokeStyle = tint
  c.lineWidth = width
  c.stroke()
}
function sparks(
  c: C,
  o: Pt,
  t: number,
  seed: number,
  scale: number,
  color: string,
  gravity: number,
  count: number,
) {
  const rng = seeded(seed)
  for (let i = 0; i < count; i++) {
    const angle = tau * rng(),
      v = scale * (40 + 130 * rng()),
      born = rng() * 0.18
    const age = (t - born) / (0.5 + rng() * 0.4)
    if (age <= 0 || age > 1) continue
    const vx = Math.cos(angle) * v,
      vy = Math.sin(angle) * v * 0.72 - scale * 38
    const pos = (u: number) => ({ x: o.x + u * vx, y: o.y + u * vy + gravity * scale * u * u })
    c.save()
    c.globalAlpha *= 1 - age * age
    stroke(c, pos(age), pos(Math.max(0, age - 0.085)), color, Math.max(0.75, (1.1 + 1.8 * rng()) * scale))
    c.restore()
  }
}
function trail(
  c: C,
  from: Pt,
  to: Pt,
  t: number,
  scale: number,
  tint: string,
  height: number,
  arrow = false,
) {
  const dx = to.x - from.x,
    dy = to.y - from.y
  const dot = (u: number) => ({ x: from.x + dx * u, y: from.y + dy * u - 4 * height * u * (1 - u) })
  if (t <= 0 || t > 1.36) return
  const head = dot(limit(t))
  c.save()
  for (let i = 0; i < 12; i++) {
    const end = t - i * 0.03
    if (end < 0 || end > 1) continue
    c.globalAlpha = (1 - i / 12) * 0.85
    stroke(c, dot(Math.max(0, end - 0.034)), dot(end), tint, scale * (5 - 0.31 * i))
  }
  if (t < 1) {
    c.globalAlpha = 0.76
    glow(c, head, (arrow ? 13 : 23) * scale, tint)
    c.translate(head.x, head.y)
    c.rotate(Math.atan2(dy - 4 * height * (1 - 2 * t), dx))
    c.scale(scale, scale)
    c.globalAlpha = 1
    if (arrow) {
      stroke(c, { x: -32, y: 0 }, { x: 0, y: 0 }, '#fff4cf', 2.4)
      c.fillStyle = '#fff7da'
      c.beginPath()
      c.moveTo(6, 0)
      c.lineTo(-8, -4.8)
      c.lineTo(-5, 0)
      c.lineTo(-8, 4.8)
      c.closePath()
      c.fill()
      stroke(c, { x: -25, y: 0 }, { x: -32, y: -4 }, gold, 2)
      stroke(c, { x: -25, y: 0 }, { x: -32, y: 4 }, gold, 2)
    } else glow(c, { x: 0, y: 0 }, 7, '#ffffff')
  }
  c.restore()
}
function bolt(c: C, end: Pt, s: number, t: number, seed: number) {
  const rand = seeded(seed + Math.floor(t * 8))
  const h = Math.min(end.y + 40, 220 * s)
  let a = { x: end.x + 40 * s, y: end.y - h }
  for (let i = 1; i <= 12; i++) {
    const b = {
      x: end.x + (1 - i / 12) * 40 * s + (i === 12 ? 0 : (rand() - 0.5) * 48 * s),
      y: end.y - h * (1 - i / 12),
    }
    stroke(c, a, b, '#6c76ef65', 10 * s)
    stroke(c, a, b, '#d6edff', 2.4 * s)
    if (i === 7 || i === 5)
      stroke(c, b, { x: b.x + (rand() > 0.5 ? 19 : -24) * s, y: b.y + 17 * s }, ice, 1.4 * s)
    a = b
  }
}
function slash(c: C, p: Pt, t: number, scale: number, dir: number, tint: string) {
  c.save()
  c.translate(p.x, p.y)
  c.scale(scale * dir, scale)
  c.rotate(-0.7 + t * 0.8)
  c.lineWidth = 2
  c.fillStyle = tint + 'b0'
  c.strokeStyle = '#fff9dc'
  const reach = 42 + 77 * Math.sin(t * 2)
  c.beginPath()
  c.moveTo(-reach, -24)
  c.quadraticCurveTo(20, 25, reach, -49)
  c.quadraticCurveTo(12, 43, -reach, -24)
  c.fill()
  c.stroke()
  c.restore()
}
function action(c: C, f: Battle, turn: Turn, hit: Hit, i: number, t: number, points: Pt[], s: number) {
  const a = points[turn.actor],
    b = points[hit.to]
  if (!a || !b) return
  const unit = (turn.actor < 3 ? f.left : f.right).units[turn.actor % 3],
    hero = heroes[unit.id]
  const special = isSkill(turn, unit)
  const kind = special ? arts[hero.art].kind : 'basic'
  const aid =
    hit.amt < 0 || hit.note === '恢复' || hit.note === '已满' || hit.note === '振奋' || hit.note === '督战'
  const shield = hit.shield !== undefined,
    fire = kind === 'fire' || kind === 'brand' || turn.title === '灼烧' || turn.title === '令·火矢'
  const magic = ['stun', 'storm', 'weaken', 'divine', 'feint', 'snare', 'borrow'].includes(kind)
  const arrows =
    turn.title === '令·火矢' ||
    turn.title === '令·集火' ||
    kind === 'volley' ||
    kind === 'ballista' ||
    kind === 'falcon' ||
    kind === 'brand' ||
    (!special && hero.arm === '弓' && turn.title === '普攻')
  const water = kind === 'flood'
  const color = water
    ? '#6ae8fc'
    : shield || !!hit.absorbed
      ? ice
      : aid
        ? life
        : fire
          ? flame
          : magic
            ? violet
            : gold
  const phase = (t - i * 0.038) / 0.84
  if (phase <= 0 || phase > 1.1) return
  const dir = turn.actor < 3 ? 1 : -1
  const seed = hero.id * 1199 + hit.to * 31 + turn.round * 811 + i
  const raised = aid || shield || hit.to === turn.actor
  const travel = raised ? 0.06 : 0.4
  const impact = limit((phase - travel) / (1 - travel))
  if (!raised) {
    const angle = arrows ? Math.min(120 * s, Math.abs(a.x - b.x) * 0.28) : fire || magic ? 60 * s : 12 * s
    trail(c, a, b, phase / travel, s, color, angle, arrows)
  }
  if (!impact) return
  c.save()
  c.globalAlpha = 1 - Math.pow(impact, 1.8)
  if (raised && turn.title === '受制') {
    for (let n = 0; n < 4; n++) {
      const theta = t * tau + (n * Math.PI) / 2
      glow(c, { x: b.x + Math.cos(theta) * 43 * s, y: b.y + Math.sin(theta) * 16 * s - 18 * s }, 8 * s, gold)
    }
  } else if (aid || shield) {
    const r = s * (32 + impact * 38)
    glow(c, b, r * 1.45, color)
    arc(c, b, r, color, 3 * s, 0.4)
    if (shield) {
      arc(c, b, r, ice, 2 * s)
      c.beginPath()
      c.arc(b.x, b.y, r, Math.PI, 2 * Math.PI)
      c.fillStyle = '#65aeff28'
      c.fill()
    } else {
      for (let n = 0; n < 4; n++) {
        const x = b.x + (n - 1.5) * 23 * s,
          y = b.y - 75 * s * ((impact + n * 0.25) % 1)
        stroke(c, { x: x - 6 * s, y }, { x: x + 6 * s, y }, '#dbffe4', 3 * s)
        stroke(c, { x, y: y - 6 * s }, { x, y: y + 6 * s }, '#dbffe4', 3 * s)
      }
    }
    sparks(c, b, impact, seed, 0.56 * s, color, -38, 14)
  } else {
    if (fire) {
      const rand = seeded(seed)
      for (let j = 0; j < 11; j++) {
        const x = b.x + (rand() - 0.5) * 100 * s,
          h = 45 + 70 * rand(),
          u = (impact * 1.3 + rand()) % 1
        glow(c, { x: x + u * 16 * s, y: b.y - h * s * u }, s * (41 - 29 * u), j % 3 ? flame : gold)
      }
    } else if (water) {
      for (let j = 0; j < 3; j++) {
        const v = impact * 1.4 - j * 0.16
        if (v <= 0 || v > 1) continue
        arc(
          c,
          { x: b.x, y: b.y + s * (30 - v * 33) },
          s * (24 + 65 * v),
          j % 2 ? ice : color,
          s * (6 - v * 5),
          0.38,
        )
      }
      sparks(c, b, impact, seed, 1.2 * s, ice, -72, 23)
    } else if (magic) {
      if (impact < 0.65) bolt(c, b, s, impact, seed)
      arc(c, b, s * (20 + impact * 62), ice, s * 3, 0.5)
    } else if (!arrows) {
      slash(c, b, impact, s, dir, color)
    }
    if (hit.absorbed) arc(c, b, s * (50 + impact * 27), ice, 4 * s)
    const power = hit.crit ? 1.4 : special ? 1.08 : 0.85
    glow(c, b, s * power * (55 - impact * 36), color)
    sparks(c, b, impact, seed, power * 0.81 * s, color, 90, hit.crit ? 33 : 19)
    if (hit.crit || hit.note === '溃退') arc(c, b, s * (20 + impact * 88), '#fff6bc', 2.5 * s, 0.55)
  }
  c.restore()
}
function atmosphere(c: C, f: Battle, w: number, h: number, clock: number, s: number) {
  const rng = seeded(1293)
  if (f.weather === '雾') {
    for (let j = 0; j < 5; j++) glow(c, { x: (rng() * w + clock * 10) % w, y: h * rng() }, 260 * s, '#bddfe2')
    return
  }
  const rain = f.weather === '雨',
    wind = f.weather === '风'
  const snowy = ['丘陵', '矿脉', '古迹'].includes(f.terrain)
  const falling = rain || snowy
  for (let i = 0; i < (rain ? 90 : 42); i++) {
    const pace = 0.64 + rng() * 0.7
    const x = ((w * rng() + clock * pace * s * (wind ? 95 : rain ? 125 : 21)) % (w + 30)) - 15
    const y = ((h * rng() + clock * pace * s * (rain ? 470 : snowy ? 35 : 16)) % (h + 20)) - 10
    const v = falling ? y : h - y
    stroke(
      c,
      { x, y: v },
      { x: x + (wind ? 6 : rain ? 3 : 1) * s, y: v + (rain ? 12 : snowy ? 2 : -2) * s },
      rain ? '#dceffd74' : snowy ? '#ffffffba' : '#ffcb74da',
      rain ? 1 : 1.8 * s,
    )
  }
}
export function BattleFX({
  f,
  cursor,
  speed,
  play,
  duration,
}: {
  f: Battle
  cursor: number
  speed: number
  play: boolean
  duration: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const timer = useRef({ elapsed: 0, t: 0, cursor: -1 })
  useLayoutEffect(() => {
    const el = ref.current!,
      root = el.parentElement!,
      c = el.getContext('2d')!
    let w = 0,
      h = 0,
      s = 1,
      points: Pt[] = []
    const state = timer.current
    if (state.cursor !== cursor) {
      state.elapsed = 0
      state.cursor = cursor
    }
    let frame = 0,
      prior = performance.now()
    const draw = (stamp: number) => {
      if (play && !document.hidden) {
        const dt = Math.max(0, Math.min(80, stamp - prior))
        state.elapsed += dt * speed
        state.t += dt * 0.001
      }
      prior = stamp
      c.clearRect(0, 0, w, h)
      c.lineCap = 'round'
      c.save()
      c.globalAlpha = f.weather === '雾' ? 0.095 : 0.76
      atmosphere(c, f, w, h, state.t, s)
      c.restore()
      const turn = f.rounds[cursor - 1]
      if (turn) {
        c.globalCompositeOperation = 'lighter'
        turn.hits.forEach((hit, i) =>
          action(c, f, turn, hit, i, play ? state.elapsed / duration : 0.56, points, s),
        )
        c.globalCompositeOperation = 'source-over'
      }
      if (play) frame = requestAnimationFrame(draw)
    }
    const resize = () => {
      w = root.clientWidth
      h = root.clientHeight
      if (!w || !h) return
      s = clamp(Math.min(w / 870, h / 365), 0.53, 1.4)
      const ratio = Math.min(2, window.devicePixelRatio)
      el.width = Math.round(w * ratio)
      el.height = Math.round(h * ratio)
      c.setTransform(ratio, 0, 0, ratio, 0, 0)
      points = []
      root.querySelectorAll<HTMLElement>('[data-formation]').forEach((node) => {
        const troop = node.querySelector<HTMLElement>('.unitPiece')!
        points[Number(node.dataset.formation)] = {
          x: node.offsetLeft + troop.offsetLeft + troop.offsetWidth * 0.5,
          y: node.offsetTop - node.offsetHeight * 0.14 + troop.offsetTop + troop.offsetHeight * 0.55,
        }
      })
      cancelAnimationFrame(frame)
      draw(performance.now())
    }
    const observer = new ResizeObserver(resize)
    observer.observe(root)
    resize()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [f, cursor, speed, play, duration])
  return <canvas className="battleFX" aria-hidden ref={ref} />
}
