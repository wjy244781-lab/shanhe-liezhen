import { validateSolo } from '../src/engine/save'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play } from './simulation'
import { tiles, route, throne, dist, neighbors, towns, connection } from '../src/engine/map'
import { seasonLength } from '../src/engine/world'
import { keepTime } from '../src/engine/war'
import {
  income,
  quests,
  progress,
  missing,
  trainCost,
  bldCost,
  bldTime,
  maxTroops,
  orderSpan,
  stageNames,
} from '../src/engine/economy'
import { type Plan, type Cost, type Building } from '../src/engine/types'

test('仅通过正常指令推进，零模拟充值通关列传、占领三城、定鼎、转季', (t) => {
  const g = new Play(1377)
  const assertAlive = () => assert.equal(g.w.finished, undefined)
  const team = [0, 3, 2]
  const waitFor = (cost: Cost) => {
    for (let i = 0; i < 10; i++) {
      const short = missing(g.p, cost)
      if (!short.length) return
      if (short.includes('book')) {
        g.act({ type: 'buy', index: 1 })
        continue
      }
      assert.ok(!short.includes('jade'), '玉璧不足')
      const rates = income(g.w, g.p)
      const ms = Math.ceil(
        Math.max(...short.map((k) => ((cost[k] ?? 0) - g.p.stock[k]) / rates[k as keyof typeof rates])) *
          60000,
      )
      assert.ok(Number.isFinite(ms) && ms > 0)
      g.wait(ms + 1000)
      assertAlive()
    }
    throw Error('生产未达标')
  }
  function up(k: Building) {
    waitFor(bldCost(g.p, k))
    const duration = bldTime(g.p, k)
    g.act({ type: 'build', kind: k })
    g.wait(duration)
  }
  function award() {
    for (const [index, q] of quests.entries())
      if (!g.p.claimed.includes(index) && progress(g.w, g.p, q.key) >= q.goal) g.act({ type: 'quest', index })
  }
  function fill() {
    const cap = maxTroops(g.p, 0)
    if (g.p.teams[0].troops >= cap) return
    const gap = Math.ceil(cap - g.p.teams[0].troops - g.p.reserve)
    if (gap > 0) {
      waitFor({ grain: gap, coin: gap, iron: gap })
      const still = Math.ceil(cap - g.p.teams[0].troops - g.p.reserve)
      if (still > 0) g.act({ type: 'enlistSoldiers', n: still })
    }
    g.act({ type: 'fill', slot: 0 })
  }
  g.act({ type: 'login' })
  g.act({ type: 'draw', n: 1, clan: '魏', banner: '群星入汉' })
  const first = neighbors[g.l.home].find((n) => tiles[n].lv === 1)!
  assert.equal(g.march(first).won, true)
  g.march(first, '屯田')
  g.march(first, '扫荡')
  g.act({ type: 'develop', tile: first })
  award()
  for (let i = 0; i < 9; i++) {
    up('hall')
    up('barracks')
    if (i < 5) up('store')
    if (i < 7) up('college')
    award()
  }
  for (const id of team) g.act({ type: 'learn', id, manual: 4 })
  for (let i = 0; i < 5; i++) {
    for (const index of [1, 2]) {
      waitFor({ coin: 2500, iron: 1500, book: 11 })
      g.act({ type: 'tech', index })
    }
  }
  for (let n = 0; n < stageNames.length; n++) {
    const targetLv = Math.min(40, 4 + n * 2)
    for (const id of team) {
      while (g.p.roster[id].lv < targetLv) {
        waitFor(trainCost(g.p.roster[id]))
        g.act({ type: 'train', id })
      }
    }
    fill()
    for (let i = 0; i < 6 && g.p.stage === n; i++) {
      if (!g.p.orders) g.wait(orderSpan)
      g.act({ type: 'challenge', stage: n, slot: 0, plan: i % 2 ? '雁行' : '奇袭' })
    }
    assert.equal(g.p.stage, n + 1, stageNames[n][0])
    assert.equal(g.p.treasures?.[n].id, n)
    assert.ok(g.p.merits?.[n])
    award()
  }
  const before = { orders: g.p.orders, coin: g.p.stock.coin, troops: g.p.teams[0].troops }
  g.act({ type: 'challenge', stage: 0, slot: 0, plan: '方圆' })
  assert.equal(g.p.orders, before.orders)
  assert.equal(g.p.stock.coin, before.coin)
  assert.equal(g.p.teams[0].troops, before.troops)
  for (const id of team) {
    for (let i = 0; i < 5; i++) {
      waitFor({ book: 15, coin: 1000 })
      g.act({ type: 'skill', id })
    }
  }
  waitFor({ coin: 4600 })
  g.act({ type: 'found', name: '泽川' })
  for (const target of ['npc0', 'npc3', 'npc4']) g.act({ type: 'enlist', target })
  for (const guild of Object.values(g.w.leagues))
    if (guild.owner !== 'lord') g.act({ type: 'treaty', target: guild.id })
  validateSolo(JSON.parse(JSON.stringify(g.w)))
  let sorties = 0
  for (const name of ['长沙', '江陵', '洛阳']) {
    const goal = towns.find((c) => c.name === name)!.id
    const path = connection(g.w, 'lord', goal) ? [goal] : route(g.w, 'lord', g.l.home, goal)!.path.slice(1)
    for (const tile of path) {
      if (g.w.land[tile]?.by === 'lord' || g.w.lords[g.w.land[tile]?.by]?.guild === g.l.guild) continue
      assert.ok(connection(g.w, 'lord', tile))
      for (let j = 0; j < 8 && g.w.land[tile]?.by !== 'lord'; j++) {
        if (g.p.orders === 0) g.wait(orderSpan)
        waitFor({ grain: 650 })
        fill()
        const plan: Plan = tiles[tile].town ? '冲车' : '奇袭'
        const report = g.march(tile, '征战', plan)
        validateSolo(JSON.parse(JSON.stringify(g.w)))
        sorties++
        if (!report.won && j > 5) t.diagnostic(name + ' ' + tile + ' ' + report.text)
      }
      assert.equal(g.w.land[tile]?.by, 'lord', name + ' ' + tile)
      if ((dist(g.l.home, tile) % 6 === 0 || dist(tile, throne) === 1) && tile !== goal) {
        waitFor({ wood: 1100, stone: 1500, coin: 500 })
        g.act({ type: 'fort', tile })
      }
      award()
    }
  }
  assert.equal(g.w.land[throne].by, 'lord')
  assert.equal(g.w.claimant, 'lord')
  const delay = g.w.holdAt - g.w.now
  assert.ok(delay > 0 && delay <= keepTime)
  const beforeSettlement = g.p.stock.jade
  g.wait(delay - 1)
  assertAlive()
  g.wait(1)
  assert.equal(g.w.finished?.victor, '明川')
  assert.equal(g.p.stock.jade, beforeSettlement + 3200)
  assert.equal(g.p.transactions.length, 0)
  assert.equal(g.p.chapters.length, 24)
  t.diagnostic(
    '全 24 章、' +
      sorties +
      ' 次远征、' +
      g.l.lands +
      ' 块领地、' +
      g.l.cities +
      ' 座城关。快进模拟时长 ' +
      ((g.w.now - g.w.start) / 3600000).toFixed(2) +
      ' 小时',
  )
  assert.throws(() => g.act({ type: 'train', id: 0 }), /结算/)
  const purse = g.p.stock.jade
  validateSolo(JSON.parse(JSON.stringify(g.w)))
  g.act({ type: 'nextSeason' })
  validateSolo(JSON.parse(JSON.stringify(g.w)))
  assert.equal(g.w.season, 2)
  assert.equal(g.l.lands, 1)
  assert.equal(g.p.stock.jade, purse)
  assert.equal(g.p.roster[0].lv, 1)
  assert.equal(g.p.roster[0].manual, 4)
  assert.equal(g.p.roster[0].ability, 6)
  assert.equal(g.w.history.length, 1)
  assert.equal(g.p.stage, 0)
  assert.equal(g.p.treasures?.length, 24)
  assert.equal(g.p.merits?.length, 24)
})
test('联机超时按势力结算，转季表决去重且需过半', () => {
  const g = new Play(6, ['ally', 'rival'])
  g.act({ type: 'style', id: 0, style: 'paint', buy: true })
  g.wait(seasonLength + 60000)
  assert.ok(g.w.finished)
  assert.equal(g.w.history.length, 1)
  const jade = g.p.stock.jade
  g.act({ type: 'nextSeason' })
  g.act({ type: 'nextSeason' })
  assert.equal(g.w.season, 1)
  assert.equal(g.w.votes.length, 1)
  g.act({ type: 'nextSeason' }, 'ally')
  assert.equal(g.w.season, 2)
  assert.equal(g.p.stock.jade, jade)
  assert.equal(g.p.roster[0].dress, 'paint')
})
