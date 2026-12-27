import type { Difficulty } from './engine/types'
import { createWorld, advance, soloId } from './engine/world'
import { transact } from './engine/game'
import { rule, type World, type Action, type Reply } from './engine/types'
import { validateSolo } from './engine/save'
import { activeSlot, leaseKey, ownsSlot, readSlot, saveSlot, selectSlot, type Slot } from './archives'
export type Session = { id: string; world: World; code?: string; reply?: Reply }
export type Account = {
  id?: string
  name?: string
  rooms?: { code: string; name: string; updated: number; kind?: string }[]
}
export const prefsKey = 'slz.prefs.1'
export const filePlay = location.protocol === 'file:'
export const entropy = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
export const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)))
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
export function readSetting<T>(key: string, defaultValue: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? defaultValue
  } catch {
    return defaultValue
  }
}
export function saveSetting(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
class RequestError extends Error {
  constructor(
    public status: number,
    text: string,
  ) {
    super(text)
  }
}
const invalidSession = (e: unknown) => e instanceof RequestError && [401, 403, 409].includes(e.status)
const ambiguous = (e: unknown) =>
  e instanceof TypeError ||
  e instanceof SyntaxError ||
  (e instanceof Error && e.name === 'TimeoutError') ||
  (e instanceof RequestError && e.status >= 500)
const pendingKey = (s: Session) => 'slz.order.' + s.id + '.' + s.code
function readPending(s: Session, alert: (message: string) => void): string | undefined {
  try {
    const saved = sessionStorage.getItem(pendingKey(s))
    if (!saved) return
    const { nonce, at } = JSON.parse(saved)
    if (
      typeof nonce === 'string' &&
      /^[a-f0-9]{24}$/.test(nonce) &&
      Number.isSafeInteger(at) &&
      s.world.now - at < 14 * 86400000
    )
      return nonce
    sessionStorage.removeItem(pendingKey(s))
    alert('回执已过期，请核对战局和库存记录')
  } catch {
    return undefined
  }
}
function cachePending(s: Session, nonce?: string) {
  try {
    if (nonce) sessionStorage.setItem(pendingKey(s), JSON.stringify({ nonce, at: s.world.now }))
    else sessionStorage.removeItem(pendingKey(s))
  } catch {
    /* Browser storage may be unavailable. Keep the live receipt in memory. */
  }
}
export async function request<T>(path: string, body?: unknown): Promise<T> {
  if (filePlay) throw new Error('离线包仅含单人模式。联机请启动随包服务器。')
  const res = await fetch('./api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Shanhe': '1', 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(13000),
  })
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw new RequestError(res.status >= 500 ? res.status : 502, '未收到完整的联机回执')
  const data = await res.json()
  if (!res.ok) throw new RequestError(res.status, data.error || '请求未完成')
  return data
}
export class Client {
  session: Session | null = null
  onChange: (s: Session | null) => void = () => {}
  onError: (s: string) => void = () => {}
  busy = false
  connected = true
  private pollTimer?: number
  private source?: EventSource
  private polling?: number
  private pending?: string
  get reconciling() {
    return !!this.pending && !this.busy
  }
  private generation = 0
  private dirty = false
  private alerted = false
  slot: Slot = activeSlot()
  private lease = token()
  private fresh = 0
  constructor() {
    window.addEventListener('pagehide', () => this.persist(true))
    window.addEventListener('shanhe:sleep', () => this.persist(true))
    window.addEventListener('shanhe:wake', () => void this.refresh())
    window.addEventListener('online', () => {
      if (this.session?.code) void this.refresh()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.persist(true)
      else this.refresh()
    })
    window.addEventListener('storage', (e) => {
      if (e.key === leaseKey(this.slot)) this.checkLease()
    })
  }
  private checkLease() {
    if (!this.session || this.session.code || ownsSlot(this.slot, this.lease)) return true
    this.dirty = false
    this.stop(false)
    this.onError('此存档已在另一个窗口接管，本窗口已退出战局')
    return false
  }
  emit(s: Session | null) {
    this.session = s
    this.onChange(s)
  }
  persist(force = false, overwriting = false) {
    const s = this.session
    if (!s || s.code || (!this.dirty && !force) || !ownsSlot(this.slot, this.lease)) return
    this.dirty = false
    if (!saveSlot(this.slot, s.world, overwriting)) {
      if (!this.alerted) this.onError('浏览器存储不足，请从设置导出存档')
      this.alerted = true
    } else this.alerted = false
  }
  async refresh() {
    const s = this.session
    if (!s || this.busy || !this.checkLease()) return
    if (!s.code) {
      const w = s.world
      if (advance(w, Date.now())) {
        this.dirty = true
        this.persist()
      }
      this.emit({ id: soloId, world: { ...w } })
      return
    }
    if (this.polling === this.generation) return
    const generation = this.generation,
      fresh = this.fresh,
      pending = this.pending
    this.polling = generation
    try {
      const out = await request<Session>(pending ? 'resolve' : 'poll', {
        code: s.code,
        asId: s.id,
        nonce: pending,
      })
      if (!this.busy && generation === this.generation && fresh === this.fresh) {
        if (out.id !== s.id) throw new RequestError(409, '登录账号已切换，请重新进入战局')
        this.connected = true
        if (pending) {
          cachePending(s)
          this.pending = undefined
        }
        this.emit(out)
        if (pending)
          this.onError(
            out.reply?.aborted ? out.reply.text : '已确认上次军令生效 · ' + (out.reply?.text || '请查看战局'),
          )
      }
    } catch (e) {
      if (generation !== this.generation || fresh !== this.fresh) return
      if (invalidSession(e)) {
        this.stop(false)
        this.onError(errorMessage(e))
        return
      }
      if (this.connected) this.onError(errorMessage(e) + '，正在重新连接')
      this.connected = false
    } finally {
      if (generation === this.polling) this.polling = undefined
    }
  }
  startSolo(
    name = '云麾',
    reset = false,
    load?: World,
    home?: number,
    slot: Slot = this.session && !this.session.code ? this.slot : activeSlot(),
    difficulty: Difficulty = '逐鹿',
  ) {
    const prior = load ? validateSolo(load) : reset ? null : readSlot(slot)
    const w =
      prior ??
      createWorld(
        soloId,
        name,
        Date.now(),
        Math.floor(entropy() * 4294967296),
        'solo',
        '河洛风云',
        home,
        difficulty,
      )
    advance(w, Date.now())
    this.stop()
    this.slot = slot
    this.lease = token()
    selectSlot(slot, this.lease)
    this.dirty = true
    this.emit({ id: soloId, world: w })
    this.persist(true, !!load || reset)
    this.pollTimer = window.setInterval(() => this.refresh(), 500)
  }
  startOnline(s: Session) {
    this.stop()
    this.connected = true
    this.pending = readPending(s, this.onError)
    this.emit(s)
    if (this.pending) void this.refresh()
    this.source = new EventSource('./api/events?code=' + s.code)
    const source = this.source
    this.source.addEventListener('departed', () => {
      if (this.source !== source) return
      cachePending(s)
      this.stop(false)
      this.onError('候场席位已释放，已返回标题')
    })
    this.source.addEventListener('change', () => {
      if (this.source === source) void this.refresh()
    })
    this.pollTimer = window.setInterval(() => this.refresh(), 2600)
  }
  stop(save = true) {
    if (save) this.persist(true)
    this.generation++
    this.source?.close()
    this.source = undefined
    this.pending = undefined
    clearInterval(this.pollTimer)
    this.emit(null)
    this.busy = false
    this.connected = true
  }
  async releaseSeat(target: string, revision: number) {
    const s = this.session
    rule(s?.code && s.world.accord, '请先进入好友约战')
    rule(!this.busy && !this.pending && this.connected, '请等待上次指令完成')
    this.busy = true
    const gen = this.generation
    this.fresh++
    try {
      const out = await request<{ left: boolean }>('releaseSeat', {
        code: s.code,
        asId: s.id,
        target,
        revision,
      })
      if (this.generation === gen && out.left) this.stop(false)
    } finally {
      if (this.generation === gen) {
        this.busy = false
        void this.refresh()
      }
    }
  }
  async send(a: Action) {
    const s = this.session
    rule(s && this.checkLease(), '请先进入战局')
    rule(!this.busy, '正在执行上一条军令')
    rule(!this.pending, '正在核对上次军令，请稍候')
    rule(!s.code || this.connected, '网络正在恢复，连接后再下令')
    this.busy = true
    const gen = this.generation
    this.fresh++
    try {
      if (!s.code) {
        const { world, reply } = transact(s.world, s.id, a, Date.now(), entropy)
        this.dirty = true
        this.emit({ id: s.id, world })
        this.persist()
        return reply
      }
      const payload = { code: s.code, asId: s.id, action: a, nonce: token() }
      this.pending = payload.nonce
      cachePending(s, payload.nonce)
      let uncertain = false
      try {
        const out = await request<Session>('act', payload).catch((e) => {
          if (ambiguous(e) && gen === this.generation) {
            uncertain = true
            return request<Session>('act', payload)
          }
          throw e
        })
        rule(this.generation === gen, '战局已切换')
        if (out.id !== s.id) throw new RequestError(409, '登录账号已切换，请重新进入战局')
        cachePending(s)
        this.pending = undefined
        this.connected = true
        this.emit(out)
        if (out.reply?.aborted) throw new Error(out.reply.text)
        return out.reply!
      } catch (e) {
        if (gen !== this.generation) throw e
        if (!uncertain && !ambiguous(e)) {
          cachePending(s)
          this.pending = undefined
        }
        if (invalidSession(e)) {
          this.stop(false)
          throw e
        }
        if (this.pending) {
          this.connected = false
          throw new Error('未收到完整回执，正在核对上次军令')
        }
        throw e
      }
    } finally {
      if (gen === this.generation) this.busy = false
    }
  }
}
export const errorMessage = (e: unknown) =>
  e instanceof TypeError ? '连接未成功，请检查服务器和网络' : e instanceof Error ? e.message : '操作未成功'
export const client = new Client()
