import { mix } from './roster'
import { clamp, type Tile, type LandKind, type Stock, type World, type Weather } from './types'

export const W = 54,
  H = 60,
  DX = 92,
  DY = 58,
  BW = 18,
  BH = 20
export const tileID = (x: number, y: number) => y * W + x
export const xOf = (id: number) => id % W
export const yOf = (id: number) => Math.floor(id / W)
export const center = (id: number) => [(xOf(id) + 0.5 + (yOf(id) % 2) * 0.5) * DX, (yOf(id) + 0.5) * DY]
export const zones = ['凉州', '并州', '冀州', '关中', '司隶', '兖州', '益州', '荆州', '扬州']
const places = [
  '武威 天水 金城 陇西 萧关',
  '晋阳 上党 雁门 云中 壶关',
  '邺城 南皮 代郡 赵郡 界桥',
  '长安 陈仓 汉中 扶风 潼关',
  '洛阳 弘农 河内 颍川 虎牢关',
  '陈留 濮阳 北海 许昌 官渡',
  '成都 江州 梓潼 永安 剑阁',
  '襄阳 江陵 长沙 零陵 夷陵',
  '建业 柴桑 吴郡 庐江 合肥',
]
export const seat = (zone: number) => tileID((zone % 3) * BW + 8, Math.floor(zone / 3) * BH + 10)
export const throne = seat(4)
export const startZone = [7, 0, 2, 6, 8, 1, 3, 5]
export const starts = startZone.map((z) => seat(z) + 1)
const river = [
  0.233, 0.293, 0.32, 0.304, 0.251, 0.246, 0.288, 0.233, 0.205, 0.21, 0.186, 0.144, 0.151, 0.175, 0.245,
  0.275, 0.272, 0.241, 0.203, 0.195, 0.226, 0.236, 0.2, 0.163,
]
export function local(id: number) {
  const x = xOf(id),
    y = yOf(id),
    sx = Math.floor(x / BW)
  const u = ((x % BW) + 0.5 + (y % 2) * 0.5) / BW,
    v = ((y % BH) + 0.5) / BH
  return [sx % 2 ? 1 - u : u, v]
}
export const tiles: Tile[] = Array.from({ length: W * H }, (_, id) => {
  const x = xOf(id),
    y = yOf(id),
    zone = Math.floor(y / BH) * 3 + Math.floor(x / BW)
  const [u, v] = local(id)
  const q = u * (river.length - 1),
    a = Math.floor(q),
    water = river[a] * (1 - (q - a)) + (river[a + 1] ?? river[a]) * (q - a)
  const rnd = mix(id + 7142)
  let k: LandKind = (['沃野', '林地', '丘陵', '矿脉'] as LandKind[])[rnd % 4]
  const nearFord = Math.min(...[0.03, 0.29, 0.613, 0.91].map((b) => Math.abs(u - b))) < 0.042
  if (Math.abs(v - water) < 0.032) k = nearFord ? '渡口' : '河流'
  // 三条山道衔接边境，避免在坐标边缘形成无法开拓的孤岛。
  else if ((x === 0 || x === 35) && y % BH < 4) k = '丘陵'
  else if (
    Math.hypot(u - 0.125, v - 0.115) < 0.105 ||
    Math.hypot(u - 0.87, v - 0.72) < 0.088 ||
    Math.hypot(u - 0.67, v - 0.9) < 0.077
  )
    k = '山脊'
  else if (rnd % 37 === 2) k = '营寨'
  else if (rnd % 71 === 3) k = '古迹'
  const produce =
    ({ 沃野: 'grain', 林地: 'wood', 丘陵: 'stone', 矿脉: 'iron' } as Partial<Record<LandKind, Stock>>)[k] ??
    'coin'
  const blocked = k === '山脊' || k === '河流'
  const lv = blocked
    ? 0
    : k === '渡口'
      ? 2
      : clamp(1 + ((rnd >>> 12) % 6) + (zone === 4 ? 2 : 0) - (rnd % 3 === 0 ? 1 : 0), 1, 8)
  return { id, x, y, zone, kind: k, name: k, lv, produce, blocked, town: false, wall: 0 }
})
export const towns: Tile[] = []
for (let z = 0; z < 9; z++) {
  const ox = (z % 3) * BW,
    oy = Math.floor(z / 3) * BH
  const list = places[z].split(' ')
  const spots = [
    [8, 10],
    [3, 8],
    [14, 10],
    [6, 16],
    [16, 15],
  ]
  if (z !== 4) spots[0] = [12, 5]
  for (let j = 0; j < spots.length; j++) {
    const [x, y] = spots[j],
      t = tiles[tileID(ox + x, oy + y)]
    const kind: LandKind = j === 0 ? (z === 4 ? '帝都' : '州府') : j === 4 ? '要关' : '郡城'
    Object.assign(t, {
      town: true,
      blocked: false,
      lv: j === 0 ? (z === 4 ? 10 : 8) : j === 4 ? 7 : j === 1 ? 4 : j === 2 ? 5 : 6,
      name: list[j],
      kind,
      produce: 'coin',
      wall: j === 0 ? (z === 4 ? 500 : 240) : j === 4 ? 190 : 60 + j * 30,
    })
    towns.push(t)
  }
}
export const adjacent = (id: number) => {
  const x = xOf(id),
    y = yOf(id),
    o = y % 2
  return [
    [x + 1, y],
    [x + o, y + 1],
    [x - 1 + o, y + 1],
    [x - 1, y],
    [x - 1 + o, y - 1],
    [x + o, y - 1],
  ]
    .filter(([a, b]) => a >= 0 && a < W && b >= 0 && b < H)
    .map(([a, b]) => tileID(a, b))
}
export const neighbors = tiles.map((t) => adjacent(t.id).filter((x) => !tiles[x].blocked))
export const dist = (a: number, b: number) => {
  const q = xOf(a) - Math.floor(yOf(a) / 2) - (xOf(b) - Math.floor(yOf(b) / 2)),
    r = yOf(a) - yOf(b)
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
}
export const spawnOptions = Array.from({ length: 16 }, (_, i) => {
  const z = startZone[i % 8]
  return i < 8
    ? seat(z) + 1
    : tiles
        .filter(
          (t) =>
            t.zone === z &&
            !t.blocked &&
            !t.town &&
            neighbors[t.id].length === 6 &&
            dist(seat(z) + 1, t.id) >= 6 &&
            towns.every((c) => dist(c.id, t.id) >= 3),
        )
        .sort((a, b) => dist(a.id, seat(z) + 4 * W - 5) - dist(b.id, seat(z) + 4 * W - 5))[0].id
})
for (const start of spawnOptions) {
  const ring = (ids: number[]) => [...new Set(ids.flatMap((i) => neighbors[i]))]
  for (const id of ring(neighbors[start])) {
    const tile = tiles[id]
    if (!tile.town && !tile.blocked) tile.lv = dist(start, id) <= 1 ? 1 + (id % 2) : Math.min(tile.lv, 3)
  }
  const plain = ['沃野', '林地', '丘陵', '矿脉'] as const
  neighbors[start].forEach((id, i) => {
    const t = tiles[id],
      kind = plain[i % 4]
    if (!t.town && !t.blocked)
      Object.assign(t, {
        kind,
        name: kind,
        produce: { 沃野: 'grain', 林地: 'wood', 丘陵: 'stone', 矿脉: 'iron' }[kind],
        lv: (i % 2) + 1,
      })
  })
}
export function ally(w: World, a: string, b?: string) {
  return b === a || !!(b && w.lords[a]?.guild && w.lords[b]?.guild === w.lords[a].guild)
}
export function truce(w: World, a: string, b?: string) {
  return !!(b && w.leagues[w.lords[a].guild]?.friends.includes(w.lords[b]?.guild))
}
export function connection(w: World, by: string, id: number) {
  return neighbors[id].some((n) => ally(w, by, w.land[n]?.by))
}
export function homeOwner(w: World, id: number) {
  return Object.values(w.lords).find((l) => l.home === id)
}
/** Dijkstra with integer travel costs, returning all waypoints including endpoints. */
export function route(w: World, by: string, start: number, end: number) {
  if (start === end) return { path: [start], cost: 0 }
  if (tiles[end]?.blocked || !tiles[start] || !tiles[end]) return null
  const d = new Int32Array(tiles.length).fill(100000),
    prev = new Int32Array(tiles.length).fill(-1)
  const buckets: number[][] = [[start]]
  d[start] = 0
  for (let i = 0; i < buckets.length; i++) {
    for (const n of buckets[i] ?? []) {
      if (d[n] !== i) continue
      if (n === end) {
        const path = [n]
        let a = n
        while (a !== start) {
          a = prev[a]
          path.push(a)
        }
        return { path: path.reverse(), cost: d[end] }
      }
      for (const t of neighbors[n]) {
        const k = tiles[t],
          owner = w.land[t]?.by
        if (t !== end && k.town && !ally(w, by, owner)) continue
        const cost = i + (owner && ally(w, by, owner) ? 2 : owner ? 9 : k.kind === '渡口' ? 5 : 4)
        if (d[t] > cost) {
          d[t] = cost
          prev[t] = n
          ;(buckets[cost] ??= []).push(t)
        }
      }
    }
  }
  return null
}
export const seasonNames = ['风起河洛', '烽火连城', '九州归心']
export const weatherSpan = 240000
export const climates: Weather[] = ['晴', '风', '晴', '雾', '晴', '雨']
export function weather(w: World, time = w.now): Weather {
  return climates[Math.floor((time - w.start) / weatherSpan) % climates.length]
}
// Integral of rain duration over the season clock. No four-minute loops for a long absence.
export function wetDuration(w: World, ms: number) {
  const cycle = weatherSpan * climates.length
  const wet = (t: number) =>
    Math.floor(t / cycle) * weatherSpan + Math.max(0, (t % cycle) - (cycle - weatherSpan))
  const offset = w.now - w.start
  return wet(offset + ms) - wet(offset)
}
export const mapLabel = (t: Tile) =>
  zones[t.zone] + ' · ' + t.name + ' (' + (t.x + 1) + ', ' + (t.y + 1) + ')'
