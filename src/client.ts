import { createWorld, advance, soloId } from './engine/world'
import { transact } from './engine/game'
import { rule, type World, type Action, type Reply } from './engine/types'
import { heroes } from './engine/roster'
import { tiles } from './engine/map'
import { moneyKeys, buildingIds } from './engine/economy'
export type Session = { id: string; world: World; code?: string; reply?: Reply }
export type Account = {
  id?: string
  name?: string
  rooms?: { code: string; name: string; updated: number }[]
}
export const prefsKey = 'slz.prefs.1'
const saveKey = 'slz.local.1'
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
export const hasSave = () => {
  try {
    return !!localStorage.getItem(saveKey)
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
export function validateSolo(data: unknown): World {
  const w = data as World
  rule(
    w?.version === 1 &&
      w.mode === 'solo' &&
      w.creator === soloId &&
      w.players?.[soloId] &&
      Number.isSafeInteger(w.now) &&
      w.now > 0 &&
      w.start <= w.now,
    '请选择本游戏的单人存档',
  )
  rule(
    Object.keys(w.players).length <= 16 &&
      w.serial >= 1 &&
      Array.isArray(w.messages) &&
      Array.isArray(w.history),
    '存档资料缺失',
  )
  for (const [id, p] of Object.entries(w.players)) {
    rule(
      id === p.id &&
        /^(lord|npc[0-9]+)$/.test(id) &&
        w.lords[id].id === id &&
        tiles[w.lords[id].home] &&
        p.teams.length === 4,
      '主公资料有误',
    )
    rule(
      moneyKeys.every((k) => Number.isFinite(p.stock[k]) && p.stock[k] >= 0) &&
        buildingIds.every((k) => p.built[k] >= 1 && p.built[k] <= 10),
      '府库资料有误',
    )
    rule(
      p.teams.every(
        (t) =>
          Array.isArray(t.ids) &&
          t.ids.every((k) => heroes[k] && p.roster[k]) &&
          (!t.order || (t.order.end >= 0 && tiles[t.order.to])),
      ),
      '部队资料有误',
    )
    rule(
      Object.keys(p.roster).every((n) => heroes[Number(n)] && p.roster[Number(n)].lv > 0) &&
        Array.isArray(p.reports) &&
        Array.isArray(p.works),
      '将册有误',
    )
  }
  rule(
    Object.entries(w.land).every(([n, c]) => tiles[Number(n)] && w.lords[c.by]),
    '地块有误',
  )
  return w
}
export function exportSave(w: World) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(w)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = '山河列阵-第' + w.season + '季-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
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
  private memory?: World
  private fresh = 0
  constructor() {
    window.addEventListener('pagehide', () => this.persist())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.persist()
      else this.refresh()
    })
    window.addEventListener('storage', (e) => {
      if (!this.session || this.session.code || e.key !== saveKey || !e.newValue) return
      try {
        const w = validateSolo(JSON.parse(e.newValue))
        if (w.serial > this.session.world.serial || w.start !== this.session.world.start)
          this.emit({ id: soloId, world: w })
      } catch {}
    })
  }
  emit(s: Session | null) {
    this.session = s
    this.onChange(s)
  }
  persist() {
    const s = this.session
    if (!s || s.code || !this.dirty) return
    this.memory = s.world
    this.dirty = false
    if (!saveSetting(saveKey, s.world)) {
      if (!this.alerted) this.onError('浏览器存储不足，请从设置导出存档')
      this.alerted = true
    }
  }
  async refresh() {
    const s = this.session
    if (!s || this.busy) return
    if (!s.code) {
      const w = s.world
      const serial = w.serial
      advance(w, Date.now())
      if (w.serial !== serial) {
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
  startSolo(name = '云麾', reset = false, load?: World, home?: number) {
    const prior = load ?? (!reset ? (readSetting<World | null>(saveKey, null) ?? this.memory) : null)
    if (!prior && !reset && !load && hasSave()) throw new Error('本地存档无法读取，请先备份存档')
    const w = prior
      ? validateSolo(prior)
      : createWorld(soloId, name, Date.now(), Math.floor(entropy() * 4294967296), 'solo', '河洛风云', home)
    advance(w, Date.now())
    this.stop()
    this.dirty = true
    this.emit({ id: soloId, world: w })
    this.persist()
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
  stop() {
    this.persist()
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
    rule(s, '请先进入战局')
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
