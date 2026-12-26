import {
  seeded,
  rule,
  clamp,
  words,
  type Player,
  type World,
  type Building,
  type Lord,
  type Tally,
  type Team,
  type Guild,
} from './types'
import { mix } from './roster'
import { forceValue } from './battle'
import { spawnOptions, tiles, neighbors, throne, dist, ally, zones } from './map'
import {
  buildingIds,
  accrue,
  maxOrders,
  orderSpan,
  nowDay,
  addOfficer,
  grant,
  holdings,
  maxTroops,
  landLimit,
} from './economy'
import { form, canRead, note, notice } from './guild'
import { newPeace, recalc, arrive, depart, forceOf, garrison, updateClaimant } from './war'
export const soloId = 'lord'
export const maxHumans = 11
const botDefs = [
  ['朔风骑', 12, 1, 50, 33],
  ['渡江军', 17, 8, 41, 5],
  ['鹰扬军', 4, 2, 24, 16],
  ['锦官营', 8, 6, 1, 11],
  ['并州狼骑', 6, 0, 144, 145],
] as const
export const seasonLength = 7 * 86400000
const hour = 3600000
export const onlineLimit = (w: World) => Object.values(w.lords).filter((l) => !l.bot).length
function initPlayer(id: string, now: number): Player {
  return {
    id,
    stock: {
      coin: 9800,
      grain: 11000,
      wood: 8400,
      iron: 7600,
      stone: 8700,
      jade: 3680,
      book: 32,
      badge: 24,
      seal: 10,
    },
    built: Object.fromEntries(buildingIds.map((k) => [k, 1])) as Record<Building, number>,
    works: [],
    roster: {},
    teams: Array.from({ length: 4 }, (): Team => ({ ids: [], troops: 0, plan: '锋矢' })),
    reserve: 3400,
    orders: maxOrders,
    ordersAt: now,
    reports: [],
    seen: 0,
    draws: [],
    pity: 0,
    lucky: 0,
    selected: 1,
    freeAt: 0,
    day: nowDay(now),
    login: 0,
    checkin: -1,
    daily: {},
    dailyTaken: [],
    total: {},
    claimed: [],
    stage: 0,
    chapters: [],
    lastTax: 0,
    transactions: [],
    medals: [],
    notes: [],
    relics: [],
    joinedAt: now,
    tech: [0, 0, 0, 0, 0],
    drillAt: 0,
    intel: {},
  }
}
export function availableBases(w: World) {
  return spawnOptions.filter((a) => !w.land[a] && !neighbors[a].some((i) => w.land[i]))
}
export function addPlayer(w: World, id: string, name: string, slot?: number, bot = -1) {
  rule(!w.finished, '该战局已结束')
  rule(!w.lords[id], '本战局已有该主公')
  rule(!Object.values(w.lords).some((l) => l.name === name), '此名号已被使用')
  const usable = availableBases(w)
  if (slot !== undefined) rule(usable.includes(slot), '此地已有人入驻')
  const home = slot ?? usable[0]
  rule(home !== undefined, '该战局没有空闲的出生点')
  const p = (w.players[id] = initPlayer(id, w.now)),
    cpu = bot >= 0
  const lead = cpu ? botDefs[bot][1] : 0
  const l: Lord = {
    id,
    name,
    avatar: lead,
    home,
    guild: '',
    bot: cpu,
    peace: w.now + (cpu ? 0 : newPeace),
    power: 0,
    lands: 1,
    cities: 0,
    hall: 1,
    stage: 0,
    honor: 0,
    bio: cpu ? '电脑诸侯' : '',
  }
  w.lords[id] = l
  const ids = cpu ? [lead, botDefs[bot][3], botDefs[bot][4]] : [0, 3, 2, 60, 61, 62, 68, 70, 84, 91, 109, 145]
  for (const n of ids) addOfficer(p, n)
  p.teams[0].ids = ids.slice(0, 3)
  p.teams[0].troops = maxTroops(p, 0)
  p.teams[0].plan = cpu ? '方圆' : '锋矢'
  w.land[home] = { by: id, since: w.now, fort: 0, develop: 0, until: 0 }
  recalc(w, p)
  if (!cpu) {
    notice(w, name + ' 起兵于 ' + zones[tiles[home].zone] + '，招贤纳士，整备新军。')
    note(p, w.now, '赵云、孙尚香、诸葛亮已编入第一军。开府赠礼已入库，前往招贤馆可免费访贤一次。')
  }
  return p
}
export function createWorld(
  id: string,
  name: string,
  now: number,
  seed: number,
  mode: World['mode'] = 'solo',
  title = '河洛风云',
  home?: number,
) {
  const w: World = {
    version: 1,
    name: title,
    mode,
    creator: id,
    seed,
    serial: 1,
    now,
    start: now,
    aiAt: now + 45000,
    season: 1,
    lords: {},
    players: {},
    leagues: {},
    land: {},
    damage: {},
    marches: [],
    messages: [],
    notices: [],
    history: [],
    holdAt: 0,
    votes: [],
  }
  addPlayer(w, id, words(name, 10, 1), home)
  const slots = [1, 4, 2, 3, 5, 6, 7, 0].map((i) => spawnOptions[i]).filter((a) => !w.land[a])
  botDefs.forEach(([label], i) => addPlayer(w, 'npc' + i, label, slots[i], i))
  form(w, 'npc1', '赤帆盟')
  form(w, 'npc2', '北辰盟')
  return w
}
function ai(w: World) {
  const age = Math.floor((w.now - w.start) / 60000)
  const rng = seeded(mix(w.seed + Math.floor(w.now / 5000)))
  for (const l of Object.values(w.lords)) {
    if (!l.bot) continue
    const p = w.players[l.id],
      s = p.teams[0]
    if (s.order) continue
    const lv = clamp(1 + Math.floor(age / 6), 1, 10)
    const rank = clamp(1 + Math.floor(age / 1.8), 1, 32)
    p.built.hall = lv
    p.built.barracks = lv
    p.built.college = Math.ceil(lv / 2)
    for (const h of Object.values(p.roster)) {
      h.lv = Math.max(rank, h.lv)
      h.ability = Math.ceil(rank / 5)
    }
    s.troops = maxTroops(p, 0)
    p.orders = maxOrders
    p.stock.grain = 50000
    recalc(w, p)
    const guild = w.leagues[l.guild],
      goal = guild?.target
    const focus = goal !== undefined && guild.targetAt + 300000 > w.now ? goal : throne
    const land = holdings(w, l.id)
    const candidates = [...new Set(land.flatMap((t) => neighbors[t.id]))].filter(
      (i) => !ally(w, l.id, w.land[i]?.by),
    )
    const value = forceValue(forceOf(w, p, 0))
    const scored = candidates
      .map((id) => {
        const t = tiles[id],
          owner = w.land[id]?.by
        if (owner && (w.lords[owner].peace > w.now || w.land[id].until > w.now)) return { id, score: -1000 }
        if (owner && age < 20) return { id, score: -1000 }
        const ratio = forceValue(garrison(w, t)) / value
        let score = -dist(id, focus) * 1.15 + Math.min(3, t.lv) * 0.6 + rng() * 2 - ratio * 4
        if (t.town) score += 8
        if (owner && !w.lords[owner].bot) score += 3
        if (id === focus) score += 16
        if (ratio > 1.05 || (w.lords[l.id].lands >= landLimit(p) && !t.town)) score -= 200
        return { id, score }
      })
      .sort((a, b) => b.score - a.score)
    for (const { id, score } of scored.slice(0, 4)) {
      if (score < -150) break
      try {
        depart(w, p, 0, id, '征战', tiles[id].town ? '冲车' : '锋矢')
        break
      } catch {
        /* a treaty or a second march made the target invalid */
      }
    }
  }
}
export function finish(w: World, id: string, cause: string) {
  if (w.finished) return
  const l = w.lords[id]
  const tally: Tally = {
    season: w.season,
    victor: l.name,
    alliance: w.leagues[l.guild]?.name ?? '',
    time: w.now,
    score: l.power,
    cause,
  }
  w.finished = tally
  w.holdAt = 0
  delete w.claimant
  w.history.unshift(tally)
  w.history = w.history.slice(0, 20)
  for (const p of Object.values(w.players)) {
    const winner = ally(w, id, p.id)
    grant(p, winner ? { jade: 3200, seal: 20, badge: 160 } : { jade: 1200, seal: 8, badge: 50 })
    p.medals.unshift('第' + w.season + '季 · ' + (winner ? '定鼎河洛' : '群雄并起'))
    p.medals = p.medals.slice(0, 20)
    p.teams.forEach((t) => {
      delete t.order
      delete t.guard
    })
    note(
      p,
      w.now,
      winner
        ? '本季胜利，获 3200 玉璧、20 招贤令和 160 功勋。'
        : '本季结算，获 1200 玉璧、8 招贤令和 50 功勋。',
    )
  }
  notice(w, '本季已定，' + l.name + ' ' + cause + '。')
  w.marches = []
}
export function nextSeason(w: World, id: string) {
  rule(w.finished, '本季尚未结束')
  const living = Object.values(w.lords).filter((l) => !l.bot).length
  if (!w.votes.includes(id)) w.votes.push(id)
  if (w.votes.length <= living / 2 && w.now - w.finished.time < 24 * hour)
    return '已同意转季，等待其他主公表决'
  w.season++
  w.start = w.now
  w.seed = mix(w.seed + w.season)
  w.land = {}
  w.damage = {}
  w.holdAt = 0
  delete w.finished
  delete w.claimant
  w.votes = []
  w.aiAt = w.now + 45000
  w.marches = []
  for (const g of Object.values(w.leagues)) {
    g.funds = 0
    g.tech = 0
    g.record = {}
    delete g.target
    g.targetAt = 0
  }
  for (const l of Object.values(w.lords)) {
    const before = w.players[l.id],
      p = (w.players[l.id] = initPlayer(l.id, w.now))
    for (const k of [
      'roster',
      'albums',
      'drafts',
      'medals',
      'pity',
      'lucky',
      'selected',
      'draws',
      'transactions',
      'checkin',
      'login',
      'freeAt',
      'daily',
      'dailyTaken',
      'notes',
    ] as const)
      Object.assign(p, { [k]: before[k] })
    for (const k of ['jade', 'badge', 'book', 'seal'] as const) p.stock[k] = before.stock[k]
    for (const h of Object.values(p.roster)) {
      h.lv = 1
      h.xp = 0
    }
    p.teams[0].ids = before.teams[0].ids.length
      ? before.teams[0].ids
      : Object.keys(p.roster).slice(0, 3).map(Number)
    p.teams[0].troops = maxTroops(p, 0)
    l.honor = 0
    l.peace = l.bot ? 0 : w.now + newPeace
    w.land[l.home] = { by: l.id, fort: 0, develop: 0, since: w.now, until: 0 }
    recalc(w, p)
  }
  notice(w, '新一季开启，保留武将、外观、进阶、战法、同盟和珍贵货币。')
  return '第 ' + w.season + ' 季已开启'
}
function syncOrders(w: World) {
  w.marches = []
  for (const p of Object.values(w.players)) {
    p.teams.forEach((t, i) => {
      if (t.order) w.marches.push({ lord: p.id, slot: i, face: t.ids[0], order: t.order })
    })
    if (w.lords[p.id].bot) p.reports = []
  }
}
export function sync(w: World) {
  for (const p of Object.values(w.players)) recalc(w, p)
  syncOrders(w)
  updateClaimant(w)
}
/** 以事件时刻推进，先结算到期命令再计算下一段产量。离线跨期只追赶有限的 AI 行动。 */
export function advance(w: World, now: number) {
  if (now <= w.now) return false
  const elapsed = now - w.now
  const accrueUntil = w.now + 8 * hour
  if (w.aiAt < now - 180000) w.aiAt = now + 15000
  let changed = false
  while (w.now < now) {
    let at = now
    const people = Object.values(w.players)
    for (const p of people) {
      for (const b of p.works) at = Math.min(at, b.ends)
      for (const t of p.teams) if (t.order) at = Math.min(at, t.order.end)
    }
    if (!w.finished) {
      at = Math.min(at, w.aiAt, w.start + seasonLength)
      if (w.holdAt && w.claimant) at = Math.min(at, w.holdAt)
    }
    at = Math.max(w.now, at)
    for (const p of people) {
      if (!w.finished) accrue(w, p, Math.min(at, accrueUntil) - w.now)
      const orders = Math.floor((at - p.ordersAt) / orderSpan)
      if (orders > 0) {
        p.orders = Math.min(maxOrders, p.orders + orders)
        p.ordersAt += orders * orderSpan
      }
      const day = nowDay(at)
      if (p.day !== day) {
        changed = true
        p.day = day
        p.daily = {}
        p.dailyTaken = []
      }
    }
    w.now = at
    if (w.river && w.river.day !== nowDay(at)) {
      delete w.river
      changed = true
    }
    for (const p of people) {
      p.works = p.works.filter((b) => {
        if (b.ends > w.now) return true
        p.built[b.kind]++
        changed = true
        return false
      })
      p.teams.forEach((s, i) => {
        if (s.order && s.order.end <= w.now) {
          arrive(w, p, i)
          changed = true
        }
      })
    }
    if (!w.finished && w.aiAt <= at) {
      w.aiAt = at + (w.mode === 'solo' ? 68000 : 95000)
      ai(w)
      changed = true
    }
    if (!w.finished && w.holdAt && w.holdAt <= at && w.claimant) {
      finish(w, w.claimant, '扼守帝都')
      changed = true
    }
    if (!w.finished && at >= w.start + seasonLength) {
      sync(w)
      const leader = Object.values(w.lords).sort((a, b) => b.power - a.power)[0]
      finish(w, leader.id, '以势力领先')
      changed = true
    }
  }
  if (changed || elapsed > 60000) sync(w)
  return changed
}
export function view(w: World, id: string): World {
  const player = w.players[id]
  rule(player, '战局中无此主公')
  const leagues: Record<string, Guild> = {}
  for (const g of Object.values(w.leagues))
    leagues[g.id] =
      g.id === w.lords[id].guild
        ? g
        : {
            ...g,
            pending: [],
            offers: g.offers.filter((v) => v === w.lords[id].guild),
            target: undefined,
            targetAt: 0,
          }
  return { ...w, leagues, players: { [id]: player }, messages: w.messages.filter((m) => canRead(w, id, m)) }
}
