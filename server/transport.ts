import { createServer as http, type IncomingMessage, type RequestListener } from 'node:http'
import { createServer as https } from 'node:https'
import { createServer, type Socket } from 'node:net'
import { TLSSocket } from 'node:tls'
import { readFileSync } from 'node:fs'

export function encrypted(req: IncomingMessage) {
  return req.socket instanceof TLSSocket || process.env.SECURE_COOKIE === '1'
}

// Both transports serve identical game data. Keep the existing browser origin
// so that HTTP players do not lose access to their localStorage after upgrading.
export function gameServer(handle: RequestListener) {
  const key = process.env.GAME_TLS_KEY
  const cert = process.env.GAME_TLS_CERT
  const web = http(handle)
  if (!key && !cert) return { server: web, drain: () => web.closeIdleConnections(), tls: false }
  if (!key || !cert) throw new Error('请同时指定 GAME_TLS_KEY 与 GAME_TLS_CERT')
  const secure = https(
    {
      key: readFileSync(key),
      cert: readFileSync(cert),
      minVersion: 'TLSv1.2',
      handshakeTimeout: 10000,
    },
    handle,
  )
  const pending = new Set<Socket>()
  const server = createServer((socket) => {
    pending.add(socket)
    const clear = () => pending.delete(socket)
    const drop = () => socket.destroy()
    socket.once('close', clear)
    socket.once('error', drop)
    socket.setTimeout(10000, drop)
    // Hand off the original buffer intact to the appropriate Node parser.
    socket.once('readable', () => {
      const first: Buffer | null = socket.read(1)
      if (!first) return socket.destroy()
      clear()
      socket.off('close', clear)
      socket.off('error', drop)
      socket.off('timeout', drop)
      socket.setTimeout(0)
      socket.pause()
      socket.unshift(first)
      const handler = first[0] === 0x16 ? secure : web
      handler.emit('connection', socket)
      if (handler === web) socket.resume()
    })
  })
  server.maxConnections = 1024
  const drain = () => {
    for (const socket of pending) socket.destroy()
    secure.closeIdleConnections()
    web.closeIdleConnections()
  }
  return { server, drain, tls: true }
}
