import { Player } from './api-client.mjs'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { serverHarness } from './server-harness.mjs'
const app = await serverHarness()
try {
  assert.equal((await (await fetch(app.url + '/api/health')).json()).ok, true)
  const page = await fetch(app.url)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /山河列阵/)
  const piece = await fetch(app.url + '/music/valley.mp3', { headers: { range: 'bytes=0-599' } })
  assert.equal(piece.status, 206)
  assert.equal((await piece.arrayBuffer()).byteLength, 600)
  const a = new Player(app),
    b = new Player(app),
    c = new Player(app)
  assert.deepEqual(await a.api('session'), {})
  const password = randomUUID()
  const acc = await a.api('register', { name: '望江楼', password })
  a.id = acc.id
  b.id = (await b.api('register', { name: '竹影', password })).id
  c.id = (await c.api('register', { name: '镜湖', password })).id
  const byZone = (id) => Math.floor((id % 54) / 18) + 3 * Math.floor(id / 1080)
  await a.api('create', { title: '不可入驻司隶', name: '司隶客', zone: 4 }, 400)
  const inland = await a.api('create', { title: '择地开局', name: '蜀中客', zone: 6 })
  assert.equal(byZone(inland.world.lords[a.id].home), 6)
  const province = await b.api('join', { code: inland.code, name: '西川客', zone: 6 })
  assert.equal(byZone(province.world.lords[b.id].home), 6)
  await c.api('join', { code: inland.code, name: '季汉客', zone: 6 }, 400)
  const created = await a.api('create', { title: '三江试剑', name: '陆将军' })
  const code = (a.code = created.code)
  assert.match(code, /^[A-F0-9]{8}$/)
  assert.equal(created.world.mode, 'online')
  assert.equal(Object.keys(created.world.lords).length, 6)
  assert.deepEqual(Object.keys(created.world.players), [a.id])
  await b.api('poll', { code }, 403)
  await b.enter(code, '顾将军')
  await c.enter(code, '孙将军')
  assert.equal(Object.keys((await a.poll()).lords).length, 8)
  const s = new AbortController()
  const events = await fetch(app.url + '/api/events?code=' + code, {
    headers: { Cookie: b.cookie },
    signal: s.signal,
  })
  assert.equal(events.status, 200)
  const reader = events.body.getReader()
  await reader.read()
  const g = (await a.act({ type: 'found', name: '江南' })).world.lords[a.id].guild
  const signal = await reader.read()
  assert.match(new TextDecoder().decode(signal.value), /event: change/)
  s.abort()
  await a.act({ type: 'guildPolicy', open: false, notice: '直取洛阳' })
  await b.act({ type: 'join', target: g })
  assert.deepEqual((await a.poll()).leagues[g].pending, [b.id])
  assert.deepEqual((await c.poll()).leagues[g].pending, [])
  await a.act({ type: 'review', target: b.id, allow: true })
  await b.act({ type: 'mark', tile: created.world.lords[a.id].home }, 400)
  await a.act({ type: 'promote', target: b.id })
  const rally = created.world.lords[a.id].home
  for (const minutes of [-1, 121, 2.5]) await b.act({ type: 'mark', tile: rally, minutes }, 400)
  const marked = (await b.act({ type: 'mark', tile: rally, minutes: 15 })).world
  assert.equal(marked.leagues[g].targetAt - marked.now, 900000)
  const pinned = (await a.act({ type: 'plan', tile: rally + 1, approach: '稳进' })).world
  assert.equal(pinned.players[a.id].goal.tile, rally + 1)
  assert.deepEqual(Object.keys((await b.poll()).players), [b.id])
  await a.api('poll', { code, asId: b.id }, 409)
  await a.api('act', { code, asId: b.id, action: { type: 'login' }, nonce: randomUUID() }, 409)
  assert.equal((await a.poll()).players[a.id].checkin, -1)
  const timestamp = (await a.poll()).leagues[g].targetAt
  assert.ok(timestamp > 0)
  assert.equal((await c.poll()).leagues[g].target, undefined)
  await a.act({ type: 'chat', to: g, text: '同盟消息' })
  await c.act({ type: 'chat', to: b.id, text: '南门有信' })
  assert.deepEqual(
    (await b.poll()).messages.slice(-2).map((x) => x.text),
    ['同盟消息', '南门有信'],
  )
  assert.ok((await a.poll()).messages.every((x) => x.text !== '南门有信'))
  assert.ok((await c.poll()).messages.every((x) => x.text !== '同盟消息'))
  const voucher = randomUUID(),
    tier = { type: 'charge', index: 1, simulated: true }
  const balance = (await a.poll()).players[a.id].stock.jade
  const paid = await Promise.all(Array.from({ length: 4 }, () => a.act(tier, 200, voucher)))
  assert.ok(paid.every((result) => result.world.players[a.id].stock.jade === balance + 1980))
  assert.equal((await a.poll()).players[a.id].transactions.length, 1)
  const committed = await a.api('resolve', { code, nonce: voucher, asId: a.id })
  assert.deepEqual(committed.reply, paid[0].reply)
  const cancelledKey = randomUUID()
  const cancelled = await a.api('resolve', { code, nonce: cancelledKey, asId: a.id })
  assert.equal(cancelled.reply.aborted, true)
  const late = await a.act(tier, 200, cancelledKey)
  assert.deepEqual(late.reply, cancelled.reply)
  assert.equal(late.world.players[a.id].transactions.length, 1)
  const nonce = randomUUID(),
    pull = { type: 'draw', banner: '群星入汉', n: 10, clan: '吴' }
  const same = await Promise.all(Array.from({ length: 3 }, () => a.act(pull, 200, nonce)))
  assert.deepEqual(same[0].reply.draw, same[2].reply.draw)
  assert.equal((await a.poll()).players[a.id].draws.length, 10)
  assert.equal((await b.poll()).players[b.id].draws.length, 0)
  const loggedDay = (await a.poll()).players[a.id].day
  const raid = { type: 'river', day: loggedDay, slot: 0, fleet: 0, plan: '锋矢' }
  const unique = randomUUID()
  const baselineA = (await a.poll()).players[a.id].stock.badge
  const baselineB = (await b.poll()).players[b.id].stock.badge
  const baselineC = (await c.poll()).players[c.id].stock.badge
  const [turn1, turn2] = await Promise.all([a.act(raid, 200, unique), a.act(raid, 200, unique), b.act(raid)])
  assert.equal(turn1.reply.report, turn2.reply.report)
  const repeated = await a.poll()
  assert.equal(repeated.river.records[a.id].attempts, 1)
  assert.equal(repeated.river.records[b.id].attempts, 1)
  assert.equal(repeated.players[a.id].stock.badge, baselineA + 12)
  assert.equal((await b.poll()).players[b.id].stock.badge, baselineB + 12)
  assert.equal((await c.poll()).players[c.id].stock.badge, baselineC)
  assert.equal((await c.act(raid)).world.players[c.id].stock.badge, baselineC + 12)
  const quest = { type: 'challenge', stage: 0, plan: '锋矢', slot: 0, stratagem: 1 },
    storyKey = randomUUID()
  const wearSeason = { type: 'style', id: 0, style: 'solar', buy: true }
  await b.act(wearSeason, 400)
  const first = await c.act(quest, 200, storyKey)
  assert.deepEqual((await c.act(quest, 200, storyKey)).reply, first.reply)
  let cleared = first
  for (let i = 0; i < 3 && !cleared.world.players[c.id].reports[0].merit; i++) cleared = await c.act(quest)
  assert.equal(cleared.world.players[c.id].reports[0].treasure, 0)
  for (let i = 0; i < 3 && !cleared.world.players[c.id].reports[0].silk; i++) cleared = await c.act(quest)
  assert.equal(cleared.world.players[c.id].reports[0].silk, 1)
  const wearKey = randomUUID()
  const [fitA, fitB] = await Promise.all([c.act(wearSeason, 200, wearKey), c.act(wearSeason, 200, wearKey)])
  assert.deepEqual(fitA.reply, fitB.reply)
  assert.deepEqual(fitA.world.players[c.id].roster[0].styles, ['solar'])
  await c.act({ ...wearSeason, id: 2 }, 400)
  await b.act({ type: 'equip', id: 0, hero: 0, from: -1, replace: -1 }, 400)
  await c.act({ type: 'equip', id: 0, hero: 0, from: -1, replace: -1 })
  const refine = { type: 'refine', id: 0, lv: 1 },
    refineKey = randomUUID()
  const [r1, r2] = await Promise.all([c.act(refine, 200, refineKey), c.act(refine, 200, refineKey)])
  assert.deepEqual(r1.reply, r2.reply)
  await c.act(refine, 400)
  const commandKey = randomUUID()
  const begin = { ...quest, type: 'commandBegin' }
  const beforeOrders = (await b.poll()).players[b.id].orders
  const [manualA, manualB] = await Promise.all([b.act(begin, 200, commandKey), b.act(begin, 200, commandKey)])
  const post = manualA.world.players[b.id].command
  assert.deepEqual(post, manualB.world.players[b.id].command)
  assert.equal(beforeOrders - 1, manualB.world.players[b.id].orders)
  assert.equal((await a.poll()).players[b.id], undefined)
  await b.act(quest, 400)
  const hold = { type: 'commandStep', kind: 'gather', id: post.id, round: 1, target: -1 }
  await a.act(hold, 400)
  await b.act({ ...hold, round: 2 }, 400)
  await b.act({ ...hold, kind: 'defend', target: 3 }, 400)
  const choiceKey = randomUUID()
  const [moveA, moveB] = await Promise.all([b.act(hold, 200, choiceKey), b.act(hold, 200, choiceKey)])
  assert.deepEqual(moveA.reply, moveB.reply)
  await b.act(hold, 400)
  const saved = moveA.world.players[b.id].command
  if (saved) assert.deepEqual(saved.orders, [{ kind: 'gather', target: -1 }])
  const home = created.world.lords[a.id].home
  const order = await a.act({ type: 'march', kind: '征战', tile: home + 1, plan: '锋矢', slot: 0 })
  assert.equal(order.world.marches.length, 1)
  assert.equal((await b.poll()).marches[0].lord, a.id)
  await app.restart()
  const gw = await a.poll()
  assert.deepEqual((await b.poll()).players[b.id].command, saved)
  assert.deepEqual((await b.act(hold, 200, choiceKey)).reply, moveA.reply)
  if (saved) {
    const delegate = { type: 'commandAuto', id: post.id, round: 2 }
    const finishKey = randomUUID()
    const [one, two] = await Promise.all([b.act(delegate, 200, finishKey), b.act(delegate, 200, finishKey)])
    assert.ok(one.reply.report)
    assert.deepEqual(one.reply, two.reply)
    assert.equal(two.world.players[b.id].command, undefined)
    await b.act(delegate, 400)
  }
  assert.equal((await b.poll()).players[b.id].reports.filter((r) => r.text.includes('临阵指挥')).length, 1)
  console.log('逐合指挥联机通过 · 两次并行开战与下令、跨账号隔离、服务重启、迟到指令与结算去重')
  const redress = await c.act(wearSeason, 200, wearKey)
  assert.deepEqual(redress.reply, fitA.reply)
  assert.deepEqual(redress.world.players[c.id].roster[0].styles, ['solar'])
  assert.equal(redress.world.players[c.id].roster[0].dress, 'solar')
  assert.deepEqual((await c.poll()).players[c.id].treasures, [{ id: 0, lv: 2, holder: 0 }])
  assert.equal(gw.players[a.id].stock.jade, balance + 1980)
  assert.equal((await a.act(raid, 200, unique)).world.river.records[a.id].attempts, 1)
  assert.equal(Object.values(gw.river.records).length, 3)
  assert.deepEqual((await a.act(pull, 200, nonce)).reply, same[0].reply)
  await new Promise((r) => setTimeout(r, Math.max(0, order.world.marches[0].order.end - Date.now() + 80)))
  const report = (await a.poll()).players[a.id].reports[0]
  assert.equal(report.won, true)
  assert.equal((await b.poll()).land[home + 1].by, a.id)
  await a.api('logout', {})
  await a.api('poll', { code }, 401)
  const logged = await a.api('login', { name: '望江楼', password })
  assert.equal(logged.rooms[0].code, code)
  const resumed = await a.enter(code, '不改名')
  assert.equal(resumed.players[a.id].reports[0].id, report.id)
  assert.equal(resumed.lords[a.id].name, '陆将军')
  await a.act({ type: 'dismiss', target: b.id })
  await b.act({ type: 'chat', to: g, text: '已离盟' }, 400)
  await b.act({ type: 'mark', tile: home }, 400)
  const former = await b.poll()
  assert.equal(former.lords[b.id].guild, '')
  assert.ok(!former.leagues[g].deputies.includes(b.id))
  assert.ok(!former.messages.some((x) => x.text === '同盟消息'))
  assert.equal(former.leagues[g].target, undefined)
  assert.ok(former.messages.some((x) => x.text === '南门有信'))
  console.log(
    '多人联机通过 · 注册和回登、邀请、同盟审核和离盟权限、军令、私信隔离、推送、充值与招募重试、会战并发与补发、军议与宝物精炼重试、服务重启、跨账号观察行军与占地',
  )
} finally {
  await app.close()
}
