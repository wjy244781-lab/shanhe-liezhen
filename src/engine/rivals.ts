import { byName, mix } from './roster'
import { ally, truce, dist, towns, tiles, throne, neighbors, homeOwner, weather, spawnOptions } from './map'
import { fight, forceValue, troopCount } from './battle'
import { frontier } from './expansion'
import { recalc, depart, travel, marchIssue, withdraw, forceOf, garrison, assault } from './war'
import {
  addOfficer,
  bldIssue,
  quests,
  dailies,
  progress,
  holdings,
  landLimit,
  maxTroops,
  missing,
  reserveLimit,
  techCost,
  troopCost,
  tuition,
  trainCost,
  manualCost,
  teamLimit,
} from './economy'
import { build, educate, upkeep, organize, reward, reinforce, manualGate, forgeCost } from './management'
import { shopping } from './recruit'
import {
  seeded,
  type World,
  type Cost,
  type Difficulty,
  type Plan,
  type Building,
  type Player,
  type Tile,
  type RNG,
} from './types'
import { notice } from './guild'

type Rival = {
  label: string
  army: number[]
  guard: number[]
  bio: string
  favored: Plan
  priority: '要关' | '渡口' | '州府' | '郡城' | '营寨'
}
export const rivals: Rival[] = [
  {
    label: '朔风骑',
    army: [12, 50, 33],
    guard: [byName.庞德, byName.马岱, byName.韩遂],
    bio: '朔风越塞，快马先行。偏爱夺关与奇袭。',
    favored: '奇袭',
    priority: '要关',
  },
  {
    label: '渡江军',
    army: [17, 41, 5],
    guard: [byName.周泰, byName.黄盖, byName.陆逊],
    bio: '水路连营，强弓护渡。偏爱控制渡口。',
    favored: '雁行',
    priority: '渡口',
  },
  {
    label: '鹰扬军',
    army: [4, 24, 16],
    guard: [byName.曹仁, byName.荀彧, byName.徐晃],
    bio: '先定一州，再争九鼎。重视州府和城防。',
    favored: '方圆',
    priority: '州府',
  },
  {
    label: '锦官营',
    army: [8, 1, 11],
    guard: [byName.赵云, byName.黄忠, byName.诸葛亮],
    bio: '步步为营，粮道为先。先取近郡，再谋远征。',
    favored: '锋矢',
    priority: '郡城',
  },
  {
    label: '并州狼骑',
    army: [6, 144, 145],
    guard: [byName.张辽, byName.臧霸, byName.吕玲绮],
    bio: '突骑劫营，兵贵先发。偏爱袭营与直取。',
    favored: '奇袭',
    priority: '营寨',
  },
]
export const challengeDetails: Record<Difficulty, { tip: string; interval: number; throneTurn: number }> = {
  安民: { tip: '诸侯缓进，不主动进攻你的领土或洛阳。', interval: 105, throneTurn: Infinity },
  逐鹿: { tip: '诸侯经营州郡，中后期会合兵争夺洛阳。', interval: 68, throneTurn: 226 },
  鏖兵: { tip: '诸侯行动更快，较早围攻洛阳并争夺要地。', interval: 48, throneTurn: 80 },
}
export const rivalInterval = (w: World) =>
  (w.mode === 'online' ? 95 : challengeDetails[w.difficulty ?? '逐鹿'].interval) * 1000
export const rivalry = (w: World) => challengeDetails[w.difficulty ?? '逐鹿']
export function rivalStage(w: World) {
  if (w.difficulty === '安民') return '安境守土'
  if (w.land[throne]) return '群雄争鼎'
  const n = rivalry(w).throneTurn - (w.aiTurn ?? 0)
  return n <= 0 ? '群雄争鼎' : n <= 18 ? '整军待发' : '经略州郡'
}

