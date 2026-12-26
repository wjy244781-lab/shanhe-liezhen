import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play } from './simulation'
import { addPlayer, finish, view, nextSeason } from '../src/engine/world'
import { validateSolo } from '../src/engine/save'
import { eventOf, fleet, fleets, riverGoals, riverScore, resetAt, sorties } from '../src/engine/river'
import { maxTroops } from '../src/engine/economy'
import { troopCount, fight, plans } from '../src/engine/battle'
import { seeded } from '../src/engine/types'
import { forceOf } from '../src/engine/war'
import { heroes } from '../src/engine/roster'
function raid(game: Play, id = 'lord', n = 0) {
  return game.act({ type: 'river', day: game.p.day, fleet: n, slot: 0, plan: '锋矢' }, id)
}
test('江上会战可独立完成，五次出战、当日奖励与回放记录跨存档保持', () => {
  const g = new Play(),
    start = structuredClone(g.p)
  assert.equal(g.w.river, undefined)
  assert.deepEqual(
    riverGoals(eventOf(g.w)).map((v) => v.goal),
    [1000, 3200, 6100],
  )
  for (let n = 1; n <= sorties; n++) {
    const reply = raid(g)
    const report = g.p.reports[0]
    const r = eventOf(g.w)
    assert.equal(reply.report, report.id)
    assert.equal(report.kind, fleets[0].title)
    assert.equal(report.fight?.terrain, '渡口')
    assert.equal(r.records.lord.attempts, n)
    assert.equal(g.p.teams[0].troops, start.teams[0].troops)
    assert.equal(g.p.reserve, start.reserve)
    assert.equal(g.p.stock.grain, start.stock.grain)
    assert.equal(g.p.orders, start.orders - n)
    assert.equal(g.p.reports.length, n)
    assert.equal(riverScore(r), n * 1350)
    assert.equal(r.records.lord.best, 1350)
    assert.equal(r.records.lord.wins, n)
    assert.equal(g.p.stock.badge, start.stock.badge + 12)
    assert.equal(g.p.stock.book, start.stock.book + 8 + 2 * n)
    assert.equal(g.p.stock.jade, start.stock.jade + (n >= 3 ? 240 : 0) + (n >= 5 ? 380 : 0))
    g.w = validateSolo(JSON.parse(JSON.stringify(g.w)))
  }
  assert.equal(g.p.stock.seal, start.stock.seal + 3)
  const after = structuredClone(g.w)
  assert.throws(() => raid(g), /次数已用完/)
  assert.deepEqual(g.w, after)
  finish(g.w, 'lord', '战绩领先')
  nextSeason(g.w, 'lord')
  assert.throws(() => raid(g), /次数已用完/)
})
test('战局共讨按第一次参战时真人数定档，过线同时发放，后入局主公仅首战补领', () => {
  const g = new Play(715, ['a', 'b'])
  const original = g.p.stock.badge
  raid(g)
  assert.equal(g.w.river!.seats, 3)
  assert.equal(g.p.stock.badge, original)
  assert.equal(riverGoals(eventOf(g.w))[0].goal, 2000)
  raid(g, 'a')
  assert.equal(g.p.stock.badge, original + 12)
  assert.equal(g.w.players.a.stock.badge, original + 12)
  assert.equal(g.w.players.b.stock.badge, original)
  addPlayer(g.w, 'late', '新来客')
  assert.equal(g.w.river!.seats, 3)
  raid(g, 'late')
  assert.equal(g.w.players.late.stock.badge, original + 12)
  raid(g, 'late')
  assert.equal(g.w.players.late.stock.badge, original + 12)
  const badges = g.p.stock.seal
  raid(g, 'b')
  assert.equal(g.w.players.b.stock.badge, original + 12)
  for (const id of ['lord', 'a', 'b', 'late']) {
    const partial = view(g.w, id)
    assert.deepEqual(Object.keys(partial.players), [id])
    assert.equal(partial.players[id].stock.seal, badges + 1)
    assert.equal(riverScore(eventOf(partial)), 6750)
    assert.equal(Object.keys(partial.river!.records).length, 4)
  }
})
test('换日轮换与过期军令拒绝，失利同样贡献，非法编队与敌队不可出战', () => {
  const g = new Play()
  const action = { type: 'river', day: g.p.day, slot: 0, plan: '锋矢', fleet: 0 }
  for (const patch of [
    { fleet: 3 },
    { fleet: -1 },
    { slot: 1 },
    { slot: 99 },
    { plan: '火船' },
    { day: g.p.day - 1 },
  ]) {
    assert.throws(() => g.act({ ...action, ...patch }))
    assert.equal(g.w.river, undefined)
  }
  g.p.orders = 0
  assert.throws(() => g.act(action), /军令/)
  g.p.orders = 3
  g.p.teams[0].guard = g.l.home
  assert.throws(() => g.act(action), /营中/)
  delete g.p.teams[0].guard
  g.p.teams[0].troops = 50
  assert.throws(() => g.act(action), /兵力/)
  g.p.teams[0].troops = 1600
  raid(g, 'lord', 2)
  const r = g.p.reports[0].fight!
  assert.equal(r.win, false)
  assert.equal(g.w.river!.records.lord.points, troopCount(r.right) - r.rightHp)
  const remaining = resetAt(g.w.river!) - g.w.now
  g.wait(remaining - 1)
  assert.equal(g.w.river!.records.lord.attempts, 1)
  g.wait(1)
  assert.equal(g.p.day, action.day + 1)
  assert.equal(g.w.river, undefined)
  assert.throws(() => g.act(action), /换日/)
  raid(g)
  assert.equal(eventOf(g.w).records.lord.attempts, 1)
})
test('会战导入拒绝过期、越界与虚假参战人', () => {
  const g = new Play()
  raid(g)
  for (const k of ['day', 'attempts', 'seats', 'points', 'wins', 'best', 'extra']) {
    const w = structuredClone(g.w),
      ev = w.river!
    if (k === 'day') ev.day++
    else if (k === 'seats') ev.seats = 2
    else if (k === 'extra') ev.records.other = ev.records.lord
    else ev.records.lord[k as 'wins' | 'best' | 'attempts' | 'points'] = 99999
    assert.throws(() => validateSolo(w), /会战/)
  }
})
test('九套水师均可交战，初始队伍和不同养成阶段的编队能挑战对应难度', (t) => {
  const wins = [0, 0, 0]
  const early = [0, 0, 0]
  for (let n = 0; n < 3; n++) {
    const [lv, b, manual, ability] = [
      [1, 1, 0, 1],
      [10, 3, 0, 2],
      [30, 8, 4, 6],
    ][n]
    const g = new Play()
    const start = forceOf(g.w, g.p, 0)
    g.p.built.hall = b
    g.p.built.barracks = b
    g.p.built.college = Math.ceil(b / 2)
    for (const u of g.p.teams[0].ids) Object.assign(g.p.roster[u], { lv, ability, manual })
    g.p.teams[0].troops = maxTroops(g.p, 0)
    const raised = forceOf(g.w, g.p, 0)
    for (let i = 0; i < 300; i++) {
      const { force, weather } = fleet(n, i % 3)
      assert.equal(new Set(force.units.map((u) => u.id)).size, 3)
      assert.ok(force.units.every((u) => heroes[u.id]))
      assert.equal(troopCount(force), fleets[n].hp)
      const plan = plans[i % 5]
      if (fight({ ...raised, plan }, force, weather, '渡口', seeded(1124 + i)).win) wins[n]++
      if (fight({ ...start, plan }, force, weather, '渡口', seeded(1124 + i)).win) early[n]++
    }
  }
  t.diagnostic(
    '分路对战各 300 场，初始队伍获胜 ' + early.join('、') + '，对应养成队伍获胜 ' + wins.join('、'),
  )
  assert.ok(early[0] >= 285 && early[1] < 30 && early[2] < 5)
  assert.ok(wins.slice(1).every((x, i) => x >= 120 && x < 300 && x > early[i + 1]))
})
