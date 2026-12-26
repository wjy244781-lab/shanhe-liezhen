import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play, epoch } from './simulation'
import { createWorld, view, seasonLength } from '../src/engine/world'
import { spawnOptions, throne, towns, tiles, neighbors, dist, ally, connection } from '../src/engine/map'
import { claim } from '../src/engine/war'
import { frontier } from '../src/engine/expansion'
import { validateSolo } from '../src/engine/save'

test('开拓按六向相邻逐格推进，十六个出生点都能规划至全部城关', (t) => {
  let comparisons = 0,
    detours = 0
  for (const home of spawnOptions) {
    const w = createWorld('lord', '明川', epoch, 319, 'solo', '征途', home),
      p = w.players.lord
    for (const town of towns) {
      const quick = frontier(w, p, { tile: town.id, approach: '直取' })
      const steady = frontier(w, p, { tile: town.id, approach: '稳进' })
      assert.ok(quick.path.length <= steady.path.length)
      if (quick.path.length < steady.path.length) detours++
      for (const r of [steady, quick]) {
        assert.equal(r.status, '推进')
        assert.equal(r.path[0], home)
        assert.equal(r.next, r.path[1])
        assert.equal(r.path.at(-1), town.id)
        assert.equal(r.path.length, new Set(r.path).size)
        assert.equal(r.path.length, r.need + r.gates + 1)
        assert.ok(r.path.slice(1).every((n, i) => neighbors[r.path[i]].includes(n) && !tiles[n].blocked))
        assert.ok(connection(w, p.id, r.next!))
        assert.ok(r.path.length > dist(home, town.id))
        assert.ok(r.gates > 0)
        comparisons++
      }
    }
  }
  t.diagnostic(comparisons + ' 条开拓线，' + detours + ' 组稳进选择绕开高危地')
  assert.ok(detours > 0)
})
test('目标只对本人可见，盟友地提供新起点，退盟或城池易主后重新计算', () => {
  const g = new Play(718, ['ally'])
  const action = { type: 'plan', tile: throne, approach: '直取' }
  const target = () => frontier(g.w, g.p, g.p.goal!)
  g.act(action)
  const first = target().path
  assert.ok(first.length >= 3)
  assert.ok(Object.values(view(g.w, 'ally').players).every((p) => !p.goal))
  g.act({ type: 'found', name: '江左' })
  g.act({ type: 'join', target: g.l.guild }, 'ally')
  claim(g.w, first.at(-2)!, 'ally')
  assert.equal(target().next, throne)
  assert.equal(target().path.length, 2)
  g.act({ type: 'dismiss', target: 'ally' })
  assert.ok(target().path.length > 2)
  claim(g.w, throne, 'lord')
  assert.equal(target().status, '在手')
  assert.equal(target().next, undefined)
  claim(g.w, throne, 'ally')
  assert.equal(target().status, '推进')
  g.act({ type: 'plan', cancel: true })
  assert.equal(g.p.goal, undefined)
})
test('目标、风险模式和收录状态可恢复，第一格占领后引导前移，赛季更新清空路线', () => {
  const g = new Play()
  const endpoint = neighbors[g.l.home].find((i) => tiles[i].lv === 1)!
  const reserved = tiles.find((t) => t.blocked)!
  const act = { type: 'plan', tile: endpoint, approach: '稳进' }
  assert.throws(() => g.act({ ...act, tile: reserved.id }), /险地/)
  assert.throws(() => g.act({ ...act, tile: g.l.home }), /已在/)
  assert.throws(() => g.act({ ...act, approach: '自动' }))
  const before = g.p.stock.grain
  g.act(act)
  assert.equal(g.p.stock.grain, before)
  assert.equal(g.p.teams[0].order, undefined)
  const saved = JSON.parse(JSON.stringify(g.w))
  assert.equal(validateSolo(saved).players.lord.goal?.tile, endpoint)
  saved.players.lord.goal.tile = reserved.id
  assert.throws(() => validateSolo(saved))
  assert.ok(g.march(endpoint).won)
  assert.equal(frontier(g.w, g.p, g.p.goal!).status, '在手')
  g.act({ ...act, tile: throne })
  const path = frontier(g.w, g.p, g.p.goal!)
  claim(g.w, path.next!, 'lord')
  assert.ok(frontier(g.w, g.p, g.p.goal!).path.length < path.path.length)
  g.wait(seasonLength + 50)
  g.act({ type: 'nextSeason' })
  assert.equal(g.p.goal, undefined)
})
test('稳进不借道敌军，保护与停战不被绕过，所有路线均不以敌主城为跳板', () => {
  const g = new Play(718, ['rival'])
  const tile = throne
  for (const n of neighbors[tile]) claim(g.w, n, 'rival')
  const slow = () => frontier(g.w, g.p, { tile, approach: '稳进' })
  const fast = () => frontier(g.w, g.p, { tile, approach: '直取' })
  assert.equal(slow().status, '阻断')
  assert.equal(fast().status, '阻断')
  for (const id of ['lord', 'rival']) g.act({ type: 'unprotect' }, id)
  g.wait(31000)
  assert.equal(slow().status, '阻断')
  assert.equal(fast().status, '推进')
  assert.ok(fast().opponents >= 1)
  assert.ok(
    !fast()
      .path.slice(1)
      .some((i) => Object.values(g.w.lords).some((l) => l.home === i)),
  )
  g.act({ type: 'found', name: '钟山' })
  g.act({ type: 'found', name: '赤水' }, 'rival')
  g.act({ type: 'treaty', target: g.w.lords.rival.guild })
  g.act({ type: 'treaty', target: g.l.guild }, 'rival')
  assert.equal(fast().status, '阻断')
  assert.equal(ally(g.w, 'lord', 'rival'), false)
})