const plan: Building[] = [
  'hall',
  'barracks',
  'farm',
  'forge',
  'lumber',
  'quarry',
  'college',
  'store',
  'inn',
  'market',
  'wall',
  'camp',
]
function buildUp(w: World, p: Player, round: number) {
  // Both armies use the same building queues, troops and treasuries as human players.
  if (p.checkin !== p.day) reward(w, p, { type: 'login' })
  if (!p.lastTax || w.now >= p.lastTax + 300000) upkeep(w, p, { type: 'tax' })
  for (const [day, list] of [quests, dailies].entries()) {
    const taken = day ? p.dailyTaken : p.claimed
    for (const [index, q] of list.entries())
      if (!taken.includes(index) && progress(w, p, q.key, !!day) >= q.goal)
        reward(w, p, { type: 'quest', index, daily: !!day })
  }
  const weight: Record<Building, number> = {
    hall: 1,
    barracks: 1.1,
    farm: 0.83,
    forge: 0.81,
    lumber: 0.76,
    quarry: 0.84,
    college: 0.7,
    store: 0.62,
    inn: 0.58,
    market: 0.71,
    wall: 0.43,
    camp: 0.45,
  }
  const max: Record<Building, number> = {
    hall: 10,
    barracks: 10,
    farm: 9,
    forge: 9,
    lumber: 8,
    quarry: 9,
    college: 8,
    store: 7,
    inn: 9,
    market: 7,
    wall: 6,
    camp: 2,
  }
  const priorities = plan
    .filter((k) => p.built[k] < max[k])
    .sort((a, b) => p.built[a] / weight[a] - p.built[b] / weight[b])
  for (const k of priorities) {
    if (p.works.length >= 2 || p.stock.coin < 400) break
    if (!bldIssue(p, k)) build(w, p, { type: 'build', kind: k })
  }
  const rng = seeded(mix(w.seed + round))
  if (p.stock.book < 24 && p.stock.jade >= 320) shopping(p, { type: 'buy', index: 1 }, w.now, rng)
  if (p.stock.jade < 320 && p.stock.badge >= 75) shopping(p, { type: 'buy', index: 4 }, w.now, rng)
  if (p.stock.coin < 1800 && p.stock.jade >= 620) shopping(p, { type: 'buy', index: 2 }, w.now, rng)
  if (p.stock.iron < 600 && p.stock.grain > 9000)
    upkeep(w, p, { type: 'trade', from: 'grain', to: 'iron', n: 3000 })
  if (p.stock.grain < 600 && p.stock.wood > 9000)
    upkeep(w, p, { type: 'trade', from: 'wood', to: 'grain', n: 3000 })
  const choice = [1, 2, 4, 0, 3]
    .filter((i) => p.tech[i] < Math.min(5, p.built.college))
    .sort((a, b) => p.tech[a] - p.tech[b])[0]
  if (
    choice !== undefined &&
    p.stock.iron >= 1200 &&
    p.stock.coin >= 1300 &&
    p.stock.book > 16 &&
    !missing(p, techCost(p.tech[choice])).length
  )
    upkeep(w, p, { type: 'tech', index: choice })
}

function practice(w: World, p: Player, slot: number, round: number) {
  const team = p.teams[slot]
  const main = slot === 0
  const target = Math.min(main ? 40 : 25, Math.floor(round / (main ? 2 : 5)) + 2)
  const ids = team.ids.slice().sort((a, b) => p.roster[a].lv - p.roster[b].lv)
  for (const id of ids) {
    const h = p.roster[id]
    const ok = (cost: Cost) => p.stock.coin > (cost.coin ?? 0) + 800 && !missing(p, cost).length
    const manual = main ? 4 : 3
    if (h.manual !== manual && p.built.hall >= manualGate(manual) && ok({ book: manualCost(p, manual) }))
      educate(p, { type: 'learn', id, manual })
    if (h.ability < Math.min(main ? 8 : 4, 2 + Math.floor(round / 15)) && ok(tuition(h)))
      educate(p, { type: 'skill', id })
    if (h.lv < target && ok(trainCost(h))) educate(p, { type: 'train', id })
  }
  // Reserve enough grain for departure before paying for replacements.
  const gap = maxTroops(p, slot) - team.troops
  if (gap <= 0) return
  const n = Math.floor(
    Math.min(
      gap - Math.floor(p.reserve),
      reserveLimit(p) - Math.floor(p.reserve),
      (p.stock.grain - 420) / 0.67,
      (p.stock.iron - 180) / 0.26,
      (p.stock.coin - 120) / 0.07,
    ),
  )
  if (n > 0 && !missing(p, troopCost(n)).length) upkeep(w, p, { type: 'enlistSoldiers', n })
  if (Math.floor(p.reserve) > 0) reinforce(p, slot)
}

