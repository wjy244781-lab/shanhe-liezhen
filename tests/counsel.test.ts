import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play, epoch } from './simulation'
import { createWorld, view, finish } from '../src/engine/world'
import { offices, recommendations, nearby, adviceBattle, debrief } from '../src/engine/counsel'
import { forecast, trials } from '../src/engine/forecast'
import { fight, troopCount } from '../src/engine/battle'
import { frontier } from '../src/engine/expansion'
import { mix } from '../src/engine/roster'
import { spawnOptions, neighbors, tiles, throne, weather } from '../src/engine/map'
import { marchIssue, travel, forceOf, stageForce, garrison } from '../src/engine/war'
import { landLimit, bldCost, buildingIds, buildings } from '../src/engine/economy'
import { seeded, type World, type Player } from '../src/engine/types'
const road = (g: Play) => recommendations('road', g.w, g.p)[0]
const hall = (g: Play) => recommendations('hall', g.w, g.p)
const tactics = (g: Play) => recommendations('war', g.w, g.p)

test('列传中途离开时优先指向原关卡，军令耗尽也能续战，结算后建议更新', () => {
  const g = new Play()
  g.p.orders = 1
  g.act({ type: 'commandBegin', stage: 0, slot: 0, stratagem: 0, plan: '锋矢' })
  const id = g.p.command!.id
  g.act({ type: 'commandStep', id, round: 1, kind: 'gather', target: -1 })
  assert.equal(g.p.orders, 0)
  const [resume] = tactics(g)
  assert.deepEqual(resume.to, { name: 'story', id: 0, slot: 0 })
  assert.match(resume.title, /桃园结义 · 第 2 合/)
  g.p.orders = 1
  assert.equal(tactics(g).filter((a) => a.to.name === 'story').length, 1)
  g.act({ type: 'commandAuto', id, round: 2 })
  assert.ok(!tactics(g).some((a) => a.key === 'command'))
  assert.ok(tactics(g).some((a) => a.key === 'story'))
})

