import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play } from './simulation'
import { addOfficer } from '../src/engine/economy'
import { finish } from '../src/engine/world'
import { validateSolo } from '../src/engine/save'
import { forceOf } from '../src/engine/war'
import { inheritTreasures } from '../src/engine/treasures'
import { stylesFor, stylePrice } from '../src/engine/recruit'
import { heroes, costumeNames } from '../src/engine/roster'
import { calendar, raiment, silkWallet, validDress } from '../src/engine/solar'

const challenge = (stage: number) => ({ type: 'challenge', slot: 0, stage, plan: '锋矢', stratagem: 1 })
const wear = (id = 0, style = 'solar', buy = true) => ({ type: 'style', id, style, buy })
function veteran(stage = 0) {
  const g = new Play()
  g.p.stage = stage
  g.p.chapters = Array.from({ length: stage }, (_, i) => i)
  for (const id of g.p.teams[0].ids) Object.assign(g.p.roster[id], { lv: 40, ability: 10, rank: 5 })
  g.p.teams[0].troops = 29000
  inheritTreasures(g.p)
  return g
}

test('二十四节气顺序、独立衣装编号、武将适用范围与货币', () => {
  assert.equal(
    calendar.map((t) => t.term).join(''),
    '立春雨水惊蛰春分清明谷雨立夏小满芒种夏至小暑大暑立秋处暑白露秋分寒露霜降立冬小雪大雪冬至小寒大寒',
  )
  assert.equal(new Set(calendar.map((t) => t.id)).size, 24)
  assert.equal(new Set(calendar.map((t) => t.title)).size, 24)
  for (const t of calendar) {
    assert.ok(t.line.length && t.title.length === 4 && !costumeNames.includes(t.title))
    assert.ok(heroes[t.id] && raiment(t.id) === t)
    assert.equal(stylesFor(t.id).at(-1)?.label, t.title)
  }
  for (const h of heroes) {
    assert.equal(stylesFor(h.id).length, h.id < 24 ? 5 : 4)
    assert.equal(validDress(h.id, 'solar'), h.id < 24)
  }
  assert.equal(raiment(0)?.title, '青雷破晓')
  assert.deepEqual(stylePrice(0, 'solar'), {})
  assert.deepEqual(stylePrice(0, 'paint'), { jade: 1280 })
  assert.deepEqual(stylePrice(0, 'foil'), { badge: 20 })
  assert.deepEqual(stylePrice(0, 'ink'), { jade: 360 })
})

test('首通与补星发笺，重战不重复发笺，无越权解锁或二次扣笺，战报按开战时装束回放', () => {
  const g = veteran()
  assert.equal(silkWallet(g.p).available, 0)
  assert.throws(() => g.act(wear()), /绣笺不足/)
  assert.throws(() => g.act(wear(0, 'solar', false)), /请先解锁/)
  const notOwned = calendar.find((t) => !g.p.roster[t.id])!
  assert.throws(() => g.act(wear(notOwned.id)), /请先招募/)
  addOfficer(g.p, 24)
  assert.throws(() => g.act(wear(24)))
  g.act(challenge(0))
  assert.equal(g.p.reports[0].silk, 1)
  assert.equal(g.p.reports[0].merit, 3)
  assert.match(g.p.reports[0].text, /绣笺 ×1/)
  const balance = structuredClone(g.p.stock)
  const before = forceOf(g.w, g.p, 0)
  g.act(wear())
  const after = forceOf(g.w, g.p, 0)
  assert.deepEqual(after, {
    ...before,
    units: before.units.map((u) => (u.id === 0 ? { ...u, dress: 'solar' } : u)),
  })
  assert.equal(g.p.roster[0].dress, 'solar')
  assert.deepEqual(g.p.stock, balance)
  assert.deepEqual(silkWallet(g.p), { earned: 1, spent: 1, available: 0, stars: 3, next: 1 })
  g.act(wear(0, ''))
  g.act(wear(0, 'solar', false))
  g.act(wear())
  assert.deepEqual(g.p.roster[0].styles, ['solar'])
  assert.equal(silkWallet(g.p).available, 0)
  addOfficer(g.p, 1)
  assert.throws(() => g.act(wear(1)), /绣笺不足/)
  g.act(challenge(0))
  assert.equal(g.p.reports[0].silk, undefined)
  assert.equal(g.p.reports[0].fight!.left.units.find((u) => u.id === 0)?.dress, 'solar')
  g.act(wear(0, ''))
  assert.equal(g.p.reports[0].fight!.left.units.find((u) => u.id === 0)?.dress, 'solar')
  assert.equal(g.p.reports[1].fight!.left.units.find((u) => u.id === 0)?.dress, '')
  g.act(challenge(1))
  assert.equal(g.p.reports[0].silk, 2)
  assert.equal(silkWallet(g.p).available, 2)
  g.act(wear(1))
  validateSolo(structuredClone(g.w))
  const a = veteran(1)
  assert.equal(silkWallet(a.p).available, 0)
  a.act(challenge(0))
  assert.equal(a.p.reports[0].silk, 1)
  assert.equal(silkWallet(a.p).available, 1)
})

test('旧版星数自动入账，二十四件可集齐，换季保留，合法四件并存', () => {
  const g = veteran(24)
  delete g.p.treasures
  delete g.p.merits
  assert.deepEqual(silkWallet(g.p), { earned: 12, spent: 0, available: 12, stars: 24, next: 2 })
  inheritTreasures(g.p)
  g.p.merits!.fill(2)
  assert.equal(silkWallet(g.p).earned, 24)
  for (const t of calendar) {
    addOfficer(g.p, t.id)
    g.act(wear(t.id))
  }
  g.p.merits!.fill(3)
  g.p.stock.jade = 2500
  g.p.stock.badge = 200
  for (const s of ['paint', 'ink', 'foil', 'solar']) g.act(wear(0, s))
  assert.equal(g.p.roster[0].styles.length, 4)
  assert.deepEqual(silkWallet(g.p), { earned: 24, spent: 24, available: 0, stars: 72, next: 0 })
  validateSolo(structuredClone(g.w))
  finish(g.w, g.p.id, '一统')
  g.act({ type: 'nextSeason' })
  assert.equal(g.p.stage, 0)
  assert.equal(g.p.roster[0].dress, 'solar')
  assert.deepEqual(silkWallet(g.p), { earned: 24, spent: 24, available: 0, stars: 72, next: 0 })
  validateSolo(structuredClone(g.w))
})

test('存档校验拒绝透支绣笺、重复记账、越界武将和不存在的战报外观', () => {
  const g = veteran()
  g.p.roster[0].styles = ['solar']
  assert.throws(() => validateSolo(structuredClone(g.w)), /星级/)
  g.p.roster[0].styles = ['ink', 'ink']
  assert.throws(() => validateSolo(structuredClone(g.w)), /将册/)
  g.p.roster[0].styles = []
  addOfficer(g.p, 24)
  g.p.roster[24].styles = ['solar']
  assert.throws(() => validateSolo(structuredClone(g.w)), /将册/)
  g.p.roster[24].styles = []
  g.act(challenge(0))
  g.p.reports[0].silk = 3
  assert.throws(() => validateSolo(structuredClone(g.w)))
  g.p.reports[0].silk = 1
  const unit = g.p.reports[0].fight!.left.units[0]
  unit.id = 24
  unit.dress = 'solar'
  assert.throws(() => validateSolo(structuredClone(g.w)))
})