function guardCities(w: World, p: Player, def: Rival, own: Tile[], round: number) {
  if (teamLimit(p) < 2 || round < 10) return
  const s = p.teams[1]
  if (s.order) return
  if (!s.ids.length) {
    if (def.guard.some((id) => p.teams.some((t) => t.ids.includes(id)))) return
    for (const id of def.guard) if (!p.roster[id]) addOfficer(p, id)
    organize(w, p, { type: 'lineup', ids: def.guard, slot: 1, plan: '方圆' })
  }
  const defend = own
    .filter((t) => t.town)
    .sort((a, b) => {
      const danger = (t: Tile) =>
        t.lv * 10 +
        (w.damage[t.id]?.recover > w.now ? 16 : 0) +
        (t.id === throne ? 80 : 0) +
        neighbors[t.id].filter((x) => w.land[x] && !ally(w, p.id, w.land[x].by)).length
      return danger(b) - danger(a)
    })[0]
  if (s.guard !== undefined && s.troops < maxTroops(p, 1) * 0.52) {
    withdraw(w, p, s)
    return
  }
  if (s.guard === undefined) {
    if (p.teams[0].troops >= maxTroops(p, 0) * 0.74) practice(w, p, 1, round)
  }
  if (!defend || s.guard === defend.id || s.troops < maxTroops(p, 1) * 0.55) return
  if (!marchIssue(w, p, 1, defend.id, '驻防', travel(w, p, 1, defend.id, '驻防')))
    depart(w, p, 1, defend.id, '驻防', '方圆')
}