function verifyLaunch(w: World, p: Player) {
  const choice = recommendations('road', w, p)[0]
  assert.equal(choice.key, 'ground')
  const link = choice.to
  assert.ok(link.name === 'march' && link.tab === '征战')
  const r = travel(w, p, link.slot, link.id, link.tab)
  assert.ok(r)
  assert.equal(marchIssue(w, p, link.slot, link.id, link.tab, r), '')
  assert.ok(!w.land[link.id])
  assert.ok(neighbors[w.lords[p.id].home].includes(link.id))
  assert.equal(tiles[link.id].lv, 1)
  assert.deepEqual(choice.cost, { grain: r.rations })
  const battle = adviceBattle(w, p, link)!
  assert.equal(battle.weather, weather(w, w.now + r.duration))
  assert.deepEqual(battle.foe, garrison(w, tiles[link.id]))
  assert.deepEqual(battle.mine, forceOf(w, p, link.slot, r.morale))
}
test('军师开拓核对全部起兵位置，判断与服务端一致，不查看他人私有资料、不改战局', () => {
  for (const start of spawnOptions) {
    const w = createWorld('lord', '飞将', epoch, start, 'solo', '开拓', start)
    const old = structuredClone(w)
    verifyLaunch(w, w.players.lord)
    const publicRealm = view(w, 'lord')
    for (const office of offices) {
      const advice = recommendations(office, w, w.players.lord)
      assert.ok(advice.length >= 3)
      assert.deepEqual(advice, recommendations(office, publicRealm, publicRealm.players.lord))
    }
    assert.deepEqual(w, old)
  }
})
test('行军、缺粮、军令、领地满额、兵力不足与已标记路线会改变建议', () => {
  const g = new Play()
  const info = frontier(g.w, g.p, { tile: throne, approach: '稳进' })
  const planned = recommendations('road', g.w, g.p, info)[0].to
  assert.ok(planned.name === 'march' && planned.id === info.next)
  g.p.orders = 0
  assert.equal(road(g).key, 'orders')
  g.p.orders = 5
  g.p.stock.grain = 0
  assert.equal(road(g).key, 'rations')
  g.p.stock.grain = 10000
  g.l.lands = landLimit(g.p)
  assert.equal(road(g).key, 'limit')
  g.l.lands = 1
  const count = g.p.teams[0].troops
  g.p.teams[0].troops = 0
  assert.equal(road(g).key, 'refill')
  g.p.teams[0].troops = count
  const target = nearby(g.w, g.p)[0]
  g.act({ type: 'march', tile: target.id, slot: 0, plan: '锋矢', kind: '征战' })
  assert.equal(road(g).key, 'away')
  assert.ok(!nearby(g.w, g.p).some((t) => t.id === target.id))
  g.wait(15000)
  assert.ok(recommendations('road', g.w, g.p).some((t) => t.key === 'reward'))
  assert.ok(tactics(g).some((a) => a.key === 'review'))
  finish(g.w, g.p.id, '测试')
  for (const office of offices)
    assert.deepEqual(
      recommendations(office, g.w, g.p).map((t) => t.key),
      ['end', 'reports'],
    )
})
test('城建建议使用实际等级和费用，检查营建排队、资源缺口及全部完工的情形', () => {
  const g = new Play()
  assert.deepEqual(hall(g)[0].to, { name: 'city', building: 'hall' })
  assert.deepEqual(hall(g)[0].cost, bldCost(g.p, 'hall'))
  assert.equal(hall(g)[1].key, 'checkin')
  g.act({ type: 'login' })
  assert.equal(hall(g)[1].key, 'free')
  g.act({ type: 'tax' })
  assert.equal(hall(g)[2].key, 'study')
  g.act({ type: 'build', kind: 'hall' })
  assert.deepEqual(hall(g)[0].to, { name: 'city', building: 'camp' })
  g.act({ type: 'build', kind: 'camp' })
  assert.equal(hall(g)[0].key, 'busy')
  assert.equal(hall(g)[0].until, Math.min(...g.p.works.map((b) => b.ends)))
  g.wait(30000)
  for (const k of ['coin', 'iron', 'stone', 'wood'] as const) g.p.stock[k] = 0
  assert.equal(hall(g)[0].key, 'trade')
  assert.doesNotMatch(hall(g)[0].note, /undefined|Infinity|NaN/)
  for (const k of buildingIds) g.p.built[k] = buildings[k].max
  assert.equal(hall(g)[0].key, 'built')
})
test('军略提示培养、未佩戴的宝物、战报与来敌，优先提示本方遭到的真实进攻', () => {
  const g = new Play(45, ['guest'])
  assert.equal(tactics(g)[0].key, 'train')
  g.act({ type: 'challenge', stage: 0, slot: 0, plan: '锋矢', stratagem: 1 })
  const tips = tactics(g)
  assert.ok(tips.some((a) => a.key === 'relic'))
  assert.ok(tips.some((a) => a.key === 'review'))
  const one = tips.find((a) => a.key === 'relic')!
  assert.ok(one.to.name === 'treasures' && one.to.id === 0 && one.to.slot !== undefined)
  g.act({ type: 'equip', id: 0, hero: one.to.slot, from: -1, replace: -1 })
  assert.ok(!tactics(g).some((a) => a.key === 'relic'))
  g.l.peace = g.w.now
  const foe = g.w.lords.guest
  foe.peace = g.w.now
  const id = neighbors[g.l.home][0]
  g.w.land[id] = { by: 'guest', fort: 0, since: g.w.now, develop: 0, until: 0 }
  g.act({ type: 'march', slot: 0, tile: g.l.home, kind: '征战', plan: '锋矢' }, 'guest')
  const visible = view(g.w, g.p.id)
  assert.equal(recommendations('war', visible, visible.players.lord)[0].key, 'danger')
  assert.equal(tactics(g)[0].until, g.w.players.guest.teams[0].order?.end)
})
test('守方战后推演保留攻方阵型，按守方战损、歼敌、胜场逐一复算 400 场', () => {
  const left = stageForce(5),
    right = stageForce(4)
  right.units[0].equipment = { id: 8, lv: 5 }
  const base = fight(left, right, '雨', '渡口', seeded(3))
  const note = debrief({
    time: 0,
    id: 1,
    kind: '守城',
    tile: 0,
    won: !base.win,
    defense: true,
    fight: base,
    text: '',
  })
  assert.equal(note.ours, base.rightHp)
  assert.deepEqual(note.us, base.right)
  assert.deepEqual(note.them, base.left)
  assert.ok(right.units.some((u) => u.id === note.pressure.hero))
  const snapshot = structuredClone(base)
  const comparison = forecast(left, right, base.weather, base.terrain, true)
  for (const row of comparison) {
    const outcomes = Array.from({ length: trials }, (_, i) =>
      fight(left, { ...right, plan: row.plan }, base.weather, base.terrain, seeded(mix(0x6cab13 + i * 3137))),
    )
    assert.equal(row.wins, outcomes.filter((r) => !r.win).length)
    assert.equal(
      row.loss,
      Math.round(outcomes.reduce((n, r) => n + troopCount(right) - r.rightHp, 0) / trials),
    )
    assert.equal(row.hits, Math.round(outcomes.reduce((n, r) => n + troopCount(left) - r.leftHp, 0) / trials))
  }
  assert.deepEqual(base, snapshot)
})
