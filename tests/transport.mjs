import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { request } from 'node:https'
import { serverHarness } from './server-harness.mjs'

const sandbox = await mkdtemp(join(tmpdir(), 'slz-transport-'))
try {
  const cert = join(sandbox, 'test.crt'),
    key = join(sandbox, 'test.key')
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=127.0.0.1',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    { stdio: 'ignore' },
  )
  process.env.GAME_TLS_CERT = cert
  process.env.GAME_TLS_KEY = key
  const ca = await readFile(cert)
  const app = await serverHarness()
  try {
    const call = (path, body, cookie = '', trust = ca) =>
      new Promise((resolve, reject) => {
        const url = app.url.replace('http:', 'https:')
        const req = request(
          url + '/api/' + path,
          {
            method: body ? 'POST' : 'GET',
            ca: trust,
            headers: { cookie, Origin: url, 'Content-Type': 'application/json', 'X-Shanhe': '1' },
            signal: AbortSignal.timeout(8000),
          },
          (res) => {
            let data = ''
            res.setEncoding('utf-8')
            res.on('data', (text) => (data += text))
            res.on('end', () => {
              try {
                resolve({
                  status: res.statusCode,
                  body: JSON.parse(data),
                  cookie: res.headers['set-cookie']?.[0],
                })
              } catch (e) {
                reject(e)
              }
            })
          },
        )
        req.on('error', reject)
        req.end(body ? JSON.stringify(body) : undefined)
      })
    const http = async (path, body, cookie = '') => {
      const res = await fetch(app.url + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined,
        headers: { 'X-Shanhe': '1', 'Content-Type': 'application/json', cookie },
        signal: AbortSignal.timeout(8000),
      })
      return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie') }
    }
    await assert.rejects(call('health', null, '', []), /certificate|signed/)
    await Promise.all(
      Array.from({ length: 18 }, async (_, i) => {
        const c = await (i % 2 ? http : call)('health')
        assert.equal(c.status, 200)
        assert.ok(c.body.ok)
      }),
    )
    const account = await call('register', { name: '长河向晚', password: 'test-password-nonsensitive' })
    assert.equal(account.status, 200)
    assert.match(account.cookie, /^__Host-shanhe_auth=/)
    assert.match(account.cookie, /; Secure/)
    assert.match(account.cookie, /; HttpOnly/)
    const b = await http('register', { name: '万里横舟', password: 'local-regression-account' })
    assert.match(b.cookie, /^shanhe_auth=/)
    const tlsToken = account.cookie.split(';')[0],
      webToken = b.cookie.split(';')[0]
    assert.deepEqual((await http('session', null, tlsToken)).body, {})
    assert.deepEqual((await call('session', null, webToken)).body, {})
    const room = await call('create', { name: '长河', title: '同川' }, tlsToken)
    assert.equal(room.status, 200)
    const code = room.body.code
    const join = await http('join', { name: '孤舟', code }, webToken)
    assert.equal(join.status, 200)
    const poll = await call('poll', { code }, tlsToken)
    assert.ok(poll.body.world.lords[b.body.id])
    const stream = await new Promise((resolve, reject) => {
      const req = request(
        app.url.replace('http:', 'https:') + '/api/events?code=' + code,
        { ca, headers: { cookie: tlsToken }, signal: AbortSignal.timeout(9000) },
        resolve,
      )
      req.on('error', reject)
      req.end()
    })
    assert.equal(stream.statusCode, 200)
    const change = new Promise((resolve, reject) => {
      stream.on('data', (b) => {
        if (b.toString().includes('event: change')) resolve()
      })
      stream.on('error', reject)
    })
    const act = await http(
      'act',
      { code, nonce: 'transport1234567890', action: { type: 'charge', index: 0, simulated: true } },
      webToken,
    )
    assert.equal(act.status, 200)
    await change
    stream.destroy()
    await app.restart()
    assert.equal((await call('session', null, tlsToken)).body.id, account.body.id)
    assert.equal((await http('session', null, webToken)).body.id, b.body.id)
    assert.equal((await call('logout', {}, tlsToken)).status, 200)
    assert.deepEqual((await call('session', null, tlsToken)).body, {})
    console.log(
      '同端口 HTTP 与 HTTPS 共局通过 · 默认拒绝未知证书、双向会话隔离、跨端入局、即时推送、重启、登出',
    )
  } finally {
    await app.close()
  }
} finally {
  await rm(sandbox, { force: true, recursive: true })
}
