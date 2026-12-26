import { createWorld, advance, soloId } from './engine/world'
import { transact } from './engine/game'
import { rule, type World, type Action, type Reply } from './engine/types'
import { validateSolo } from './engine/save'
import { activeSlot, leaseKey, ownsSlot, readSlot, saveSlot, selectSlot, type Slot } from './archives'
export type Session = { id: string; world: World; code?: string; reply?: Reply }
export type Account = {
  id?: string
  name?: string
  rooms?: { code: string; name: string; updated: number }[]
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
    throw new Error('此站点未接入联机服务器')
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '请求未完成')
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
  private polling = false
  private generation = 0
  private dirty = false
  private alerted = false
  slot: Slot = activeSlot()
  private lease = token()
  private fresh = 0
  constructor() {
    window.addEventListener('pagehide', () => this.persist(true))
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
    if (this.polling) return
    this.polling = true
    const generation = this.generation,
      fresh = this.fresh
    try {
      const out = await request<Session>('poll', { code: s.code })
      if (!this.busy && generation === this.generation && fresh === this.fresh) {
        this.connected = true
        this.emit(out)
      }
    } catch (e) {
      if (this.connected && generation === this.generation) this.onError(errorMessage(e) + '，正在重新连接')
      this.connected = false
    } finally {
      this.polling = false
    }
  }
  startSolo(
    name = '云麾',
    reset = false,
    load?: World,
    home?: number,
    slot: Slot = this.session && !this.session.code ? this.slot : activeSlot(),
  ) {
    const prior = load ? validateSolo(load) : reset ? null : readSlot(slot)
    const w =
      prior ??
      createWorld(soloId, name, Date.now(), Math.floor(entropy() * 4294967296), 'solo', '河洛风云', home)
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
    this.emit(s)
    this.source = new EventSource('./api/events?code=' + s.code)
    this.source.addEventListener('change', () => this.refresh())
    this.pollTimer = window.setInterval(() => this.refresh(), 2600)
  }
  stop(save = true) {
    if (save) this.persist(true)
    this.generation++
    this.source?.close()
    this.source = undefined
    clearInterval(this.pollTimer)
    this.emit(null)
    this.busy = false
    this.connected = true
  }
  async send(a: Action) {
    const s = this.session
    rule(s && this.checkLease(), '请先进入战局')
    rule(!this.busy, '正在执行上一条军令')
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
      const payload = { code: s.code, action: a, nonce: token() }
      const out = await request<Session>('act', payload).catch((e) => {
        if (e instanceof TypeError || e.name === 'TimeoutError') return request<Session>('act', payload)
        throw e
      })
      rule(this.generation === gen, '战局已切换')
      this.connected = true
      this.emit(out)
      return out.reply!
    } finally {
      if (gen === this.generation) this.busy = false
    }
  }
}
export const errorMessage = (e: unknown) =>
  e instanceof TypeError ? '连接未成功，请检查服务器和网络' : e instanceof Error ? e.message : '操作未成功'
export const client = new Client()