// Intelligence here is restricted to the map. Estimate the fixed garrison,
// never read an opponent's private lineup, current reserve or combat seed.
function pickFormation(
  w: World,
  p: Player,
  def: Rival,
  t: Tile,
  range: { morale: number; duration: number },
  rng: RNG,
) {
  const right = garrison(w, t)
  const left = forceOf(w, p, 0, range.morale)
  const ratio = forceValue(right) / Math.max(1, forceValue(left))
  if (ratio > 1.85) return
  if (ratio < 0.5) return t.town ? '冲车' : def.favored
  const options: Plan[] = t.town
    ? ['冲车', '奇袭', def.favored, '锋矢', '方圆', '雁行']
    : ['奇袭', def.favored, '锋矢', '方圆', '雁行']
  const sample = Math.floor(rng() * 0xffffffff),
    count = t.town ? 5 : 2
  const wall = w.damage[t.id]?.recover > w.now ? w.damage[t.id].hp : t.wall
  const sky = weather(w, w.now + range.duration)
  let selected: Plan | undefined,
    best = 0
  for (const concrete of new Set(options)) {
    const army = { ...left, plan: concrete }
    let value = 0
    for (let i = 0; i < count; i++) {
      const result = fight(army, right, sky, t.kind, seeded(mix(sample + i)))
      if (result.win) value += 1 + (result.leftHp / troopCount(army)) * 0.56
    }
    if (t.town) value *= 1 + Math.min(wall, assault(p, p.teams[0], concrete)) / 200
    if (concrete === def.favored) value *= 1.025
    if (value > best) {
      selected = concrete
      best = value
    }
  }
  return selected
}
function outward(
  w: World,
  p: Player,
  def: Rival,
  own: Tile[],
  round: number,
  rng: RNG,
  reserved: Set<number>,
) {
  const l = w.lords[p.id],
    guild = w.leagues[l.guild]
  const order = guild?.target,
    launch = guild?.targetAt ?? 0
  const active =
    order !== undefined && launch <= w.now && w.now - launch < 300000 && !ally(w, p.id, w.land[order]?.by)
  const doors = round >= rivalry(w).throneTurn || !!w.land[throne] || (active && order === throne)
  const allied = Object.values(w.lords).filter((o) => !o.bot && ally(w, p.id, o.id))
  const rivalsOfMan = Object.values(w.lords).filter((o) => !o.bot && !ally(w, p.id, o.id))
  const quiet = w.difficulty === '安民',
    hard = w.difficulty === '鏖兵'
  // Small opening armies consolidate after taking a county. Allow a siege
  // objective or timed alliance signal to override the local land budget.
  const pace = mix(w.seed + def.army[0] * 9127) % 15
  const countyLimit = quiet
    ? Math.min(2, 1 + Math.floor(round / 55))
    : hard
      ? Math.min(6, 1 + Math.floor((round + pace / 2) / 22))
      : Math.min(5, 1 + Math.floor((round + pace) / 47))
  const landBudget = quiet
    ? Math.min(26, 7 + Math.floor(round * 0.35))
    : hard
      ? Math.min(76 + pace, 9 + Math.floor(pace / 2 + round * 0.63))
      : Math.min(61 + pace, 8 + Math.floor(pace / 2 + round * 0.42))
  const war = doors || active
  const friendlyOrders = new Set(
    allied.flatMap((a) =>
      w.players[a.id].teams.flatMap((t) => (t.order?.kind === '征战' ? [t.order.to] : [])),
    ),
  )
  const slot = 0,
    s = p.teams[slot]
  if (s.order || s.guard !== undefined || s.troops < maxTroops(p, slot) * 0.6 || !p.orders) return
  const allowed = (n: number) => {
    const land = w.land[n],
      owner = land?.by
    if (n === throne && (quiet || !doors)) return false
    if (n === order && launch > w.now) return false
    const assaultBy = w.damage[n]?.by
    if (
      friendlyOrders.has(n) ||
      (assaultBy && w.damage[n].recover > w.now && allied.some((o) => o.id === assaultBy))
    )
      return false
    if (!war && tiles[n].town && l.cities >= countyLimit) return false
    if (!war && !tiles[n].town && l.lands >= landBudget) return false
    if (!active && n !== throne && allied.some((o) => dist(o.home, n) <= 7)) return false
    if ((quiet || !war) && rivalsOfMan.some((o) => dist(o.home, n) <= (quiet ? 8 : 5))) return false
    if (reserved.has(n) || homeOwner(w, n)) return false
    if (!owner) return true
    if (ally(w, p.id, owner) || truce(w, p.id, owner) || land.until > w.now || w.lords[owner].peace > w.now)
      return false
    if (
      (quiet || (!hard && round < 65)) &&
      (!w.lords[owner].bot ||
        (w.lords[owner].guild && Object.values(w.lords).some((a) => !a.bot && ally(w, a.id, owner))))
    )
      return false
    return round >= 15
  }
  const towards = (n: number) => Math.min(...own.map((t) => dist(t.id, n)))
  const allies = Object.values(w.lords).filter((o) => ally(w, l.id, o.id))
  const cities = allies.reduce((n, o) => n + o.cities, 0)
  let target: number | undefined
  if (active && allowed(order)) target = order
  else if (doors && cities >= 2 && allowed(throne)) target = throne
  else {
    const options = towns
      .filter((t) => t.id !== throne && allowed(t.id) && (!quiet || t.zone === tiles[l.home].zone))
      .map((t) => ({
        id: t.id,
        score:
          towards(t.id) +
          (t.lv - 4) * 1.5 +
          (w.land[t.id] ? 4 : 0) +
          (tiles[l.home].zone !== t.zone ? 1 : 0) -
          (t.kind === def.priority ? 3 : 0) -
          (w.damage[t.id]?.recover > w.now ? 14 : 0) -
          (p.goal?.tile === t.id ? 2 : 0),
      }))
      .sort((a, b) => a.score - b.score)
    target = options[0]?.id
  }
  if (target === undefined) delete p.goal
  else p.goal = { tile: target, approach: active || def.priority === '营寨' ? '直取' : '稳进' }
  let step: number | undefined
  if (p.goal) {
    step = frontier(w, p, p.goal).next
    if (step === undefined && p.goal.approach === '稳进')
      step = frontier(w, p, { ...p.goal, approach: '直取' }).next
  }
  const edge = new Set(own.flatMap((t) => neighbors[t.id]))
  if (active && step !== undefined) edge.add(step)
  const focus = target ?? l.home
  const ranks = [...edge]
    .filter(allowed)
    .map((id) => {
      const t = tiles[id]
      let score = -dist(id, focus) * 1.8 + rng() * 2 + Math.min(t.lv, 4) * 0.43
      if (w.land[id]) score -= t.town ? 1 : 5
      if (t.kind === def.priority) score += 3.2
      if (t.town) score += 4
      if (t.id === step) score += 17
      if (t.id === target) score += 30
      if (w.damage[t.id]?.recover > w.now) score += 12
      if (p.stock[t.produce] < 2000) score += 3
      return { t, score }
    })
    .sort((a, b) => b.score - a.score)
  if (l.lands >= landLimit(p) && ranks[0] && !ranks[0].t.town && target !== undefined && l.hall >= 7) {
    // Do not scuttle a fortress or occupied tile. Match the same release checks
    // as the player's territory menu, and retain the next expedition's supply line.
    const pinned = new Set(
      Object.values(w.players).flatMap((o) => o.teams.flatMap((m) => [m.guard, m.order?.from, m.order?.to])),
    )
    const to = ranks[0].t.id
    const old = own
      .filter(
        (t) =>
          t.id !== l.home &&
          !t.town &&
          !w.land[t.id].fort &&
          !w.land[t.id].develop &&
          !pinned.has(t.id) &&
          !neighbors[to].includes(t.id) &&
          t.lv < 4,
      )
      .sort((a, b) => a.lv - b.lv || dist(b.id, focus) - dist(a.id, focus))[0]
    if (old) {
      upkeep(w, p, { type: 'release', tile: old.id })
      own.splice(own.indexOf(old), 1)
      recalc(w, p)
    }
  }
  const bases = own.filter((t) => t.id === l.home || t.town || w.land[t.id].fort > 0)
  if (
    step !== undefined &&
    round % 4 === 0 &&
    bases.length < 9 &&
    !missing(p, forgeCost(0)).length &&
    p.stock.coin > 1800
  ) {
    const close = own.filter(
      (t) =>
        neighbors[step].includes(t.id) &&
        !t.town &&
        t.id !== l.home &&
        bases.every((b) => dist(b.id, t.id) >= 7),
    )[0]
    if (close) upkeep(w, p, { type: 'fort', tile: close.id })
  }
  for (const { t } of ranks.slice(0, 5)) {
    if (l.lands >= landLimit(p) && !t.town) continue
    if (t.lv >= 6 && p.built.barracks < 3) continue
    const point = travel(w, p, slot, t.id, '征战')
    if (!point || marchIssue(w, p, slot, t.id, '征战', point)) continue
    const chosen = pickFormation(w, p, def, t, point, rng)
    if (!chosen) continue
    depart(w, p, slot, t.id, '征战', chosen)
    return
  }
  // Train on a field already held if the next wall is too strong to breach.
  if (round % 3 === 0 && s.ids.some((i) => p.roster[i].lv < 40)) {
    const field = own
      .filter((t) => t.id !== l.home && !t.town && t.lv <= Math.min(5, p.built.barracks))
      .sort((a, b) => b.lv - a.lv)[0]
    if (field && !marchIssue(w, p, 0, field.id, '扫荡', travel(w, p, 0, field.id, '扫荡')))
      depart(w, p, 0, field.id, '扫荡', def.favored)
  }
}

