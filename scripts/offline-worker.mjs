// This worker only handles a closed list of public GETs. Player saves stay in
// localStorage. Session, orders, chats and all API calls always use the network.
const bundle = __BUNDLE__
const scope = self.registration.scope
const prefix = 'slz-static@' + scope + '#'
const directory = prefix + 'directory'
const marker = scope + 'offline-index'
const paths = Object.keys(bundle.assets)
let snapshot,
  job,
  completed = 0,
  files = 0,
  warn = '',
  lastUpdate = 0

self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()))
// Serialize the handoff with a possible write by the preceding worker.
const exclusive = (fn) => (self.navigator.locks ? self.navigator.locks.request(prefix + 'write', fn) : fn())
self.addEventListener('activate', (e) =>
  e.waitUntil(
    exclusive(async () => {
      snapshot = undefined
      await self.clients.claim()
    }),
  ),
)

async function readCurrent() {
  const response = await caches.match(marker, { cacheName: directory })
  if (!response) return null
  const info = await response.json()
  if (!info.name?.startsWith(prefix + 'game-') || !info.assets) return null
  return info
}
const current = () => (snapshot ??= readCurrent())
async function report(check = false) {
  let live = await current()
  let complete = !!live
  if (check && live) {
    const cache = await caches.open(live.name)
    const keys = await cache.keys()
    complete = keys.length === Object.keys(live.assets).length
  }
  return {
    type: 'slz-offline',
    version: bundle.version,
    bytes: bundle.bytes,
    total: paths.length,
    installed: live?.version,
    latest: live?.revision === bundle.revision,
    busy: Boolean(job),
    complete,
    completed,
    files,
    warn,
  }
}
async function notify(force = false) {
  if (!force && Date.now() - lastUpdate < 120) return
  lastUpdate = Date.now()
  const data = await report(force)
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  for (const c of clients) if (c.url.startsWith(scope)) c.postMessage(data)
}
async function clearUnused(keep = '') {
  const names = await caches.keys()
  for (const name of names) if (name.startsWith(prefix + 'game-') && name !== keep) await caches.delete(name)
}

function hex(buffer) {
  return Array.from(new Uint8Array(buffer), (n) => n.toString(16).padStart(2, '0')).join('')
}
async function verify(path, response) {
  if (!response || response.status !== 200) return undefined
  const buf = await response.arrayBuffer()
  const [digest, size] = bundle.assets[path]
  if (buf.byteLength !== size || hex(await crypto.subtle.digest('SHA-256', buf)) !== digest) return undefined
  const headers = new Headers(response.headers)
  headers.delete('content-encoding')
  headers.delete('vary')
  headers.set('content-length', String(buf.byteLength))
  return new Response(buf, { status: 200, headers })
}

async function download(control) {
  const old = await current()
  // A tab closed during download may leave an unreferenced staging archive.
  await clearUnused(old?.name)
  const previous = old ? await caches.open(old.name) : null
  const next = prefix + 'game-' + bundle.revision + '-' + crypto.randomUUID()
  const cache = await caches.open(next)
  const index = await caches.open(directory)
  let cursor = 0
  const { signal } = control
  // Write a staging cache and switch the pointer in one operation. An old
  // complete edition remains playable after a failed update or cancellation.
  async function transfer() {
    while (cursor < paths.length && !signal.aborted) {
      const path = paths[cursor++],
        url = scope + path
      let result
      if (previous && old.assets[path]?.[0] === bundle.assets[path][0])
        result = await verify(path, await previous.match(url))
      if (!result) {
        const response = await fetch(url, {
          cache: 'no-store',
          credentials: 'omit',
          redirect: 'error',
          signal,
        })
        result = await verify(path, response)
      }
      if (!result) throw Error('资源校验失败，请刷新后重试。')
      if (signal.aborted) return
      await cache.put(url, result)
      completed += bundle.assets[path][1]
      files++
      await notify()
    }
  }
  const jobs = Array.from({ length: 5 }, transfer)
  try {
    await Promise.all(jobs)
    if (signal.aborted || files !== paths.length) throw Error('已取消下载')
    const info = { ...bundle, name: next }
    await index.put(marker, new Response(JSON.stringify(info)))
    snapshot = Promise.resolve(info)
  } catch (err) {
    control.abort()
    await Promise.allSettled(jobs)
    await caches.delete(next)
    throw err
  }
  await clearUnused(next).catch(() => {})
}

async function change(type) {
  if (type === 'cancel') {
    if (job && files < paths.length) job.abort()
    return
  }
  if (job) return
  const control = (job = new AbortController())
  completed = files = 0
  warn = ''
  try {
    await notify(true)
    if (type === 'clear') {
      await caches.delete(directory)
      snapshot = Promise.resolve(null)
      await clearUnused()
    } else await download(control)
  } catch (e) {
    warn =
      e.name === 'QuotaExceededError'
        ? '空间不足，请先释放设备空间。'
        : e.name === 'AbortError' || e.message === '已取消下载'
          ? '已取消下载'
          : e.message?.startsWith('资源校验')
            ? e.message
            : '连接中断或资源不可用，请重试。'
  } finally {
    job = undefined
    await notify(true)
  }
}
self.addEventListener('message', (event) => {
  if (!event.source?.url?.startsWith(scope) || event.data?.kind !== 'slz-offline') return
  const action = event.data.action
  if (action === 'status') {
    event.waitUntil(report(true).then((info) => event.source.postMessage(info)))
  } else if (['download', 'cancel', 'clear'].includes(action)) {
    event.waitUntil(action === 'cancel' || job ? change(action) : exclusive(() => change(action)))
  }
})

// Chromium and WebKit request byte ranges for audio seeking, even offline.
async function segment(response, range) {
  const data = await response.arrayBuffer()
  const size = data.byteLength
  const match = /^bytes=(\d*)-(\d*)$/.exec(range)
  const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]))
  const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (!match || (!match[1] && !match[2]) || start > end || start >= size)
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
  const headers = new Headers(response.headers)
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
  headers.set('Content-Length', String(end - start + 1))
  headers.set('Accept-Ranges', 'bytes')
  return new Response(data.slice(start, end + 1), { status: 206, headers })
}
async function serve(request, path) {
  const live = await current().catch(() => null)
  if (!live?.assets[path]) return fetch(request)
  const fallback = async () => {
    const cached = await caches.match(scope + path, { cacheName: live.name })
    if (!cached) return undefined
    const range = request.headers.get('range')
    return range ? segment(cached, range) : cached
  }
  // Reach the newest game client on connected visits. Offline or failed HTTP
  // gateways fall back to the last fully verified bundle, never API responses.
  if (
    ['index.html', 'app.js', 'app.css', 'manifest.webmanifest'].includes(path) ||
    live.assets[path][0] !== bundle.assets[path][0]
  ) {
    const control = new AbortController()
    const timer = setTimeout(() => control.abort(), 3600)
    try {
      const res = await fetch(request, { signal: control.signal })
      if (res.ok) return res
      return (await fallback()) ?? res
    } catch (e) {
      const saved = await fallback()
      if (saved) return saved
      throw e
    } finally {
      clearTimeout(timer)
    }
  }
  return (await fallback()) ?? fetch(request)
}
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(scope)) return
  const path = req.url.slice(scope.length) || 'index.html'
  if (Object.hasOwn(bundle.assets, path)) event.respondWith(serve(req, path))
})
