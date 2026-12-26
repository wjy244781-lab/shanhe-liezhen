import { breakdown } from '../src/engine/replay'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fight, plans, makeUnit, forceValue, divide, troopCount } from '../src/engine/battle'
import { heroes, byName, bonds, techniques } from '../src/engine/roster'
import { seeded, type Weather, type Force, type LandKind } from '../src/engine/types'
import { stageForce, stageScene } from '../src/engine/war'
import { stageNames } from '../src/engine/economy'
function army(ids: number[], troops = 1800, lv = 1, formation = 0, manual = 0): Force {
  return {
    name: '试阵',
    plan: plans[formation],
    units: ids.map((n, i) => makeUnit(n, divide(troops, ids.length, i), lv, manual)),
    buff: 0,
    morale: 100,
  }
}
test('所有 600 名武将、战法、兵书和阵型的回放能复原最终兵力', (t) => {
  const rng = seeded(562),
    random = (n: number) => Math.floor(rng() * n)
  const pool = () => {
    const total = random(3) + 1,
      base = random(heroes.length)
    return army(
      Array.from({ length: total }, (_, i) => (base + i) % heroes.length),
      150 + random(12000),
      1 + random(40),
      random(plans.length),
      random(techniques.length),
    )
  }
  const weather: Weather[] = ['雨', '风', '晴', '雾']
  const fields: LandKind[] = ['丘陵', '沃野', '矿脉', '渡口', '帝都', '林地', '郡城', '要关']
  const skills = new Set<number>()
  let turns = 0
  for (let j = 0; j < 6000; j++) {
    const a = pool(),
      b = pool(),
      aa = structuredClone(a),
      bb = structuredClone(b)
    const f = fight(a, b, weather[j % 4], fields[random(fields.length)], rng)
    const all = [...a.units, ...Array(3 - a.units.length).fill(undefined), ...b.units]
    const hp = all.map((u) => u?.hp ?? 0)
    assert.ok(f.rounds.length > 0 && f.rounds.length <= 180)
    for (const act of f.rounds) {
      const hero = heroes[all[act.actor].id]
      assert.ok(hero)
      if (act.title === hero.skill) skills.add(hero.id)
      assert.ok(act.round >= 1 && act.round <= 10)
      for (const hit of act.hits) {
        assert.ok(all[hit.to])
        hp[hit.to] -= hit.amt
        assert.ok(Number.isInteger(hp[hit.to]) && hp[hit.to] >= 0 && hp[hit.to] <= all[hit.to].hp)
      }
    }
    const { stats, unattributed } = breakdown(f)
    assert.equal(unattributed, 0)
    for (let i = 0; i < hp.length; i++) assert.equal(stats[i].hp, hp[i])
    const sum = (k: keyof (typeof stats)[number]) => stats.reduce((n, s) => n + s[k], 0)
    assert.equal(sum('damage'), sum('suffered'))
    assert.equal(sum('damage') - sum('healed'), troopCount(a) + troopCount(b) - f.leftHp - f.rightHp)
    assert.equal(sum('shield') - sum('absorbed'), sum('guard'))
    assert.equal(sum('defeats'), all.filter((u, j) => u && !hp[j]).length)
    turns += f.rounds.length
    assert.equal(f.leftHp, hp[0] + hp[1] + hp[2])
    assert.equal(
      f.rightHp,
      hp.slice(3).reduce((a, b) => a + b, 0),
    )
    assert.deepEqual(a, aa)
    assert.deepEqual(b, bb)
    assert.equal(f.win, f.leftHp > 0 && f.leftHp / troopCount(a) > f.rightHp / troopCount(b))
  }
  t.diagnostic('6000 战，' + turns + ' 个回放事件，触发 ' + skills.size + ' 名武将的专属战法')
  assert.equal(skills.size, heroes.length)
})
test('初始阵容可稳定开局，演武末章有可行胜利阵容', (t) => {
  const novice = army([0, 3, 2], 1767, 1)
  const late = army([0, 1, 2], 9660, 40, 2, 4)
  late.buff = 35
  late.units.forEach((u) => {
    u.ability = 10
  })
  let total = 0
  for (let n = 0; n < stageNames.length; n++) {
    const foe = stageForce(n)
    const successes = Array.from(
      { length: 100 },
      (_, i) =>
        fight(n === 0 ? novice : late, foe, stageScene(n).weather, stageScene(n).terrain, seeded(i + n * 10))
          .win,
    ).filter(Boolean).length
    total += successes
    assert.ok(successes > 0, stageNames[n][0])
    if (n === 0) assert.ok(successes > 85)
    if (n === stageNames.length - 1)
      t.diagnostic(
        '末章高阶阵容 100 局胜 ' + successes + ' 局，战力 ' + forceValue(late) + ' / ' + forceValue(foe),
      )
  }
  assert.ok(total > 1600)
})
test('同一战局种子、相同阵容战况一致，改阵与兵书会改变战况', () => {
  const a = army([0, 3, 2]),
    b = army([6, 7, 48])
  const run = () => fight(a, b, '雾', '渡口', seeded(81))
  const f = run()
  assert.deepEqual(f, run())
  a.plan = '奇袭'
  assert.notDeepEqual(f.rounds, run().rounds)
  a.units[0].manual = 4
  assert.equal(run().rounds[0].actor, 0)
  assert.ok(bonds([0, 1, byName['张飞']]).includes('五虎扬威'))
  assert.ok(bonds([8, 1, 11]).includes('桃园故交'))
})
test('护盾精确吸收，持续灼烧计入施计者；旧记录按未归属处理', () => {
  const a = army([5, 14], 3400, 8, 2, 4),
    b = army([9, 30, 6], 5100, 8, 2, 4)
  let absorbed = 0,
    burn = 0
  for (let i = 1; i <= 40; i++) {
    const f = fight(a, b, '晴', '渡口', seeded(i))
    const actual = breakdown(f)
    const fire = f.rounds.filter((t) => t.title === '灼烧')
    for (const turn of fire) {
      assert.ok(turn.source === 0 || turn.source === 1)
      assert.ok(turn.actor >= 3)
      turn.source = undefined
    }
    const old = breakdown(f)
    assert.equal(
      old.unattributed,
      fire.reduce((s, r) => s + r.hits[0].amt, 0),
    )
    burn += old.unattributed
    absorbed += actual.stats.reduce((s, t) => s + t.absorbed, 0)
  }
  assert.ok(absorbed > 0 && burn > 0)
})