export function rivalTurn(w: World) {
  const round = (w.aiTurn = (w.aiTurn ?? 0) + 1)
  const threshold = rivalry(w).throneTurn
  if (round === threshold - 18) notice(w, '各地诸侯正在整军，洛阳周边即将开战。')
  if (round === threshold) notice(w, '群雄争鼎。诸侯将向洛阳进军，留意帝都归属。')
  const reserved = new Set<number>()
  if (w.mode === 'online') {
    const homes = new Set(Object.values(w.lords).map((l) => l.home))
    for (const n of spawnOptions)
      if (!homes.has(n)) {
        reserved.add(n)
        for (const i of neighbors[n]) reserved.add(i)
      }
  }
  for (let i = 0; i < rivals.length; i++) {
    const id = 'npc' + i,
      def = rivals[i],
      p = w.players[id]
    if (!w.lords[id]?.bot || !p) continue
    const rng = seeded(mix(w.seed + round * 997 + i * 79))
    buildUp(w, p, round)
    recalc(w, p)
    const own = holdings(w, p.id)
    if (!p.teams[0].order && p.teams[0].guard === undefined) practice(w, p, 0, round)
    guardCities(w, p, def, own, round)
    if (!p.teams[0].order) outward(w, p, def, own, round, rng, reserved)
  }
}
