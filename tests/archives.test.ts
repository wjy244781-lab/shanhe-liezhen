import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play, epoch } from './simulation'
import { validateSolo } from '../src/engine/save'
import { createWorld, advance, availableBases } from '../src/engine/world'
import { neighbors, starts, spawnOptions, weather, wetDuration } from '../src/engine/map'
import { income, accrue } from '../src/engine/economy'
import type { World } from '../src/engine/types'

test('八州自选起点，十一个真人席位可用，离线保存的世界可恢复', () => {
  for (const home of starts) {
    const w = createWorld('lord', '江夏', epoch, 389, 'solo', '初平', home)
    assert.equal(w.lords.lord.home, home)
    assert.equal(availableBases(w).length, 10)
    assert.ok(availableBases(w).every((n) => spawnOptions.includes(n)))
    assert.equal(validateSolo(JSON.parse(JSON.stringify(w))).lords.lord.home, home)
  }
})
test('拒绝损坏时间和越界引用，先检查后推进，原存档完整', () => {
  const g = new Play()
  g.act({ type: 'challenge', slot: 0, stage: 0, plan: '锋矢' })
  g.act({ type: 'build', kind: 'farm' })
  g.act({ type: 'march', kind: '征战', tile: neighbors[g.l.home][0], plan: '锋矢', slot: 0 })
  const file = JSON.stringify(g.w)
  const edits: ((w: World) => void)[] = [
    (w) => {
      w.holdAt = epoch - 1
    },
    (w) => {
      w.aiAt = Infinity
    },
    (w) => {
      w.players.lord.teams[0].order!.end = 0
    },
    (w) => {
      w.players.lord.teams[0].order!.path = [99999]
    },
    (w) => {
      w.players.lord.works[0].ends = NaN
    },
    (w) => {
      w.lords.lord.guild = 'constructor'
    },
    (w) => {
      w.players.lord.roster[0].manual = 99
    },
    (w) => {
      w.players.lord.reports[0].fight!.rounds[0].actor = 1000
    },
    (w) => {
      w.players.lord.teams[2].ids = [0]
    },
    (w) => {
      w.players.lord.tech = []
    },
    (w) => {
      w.players.lord.stock.book = -1
    },
    (w) => {
      w.players.lord.draws = [{ id: -1, time: 1, banner: '', fresh: true }]
    },
    (w) => {
      w.leagues['g1'].owner = 'missing'
    },
    (w) => {
      w.players.lord.roster[0].dress = 'paint'
    },
    (w) => {
      w.mode = 'online'
    },
    (w) => {
      w.players.lord.roster[0].lv = 200
    },
  ]
  for (const edit of edits) {
    const w = JSON.parse(file)
    edit(w)
    assert.throws(() => validateSolo(w), edit.toString())
  }
  const saved = validateSolo(JSON.parse(file))
  assert.equal(file, JSON.stringify(g.w))
  advance(saved, saved.now + 40000)
  assert.equal(saved.players.lord.reports[0].won, true)
  assert.equal(saved.players.lord.built.farm, 2)
  validateSolo(JSON.parse(JSON.stringify(saved)))
})
test('离线粮草跨过雨季按真实时长结算，推进频率不改变收益', () => {
  const fast = new Play(),
    normal = new Play()
  for (const g of [fast, normal]) g.w.aiAt = epoch + 86400000
  const ms = 23 * 60000
  assert.equal(wetDuration(fast.w, ms), 3 * 60000)
  assert.equal(wetDuration(fast.w, ms + 24 * 60000), 7 * 60000)
  const expected =
    fast.p.stock.grain + 20 * income(fast.w, fast.p, false).grain + 3 * income(fast.w, fast.p, true).grain
  fast.wait(ms)
  for (let t = 0; t < ms; t += 1500) normal.wait(1500)
  assert.ok(Math.abs(fast.p.stock.grain - normal.p.stock.grain) < 0.0001)
  assert.ok(Math.abs(expected - normal.p.stock.grain) < 0.0001)
  assert.equal(weather(normal.w), '雨')
  assert.equal(wetDuration(normal.w, 180000), 60000)
  const part = structuredClone(normal.w)
  accrue(part, part.players.lord, 180000)
  normal.wait(180000)
  assert.ok(Math.abs(normal.p.stock.grain - part.players.lord.stock.grain) < 0.0001)
})
test('已结算对局可以封存，读取后不重复发奖', () => {
  const g = new Play()
  g.wait(8 * 86400000)
  const finished = validateSolo(JSON.parse(JSON.stringify(g.w)))
  assert.equal(finished.holdAt, 0)
  assert.ok(finished.finished)
  const jade = g.p.stock.jade
  advance(finished, finished.now + 86400000)
  assert.equal(finished.players.lord.stock.jade, jade)
})