test('横索在渡口或雨天能制敌，飞羽在风天追加一箭，据险随地形增强', () => {
  const run = (name: string, weather: Weather, terrain: LandKind) => {
    const a = army([byName[name]], 1000, 15, 4, 4),
      b = army([byName.潘凤, byName.赵云, byName.傅巽], 15000, 1, 1)
    const f = fight(a, b, weather, terrain, () => 0.91)
    const first = f.rounds[0]
    assert.equal(first.actor, 0)
    assert.equal(first.title, heroes[byName[name]].skill)
    return f.rounds
  }
  for (const [weather, terrain, stun] of [
    ['晴', '渡口', true],
    ['雨', '沃野', true],
    ['晴', '丘陵', false],
    ['雾', '林地', false],
  ] as const) {
    const turns = run('蔡瑁', weather, terrain)
    const h = turns[0].hits[0]
    const reply = turns.find((t) => t.actor === h.to)!
    assert.equal(h.note, stun ? '眩晕·虚弱' : '虚弱')
    assert.equal(reply.title === '受制', stun)
    assert.equal(h.to, 5)
  }
  const calm = run('荀灌', '晴', '丘陵')[0],
    gust = run('荀灌', '风', '丘陵')[0]
  assert.equal(calm.hits.length, 2)
  assert.equal(gust.hits.length, 3)
  assert.equal(gust.hits[2].note, '乘风')
  const field = run('黄祖', '晴', '沃野')[0].hits[0].shield!
  for (const terrain of ['丘陵', '要关', '郡城', '州府', '帝都'] as const)
    assert.ok(run('黄祖', '晴', terrain)[0].hits[0].shield! > field)
})

test('碎壁针对盾阵，借势夺取敌方振奋，同袍对不足半兵者额外施盾', () => {
  const respond = (name: string, foe: string, m = 2300) => {
    const a = army([byName[name]], 2000, 1, 1, 4),
      b = army([byName[foe]], m, 40, 4, 4)
    const turns = fight(a, b, '晴', '矿脉', () => 0.91).rounds
    assert.equal(turns[1].title, heroes[byName[name]].skill)
    return turns[1].hits
  }
  const breakHit = respond('潘凤', '黄祖')[0]
  assert.ok(breakHit.absorbed! > 0)
  assert.equal(breakHit.note, '碎壁·破甲')
  assert.deepEqual(
    respond('傅巽', '张羡').map((h) => h.note),
    ['夺势', '振奋'],
  )
  assert.deepEqual(
    respond('王荣', '张羡').map((h) => h.note),
    ['恢复'],
  )
  const relief = respond('王荣', '张羡', 4400)
  assert.ok(relief[0].amt < 0 && relief[1].shield! > 0)
  const first = (name: string) =>
    fight(army([byName[name]], 1000, 15, 4, 4), army([byName.张羡], 4000, 1, 1), '晴', '矿脉', () => 0.91)
      .rounds[0].hits
  assert.equal(first('潘凤')[0].note, '破甲')
  assert.deepEqual(
    first('傅巽').map((h) => h.note),
    ['', '振奋'],
  )
})
