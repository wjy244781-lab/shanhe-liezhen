import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateSolo } from '../src/engine/save'
import { heroes, links, arts, byName, pools } from '../src/engine/roster'
import { volumeStatus, volumes, shelfSize } from '../src/engine/albums'
import { addOfficer } from '../src/engine/economy'
import { seasonLength } from '../src/engine/world'
import { garrison } from '../src/engine/war'
import { tiles } from '../src/engine/map'
import { Play } from './simulation'

test('四十六卷覆盖全图鉴，旧版编号和画册位置保持，守军按星级抽取', () => {
  assert.equal(volumes.length, 46)
  assert.equal(shelfSize, 138)
  assert.equal(arts.length, 36)
  assert.equal(links.length, 66)
  assert.equal(new Set(links.map((l) => l.name)).size, links.length)
  assert.equal(byName.董承, 359)
  assert.equal(byName.赵云, 0)
  assert.equal(byName.司马徽, 360)
  assert.equal(byName.潘岳, 503)
  assert.equal(byName.蔡瑁, 504)
  assert.equal(byName.荀灌, 599)
  const all = volumes.flatMap((v) => v.members)
  assert.deepEqual(all, heroes)
  for (const v of volumes) {
    assert.equal(v.thresholds.at(-1), v.members.length)
    assert.equal(new Set(v.thresholds).size, 3)
    assert.ok(v.story && v.title)
  }
  const g = new Play()
  const seen = new Set<number>()
  for (const t of tiles) {
    if (t.blocked || g.w.land[t.id]) continue
    const grade = t.lv >= 8 ? 5 : t.lv >= 5 ? 4 : 3
    for (const u of garrison(g.w, t).units) {
      assert.equal(heroes[u.id].rarity, grade)
      if (u.id >= 360) seen.add(grade)
    }
  }
  assert.deepEqual([...seen].sort(), [3, 4, 5])
  assert.equal(pools[2].includes(byName.马钧), true)
})
test('画册只按持有的不同人物计数，三档领取不可跳级、重复或跨季重领', () => {
  const g = new Play()
  const claim = (step: number, index = 0) => g.act({ type: 'album', step, index })
  assert.equal(g.p.albums, undefined)
  assert.equal(volumeStatus(g.p, 0).owned, 3)
  const old = g.p.stock.jade
  for (const [step, index] of [
    [1, 0],
    [3, 0],
    [0, -1],
    [0, volumes.length],
    [0, 30],
    [0.5, 0],
  ])
    assert.throws(() => claim(step, index))
  assert.equal(g.p.stock.jade, old)
  assert.deepEqual(claim(0).rewards, { jade: 80 })
  assert.equal(g.p.stock.jade, old + 80)
  assert.throws(() => claim(0))
  addOfficer(g.p, 0)
  assert.throws(() => claim(1))
  addOfficer(g.p, 1)
  assert.deepEqual(claim(1).rewards, { seal: 2 })
  assert.throws(() => claim(2))
  addOfficer(g.p, 4)
  addOfficer(g.p, 5)
  assert.deepEqual(claim(2).rewards, { jade: 1280 })
  assert.equal(g.p.stock.jade, old + 1360)
  assert.equal(volumeStatus(g.p, 0).next, undefined)
  const saved = JSON.parse(JSON.stringify(g.w))
  assert.deepEqual(validateSolo(saved).players.lord.albums, [0, 1, 2])
  for (const invalid of [[0, 0], [-1], [shelfSize], true]) {
    const copy = structuredClone(saved)
    copy.players.lord.albums = invalid
    assert.throws(() => validateSolo(copy))
  }
  g.wait(seasonLength)
  g.act({ type: 'nextSeason' })
  assert.deepEqual(g.p.albums, [0, 1, 2])
  assert.throws(() => claim(2))
})
test('联机画册领取属于各自主公，阵营心愿与兑换可选新增名士', () => {
  const g = new Play(28, ['rival'])
  g.act({ type: 'album', step: 0, index: 0 })
  assert.equal(g.w.players.rival.albums, undefined)
  g.act({ type: 'album', step: 0, index: 0 }, 'rival')
  g.act({ type: 'wish', id: byName.司马徽 })
  assert.equal(g.p.selected, byName.司马徽)
  g.p.stock.badge = 140
  g.act({ type: 'redeem', id: byName.司马徽 })
  assert.equal(g.p.stock.badge, 0)
  g.act({ type: 'style', id: byName.司马徽, style: 'paint', buy: true })
  assert.equal(g.p.roster[byName.司马徽].dress, 'paint')
})
