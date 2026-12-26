import { saveDraft } from './drafts'
import { navalAction } from './river'
import {
  words,
  choice,
  rule,
  integer,
  own,
  type Player,
  type World,
  type Action,
  type Reply,
  type RNG,
  type Cost,
  type Team,
} from './types'
import { heroes, techniques } from './roster'
import { tiles } from './map'
import { plans } from './battle'
import { planOrder } from './expansion'
import { claimVolume } from './albums'
import { shopping } from './recruit'
import { society } from './guild'
import { advance, sync, nextSeason } from './world'
import { depart, tasks, withdraw, challenge } from './war'
import {
  goods,
  items,
  buildingIds,
  buildings,
  bldTime,
  bldCost,
  bldIssue,
  pay,
  grant,
  rankNeed,
  record,
  dailies,
  quests,
  dailyGift,
  progress,
  techCost,
  researches,
  tax,
  tradeRate,
  manualCost,
  tuition,
  trainCost,
  maxSkill,
  maxLevel,
  teamLimit,
  reserveLimit,
  maxTroops,
  troopCost,
  maxOrders,
} from './economy'

export const forgeCost = (level: number): Cost => ({
  stone: 1500 * (level + 1),
  wood: 1100 * (level + 1),
  coin: 500 * (level + 1),
})
export const fieldCost = (level: number): Cost => ({
  coin: 400 * (level + 1),
  wood: 630 * (level + 1),
  stone: 420 * (level + 1),
})
export const busy = (t: Team) => !!t.order || t.guard !== undefined
export const assigned = (p: Player, id: number) => p.teams.findIndex((t) => t.ids.includes(id))
export function speedCost(ms: number) {
  return Math.max(1, Math.ceil(ms / 1000) * 2)
}
export function manualGate(n: number) {
  return Math.max(1, Math.ceil((n - 1) / 2))
}
export function reinforce(p: Player, i: number) {
  const s = p.teams[i]
  rule(!busy(s) && s.ids.length, '请先编队并回营')
  const n = Math.min(Math.floor(p.reserve), maxTroops(p, i) - s.troops)
  rule(n > 0, '已满员或预备兵不足')
  p.reserve -= n
  s.troops += n
  return n
}
function officer(p: Player, id: number) {
  const o = p.roster[id]
  rule(o, '尚未招募此武将')
  const i = assigned(p, id)
  rule(i < 0 || !busy(p.teams[i]), '武将在外，请先召回')
  return o
}
function reward(w: World, p: Player, a: Action): Reply {
  if (a.type === 'login') {
    rule(p.checkin !== p.day, '今天已签到')
    p.login = p.checkin === p.day - 1 ? p.login + 1 : 1
    p.checkin = p.day
    const gift = dailyGift(p.login)
    grant(p, gift)
    return { text: '签到成功', rewards: gift }
  }
  const daily = a.daily === true
  const taken = daily ? p.dailyTaken : p.claimed,
    list = daily ? dailies : quests
  const i = integer(a.index, list.length - 1),
    task = list[i]
  rule(!taken.includes(i), '奖励已领取')
  rule(progress(w, p, task.key, daily) >= task.goal, '条件尚未达成')
  taken.push(i)
  grant(p, task.gift)
  return { text: task.title + ' · 已领取', rewards: task.gift }
}
function build(w: World, p: Player, a: Action): Reply {
  const k = choice(a.kind, buildingIds)
  const ix = p.works.findIndex((o) => o.kind === k)
  if (a.type === 'build') {
    const issue = bldIssue(p, k)
    rule(!issue, issue)
    const cost = bldCost(p, k)
    pay(p, cost)
    p.works.push({ kind: k, start: w.now, ends: w.now + bldTime(p, k), cost })
    record(p, 'build')
    return { text: buildings[k].name + ' 已动工' }
  }
  rule(ix >= 0, '该建筑不在营建中')
  const work = p.works[ix]
  if (a.type === 'cancel') {
    grant(p, work.cost)
    p.works.splice(ix, 1)
    return { text: '已取消营建，返还材料' }
  }
  const n = speedCost(work.ends - w.now)
  pay(p, { jade: n })
  p.built[k]++
  p.works.splice(ix, 1)
  return { text: buildings[k].name + ' 升至 ' + p.built[k] + ' 级' }
}
function upkeep(w: World, p: Player, a: Action): Reply {
  const l = w.lords[p.id]
  switch (a.type) {
    case 'tax': {
      rule(w.now >= p.lastTax + 300000 || !p.lastTax, '征税尚未冷却')
      const coin = tax(p)
      p.lastTax = w.now
      grant(p, { coin })
      return { text: '征税完成', rewards: { coin } }
    }
    case 'trade': {
      const from = choice(a.from, goods),
        to = choice(a.to, goods),
        n = integer(a.n, 1000000, 10)
      rule(from !== to, '请选择两种不同的物资')
      const q = Math.floor(n * tradeRate(p) * (from === 'coin' ? 1.6 : to === 'coin' ? 0.625 : 1))
      pay(p, { [from]: n })
      grant(p, { [to]: q })
      return { text: '换得 ' + q + ' ' + items[to] }
    }
    case 'tech': {
      const i = integer(a.index, researches.length - 1),
        lv = p.tech[i]
      rule(lv < 5 && p.built.college >= lv + 1, '请先升级太学或已达上限')
      pay(p, techCost(lv))
      p.tech[i]++
      return { text: researches[i].name + ' 升至 ' + p.tech[i] + ' 级' }
    }
    case 'enlistSoldiers': {
      const n = integer(a.n, Math.max(0, reserveLimit(p) - Math.floor(p.reserve)), 1)
      pay(p, troopCost(n))
      p.reserve = Math.min(reserveLimit(p), p.reserve + n)
      record(p, 'recruit', n)
      return { text: '征得 ' + n + ' 预备兵' }
    }
    case 'buyOrders': {
      rule(p.orders <= maxOrders - 5, '尚有充足军令')
      pay(p, { jade: 100 })
      p.orders += 5
      return { text: '恢复 5 枚军令' }
    }
  }
  const n = integer(a.tile, tiles.length - 1),
    c = w.land[n],
    t = tiles[n]
  rule(c?.by === p.id && n !== l.home, '请选择本方领地')
  switch (a.type) {
    case 'release': {
      rule(!t.town, '不能放弃城池')
      rule(
        !Object.values(w.players).some((o) =>
          o.teams.some((s) => s.guard === n || s.order?.to === n || s.order?.from === n),
        ),
        '有部队正驻防或前往此地',
      )
      delete w.land[n]
      delete w.damage[n]
      return { text: '已放弃领地' }
    }
    case 'fort': {
      rule(!t.town && c.fort < 3, '此处无法修建更高等级的要塞')
      pay(p, forgeCost(c.fort))
      c.fort++
      record(p, 'fort')
      return { text: '要塞已建成，可从此地调兵' }
    }
    case 'develop': {
      rule(!t.town && c.develop < 3, '无法继续开发')
      pay(p, fieldCost(c.develop))
      c.develop++
      record(p, 'develop')
      return { text: '已开发 ' + t.name + '，基础产出提高 40%' }
    }
    case 'repair': {
      const d = w.damage[n]
      rule(d && d.recover > w.now && t.town, '无需修补城墙')
      pay(p, { stone: (t.wall - d.hp) * 20 })
      delete w.damage[n]
      return { text: '城墙已修复' }
    }
    default:
      throw new Error('无效的内政操作')
  }
}
function organize(w: World, p: Player, a: Action): Reply {
  const i = integer(a.slot, teamLimit(p) - 1),
    s = p.teams[i]
  if (a.type === 'withdraw') {
    withdraw(w, p, s)
    return { text: '已下令归营' }
  }
  if (a.type === 'march') {
    const n = integer(a.tile, tiles.length - 1)
    const order = depart(w, p, i, n, choice(a.kind, tasks), choice(a.plan, plans))
    return { text: '军令已发 · ' + Math.ceil((order.end - w.now) / 1000) + ' 秒后抵达', focus: n }
  }
  rule(!busy(s), '请等待部队归营')
  if (a.type === 'fill') {
    const n = reinforce(p, i)
    return { text: '已补兵 ' + n }
  }
  rule(Array.isArray(a.ids) && a.ids.length <= 3, '每军最多三名武将')
  const ids = a.ids.map((k) => integer(k, heroes.length - 1))
  rule(new Set(ids).size === ids.length, '不可重复上阵')
  for (const id of ids) {
    const t = assigned(p, id)
    rule(!!p.roster[id] && (t < 0 || t === i), '武将未解锁或已在其他部队')
  }
  const plan = choice(a.plan, plans)
  s.ids = ids
  s.plan = plan
  const all = p.reserve + s.troops
  const next = Math.min(Math.floor(all), maxTroops(p, i))
  const overflow = Math.max(0, Math.floor(all - next) - reserveLimit(p))
  rule(!overflow || a.disband === true, '预备兵营已满，请确认遣散多出的兵员或扩建仓廪')
  s.troops = next
  p.reserve = Math.min(reserveLimit(p), all - next)
  return {
    text: (ids.length ? '阵容已保存' : '已撤下武将') + (overflow ? ' · 遣散 ' + overflow + ' 兵' : ''),
  }
}
function educate(p: Player, a: Action): Reply {
  const id = integer(a.id, heroes.length - 1),
    h = officer(p, id)
  switch (a.type) {
    case 'train': {
      const n = integer(a.n ?? 1, 10, 1)
      rule(h.lv + n <= maxLevel, '已达等级上限')
      for (let i = 0; i < n; i++) {
        pay(p, trainCost(h))
        h.lv++
      }
      return { text: heroes[id].name + ' 升至 ' + h.lv + ' 级' }
    }
    case 'skill': {
      rule(h.ability < maxSkill, '战法已至满级')
      pay(p, tuition(h))
      h.ability++
      record(p, 'teach')
      return { text: heroes[id].skill + ' 提升至 ' + h.ability + ' 级' }
    }
    case 'rank': {
      rule(h.rank < 5, '进阶已满')
      rule(h.copies >= rankNeed(h), '同名信物不足')
      h.copies -= rankNeed(h)
      h.rank++
      return { text: '进阶成功 · 四维属性提升' }
    }
    case 'exchange': {
      const n = integer(a.n, h.copies, 1)
      h.copies -= n
      const book = n * (heroes[id].rarity - 2) * 4
      grant(p, { book })
      return { text: '已将信物转化为兵书', rewards: { book } }
    }
    case 'learn': {
      const m = integer(a.manual, techniques.length - 1)
      rule(m !== h.manual, '已在使用')
      rule(p.built.hall >= manualGate(m), '太守府等级不足')
      pay(p, { book: manualCost(p, m) })
      h.manual = m
      if (m > 0) record(p, 'teach')
      return { text: m ? '习得 ' + techniques[m].name : '已卸下兵书' }
    }
    default:
      throw new Error('未知培养操作')
  }
}
const civic = ['tax', 'trade', 'tech', 'enlistSoldiers', 'buyOrders', 'fort', 'develop', 'release', 'repair']
const military = ['march', 'withdraw', 'lineup', 'fill']
const commerce = ['draw', 'wish', 'buy', 'charge', 'style', 'redeem']
const training = ['train', 'skill', 'rank', 'exchange', 'learn']
function execute(w: World, p: Player, a: Action, random: RNG): Reply {
  const l = w.lords[p.id]
  rule(!w.finished || ['nextSeason', 'chat', 'seen', 'profile'].includes(a.type), '本季已结算')
  if (commerce.includes(a.type)) return shopping(p, a, w.now, random)
  if (civic.includes(a.type)) return upkeep(w, p, a)
  if (military.includes(a.type)) return organize(w, p, a)
  if (training.includes(a.type)) return educate(p, a)
  switch (a.type) {
    case 'draftSave':
    case 'draftDelete':
      return saveDraft(w, p, a)
    case 'plan':
      return planOrder(w, p, a)
    case 'album':
      return claimVolume(p, a)
    case 'nextSeason':
      return { text: nextSeason(w, p.id) }
    case 'login':
    case 'quest':
      return reward(w, p, a)
    case 'river':
      return navalAction(w, p, a, random)
    case 'challenge':
      return challenge(w, p, a)
    case 'build':
    case 'speed':
    case 'cancel':
      return build(w, p, a)
    case 'seen':
      p.seen = p.reports[0]?.id ?? 0
      return { text: '' }
    case 'profile': {
      const name = words(a.name, 10),
        bio = words(a.bio ?? '', 50, 0),
        avatar = integer(a.avatar, heroes.length - 1)
      rule(!Object.values(w.lords).some((v) => v.name === name && v.id !== p.id), '名号已被使用')
      rule(!!p.roster[avatar], '请先获得此武将')
      l.name = name
      l.bio = bio
      l.avatar = avatar
      return { text: '名帖已更新' }
    }
    case 'unprotect':
      rule(l.peace > w.now, '已无保护')
      l.peace = w.now
      return { text: '已解除保护期' }
    default:
      return society(w, p, a)
  }
}
/** Only return a new world after every rule and expense has succeeded. */
export function transact(world: World, id: string, a: Action, now: number, random: RNG) {
  rule(a && typeof a.type === 'string' && a.type.length <= 30, '军令格式有误')
  rule(own(world.players, id) && !world.lords[id].bot, '无权操作该主公')
  const w = structuredClone(world)
  advance(w, now)
  const reply = execute(w, w.players[id], a, random)
  w.serial++
  sync(w)
  return { world: w, reply }
}
