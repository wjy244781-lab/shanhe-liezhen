import { Player } from './api-client.mjs'
import { serverHarness } from './server-harness.mjs'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const app = await serverHarness()
const clients = Array.from({ length: 12 }, () => new Player(app))
const [captain, guest, other] = clients
const charge = { type: 'charge', index: 5, simulated: true }
const release = (p, target, revision, status = 200) =>
  p.api('releaseSeat', { code: p.code, target: target.id, asId: p.id, revision }, status)
const ready = (p, revision, value = true, status = 200) => p.act({ type: 'ready', value, revision }, status)
const room = async () => {
  const created = await captain.api('create', { title: '八方会盟', name: '江东客', fair: true })
  captain.code = created.code
  assert.deepEqual(created.world.accord, { revision: 1, ready: [] })
  return created.code
}
try {
  await Promise.all(
    clients.map(async (p, i) => {
      p.id = (await p.api('register', { name: '约战' + i, password: randomUUID() })).id
    }),
  )
  await captain.api('create', { title: '格式错误', name: '江东客', fair: 'true' }, 400)
  let code = await room()
  const old = await captain.poll()
  await ready(captain, 1)
  await captain.act({ type: 'launch', revision: 1 }, 400)
  await captain.act({ type: 'login' }, 400)
  await captain.act(charge, 400)
  await guest.enter(code, '荆州客')
  await other.enter(code, '辽东客')
  await ready(captain, 1, true, 400)
  const here = await guest.poll()
  assert.deepEqual(here.accord, { revision: 3, ready: [] })
  assert.deepEqual(here.players[guest.id].stock, old.players[captain.id].stock)
  assert.deepEqual(Object.keys(here.players), [guest.id])
  assert.equal((await captain.api('session')).rooms[0].kind, '约战候场')
  await guest.act({ type: 'chat', text: '江南，已到齐。', to: 'world' })
  assert.equal((await other.poll()).messages.at(-1).text, '江南，已到齐。')
  await guest.act({ type: 'chat', text: '请入席', to: captain.id }, 400)
  await release(guest, captain, 3, 400)
  await release(captain, other, 2, 400)
  await release(captain, other, 3)
  await other.api('poll', { code }, 403)
  assert.equal((await other.api('session')).rooms.length, 0)
  assert.deepEqual((await guest.poll()).accord, { revision: 4, ready: [] })
  await other.enter(code, '北平客')
  await release(captain, captain, 5)
  assert.equal((await guest.poll()).creator, guest.id)
  await captain.api('poll', { code }, 403)
  await release(guest, guest, 6)
  assert.equal((await other.poll()).creator, other.id)
  await release(other, other, 7)
  await guest.api('join', { code, name: '新客' }, 400)
  assert.equal((await guest.api('session')).rooms.length, 0)
  code = await room()
  const team = clients.slice(0, 11)
  await Promise.all(team.slice(1).map((p, i) => p.enter(code, '席位' + i)))
  const full = await captain.poll()
  assert.equal(full.accord.revision, 11)
  assert.equal(Object.keys(full.lords).length, 16)
  assert.equal(new Set(Object.values(full.lords).map((l) => l.home)).size, 16)
  assert.equal(full.players[captain.id].stock.jade, 3680)
  await clients[11].api('join', { code, name: '满员客' }, 400)
  const launch = { type: 'launch', revision: 11 },
    nonce = randomUUID()
  await Promise.all(team.map((p) => ready(p, 11)))
  assert.equal((await captain.poll()).accord.ready.length, 11)
  await app.restart()
  await ready(guest, 11, false)
  await captain.act(launch, 400)
  await ready(guest, 11)
  await guest.act(launch, 400)
  const [one, two] = await Promise.all([captain.act(launch, 200, nonce), captain.act(launch, 200, nonce)])
  assert.deepEqual(one.reply, two.reply)
  const instant = one.world.start
  assert.equal(instant, one.world.accord.launched)
  assert.ok(instant >= full.now)
  const states = await Promise.all(team.map((p) => p.poll()))
  for (const [i, w] of states.entries()) {
    const id = team[i].id
    assert.deepEqual(Object.keys(w.players), [id])
    assert.equal(w.start, instant)
    assert.equal(w.players[id].joinedAt, instant)
    assert.equal(w.lords[id].peace, instant + 900000)
    assert.equal(w.players[id].stock.jade, 3680)
  }
  await Promise.all(team.map((p) => p.act(charge, 400)))
  await release(guest, guest, 11, 400)
  await release(captain, other, 11, 400)
  const blocked = await clients[11].api('join', { code, name: '迟来客' }, 400)
  assert.match(blocked.error, /中途加入/)
  await guest.act({ type: 'draw', banner: '群星入汉', n: 10, clan: '吴' })
  await app.restart()
  const resumed = await guest.enter(code, '原名不变')
  assert.equal(resumed.start, instant)
  assert.equal(resumed.players[guest.id].draws.length, 10)
  assert.equal((await guest.api('session')).rooms[0].kind, '约战')
  assert.deepEqual((await captain.act(launch, 200, nonce)).reply, one.reply)
  console.log(
    '好友约战接口通过 · 席位释放与转交、三人议事、清空候场、11 人并行就绪、重复鸣鼓、同时起兵、封席、关闭模拟充值及二次重启续玩',
  )
} finally {
  await app.close()
}
