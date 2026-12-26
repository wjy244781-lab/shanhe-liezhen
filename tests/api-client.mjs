import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
export class Player {
  constructor(app) {
    this.app = app
  }
  cookie = ''
  async api(path, body, expected = 200) {
    const r = await fetch(this.app.url + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'X-Shanhe': '1',
        'Content-Type': 'application/json',
        Cookie: this.cookie,
        Origin: this.app.url,
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await r.json()
    assert.equal(r.status, expected, path + ' ' + (data.error || ''))
    if (r.headers.has('set-cookie')) {
      const raw = r.headers.get('set-cookie')
      assert.match(raw, /HttpOnly/)
      this.cookie = raw.split(';')[0]
    }
    return data
  }
  act(action, expected, nonce = randomUUID()) {
    return this.api('act', { code: this.code, action, nonce }, expected)
  }
  async enter(code, name) {
    this.code = code
    const s = await this.api('join', { code, name })
    assert.equal(s.id, this.id)
    return s.world
  }
  async poll() {
    return (await this.api('poll', { code: this.code })).world
  }
}
