import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play } from './simulation'
import { neighbors, tiles } from '../src/engine/map'
import { claim, defenders, recentIntel } from '../src/engine/war'
import { view, sync } from '../src/engine/world'
import { maxTroops } from '../src/engine/economy'

function front() {
  const g = new Play(718, ['rival', 'helper'])
  const tile = neighbors[g.l.home].find((n) => tiles[n].lv === 1)!
  claim(g.w, tile, 'rival')
  g.w.aiAt = g.w.now + 3600000
  g.w.land[tile].until = 0
  sync(g.w)
  return { g, tile }
}
function unlock(g: Play) {
  for (const id of ['rival', 'helper', 'lord']) g.act({ type: 'unprotect' }, id)
}
function veterans(g: Play) {
  for (const h of Object.values(g.p.roster)) {
    h.lv = 40
    h.ability = 10
  }
  g.p.built.hall = g.p.built.barracks = 10
  g.p.teams[0].troops = maxTroops(g.p, 0)
  sync(g.w)
}
function help(g: Play, tile: number) {
  g.act({ type: 'found', name: '临江' }, 'rival')
  g.act({ type: 'join', target: g.w.lords.rival.guild }, 'helper')
  g.act({ type: 'march', tile, kind: '驻防', plan: '方圆', slot: 0 }, 'helper')
  g.wait(g.w.players.helper.teams[0].order!.end - g.w.now)
  assert.equal(g.w.players.helper.teams[0].guard, tile)
}
test('侦察获得真实驻防首队，联军轮战、战损和领主的协防报告一致', () => {
  const { g, tile } = front()
  unlock(g)
  veterans(g)
  g.w.players.rival.teams[0].troops = 200
  g.w.players.rival.teams[0].guard = tile
  g.w.players.helper.teams[0].troops = 480
  help(g, tile)
  assert.equal(defenders(g.w, tile, 'lord').length, 2)
  const spy = g.march(tile, '侦察')
  assert.equal(spy.recon?.name, g.w.lords.helper.name)
  assert.equal(spy.recon?.plan, '方圆')
  assert.equal(spy.guardCount, 2)
  assert.deepEqual(recentIntel(g.p, tile, g.w.now), spy)
  assert.equal(g.p.intel[tile], spy.time + 180000)
  assert.deepEqual(Object.keys(view(g.w, 'rival').players), ['rival'])
  const first = g.march(tile)
  assert.ok(first.won)
  assert.match(first.text, /仍有其他部队/)
  assert.deepEqual(first.fight?.right, spy.recon)
  assert.equal(g.w.land[tile].by, 'rival')
  assert.equal(g.w.players.helper.teams[0].guard, undefined)
  assert.equal(g.w.players.helper.teams[0].troops, first.fight?.rightHp)
  assert.equal(g.w.players.rival.teams[0].troops, 200)
  for (const [id, kind] of [
    ['helper', '驻防'],
    ['rival', '协防'],
  ]) {
    const r = g.w.players[id].reports[0]
    assert.equal(r.kind, kind)
    assert.equal(r.defense, true)
    assert.equal(r.won, false)
    assert.deepEqual(r.fight, first.fight)
  }
  const second = g.march(tile)
  assert.ok(second.won)
  assert.equal(g.w.land[tile].by, 'lord')
  assert.equal(g.w.players.rival.reports[0].kind, '驻防')
  assert.equal(g.w.players.rival.reports[0].fight?.right.name, g.w.lords.rival.name)
  g.wait(181000)
  assert.equal(recentIntel(g.p, tile, g.w.now), undefined)
})
test('守备军守住未设驻防的领土，领主能收到防守回放', () => {
  const { g, tile } = front()
  unlock(g)
  g.p.teams[0].troops = 100
  const strike = g.march(tile)
  const r = g.w.players.rival.reports[0]
  assert.equal(strike.won, false)
  assert.equal(g.w.land[tile].by, 'rival')
  assert.equal(r.won, true)
  assert.equal(r.kind, '城防')
  assert.equal(r.defense, true)
  assert.deepEqual(r.fight, strike.fight)
})
test('双方新手保护、主城缴获上限、十分钟休战和主城归属', () => {
  const { g } = front()
  const tile = g.w.lords.rival.home
  claim(g.w, neighbors[tile][0], 'lord')
  g.w.players.rival.teams[0].troops = 200
  g.w.players.rival.stock.coin = 80000
  veterans(g)
  assert.throws(() => g.march(tile), /对方尚在保护期/)
  g.act({ type: 'unprotect' }, 'rival')
  assert.throws(() => g.march(tile), /我方尚在保护期/)
  g.act({ type: 'unprotect' })
  const sent = g.march(tile)
  assert.ok(sent.won)
  assert.equal(sent.loot?.coin, 2000)
  assert.ok(sent.loot?.wood! > 0 && sent.loot?.wood! < 2000)
  assert.equal(g.w.land[tile].by, 'rival')
  assert.equal(g.w.lords.rival.peace, sent.time + 600000)
  assert.equal(g.w.players.rival.reports[0].kind, '守城')
  assert.throws(() => g.march(tile), /保护期/)
})
test('行军途中签订停战盟约会阻止交战，解约后可出兵，离盟同步撤销协防', () => {
  const { g, tile } = front()
  unlock(g)
  help(g, tile)
  g.act({ type: 'dismiss', target: 'helper' }, 'rival')
  assert.equal(g.w.players.helper.teams[0].guard, undefined)
  assert.equal(g.w.lords.helper.guild, '')
  g.act({ type: 'found', name: '江陵' })
  const a = g.l.guild,
    b = g.w.lords.rival.guild
  g.act({ type: 'treaty', target: b })
  g.act({ type: 'march', kind: '征战', tile, slot: 0, plan: '雁行' })
  g.act({ type: 'treaty', target: a }, 'rival')
  assert.ok(g.w.leagues[a].friends.includes(b))
  assert.ok(g.w.leagues[b].friends.includes(a))
  const end = g.p.teams[0].order!.end
  g.wait(end - g.w.now + 15000)
  assert.equal(g.p.reports[0].fight, undefined)
  assert.match(g.p.reports[0].text, /互不侵犯/)
  assert.equal(g.w.land[tile].by, 'rival')
  assert.throws(() => g.march(tile), /互不侵犯/)
  g.act({ type: 'treaty', target: b })
  assert.ok(!g.w.leagues[b].friends.includes(a))
  assert.ok(g.march(tile).fight)
})
