import { test } from 'node:test'
import assert from 'node:assert/strict'
import { heroes, arts, byName, type SkillKind } from '../src/engine/roster'
import { makeUnit, fight } from '../src/engine/battle'
import type { Force, Weather, LandKind } from '../src/engine/types'

function cast(kind: SkillKind, weather: Weather = '晴', terrain: LandKind = '林地', size = 3) {
  const officer = heroes.find((h) => arts[h.art].kind === kind)!
  const left: Force = {
    name: '攻',
    plan: '奇袭',
    buff: 0,
    morale: 100,
    units: [makeUnit(officer.id, 1100, 30, 4)],
  }
  const right: Force = {
    name: '守',
    plan: '方圆',
    buff: 0,
    morale: 100,
    units: [byName.关平, byName.孙权, byName.牛金].slice(0, size).map((id) => makeUnit(id, 3200, 1)),
  }
  const log = fight(left, right, weather, terrain, () => 0.65)
  const first = log.rounds[0]
  assert.equal(first.actor, 0)
  assert.equal(first.title, officer.skill)
  return first.hits
}
test('三十种战法均能由先登首合发动，并执行各自的目标规则', () => {
  for (const skill of arts) assert.ok(cast(skill.kind).length)
  const targets = (kind: SkillKind, n = 3) => cast(kind, '晴', '林地', n).map((h) => h.to)
  assert.deepEqual(targets('flank'), [3, 5])
  assert.deepEqual(targets('flank', 1), [3, 3, 3])
  assert.deepEqual(targets('capture'), [4])
  assert.deepEqual(targets('divine'), [3, 0])
  assert.deepEqual(targets('remedy'), [0, 0])
  assert.deepEqual(targets('drum'), [0, 0, 3])
  assert.deepEqual(targets('patrol'), [0, 3])
  assert.deepEqual(targets('fury'), [3, 0])
  assert.deepEqual(targets('cleanse'), [0, 0])
  assert.deepEqual(
    cast('feint').map((h) => h.note),
    ['虚弱', '眩晕'],
  )
  assert.deepEqual(targets('ballista'), [3, 4, 5])
  assert.equal(cast('ballista')[2].note, '破甲')
})
test('水攻在雨天或渡口增强，暴雨中火矢受抑，三军各自正确命中', () => {
  const damage = (weather: Weather, site: LandKind) => cast('flood', weather, site).map((r) => r.amt)
  const clear = damage('晴', '丘陵'),
    wet = damage('雨', '丘陵')
  assert.ok(wet.every((n, i) => n > clear[i]))
  assert.deepEqual(damage('晴', '渡口'), damage('雨', '渡口'))
  assert.equal(cast('brand')[0].to, 5)
  assert.ok(cast('brand', '晴')[0].amt > cast('brand', '雨')[0].amt)
  assert.equal(cast('brand')[0].note, '灼烧')
})
