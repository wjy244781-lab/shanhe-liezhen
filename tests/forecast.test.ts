import { test } from 'node:test'
import assert from 'node:assert/strict'
import { forecast, trials } from '../src/engine/forecast'
import { plans, fight, troopCount } from '../src/engine/battle'
import { seeded } from '../src/engine/types'
import { mix } from '../src/engine/roster'
import { stageScene, stageForce, forceOf, garrison, travel, recentIntel } from '../src/engine/war'
import { tiles, weather } from '../src/engine/map'
import { Play } from './simulation'

test('五阵推演分别与八十场正式战斗结算逐项一致，且不改变部队或战局', () => {
  const game = new Play()
  const before = structuredClone(game.w)
  const own = forceOf(game.w, game.p, 0, 88)
  const original = structuredClone(own)
  const foe = stageForce(4)
  const rivals = structuredClone(foe)
  const scene = stageScene(4)
  const rows = forecast(own, foe, scene.weather, scene.terrain)
  assert.deepEqual(new Set(rows.map((r) => r.plan)), new Set(plans))
  assert.deepEqual(forecast({ ...own, plan: '雁行' }, foe, scene.weather, scene.terrain), rows)
  for (const [i, r] of rows.entries()) {
    const replays = Array.from({ length: trials }, (_, n) =>
      fight({ ...own, plan: r.plan }, foe, scene.weather, scene.terrain, seeded(mix(0x6cab13 + n * 3137))),
    )
    const losses = replays.map((b) => troopCount(b.left) - b.leftHp).sort((a, b) => a - b)
    assert.equal(r.wins, replays.filter((b) => b.win).length)
    assert.equal(r.loss, Math.round(losses.reduce((t, n) => n + t, 0) / trials))
    assert.equal(
      r.hits,
      Math.round(replays.reduce((n, b) => n + troopCount(b.right) - b.rightHp, 0) / trials),
    )
    assert.equal(r.low, losses[8])
    assert.equal(r.high, losses[71])
    assert.ok(r.low >= 0 && r.high <= troopCount(own) && r.high >= r.low)
    if (i) assert.ok(rows[i - 1].wins > r.wins || (rows[i - 1].wins === r.wins && rows[i - 1].loss <= r.loss))
  }
  assert.deepEqual(game.w, before)
  assert.deepEqual(original, own)
  assert.deepEqual(rivals, foe)
})
test('侦察快照可用于试阵，重复查看不改变下一场实际战斗', () => {
  const a = new Play(),
    b = new Play(),
    n = a.l.home + 1
  a.march(n, '侦察')
  b.march(n, '侦察')
  const scout = recentIntel(a.p, n, a.w.now)
  assert.ok(scout?.recon)
  const t = tiles[n],
    tr = travel(a.w, a.p, 0, n, '征战')!
  assert.deepEqual(scout.recon, garrison(a.w, t))
  const forecastTime = weather(a.w, a.w.now + tr.duration)
  const army = forceOf(a.w, a.p, 0, tr.morale)
  const saved = structuredClone(a.w)
  const table = forecast(army, scout.recon, forecastTime, t.kind)
  assert.deepEqual(forecast({ ...army, units: [] }, scout.recon, forecastTime, t.kind), [])
  assert.deepEqual(forecast(army, { ...scout.recon, units: [] }, forecastTime, t.kind), [])
  assert.deepEqual(a.w, saved)
  const first = a.march(n, '征战', table[0].plan)
  const control = b.march(n, '征战', table[0].plan)
  assert.equal(first.fight?.weather, forecastTime)
  assert.deepEqual(first, control)
})
