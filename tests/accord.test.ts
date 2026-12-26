import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play } from './simulation'
import { nowDay } from '../src/engine/economy'
import { finish, seasonLength, addPlayer, availableBases, sync } from '../src/engine/world'
import { newPeace } from '../src/engine/war'
import { mustering, canLaunch, commanders, releaseSeat } from '../src/engine/accord'
import { validateSolo } from '../src/engine/save'

function camp() {
  const g = new Play(74, ['friend'])
  g.w.accord = { revision: 1, ready: [] }
  return g
}
const start = { type: 'launch', revision: 1 }
const ready = { type: 'ready', revision: 1, value: true }
const charge = { type: 'charge', index: 0, simulated: true }

test('候场八天不结算、不产资源，不能提前充玉、签到、招将、出兵或解除保护', () => {
  const g = camp()
  const before = structuredClone(g.w)
  g.wait(seasonLength + 86400000)
  assert.equal(mustering(g.w), true)
  assert.deepEqual({ ...g.w, now: before.now }, before)
  const clean = structuredClone(g.w)
  for (const a of [
    charge,
    { type: 'login' },
    { type: 'unprotect' },
    { type: 'draw', pack: 0, n: 1 },
    { type: 'march', tile: g.l.home + 1, slot: 0, kind: '征战', plan: '锋矢' },
    { type: 'found', name: '先行军' },
    { type: 'nextSeason' },
    { type: 'profile', name: '冒名', avatar: 3 },
    { type: 'chat', to: 'friend', text: '私信' },
  ]) {
    assert.throws(() => g.act({ ...a, revision: 1 }), /候场/)
  }
  assert.deepEqual(g.w, clean)
  g.act({ type: 'chat', to: 'world', text: '中原会猎' })
  assert.equal(g.w.messages.length, 1)
  g.act(ready)
  g.act(ready)
  assert.deepEqual(g.w.accord?.ready, ['lord'])
  assert.throws(() => g.act(start), /全员/)
  g.act(ready, 'friend')
  assert.equal(canLaunch(g.w), true)
  assert.throws(() => g.act(start, 'friend'), /房主/)
  g.act({ ...ready, value: false })
  assert.equal(canLaunch(g.w), false)
  g.act(ready)
  g.act(start)
  assert.equal(mustering(g.w), false)
  assert.equal(g.w.start, g.w.now)
  assert.equal(g.w.aiAt, g.w.now + 45000)
  for (const l of Object.values(g.w.lords)) {
    const p = g.w.players[l.id]
    assert.equal(g.w.land[l.home].since, g.w.now)
    assert.equal(p.joinedAt, g.w.now)
    assert.equal(p.ordersAt, g.w.now)
    assert.equal(p.day, nowDay(g.w.now))
    if (!l.bot) assert.equal(l.peace, g.w.now + newPeace)
  }
  const stock = structuredClone(g.p.stock)
  g.wait(5000)
  assert.ok(g.p.stock.grain > stock.grain)
  assert.throws(() => g.act(charge), /关闭模拟充值/)
  assert.throws(() => addPlayer(g.w, 'late', '迟来者'), /中途加入/)
  assert.throws(() => releaseSeat(g.w, 'lord', 'friend', 1), /候场/)
  g.act({ type: 'login' })
  finish(g.w, 'lord', '一统')
  g.act({ type: 'nextSeason' })
  g.act({ type: 'nextSeason' }, 'friend')
  assert.equal(g.w.season, 2)
  assert.equal(mustering(g.w), false)
  assert.throws(() => g.act(charge), /关闭模拟充值/)
})
test('起兵地移动与新入席清空就绪，旧名单投票和旧开战请求失效', () => {
  const g = camp()
  const old = g.l.home,
    to = availableBases(g.w)[0]
  g.act(ready)
  g.act(ready, 'friend')
  assert.throws(() => g.act({ type: 'chooseBase', tile: g.w.lords.friend.home, revision: 1 }), /占用/)
  g.act({ type: 'chooseBase', tile: to, revision: 1 })
  assert.equal(g.l.home, to)
  assert.equal(g.w.land[to].by, 'lord')
  assert.ok(!g.w.land[old])
  assert.deepEqual(g.w.accord?.ready, [])
  assert.throws(() => g.act(ready), /变化/)
  g.act({ ...ready, revision: 2 })
  g.act({ ...ready, revision: 2 }, 'friend')
  assert.throws(() => g.act(start), /变化/)
  addPlayer(g.w, 'third', '来客')
  sync(g.w)
  assert.deepEqual(g.w.accord?.ready, [])
  assert.equal(g.w.accord?.revision, 3)
  assert.equal(availableBases(g.w).length, 8)
  assert.throws(() => releaseSeat(g.w, 'friend', 'lord', 3), /房主/)
  assert.throws(() => releaseSeat(g.w, 'lord', 'npc1', 3), /不存在/)
  assert.equal(releaseSeat(g.w, 'lord', 'third', 3), false)
  assert.equal(releaseSeat(g.w, 'lord', 'lord', 4), false)
  assert.equal(g.w.creator, 'friend')
  assert.deepEqual(
    commanders(g.w).map((l) => l.id),
    ['friend'],
  )
  g.act({ ...ready, revision: 5 }, 'friend')
  assert.throws(() => g.act({ ...start, revision: 5 }, 'friend'), /至少两位/)
  assert.equal(releaseSeat(g.w, 'friend', 'friend', 5), true)
})
test('原单人和随时加入战局照常模拟充值，拒绝把约战状态导入单人档', () => {
  for (const g of [new Play(), new Play(1, ['friend'])]) {
    const old = g.p.stock.jade
    g.act(charge)
    assert.ok(g.p.stock.jade > old)
    assert.equal(mustering(g.w), false)
    assert.throws(() => g.act(ready))
  }
  const g = new Play()
  g.w.accord = { revision: 1, ready: [] }
  assert.throws(() => validateSolo(g.w))
})
