import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play } from './simulation'
import { fight, rating, makeUnit, troopCount } from '../src/engine/battle'
import { stageNames, stageReward } from '../src/engine/economy'
import { episodes, battlePlan, grade, spoils } from '../src/engine/episodes'
import { forceOf, stageScene, stageForce, assault } from '../src/engine/war'
import { finish } from '../src/engine/world'
import { validateSolo } from '../src/engine/save'
import { heroes, arts, mix } from '../src/engine/roster'
import {
  historyMark,
  inheritTreasures,
  equipped,
  affix,
  statsOf,
  treasures,
  traits,
  potency,
  refineCost,
} from '../src/engine/treasures'
import { seeded, type Cost, type Equipment, type Force, type Player } from '../src/engine/types'
import { neighbors, tiles } from '../src/engine/map'

const attack = (stage = 0, stratagem = 0) => ({ type: 'challenge', slot: 0, stage, plan: '锋矢', stratagem })
const equip = (id: number, hero: number, from = -1, replace = -1) => ({
  type: 'equip',
  id,
  hero,
  from,
  replace,
})
function veteran(n = 0) {
  const g = new Play()
  g.p.stage = n
  g.p.chapters = Array.from({ length: n }, (_, i) => i)
  for (const id of g.p.teams[0].ids) Object.assign(g.p.roster[id], { lv: 40, ability: 10, rank: 5 })
  g.p.teams[0].troops = 29000
  inheritTreasures(g.p)
  return g
}
test('24 关联动校验，每关三种军议均有区别且预览与实际战斗输入一致', () => {
  assert.equal(episodes.length, stageNames.length)
  assert.equal(treasures.length, stageNames.length)
  assert.equal(new Set(treasures.map((t) => t.name)).size, 24)
  const effects = new Set<string>()
  for (let stage = 0; stage < stageNames.length; stage++) {
    const scenarios = new Set<string>()
    const g = veteran(stage)
    const left = forceOf(g.w, g.p, 0),
      right = stageForce(stage),
      orig = stageScene(stage)
    const snapshot = structuredClone([left, right, orig])
    for (let k = 0; k <= 2; k++) {
      const { mine, foe, scene, chosen } = battlePlan(stage, k, left, right, orig)
      if (k) effects.add(chosen.key)
      scenarios.add(JSON.stringify([mine, foe, scene]))
      assert.deepEqual([left, right, orig], snapshot)
      const individual = veteran(stage)
      const log = fight(
        mine,
        foe,
        scene.weather,
        scene.terrain,
        seeded(mix(individual.w.serial + 173 * stage + individual.w.seed)),
      )
      individual.act(attack(stage, k))
      const report = individual.p.reports[0]
      assert.equal(report.stratagem, k)
      assert.deepEqual(report.fight, log)
      assert.equal(report.merit, grade(log))
      assert.ok(log.win)
      assert.equal(report.treasure, stage)
      assert.equal(individual.p.treasures?.length, stage + 1)
      assert.equal(individual.p.stage, stage + 1)
      validateSolo(structuredClone(individual.w))
    }
    assert.equal(scenarios.size, 3, stageNames[stage][0])
  }
  assert.equal(effects.size, 12)
})
test('星级按实际余兵与合数计算，二星三星可补领，只有当季首通发放基础物资', () => {
  const g = veteran()
  const r = fight(stageForce(0), stageForce(1), '晴', '沃野', seeded(1))
  const check = (leftHp: number, n: number, win = true) =>
    grade({ ...r, win, leftHp, rounds: [{ ...r.rounds[0], round: n }] })
  assert.equal(troopCount(r.left), 840)
  assert.equal(check(503, 6), 1)
  assert.equal(check(504, 6), 2)
  assert.equal(check(300, 5), 2)
  assert.equal(check(504, 5), 3)
  assert.equal(check(840, 1, false), 0)
  const loot: Cost = {}
  assert.equal(spoils(g.p, 0, 1, loot)?.id, 0)
  assert.deepEqual(loot, {})
  assert.equal(spoils(g.p, 0, 2, loot), undefined)
  assert.deepEqual(loot, { jade: 80 })
  assert.equal(spoils(g.p, 0, 1, loot), undefined)
  assert.equal(historyMark(g.p, 0), 2)
  g.p.stage = 1
  g.p.chapters = [0]
  const before = structuredClone(g.p)
  g.act(attack())
  assert.equal(historyMark(g.p, 0), 3)
  assert.equal(g.p.stock.badge, before.stock.badge + 8)
  assert.equal(g.p.stock.jade, before.stock.jade)
  assert.equal(g.p.orders, before.orders)
  assert.equal(g.p.teams[0].troops, before.teams[0].troops)
  assert.deepEqual(g.p.roster, before.roster)
  assert.deepEqual(g.p.reports[0].loot, { badge: 8 })
  assert.equal(g.p.reports[0].treasure, undefined)
  const stock = structuredClone(g.p.stock)
  g.act(attack(0, 2))
  assert.deepEqual(g.p.stock, stock)
  assert.deepEqual(g.p.reports[0].loot, {})
  g.act(equip(0, 0))
  g.act({ type: 'refine', id: 0, lv: 1 })
  finish(g.w, g.p.id, '一统')
  g.act({ type: 'nextSeason' })
  assert.equal(g.p.stage, 0)
  assert.deepEqual(g.p.treasures, [{ id: 0, lv: 2, holder: 0 }])
  assert.equal(historyMark(g.p, 0), 3)
  validateSolo(structuredClone(g.w))
  g.act(attack(0, 1))
  assert.equal(g.p.stage, 1)
  assert.deepEqual(g.p.reports[0].loot, stageReward(0))
  assert.equal(g.p.treasures?.length, 1)
  assert.equal(g.p.reports[0].treasure, undefined)
  assert.equal(historyMark(g.p, 0), 3)
})
test('军议非法值或落败不能额外得到星奖，军令校验不影响已通过的复盘', () => {
  const g = new Play()
  const count = g.p.orders
  for (const n of [3, -1, 0.5, '1', null]) assert.throws(() => g.act({ ...attack(), stratagem: n }), /范围/)
  assert.equal(g.p.orders, count)
  assert.throws(() => g.act(attack(2)), /前置/)
  assert.throws(() => g.act(equip(0, 0)), /通关/)
  g.p.teams[0].troops = 100
  g.act(attack(0, 1))
  assert.equal(g.p.stage, 0)
  assert.equal(g.p.reports[0].merit, 0)
  assert.equal(g.p.treasures, undefined)
  assert.equal(g.p.orders, count - 1)
  const v = veteran(1)
  v.p.orders = 0
  assert.throws(() => v.act(attack(1)), /军令/)
  v.act(attack())
  assert.equal(v.p.orders, 0)
})
test('宝物易主校验原持有者和被替换者，校验在途与驻防，精炼开销与战报快照独立', () => {
  const g = veteran(2)
  g.act(equip(0, 0))
  assert.throws(() => g.act(equip(0, 2)), /佩戴者已变化/)
  assert.throws(() => g.act(equip(1, 0)), /宝物已变化/)
  assert.throws(() => g.act(equip(1, 599)), /尚未招募/)
  g.act(equip(1, 2))
  g.act(equip(0, 2, 0, 1))
  assert.equal(equipped(g.p, 0), undefined)
  assert.deepEqual(equipped(g.p, 2), { id: 0, lv: 1 })
  assert.equal(g.p.treasures?.[1].holder, undefined)
  g.act(attack())
  const recorded = g.p.reports[0].fight!.left.units.find((u) => u.id === 2)!
  assert.deepEqual(recorded.equipment, { id: 0, lv: 1 })
  for (let lv = 1; lv <= 4; lv++) {
    const before = structuredClone(g.p.stock),
      cost = refineCost(lv)
    g.act({ type: 'refine', id: 0, lv })
    assert.throws(() => g.act({ type: 'refine', id: 0, lv }), /已更新/)
    assert.equal(g.p.stock.coin, before.coin - cost.coin!)
    assert.equal(g.p.stock.book, before.book - cost.book!)
    assert.equal(g.p.stock.iron, before.iron - cost.iron!)
  }
  assert.throws(() => g.act({ type: 'refine', id: 0, lv: 5 }), /满级/)
  assert.deepEqual(g.p.reports[0].fight!.left.units.find((u) => u.id === 2)?.equipment, { id: 0, lv: 1 })
  g.p.teams[0].guard = g.l.home
  assert.throws(() => g.act({ type: 'unequip', id: 0, from: 2 }), /召回/)
  assert.throws(() => g.act(equip(1, 0)), /召回/)
  delete g.p.teams[0].guard
  g.act({ type: 'unequip', id: 0, from: 2 })
  g.act(equip(1, 0))
  g.p.stock.book = 0
  const initial = structuredClone(g.p.stock)
  assert.throws(() => g.act({ type: 'refine', id: 1, lv: 1 }), /不足/)
  assert.deepEqual(g.p.stock, initial)
  const tile = neighbors[g.l.home].find((n) => !tiles[n].blocked && tiles[n].lv === 1)!
  g.act({ type: 'march', kind: '征战', tile, slot: 0, plan: '锋矢' })
  assert.throws(() => g.act({ type: 'refine', id: 1, lv: 1 }), /召回/)
  assert.throws(() => g.act(equip(0, 0, -1, 1)), /召回/)
})
test('六种特性实战结算，面板两项加值和攻城增量随精炼更新', () => {
  for (const t of traits) assert.equal(treasures.filter((item) => item.trait === t).length, 4)
  for (const t of treasures) {
    const base = makeUnit(0, 5000, 32),
      normal = rating(base)
    for (let lv = 1; lv <= 5; lv++) {
      const gear = { id: t.id, lv },
        bonus = statsOf(gear),
        result = rating({ ...base, equipment: gear })
      assert.equal(bonus[t.main], 3 + lv * 2)
      assert.equal(bonus[t.minor], 1 + lv)
      assert.equal(Object.values(bonus).filter(Boolean).length, 2)
      assert.equal(result[t.main], normal[t.main] + bonus[t.main])
      assert.ok(potency(gear, t.trait) > 0)
      assert.ok(affix(gear).length > 5)
    }
  }
  const g = veteran(24),
    wall = () => assault(g.p, g.p.teams[0], '冲车'),
    normal = wall()
  g.act(equip(7, 0))
  assert.equal(wall() - normal, 8)
  g.act({ type: 'refine', id: 7, lv: 1 })
  assert.equal(wall() - normal, 12)
  const side = (id: number, equipment?: Equipment, manual = 0): Force => ({
    name: '试阵',
    morale: 100,
    buff: 0,
    plan: '冲车',
    units: [{ ...makeUnit(id, 5000, 1, manual), equipment }],
  })
  const hit = (a: Force, b: Force, n = 0.8) => fight(a, b, '晴', '营寨', () => n).rounds[0]
  const same = side(0)
  assert.ok(hit(side(0, { id: 2, lv: 5 }), same).hits[0].amt > hit(same, same).hits[0].amt)
  assert.ok(hit(same, side(0, { id: 3, lv: 5 })).hits[0].amt < hit(same, same).hits[0].amt)
  assert.equal(hit(same, side(0, { id: 5, lv: 5 })).actor, 3)
  assert.equal(hit(same, same, 0.39).title, '普攻')
  assert.notEqual(hit(side(0, { id: 1, lv: 5 }), same, 0.39).title, '普攻')
  const shield = heroes.findIndex((h) => arts[h.art].kind === 'guard')
  assert.ok(
    hit(side(shield, { id: 0, lv: 5 }, 4), side(shield)).hits[0].shield! >
      hit(side(shield, undefined, 4), side(shield)).hits[0].shield!,
  )
})
test('旧档仅补本季首通物件和一星记录，异常宝物、星级与战斗快照拒绝导入', () => {
  const g = veteran(5)
  delete g.p.treasures
  delete g.p.merits
  const converted = validateSolo(structuredClone(g.w))
  assert.deepEqual(converted.players.lord.merits, [1, 1, 1, 1, 1])
  assert.equal(converted.players.lord.treasures?.length, 5)
  g.act(equip(0, 0))
  g.act(attack(0))
  const clean = validateSolo(JSON.parse(JSON.stringify(g.w)))
  const corrupt = (edit: (a: Player) => void) => {
    const clone = structuredClone(clean)
    edit(clone.players.lord)
    assert.throws(() => validateSolo(clone), /宝物|佩戴|战报/)
  }
  corrupt((p) => {
    p.treasures![1].id = 0
  })
  corrupt((p) => {
    p.treasures![1].holder = 0
  })
  corrupt((p) => {
    p.treasures![0].holder = 599
  })
  corrupt((p) => {
    p.treasures![0].lv = 6
  })
  corrupt((p) => {
    delete p.merits
  })
  corrupt((p) => {
    p.merits![0] = 4
  })
  corrupt((p) => {
    p.merits!.pop()
  })
  corrupt((p) => {
    p.reports[0].merit = 4
  })
  corrupt((p) => {
    p.reports[0].fight!.left.units[0].equipment!.id = 24
  })
  corrupt((p) => {
    p.reports[0].stratagem = 3
  })
})
