import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
export async function serverHarness(file = 'dist/server.mjs') {
  const data = await mkdtemp(join(tmpdir(), 'shanhe-qa-'))
  let processRef, base
  async function start(storage = data) {
    const service = spawn(process.execPath, [resolve(file)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GAME_DATA: storage, PORT: '0', HOST: '127.0.0.1', SECURE_COOKIE: '0' },
    })
    processRef = service
    let stderr = ''
    service.stderr.on('data', (d) => {
      stderr += String(d)
    })
    base = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Test server did not start: ' + stderr)), 8000)
      service.stdout.on('data', (d) => {
        const url = d.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
        if (url) {
          clearTimeout(timer)
          resolve(url)
        }
      })
      service.once('error', reject)
      service.once('exit', (code) => {
        clearTimeout(timer)
        reject(new Error('Test server exited (' + code + '): ' + stderr))
      })
    })
  }
  async function stop() {
    if (!processRef || processRef.exitCode !== null || processRef.signalCode !== null) return
    const done = once(processRef, 'exit')
    processRef.kill('SIGTERM')
    await done
  }
  async function close() {
    await stop()
    await rm(data, { recursive: true, force: true })
  }
  try {
    await start()
  } catch (e) {
    await close()
    throw e
  }
  return {
    get url() {
      return base
    },
    data,
    async restart(storage = data) {
      await stop()
      await start(storage)
    },
    close,
  }
}
