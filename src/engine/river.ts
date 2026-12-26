import { fight, plans, makeUnit, divide, troopCount } from './battle'
import { byName } from './roster'
import { teamLimit, grant, moneyKeys, items, nowDay } from './economy'
import { forceOf, canOrder, addReport } from './war'
import { notice, note } from './guild'
import {
  choice,
  integer,
  rule,
  type Action,
  type Reply,
  type RNG,
  type Cost,
  type Force,
  type Team,
  type World,
  type Player,
  type RiverEvent,
  type RiverRecord,
} from './types'

export const sorties = 5
export const troopsReady = (team: Team) => canOrder(team) && team.guard === undefined && team.troops >= 100
export const fleets = [
  {
    title: '芦汀游哨',
    ship: '轻舟',
    art: 'river-reeds',
    hp: 1080,
    lv: 1,
    plan: '锋矢',
    conditions: ['晴', '雾', '雨'],
    crew: ['蒋钦 韩当 潘璋', '徐盛 黄盖 丁奉', '朱然 程普 蒋钦'],
    desc: '芦荡藏舟，先破前哨。',
  },
  {
    title: '赤壁横江',
    ship: '斗舰',
    art: 'river-ember',
    hp: 3150,
    lv: 11,
    plan: '雁行',
    conditions: ['风', '晴', '风'],
    crew: ['周泰 周瑜 黄盖', '凌统 陆逊 鲁肃', '周泰 吕蒙 太史慈'],
    desc: '火舟顺流，抢占上风。',
  },
  {
    title: '楼船夜渡',
    ship: '楼船',
    art: 'river-raid',
    hp: 8300,
    lv: 27,
    plan: '方圆',
    conditions: ['雨', '风', '雾'],
    crew: ['孙坚 孙策 孙权', '甘宁 周瑜 陆逊', '文聘 徐晃 曹操'],
    desc: '灯火蔽江，直取中军。',
  },
] as const
export const maxRiverScore = Math.floor(Math.max(...fleets.map((f) => f.hp)) * 1.25)
export function fleet(n: number, day: number): { force: Force; weather: '晴' | '雨' | '雾' | '风' } {
  const s = fleets[n]
  const k = ((day % 3) + 3) % 3
  const units = s.crew[k]
    .split(' ')
    .map((name, i) => makeUnit(byName[name], divide(s.hp, 3, i), s.lv, n === 2 ? [1, 3, 5][i] : 0))
  return { force: { name: s.title, plan: s.plan, units, buff: n * 3, morale: 100 }, weather: s.conditions[k] }
}
export const prizes = [
  { goal: 1000, name: '拔哨', loot: { book: 8, badge: 12 } },
  { goal: 3200, name: '破阵', loot: { jade: 240, seal: 1 } },
  { goal: 6100, name: '平江', loot: { jade: 380, seal: 2 } },
] as const
export function eventOf(w: World): RiverEvent {
  const day = nowDay(w.now)
  if (w.river?.day === day) return w.river
  const seats = Object.values(w.lords).filter((l) => !l.bot).length
  return { day, seats, records: {} }
}
export function riverGoals(event: RiverEvent) {
  return prizes.map((p) => ({ ...p, goal: Math.round(p.goal * (1 + (event.seats - 1) * 0.5)) }))
}
export const riverScore = (ev: RiverEvent) => Object.values(ev.records).reduce((n, r) => n + r.points, 0)
export const newRecord = (): RiverRecord => ({ attempts: 0, points: 0, best: 0, wins: 0 })
export const resetAt = (ev: RiverEvent) => (ev.day + 1) * 86400000 - 28800000
export function navalAction(w: World, p: Player, a: Action, random: RNG): Reply {
  const event = eventOf(w)
  rule(a.day === event.day, '江上会战已经换日，请重新选择船队')
  const n = integer(a.fleet, fleets.length - 1)
  const i = integer(a.slot, teamLimit(p) - 1)
  const plan = choice(a.plan, plans)
  const s = p.teams[i]
  const rec = event.records[p.id] ?? newRecord()
  rule(rec.attempts < sorties, '今日出战次数已用完')
  rule(canOrder(s) && s.guard === undefined, '请选择营中的部队')
  rule(s.troops >= 100, '兵力不足，请先补兵')
  rule(p.orders > 0, '军令不足')
  const before = riverScore(event)
  const enemy = fleet(n, event.day)
  const encounter = fight(forceOf(w, p, i, 100, plan), enemy.force, enemy.weather, '渡口', random)
  const damage = troopCount(enemy.force) - encounter.rightHp
  const score = damage + (encounter.win ? Math.floor(damage * 0.25) : 0)
  p.orders--
  s.plan = plan
  const first = rec.attempts === 0
  rec.attempts++
  rec.points += score
  rec.best = Math.max(rec.best, score)
  if (encounter.win) rec.wins++
  event.records[p.id] = rec
  w.river = event
  const loot: Cost = { coin: 200 + n * 80, book: encounter.win ? 2 : 1 }
  grant(p, loot)
  const after = before + score
  // The transaction credits previous contributors and a late entrant exactly once.
  // No claim buttons or private economy fields are needed in the public scoreboard.
  for (const goal of riverGoals(event)) {
    if (after < goal.goal) continue
    const unlocked = before < goal.goal
    if (unlocked) notice(w, '江上会战 · ' + goal.name + ' 达成，犒赏已送抵参战各军。')
    for (const id of Object.keys(event.records)) {
      if (!unlocked && !(first && id === p.id)) continue
      const member = w.players[id]
      const costs: Cost = goal.loot
      grant(member, costs)
      if (id === p.id) for (const k of moneyKeys) if (costs[k]) loot[k] = (loot[k] ?? 0) + costs[k]!
      const description = moneyKeys
        .filter((k) => costs[k])
        .map((k) => items[k] + ' ' + costs[k])
        .join('、')
      note(member, w.now, '江上会战 · ' + goal.name + '。获得' + description + '。')
    }
  }
  const text =
    '歼敌 ' + damage + (encounter.win ? '，胜绩加成 +' + (score - damage) : '') + '。本战贡献 ' + score + '。'
  const report = addReport(w, p, {
    kind: fleets[n].title,
    tile: w.lords[p.id].home,
    won: encounter.win,
    loot,
    fight: encounter,
    text,
  })
  return { text, report }
}
