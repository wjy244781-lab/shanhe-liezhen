import { test } from 'node:test'
import assert from 'node:assert/strict'
import { heroes, books, arts, arms, clans, byName, links, backs, costumeNames } from '../src/engine/roster'
import { stageNames } from '../src/engine/economy'
import { draw, drawCost, freeInterval, packs, pools, stylesFor, shopping } from '../src/engine/recruit'
import { seeded } from '../src/engine/types'
import { transact } from '../src/engine/game'
import { createWorld } from '../src/engine/world'
const now = 1798272000000
const fresh = () => createWorld('lord', '晴川', now, 150)
const fixed =
  (...values: number[]) =>
  () =>
    values.shift() ?? 0.55

test('将册、战法、羁绊及各章出场人物均可索引', () => {
  assert.equal(heroes.length, 600)
  assert.equal(new Set(heroes.map((h) => h.name)).size, heroes.length)
  assert.equal(new Set(heroes.map((h) => h.skill)).size, heroes.length)
  assert.deepEqual(
    pools.map((s) => s.length),
    [280, 220, 100],
  )
  assert.equal(books.length, backs.length)
  assert.equal(costumeNames.length, heroes.length)
  const slots = new Set<string>()
  for (const h of heroes) {
    assert.equal(byName[h.name], h.id)
    assert.ok(arts[h.art] && arms.includes(h.arm) && clans.includes(h.clan))
    const slot = h.panel + '-' + h.cell
    assert.ok(!slots.has(slot))
    slots.add(slot)
    assert.ok(backs.includes(h.panel))
    assert.ok(h.cell < (h.id < 24 ? 6 : h.panel.startsWith('river') ? 20 : 12))
    assert.ok(stylesFor(h.id).find((s) => s.id === 'paint')?.label)
  }
  for (const link of links) for (const n of link.members) assert.ok(heroes[n])
  for (const [, names] of stageNames) for (const n of names.split(' ')) assert.ok(heroes[byName[n]], n)
  for (const clan of clans) for (const pool of pools) assert.ok(pool.some((i) => heroes[i].clan === clan))
})

