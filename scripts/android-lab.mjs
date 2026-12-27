import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
const keydir = resolve('.local/android/test-key')
const cert = keydir + '/test.crt',
  key = keydir + '/test.key'
process.umask(0o077)
if (process.argv.includes('--prepare')) {
  if (!existsSync('.local/android/debug-key/release.p12'))
    execFileSync(process.execPath, ['scripts/android-key.mjs', '--qa'], { stdio: 'inherit' })
  mkdirSync(keydir, { recursive: true, mode: 0o700 })
  let valid = existsSync(cert) && existsSync(key)
  if (valid)
    try {
      execFileSync('openssl', ['x509', '-checkend', '86400', '-noout', '-in', cert])
    } catch {
      valid = false
    }
  if (!valid)
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-sha256',
        '-days',
        '30',
        '-nodes',
        '-subj',
        '/CN=10.0.2.2',
        '-addext',
        'subjectAltName=IP:10.0.2.2,IP:127.0.0.1',
        '-addext',
        'basicConstraints=critical,CA:TRUE',
        '-keyout',
        key,
        '-out',
        cert,
      ],
      { stdio: 'ignore' },
    )
  console.log('已准备独立的模拟器签名与本机 HTTPS 证书')
} else {
  if (!existsSync(cert) || !existsSync(key)) throw new Error('请先执行 npm run android:qa')
  const server = spawn(process.execPath, ['dist/server.mjs'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      GAME_DATA: resolve('.local/android/test-data'),
      GAME_TLS_CERT: cert,
      GAME_TLS_KEY: key,
      PORT: '19277',
      HOST: '127.0.0.1',
    },
  })
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal))
  server.once('exit', (code) => {
    process.exitCode = code ?? 1
  })
}
