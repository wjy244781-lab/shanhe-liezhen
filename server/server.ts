import { tiles, spawnOptions, startZone } from '../src/engine/map'
import { version } from '../package.json'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { encrypted, gameServer } from './transport'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomInt, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { gzipSync } from 'node:zlib'
import { mkdirSync, statSync, createReadStream } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rule, words, type World, type Action } from '../src/engine/types'
import {
  createWorld,
  addPlayer,
  view,
  advance,
  sync,
  maxHumans,
  onlineLimit,
  availableBases,
} from '../src/engine/world'
import { releaseSeat, mustering } from '../src/engine/accord'
import { transact } from '../src/engine/game'

const root = resolve(fileURLToPath(new URL('./web', import.meta.url)))
const dbPath = resolve(process.env.GAME_DATA || 'data')
mkdirSync(dbPath, { recursive: true, mode: 0o700 })
const db = new DatabaseSync(join(dbPath, 'shanhe.sqlite'))
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA busy_timeout=5000;
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS account(id TEXT PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, salt TEXT NOT NULL, verifier TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS session(hash TEXT PRIMARY KEY, uid TEXT REFERENCES account(id), expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS room(code TEXT PRIMARY KEY,name TEXT,creator TEXT,updated INTEGER, state TEXT);
  CREATE TABLE IF NOT EXISTS member(uid TEXT REFERENCES account(id), room TEXT REFERENCES room(code), PRIMARY KEY(uid,room));
  CREATE TABLE IF NOT EXISTS receipt(room TEXT,uid TEXT,nonce TEXT,ts INTEGER,reply TEXT,PRIMARY KEY(room,uid,nonce));
  CREATE INDEX IF NOT EXISTS active_user ON session(uid);
  CREATE INDEX IF NOT EXISTS old_receipt ON receipt(ts);
`)
const query = (sql: string, ...args: (number | string)[]) =>
  db.prepare(sql).get(...args) as Record<string, any> | undefined
const write = (sql: string, ...args: (number | string)[]) => db.prepare(sql).run(...args)
const rows = (sql: string, ...args: (number | string)[]) => db.prepare(sql).all(...args)
const tx = <T>(fn: () => T) => {
  db.exec('BEGIN IMMEDIATE')
  try {
    const r = fn()
    db.exec('COMMIT')
    return r
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
const makeId = () => randomBytes(12).toString('hex')
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const random = () => randomInt(0x100000000) / 0x100000000
const password = promisify(scrypt)
const day = 86400000
function cleanup() {
  write('DELETE FROM session WHERE expires<?', Date.now())
  write('DELETE FROM receipt WHERE ts<?', Date.now() - day * 14)
}
cleanup()
setInterval(cleanup, day).unref()
function list(id: string) {
  return rows(
    `SELECT r.code,r.name,r.updated, CASE WHEN json_type(r.state,'$.accord') IS NULL THEN '随时加入' WHEN json_type(r.state,'$.accord.launched') IS NULL THEN '约战候场' ELSE '约战' END AS kind FROM room r JOIN member m ON r.code=m.room WHERE m.uid=? ORDER BY r.updated DESC`,
    id,
  )
}
const prepWorld = db.prepare('SELECT state FROM room WHERE code=?')
function readWorld(code: string): World {
  const row = prepWorld.get(code)
  rule(row, '战局不存在，请核对邀请码')
  return JSON.parse(row.state as string)
}
function save(code: string, w: World) {
  write('UPDATE room SET state=?,updated=? WHERE code=?', JSON.stringify(w), Date.now(), code)
}
const listeners = new Map<string, Set<ServerResponse>>()
const viewer = new WeakMap<ServerResponse, string>()
function signal(code: string, departed?: string) {
  for (const res of listeners.get(code) ?? []) {
    if (res.writableEnded) continue
    if (departed && viewer.get(res) === departed) res.end('event: departed\ndata: 1\n\n')
    else res.write('event: change\ndata: 1\n\n')
  }
}
const throttle = new Map<string, { n: number; until: number }>()
function limit(id: string, n: number, window: number) {
  let b = throttle.get(id)
  if (!b || b.until < Date.now()) {
    b = { n: 0, until: Date.now() + window }
    throttle.set(id, b)
  }
  if (++b.n > n) throw new HttpError(429, '操作太频繁，请稍后再试')
}
setInterval(() => {
  for (const [k, v] of throttle) if (v.until < Date.now()) throttle.delete(k)
}, 60000).unref()
class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
function headers(res: ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self'; media-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  )
}
function respond(req: IncomingMessage, res: ServerResponse, data: unknown, status = 200) {
  const raw = Buffer.from(JSON.stringify(data)),
    gzip = raw.length > 2000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')
  const body = gzip ? gzipSync(raw, { level: 3 }) : raw
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
    'Content-Length': body.length,
  })
  res.end(body)
}
async function body(req: IncomingMessage) {
  const chunks: Buffer[] = []
  let n = 0
  for await (const chunk of req) {
    if ((n += chunk.length) > 16000) throw new HttpError(413, '请求过大')
    chunks.push(chunk)
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString())
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>
  } catch {}
  throw new HttpError(400, '请求格式有误')
}
const cookieName = (req: IncomingMessage) => (encrypted(req) ? '__Host-shanhe_auth' : 'shanhe_auth')
const cookie = (req: IncomingMessage, v: string, sec: number) =>
  cookieName(req) +
  '=' +
  v +
  '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
  sec +
  (encrypted(req) ? '; Secure' : '')
function auth(req: IncomingMessage) {
  const prefix = cookieName(req) + '='
  const token = req.headers.cookie
    ?.split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(prefix))
    ?.slice(prefix.length)
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return
  const h = hash(token)
  const row = query(
    'SELECT a.id,a.name FROM account a JOIN session s ON s.uid=a.id WHERE hash=? AND expires>?',
    h,
    Date.now(),
  )
  if (row) return { id: String(row.id), name: String(row.name), h }
}
function pickBase(zone: unknown, w?: World) {
  if (zone === undefined) return undefined
  rule(typeof zone === 'number' && startZone.includes(zone), '请选择可起兵的州郡')
  const base = (w ? availableBases(w) : spawnOptions).find((i) => tiles[i].zone === zone)
  rule(base !== undefined, '该州没有空位，请换一州或选择自动分配')
  return base
}
async function api(req: IncomingMessage, res: ServerResponse, path: string, url: URL) {
  const ip = req.socket.remoteAddress || 'local'
  const user = auth(req)
  if (req.method === 'GET' && path === 'session')
    return respond(req, res, user ? { id: user.id, name: user.name, rooms: list(user.id) } : {})
  if (req.method === 'GET' && path === 'health') return respond(req, res, { ok: true, version })
  if (req.method === 'GET' && path === 'events') {
    if (!user) throw new HttpError(401, '请先登录')
    const code = url.searchParams.get('code') || ''
    rule(query('SELECT 1 FROM member WHERE uid=? AND room=?', user.id, code), '无权订阅')
    const active = listeners.get(code) ?? new Set<ServerResponse>()
    rule(active.size < 80, '战局连接已满')
    listeners.set(code, active)
    active.add(res)
    viewer.set(res, user.id)
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    })
    res.write('retry: 5000\n\n')
    const timer = setInterval(() => res.write(': ping\n\n'), 18000)
    res.on('close', () => {
      clearInterval(timer)
      active.delete(res)
      if (!active.size) listeners.delete(code)
    })
    return
  }
  if (req.method !== 'POST') throw new HttpError(405, '请求方式有误')
  if (req.headers['x-shanhe'] !== '1' || !req.headers['content-type']?.startsWith('application/json'))
    throw new HttpError(403, '禁止跨站写入')
  const origin = req.headers.origin
  if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, '请求来源不符')
  const b = await body(req)
  if (path === 'register' || path === 'login') {
    limit(ip + 'auth', 36, 60000)
    const name = words(b.name, 18, 2)
    rule(/^[\p{L}\p{N}_-]+$/u.test(name), '账号限文字、数字、下划线和减号')
    rule(
      typeof b.password === 'string' && b.password.length >= 8 && b.password.length <= 100,
      '密码需为 8 至 100 个字符',
    )
    let row = query('SELECT * FROM account WHERE name=?', name)
    const salt = row?.salt ?? makeId()
    const derived = (await password(b.password, salt, 64)) as Buffer
    if (path === 'register') {
      rule(!row && !query('SELECT 1 FROM account WHERE name=?', name), '此账号已注册')
      row = { id: makeId(), name }
      write('INSERT INTO account VALUES(?,?,?,?)', row.id, name, salt, derived.toString('hex'))
    } else rule(row && timingSafeEqual(derived, Buffer.from(row.verifier, 'hex')), '账号或密码错误')
    const token = randomBytes(32).toString('hex')
    write('INSERT INTO session VALUES(?,?,?)', hash(token), row.id, Date.now() + day * 30)
    res.setHeader('Set-Cookie', cookie(req, token, 2592000))
    return respond(req, res, { id: row.id, name: row.name, rooms: list(row.id) })
  }
  if (!user) throw new HttpError(401, '登录已过期，请重新登录')
  const id = user.id
  if (b.asId !== undefined && b.asId !== id) throw new HttpError(409, '登录账号已切换，请重新进入战局')
  limit(id, 200, 10000)
  if (path === 'logout') {
    write('DELETE FROM session WHERE hash=?', user.h)
    res.setHeader('Set-Cookie', cookie(req, '', 0))
    return respond(req, res, {})
  }
  if (path === 'create') {
    rule(list(id).length < 20, '最多参与 20 个战局')
    const code = randomBytes(4).toString('hex').toUpperCase()
    const title = words(b.title, 16),
      name = words(b.name, 10)
    const w = createWorld(id, name, Date.now(), randomInt(0x100000000), 'online', title, pickBase(b.zone))
    rule(b.fair === undefined || typeof b.fair === 'boolean', '请选择有效的开局方式')
    if (b.fair) w.accord = { revision: 1, ready: [] }
    tx(() => {
      write('INSERT INTO room VALUES(?,?,?,?,?)', code, title, id, w.now, JSON.stringify(w))
      write('INSERT INTO member VALUES(?,?)', id, code)
    })
    return respond(req, res, { code, world: view(w, id), id })
  }
  const code = words(b.code, 8, 8).toUpperCase()
  if (!['join', 'act', 'poll', 'resolve', 'releaseSeat'].includes(path)) throw new HttpError(404, '无此接口')
  const read = path === 'poll'
  if (!read) limit('act' + id, 60, 10000)
  const data = tx(() => {
    const now = Date.now()
    const member = !!query('SELECT 1 FROM member WHERE uid=? AND room=?', id, code)
    if (!member && path !== 'join') throw new HttpError(403, '请先加入战局')
    let w = readWorld(code)
    const previous = w.now
    const changed = advance(w, now)
    let reply: unknown
    if (path === 'releaseSeat') {
      const target = words(b.target, 24, 24)
      const empty = releaseSeat(w, id, target, b.revision)
      write('DELETE FROM member WHERE uid=? AND room=?', target, code)
      if (empty) {
        write('DELETE FROM receipt WHERE room=?', code)
        write('DELETE FROM room WHERE code=?', code)
      } else {
        sync(w)
        write('UPDATE room SET creator=? WHERE code=?', w.creator, code)
        save(code, w)
      }
      return { left: id === target }
    }
    if (path === 'join' && !member) {
      rule(!w.accord || mustering(w), '约战已经开始，不能中途加入')
      rule(onlineLimit(w) < maxHumans, '战局已满')
      rule(list(id).length < 20, '最多参与 20 个战局')
      addPlayer(w, id, words(b.name, 10), pickBase(b.zone, w))
      sync(w)
      write('INSERT INTO member VALUES(?,?)', id, code)
    }
    if (path === 'act' || path === 'resolve') {
      const nonce = words(b.nonce, 48, 12)
      const prev = query('SELECT reply FROM receipt WHERE room=? AND uid=? AND nonce=?', code, id, nonce)
      if (prev) reply = JSON.parse(prev.reply)
      else {
        // If neither attempt arrived, close the nonce in the same transaction as
        // this check. A delayed packet cannot execute after we report failure.
        if (path === 'resolve') reply = { aborted: true, text: '上次军令未送达，未执行' }
        else {
          const result = transact(w, id, b.action as Action, now, random)
          w = result.world
          reply = result.reply
        }
        write('INSERT INTO receipt VALUES(?,?,?,?,?)', code, id, nonce, now, JSON.stringify(reply))
      }
    }
    // Passive income is fully derived from the last timestamp. Persist every
    // command and timed transition, but coalesce idle polling across viewers.
    if (!read || changed || w.now - previous >= 15000) save(code, w)
    return { id, code, world: view(w, id), reply }
  })
  if (!read) signal(code, path === 'releaseSeat' ? words(b.target, 24, 24) : undefined)
  return respond(req, res, data)
}
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
}
function serve(req: IncomingMessage, res: ServerResponse, path: string) {
  const file = resolve(root, '.' + (path === '/' ? '/index.html' : path)),
    ext = extname(file)
  if (!file.startsWith(root + sep) || !mime[ext] || !['GET', 'HEAD'].includes(req.method || ''))
    throw new HttpError(404, '未找到资源')
  const info = statSync(file, { throwIfNoEntry: false })
  if (!info?.isFile()) throw new HttpError(404, '未找到资源')
  const etag = '"' + info.size + '-' + Math.floor(info.mtimeMs) + '"'
  res.setHeader('ETag', etag)
  res.setHeader('Cache-Control', /\.(html|js|css)$/.test(file) ? 'no-cache' : 'public,max-age=86400')
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304)
    res.end()
    return
  }
  let start = 0,
    end = info.size - 1
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  if (range) {
    start = Number(range[1])
    end = range[2] ? Math.min(end, Number(range[2])) : end
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + info.size })
      res.end()
      return
    }
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + info.size)
  }
  res.writeHead(range ? 206 : 200, {
    'Content-Type': mime[ext],
    'Content-Length': end - start + 1,
    'Accept-Ranges': 'bytes',
  })
  if (req.method === 'HEAD') res.end()
  else
    createReadStream(file, { start, end })
      .on('error', () => res.destroy())
      .pipe(res)
}
const { server, drain, tls } = gameServer(async (req, res) => {
  headers(res)
  try {
    const url = new URL(req.url || '/', 'http://localhost')
    const path = decodeURIComponent(url.pathname)
    if (path.startsWith('/api/')) await api(req, res, path.slice(5), url)
    else serve(req, res, path)
  } catch (e) {
    if (res.headersSent) {
      res.end()
      return
    }
    const known = e instanceof HttpError || (e instanceof Error && /[\u4e00-\u9fff]/.test(e.message))
    if (!known) console.error('Request failed', e)
    respond(
      req,
      res,
      { error: known ? (e as Error).message : '请求未完成' },
      e instanceof HttpError ? e.status : known ? 400 : 500,
    )
  }
})
const port = Number(process.env.PORT || 4180),
  host = process.env.HOST || '127.0.0.1'
server.listen(port, host, () => {
  const address = server.address()
  if (tls) console.log('已启用同端口 HTTPS 联机')
  console.log(
    '山河列阵  http://' + host + ':' + (typeof address === 'object' && address ? address.port : port),
  )
})
for (const name of ['SIGINT', 'SIGTERM'])
  process.on(name, () => {
    for (const set of listeners.values()) for (const s of set) s.end()
    server.close(() => {
      db.close()
      process.exit(0)
    })
    drain()
  })