test('招贤令、免费冷却和玉璧的优先级与折扣', () => {
  const p = fresh().players.lord
  assert.deepEqual(drawCost(p, packs[0], 1, now), {})
  const old = { ...p.stock }
  draw(p, packs[0], 1, '蜀', now, fixed(0.5))
  assert.equal(p.stock.seal, old.seal)
  assert.equal(p.stock.jade, old.jade)
  assert.equal(p.freeAt, now + freeInterval)
  assert.deepEqual(drawCost(p, packs[0], 1, now + freeInterval), {})
  draw(p, packs[0], 1, '蜀', now, fixed(0.5))
  assert.equal(p.stock.seal, 9)
  assert.deepEqual(drawCost(p, packs[0], 10, now), { seal: 9, jade: 144 })
  assert.deepEqual(drawCost(p, packs[1], 10, now), { seal: 9, jade: 200 })
  assert.deepEqual(drawCost(p, packs[2], 10, now), { coin: 4500 })
  draw(p, packs[0], 10, '蜀', now, fixed(0.5))
  assert.equal(p.stock.jade, old.jade - 144)
  assert.equal(p.stock.seal, 0)
})
test('按 0.06、0.34 精确分档，十次四星、三十次五星共享保底，铜钱池不干扰', () => {
  const p = fresh().players.lord
  p.stock.seal = 300
  const once = (pool: number, roll: number) =>
    heroes[draw(p, packs[pool], 1, '汉', now, fixed(roll)).draw![0].id]
  assert.equal(once(0, 0.059999).rarity, 5)
  assert.equal(once(0, 0.06).rarity, 4)
  assert.equal(once(0, 0.339999).rarity, 4)
  assert.equal(once(0, 0.34).rarity, 3)
  assert.equal(once(2, 0.09).rarity, 3)
  assert.equal(once(2, 0.0899999).rarity, 4)
  assert.equal(p.pity, 3)
  assert.equal(p.lucky, 1)
  once(0, 0.01)
  for (let i = 1; i <= 30; i++) {
    if (i === 10) {
      once(2, 0.01)
      assert.equal(p.lucky, 9)
    }
    const h = once(i % 2, 0.99999)
    assert.equal(h.rarity, i === 30 ? 5 : i % 10 === 0 ? 4 : 3)
    if (i % 2 === 1) assert.equal(h.clan, '汉')
  }
  assert.equal(p.lucky, 0)
  assert.equal(p.pity, 0)
  p.pity = 28
  p.lucky = 8
  const pulls = draw(p, packs[0], 10, '吴', now, () => 0.88).draw!
  assert.deepEqual(
    pulls.map((x) => heroes[x.id].rarity),
    [3, 5, 3, 3, 3, 3, 3, 3, 3, 3],
  )
  assert.equal(p.pity, 8)
})
test('心愿触发后不再走全池抽样，重复武将转化为信物与功勋', () => {
  const p = fresh().players.lord
  shopping(p, { type: 'wish', id: 6 }, now, fixed())
  const first = draw(p, packs[0], 1, '吴', now, fixed(0.001, 0.349999)).draw![0]
  assert.equal(first.id, 6)
  assert.equal(first.fresh, true)
  const badge = p.stock.badge
  const next = draw(p, packs[0], 1, '魏', now, fixed(0.001, 0.34)).draw![0]
  assert.equal(next.id, 6)
  assert.equal(next.fresh, false)
  assert.equal(p.roster[6].copies, 1)
  assert.equal(p.stock.badge, badge + 3)
  assert.equal(draw(p, packs[0], 1, '晋', now, fixed(0.001, 0.35, 0)).draw![0].id, 0)
})
test('100000 次确定性无保底抽样与公开概率相符，记录仅保留最近 200 条', (t) => {
  const p = fresh().players.lord,
    random = seeded(53)
  p.stock.seal = 110000
  const counts = [0, 0, 0]
  for (let i = 0; i < 100000; i++) {
    p.lucky = p.pity = 0
    const h = heroes[draw(p, packs[0], 1, '汉', now, random).draw![0].id]
    counts[h.rarity - 3]++
  }
  t.diagnostic('三星、四星、五星分别为 ' + counts.join(' / '))
  assert.ok(counts.every((v, i) => Math.abs(v - [66000, 28000, 6000][i]) < 500))
  assert.equal(p.draws.length, 200)
})
test('模拟充值确认、购衣和反复穿戴的扣款边界', () => {
  const start = fresh(),
    rng = seeded(7)
  const act = (w: ReturnType<typeof fresh>, a: Parameters<typeof transact>[2]) =>
    transact(w, 'lord', a, now, rng).world
  assert.throws(() => act(start, { type: 'charge', index: 5 }), /模拟/)
  const w = act(start, { type: 'charge', index: 5, simulated: true })
  assert.equal(w.players.lord.stock.jade - start.players.lord.stock.jade, 54000)
  assert.equal(w.players.lord.transactions.length, 1)
  assert.throws(() => act(w, { type: 'style', id: 359, style: 'paint', buy: true }), /请先/)
  const id = 109,
    action = { type: 'style', id, style: 'paint', buy: true }
  const styled = act(w, action)
  assert.equal(styled.players.lord.roster[id].dress, 'paint')
  assert.equal(styled.players.lord.stock.jade, w.players.lord.stock.jade - 1280)
  const plain = act(styled, { type: 'style', id, style: '' })
  assert.equal(act(plain, action).players.lord.stock.jade, styled.players.lord.stock.jade)
  assert.deepEqual(plain.players.lord.roster[id].styles, ['paint'])
  assert.throws(() => act(w, { type: 'draw', clan: '吴', banner: packs[1], n: 9 }), /招募数量/)
  assert.throws(() => act(w, { type: 'draw', clan: '吴', banner: packs[1], n: -1 }))
  assert.throws(() => act(w, { type: 'style', id: 0, style: 'unlisted', buy: true }))
  assert.equal(start.players.lord.transactions.length, 0)
})
