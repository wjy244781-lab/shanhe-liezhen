// Create, verify or restore an offline snapshot while the live SQLite database stays online.
// Run from the game directory. Backups contain private player data, never active login sessions.
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { resolve, join, basename, dirname } from 'node:path'
import { createReadStream, constants } from 'node:fs'
import { chmod, copyFile, mkdir, mkdtemp, readFile, writeFile, stat, rm } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dbName = 'shanhe.sqlite'
const data = resolve(process.env.GAME_DATA || 'data')
const backups = resolve(process.env.GAME_BACKUPS || 'backups')
const [mode = 'create', source, target, ...other] = process.argv.slice(2)
async function digest(path) {
  const h = createHash('sha256')
  for await (const part of createReadStream(path)) h.update(part)
  return h.digest('hex')
}
function inspect(path) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;')
    assert.equal(db.prepare('PRAGMA quick_check').get().quick_check, 'ok', 'SQLite 完整性检查未通过')
    assert.equal(db.prepare('PRAGMA foreign_key_check').get(), undefined, '联机数据缺少关联记录')
    const summary = {}
    for (const k of ['account', 'room', 'member', 'receipt', 'session']) {
      summary[k] = db.prepare('SELECT count(*) AS n FROM ' + k).get().n
    }
    assert.equal(summary.session, 0, '备份含有效登录会话')
    const members = db.prepare('SELECT uid FROM member WHERE room=?')
    for (const row of db.prepare('SELECT code, creator, state FROM room').iterate()) {
      const w = JSON.parse(row.state)
      assert.ok(
        w.version === 1 && w.mode === 'online' && w.creator === row.creator && w.players[row.creator],
        '战局格式有误',
      )
      const ids = members
        .all(row.code)
        .map((m) => m.uid)
        .sort()
      assert.deepEqual(
        ids,
        Object.keys(w.lords)
          .filter((id) => !w.lords[id].bot)
          .sort(),
        '战局成员不一致',
      )
      assert.ok(
        Object.keys(w.lords).every((id) => w.players[id]?.id === id),
        '战局缺少主公',
      )
    }
    return summary
  } finally {
    db.close()
  }
}
async function check(dir) {
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'))
  assert.equal(manifest.format, 1, '备份格式不符')
  const path = join(dir, dbName)
  assert.equal((await stat(path)).size, manifest.bytes, '备份大小不符')
  assert.equal(await digest(path), manifest.sha256, '备份校验值不符')
  assert.deepEqual(inspect(path), manifest.summary, '备份记录数不符')
  return manifest
}
async function snapshot() {
  const path = join(data, dbName)
  assert.ok((await stat(path)).isFile(), '找不到联机数据库，请先启动游戏或设置 GAME_DATA')
  await mkdir(backups, { recursive: true, mode: 0o700 })
  const now = new Date().toISOString()
  const dir = await mkdtemp(join(backups, 'shanhe-' + now.slice(0, 19).replace(/[:T]/g, '-') + '-'))
  try {
    const dest = join(dir, dbName)
    const live = new DatabaseSync(path, { readOnly: true })
    try {
      live.exec('PRAGMA busy_timeout=5000')
      live.prepare('VACUUM INTO ?').run(dest)
    } finally {
      live.close()
    }
    await chmod(dest, 0o600)
    const image = new DatabaseSync(dest)
    try {
      image.exec('PRAGMA journal_mode=DELETE; DELETE FROM session; VACUUM;')
    } finally {
      image.close()
    }
    const manifest = {
      format: 1,
      created: now,
      bytes: (await stat(dest)).size,
      sha256: await digest(dest),
      summary: inspect(dest),
    }
    await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', {
      flag: 'wx',
      mode: 0o600,
    })
    await check(dir)
    return { dir, ...manifest }
  } catch (error) {
    // Only the new private directory created by this command is ours to clean up.
    await rm(dir, { recursive: true, force: true })
    throw error
  }
}
async function restore(src, dst) {
  const manifest = await check(src)
  assert.ok(basename(dst) && dirname(dst) !== dst, '请指定一个新的恢复目录')
  await mkdir(dst, { mode: 0o700 })
  const dest = join(dst, dbName)
  await copyFile(join(src, dbName), dest, constants.COPYFILE_EXCL)
  await chmod(dest, 0o600)
  assert.equal(await digest(dest), manifest.sha256, '恢复后校验未通过')
  assert.deepEqual(inspect(dest), manifest.summary)
  return { dir: dst, ...manifest }
}
try {
  let result
  if (mode === 'create' && !source) result = await snapshot()
  else if (mode === 'check' && source && !target)
    result = { dir: resolve(source), ...(await check(resolve(source))) }
  else if (mode === 'restore' && source && target && !other.length)
    result = await restore(resolve(source), resolve(target))
  else throw new Error('使用 node backup.mjs create、check 备份目录、restore 备份目录 新目录')
  console.log(JSON.stringify(result, null, 2))
} catch (error) {
  console.error('操作失败。' + (error.code === 'EEXIST' ? '该目录已存在，请换用新目录。' : error.message))
  process.exitCode = 1
}
