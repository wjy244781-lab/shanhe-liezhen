import { watch } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
let server,
  timer,
  again = false,
  running = false
async function rebuild() {
  if (running) {
    again = true
    return
  }
  running = true
  const child = spawn(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' })
  const [code] = await once(child, 'close')
  if (code === 0) {
    if (server?.exitCode === null) {
      const done = once(server, 'close')
      server.kill()
      await done
    }
    server = spawn(process.execPath, ['dist/server.mjs'], { stdio: 'inherit' })
  }
  running = false
  if (again) {
    again = false
    rebuild()
  }
}
for (const dir of ['src', 'server', 'public'])
  watch(dir, { recursive: true }, () => {
    clearTimeout(timer)
    timer = setTimeout(rebuild, 300)
  })
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => {
    server?.kill()
    process.exit()
  })
rebuild()
