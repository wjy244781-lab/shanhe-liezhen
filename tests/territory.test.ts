import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play } from './simulation'
import { view, addPlayer, maxHumans, onlineLimit } from '../src/engine/world'
import { tiles, route, throne, dist, neighbors, towns, spawnOptions } from '../src/engine/map'
import { travel } from '../src/engine/war'
import {
  income,
  trainingBundle,
  reserveLimit,
  storage,
  teamLimit,
  bldTime,
  goods,
  orderSpan,
  maxOrders,
  maxTroops,
} from '../src/engine/economy'
import { transact } from '../src/engine/game'
import { seeded } from '../src/engine/types'
test('全图连通、16 个出生点可直达 45 座不同城关', (t) => {
  const g = new Play()
  assert.equal(tiles.length, 3240)
  assert.equal(towns.length, 45)
  assert.equal(new Set(towns.map((k) => k.name)).size, 45)
  assert.equal(spawnOptions.length, 16)
  let paths = 0
  for (const id of spawnOptions) {
    assert.ok(!tiles[id].town && !tiles[id].blocked)
    assert.equal(neighbors[id].length, 6)
    for (const c of towns) {
      const r = route(g.w, g.p.id, id, c.id)!
      assert.ok(r, c.name + ' ' + id)
      assert.equal(r.path[0], id)
      assert.equal(r.path.at(-1), c.id)
      assert.ok(r.path.slice(1).every((n, i) => neighbors[r.path[i]].includes(n) && !tiles[n].blocked))
      assert.ok(r.path.length > dist(id, c.id))
      paths++
    }
  }
  const q = [throne],
    access = new Set(q)
  for (const n of q)
    for (const i of neighbors[n])
      if (!access.has(i)) {
        q.push(i)
        access.add(i)
      }
  const isolated = tiles.filter((t) => !t.blocked && !access.has(t.id))
  t.diagnostic(paths + ' 条路线，' + access.size + ' 格连通，孤立 ' + isolated.length + ' 格')
  assert.deepEqual(isolated, [])
})
test('满员时各主城互不重叠，投影只含自己的私有数据', () => {
  const g = new Play(
    50,
    Array.from({ length: 10 }, (_, i) => String(i + 1)),
  )
  assert.equal(onlineLimit(g.w), maxHumans)
  const city = Object.values(g.w.lords)
  assert.equal(new Set(city.map((l) => l.home)).size, 16)
  for (const l of city) assert.equal(g.w.land[l.home].by, l.id)
  assert.throws(() => addPlayer(g.w, 'next', '后起之秀'))
  assert.deepEqual(Object.keys(view(g.w, '1').players), ['1'])
})
test('开局出征、行军中撤回、开发、驻军、放弃、军令和保护状态', () => {
  const g = new Play(),
    home = g.l.home
  const n = neighbors[home].find((i) => tiles[i].lv === 1)!
  assert.throws(() => g.act({ type: 'march', tile: throne, kind: '征战', slot: 0, plan: '锋矢' }), /相邻/)
  const before = g.p.stock.grain
  const order = { type: 'march', tile: n, kind: '征战', slot: 0, plan: '锋矢' }
  g.act(order)
  assert.equal(g.p.orders, maxOrders - 1)
  assert.ok(g.p.stock.grain < before)
  assert.throws(() => g.act({ type: 'train', id: 0 }), /在外/)
  assert.throws(() => g.act(order), /军令/)
  g.wait(1200)
  g.act({ type: 'withdraw', slot: 0 })
  assert.equal(g.p.teams[0].order?.kind, '归营')
  g.wait(5000)
  assert.equal(n in g.w.land, false)
  const report = g.march(n)
  assert.ok(report.won)
  assert.equal(g.w.land[n].by, 'lord')
  assert.equal(g.l.lands, 2)
  assert.ok(report.fight)
  assert.throws(() => g.act(order), /己方/)
  const base = income(g.w, g.p)[tiles[n].produce]
  g.act({ type: 'develop', tile: n })
  assert.ok(income(g.w, g.p)[tiles[n].produce] > base)
  g.act({ type: 'fort', tile: n })
  assert.equal(g.w.land[n].fort, 1)
  const fields = neighbors[n].filter((v) => !g.w.land[v] && dist(home, v) > 1)
  const r = travel(g.w, g.p, 0, fields[0], '征战')!
  assert.equal(r.path[0], n)
  const prev = g.p.orders
  assert.ok(g.march(n, '屯田').loot)
  assert.ok(g.p.orders >= prev - 2 && g.p.orders <= prev - 1)
  assert.ok(g.march(n, '扫荡').xp)
  assert.ok(g.march(n, '驻防').won)
  assert.equal(g.p.teams[0].guard, n)
  assert.throws(() => g.act({ type: 'release', tile: n }), /驻防/)
  g.act({ type: 'withdraw', slot: 0 })
  g.wait(9000)
  assert.equal(g.p.teams[0].guard, undefined)
  g.act({ type: 'release', tile: n })
  assert.equal(n in g.w.land, false)
  assert.ok(g.march(n, '侦察').won)
  assert.ok(g.p.intel[n] > g.w.now)
  g.wait(orderSpan * 15)
  assert.equal(g.p.orders, maxOrders)
})
test('城建队列按事件时间计产、即时完成、取消返还，研究与扩军解锁', () => {
  const g = new Play(),
    old = structuredClone(g.p.stock)
  g.act({ type: 'build', kind: 'camp' })
  g.act({ type: 'build', kind: 'farm' })
  assert.throws(() => g.act({ type: 'build', kind: 'store' }), /队列/)
  assert.throws(() => g.act({ type: 'build', kind: 'camp' }), /正在/)
  g.act({ type: 'cancel', kind: 'camp' })
  g.act({ type: 'cancel', kind: 'farm' })
  assert.deepEqual(g.p.stock, old)
  const t = bldTime(g.p, 'farm'),
    rate = income(g.w, g.p).grain
  g.act({ type: 'build', kind: 'farm' })
  g.wait(t + 15000)
  assert.equal(g.p.built.farm, 2)
  assert.ok(Math.abs(g.p.stock.grain - old.grain - (rate * t) / 60000 - (rate + 100) * 0.25) < 1e-6)
  g.act({ type: 'build', kind: 'camp' })
  g.act({ type: 'speed', kind: 'camp' })
  assert.equal(teamLimit(g.p), 2)
  assert.throws(() => g.act({ type: 'lineup', slot: 1, ids: [0], plan: '方圆' }), /其他部队/)
  assert.throws(() => g.act({ type: 'lineup', slot: 1, ids: [60, 60], plan: '方圆' }), /重复/)
  g.act({ type: 'lineup', slot: 1, ids: [60, 61, 62], plan: '方圆' })
  assert.equal(g.p.teams[1].troops, maxTroops(g.p, 1))
  g.act({ type: 'tech', index: 0 })
  assert.equal(g.p.tech[0], 1)
  assert.throws(() => g.act({ type: 'tech', index: 0 }), /太学/)
  g.act({ type: 'tax' })
  assert.throws(() => g.act({ type: 'tax' }), /冷却/)
  const before = g.p.stock.wood
  g.act({ type: 'trade', from: 'wood', to: 'stone', n: 1000 })
  assert.equal(g.p.stock.wood, before - 1000)
  g.wait(7200000)
  for (const k of goods) if (k !== 'coin') assert.equal(g.p.stock[k], storage(g.p))
})
test('原子提交失败不扣币，越权、非法参数或缺少武将时不改变状态', () => {
  const g = new Play(),
    copy = structuredClone(g.w)
  for (const action of [
    { type: 'build', kind: 'bad' },
    { type: 'trade', from: 'wood', to: 'wood', n: 800 },
    { type: 'trade', from: 'iron', to: 'stone', n: 999999 },
    { type: 'lineup', slot: 0, ids: [5], plan: '锋矢' },
    { type: 'lineup', slot: 0, ids: [3], plan: '无' },
    { type: 'profile', name: '', avatar: 3 },
    { type: 'march', slot: 0, tile: 5000 },
    { type: 'learn', id: 0, manual: -1 },
    { type: 'quest', index: 0 },
    { type: 'claim', id: 0 },
  ])
    assert.throws(() => g.act(action))
  for (const id of ['npc0', 'none'])
    assert.throws(() => transact(g.w, id, { type: 'login' }, g.w.now, seeded(1)))
  assert.deepEqual(g.w, copy)
  g.act({ type: 'login' })
  assert.throws(() => g.act({ type: 'login' }), /已签到/)
  g.wait(86400000)
  g.act({ type: 'login' })
  assert.equal(g.p.login, 2)
})
test('整编遣散必须明确确认，连续升级按逐级价格计算且不会部分扣费', () => {
  const g = new Play()
  g.wait(850000)
  const start = g.p.stock.coin
  const books = g.p.stock.book
  const saved = structuredClone(g.p.teams[0])
  assert.throws(() => g.act({ type: 'lineup', ids: [], slot: 0, plan: '锋矢' }), /预备兵营/)
  assert.deepEqual(g.p.teams[0], saved)
  g.act({ type: 'lineup', ids: [], slot: 0, plan: '锋矢', disband: true })
  assert.equal(g.p.teams[0].troops, 0)
  assert.equal(g.p.reserve, reserveLimit(g.p))
  const { n, cost } = trainingBundle(g.p, g.p.roster[0])
  assert.equal(n, 5)
  g.act({ type: 'train', n, id: 0 })
  assert.equal(g.p.stock.coin, start - cost.coin)
  assert.equal(g.p.stock.book, books - cost.book)
  assert.equal(g.p.roster[0].lv, 6)
  g.p.stock.book = 2
  const stock = structuredClone(g.p.stock)
  assert.throws(() => g.act({ type: 'train', n: 3, id: 0 }), /不足/)
  assert.deepEqual(g.p.stock, stock)
  assert.equal(g.p.roster[0].lv, 6)
})
