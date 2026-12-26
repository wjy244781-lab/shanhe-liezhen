import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, readFile, writeFile, stat } from 'node:fs/promises'
import { Player } from './api-client.mjs'
import { serverHarness } from './server-harness.mjs'
const app = await serverHarness()
const db = new DatabaseSync(join(app.data, 'shanhe.sqlite'), { readOnly: true })
const creds = Array.from({ length: 12 }, (_, i) => ({ name: '军帐' + (i + 1), password: randomUUID() }))
const clients = creds.map(() => new Player(app))
const players = clients.slice(0, 11)
const [captain] = clients
const backupCli = resolve('scripts/backup.mjs')
function runBackup(args, ok = true) {
  const out = spawnSync(process.execPath, [backupCli, ...args], {
    env: { ...process.env, GAME_DATA: app.data, GAME_BACKUPS: join(app.data, 'copies') },
    encoding: 'utf8',
    timeout: 15000,
  })
  if (ok) {
    assert.equal(out.status, 0, out.stderr)
    return JSON.parse(out.stdout)
  }
  assert.notEqual(out.status, 0, '不应接受此备份操作')
  return out.stderr
}
const elapsed = []
try {
  await Promise.all(
    clients.map(async (c, i) => {
      c.id = (await c.api('register', creds[i])).id
    }),
  )
  const room = await captain.api('create', { title: '十二家试演', name: '统帅' })
  const code = (captain.code = room.code)
  await Promise.all(players.slice(1).map((c, i) => c.enter(code, '主公' + i)))
  const closed = await clients[11].api('join', { code, name: '客座' }, 400)
  assert.match(closed.error, /已满/)
  const base = await captain.poll()
  assert.equal(Object.keys(base.lords).length, 16)
  assert.equal(new Set(Object.values(base.lords).map((l) => l.home)).size, 16)
  const draw = { type: 'draw', banner: '群星入汉', n: 10, clan: '魏' }
  const reusable = randomUUID()
  await Promise.all(
    players.map(async (c) => {
      const results = await Promise.all([
        c.act(draw, 200, reusable),
        c.act(draw, 200, reusable),
        c.act(draw, 200, reusable),
      ])
      assert.deepEqual(results[0].reply, results[1].reply)
      assert.deepEqual(results[0].reply, results[2].reply)
      assert.equal(results[0].world.players[c.id].draws.length, 10)
    }),
  )
  const day = base.players[captain.id].day
  await Promise.all(players.map((c) => c.act({ type: 'river', day, slot: 0, fleet: 0, plan: '锋矢' })))
  const query = db.prepare('SELECT updated FROM room WHERE code=?')
  const saved = query.get(code).updated
  const allWrites = new Set()
  for (let n = 0; n < 20; n++) {
    await Promise.all(
      players.map(async (c) => {
        const t = performance.now()
        const w = await c.poll()
        elapsed.push(performance.now() - t)
        assert.equal(Object.keys(w.lords).length, 16)
        assert.equal(Object.keys(w.river.records).length, 11)
        assert.equal(w.river.records[c.id].attempts, 1)
        assert.deepEqual(Object.keys(w.players), [c.id])
        assert.equal(w.players[c.id].orders, 29)
        assert.equal(w.players[c.id].draws.length, 10)
      }),
    )
    allWrites.add(query.get(code).updated)
  }
  assert.equal(allWrites.size, 1)
  assert.equal(query.get(code).updated, saved)
  elapsed.sort((a, b) => a - b)
  console.log(
    '11 位真人账号、5 路电脑，220 次读取。中位数 ' +
      Math.round(elapsed[109]) +
      ' ms，P95 ' +
      Math.round(elapsed[208]) +
      ' ms，20 批读取的不同写入时刻 ' +
      allWrites.size +
      '，最后一次读取与军令入库间隔 ' +
      (query.get(code).updated - saved) +
      ' ms',
  )
  const copy = runBackup(['create'])
  assert.deepEqual(copy.summary, { account: 12, room: 1, member: 11, receipt: 22, session: 0 })
  assert.equal(runBackup(['check', copy.dir]).sha256, copy.sha256)
  if (process.platform !== 'win32')
    assert.equal((await stat(join(copy.dir, 'shanhe.sqlite'))).mode & 0o077, 0)
  assert.equal(db.prepare('SELECT count(*) AS n FROM session').get().n, 12)
  await captain.act({ type: 'profile', name: '江边主帅', bio: '紧急战报', avatar: 0 })
  assert.equal((await captain.poll()).lords[captain.id].name, '江边主帅')
  assert.match(runBackup(['restore', copy.dir, app.data], false), /已存在/)
  const recovered = join(app.data, 'restored')
  assert.equal(runBackup(['restore', copy.dir, recovered]).sha256, copy.sha256)
  const altered = join(app.data, 'bad')
  await mkdir(altered)
  await copyFile(join(copy.dir, 'manifest.json'), join(altered, 'manifest.json'))
  const contents = await readFile(join(copy.dir, 'shanhe.sqlite'))
  contents[480] ^= 1
  await writeFile(join(altered, 'shanhe.sqlite'), contents)
  assert.match(runBackup(['check', altered], false), /校验值不符/)
  assert.match(runBackup(['restore', altered, join(app.data, 'blocked')], false), /校验值不符/)
  await app.restart(recovered)
  await captain.api('poll', { code }, 401)
  await Promise.all(
    players.map(async (c, i) => {
      const session = await c.api('login', creds[i])
      assert.equal(session.id, c.id)
      assert.equal(session.rooms.length, 1)
      assert.equal(session.rooms[0].code, code)
      const w = await c.enter(code, '保留名称')
      assert.equal(w.lords[captain.id].name, '统帅')
      assert.equal(Object.keys(w.river.records).length, 11)
      assert.equal(w.river.records[c.id].attempts, 1)
      assert.equal(w.players[c.id].draws.length, 10)
      const again = await c.act(draw, 200, reusable)
      assert.equal(again.world.players[c.id].draws.length, 10)
      assert.equal(again.reply.draw.length, 10)
    }),
  )
  await captain.act({ type: 'profile', name: '恢复后', bio: '战局继续', avatar: 0 })
  assert.equal((await players[10].poll()).lords[captain.id].name, '恢复后')
  console.log('恢复后续玩通过 · 旧会话失效，11 账号登录原房间，招募凭证与会战保留，重新发令可见')
  console.log('在线一致性备份通过 · 会话已排除，原服务继续可写，拒绝覆盖与损坏副本')
} finally {
  db.close()
  await app.close()
}
