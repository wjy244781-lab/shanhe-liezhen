import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
const sdk = resolve(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '.local/android/sdk')
const bin = join(sdk, 'build-tools', '36.0.0')
const { version, name } = JSON.parse(await readFile('package.json', 'utf8'))
const path = resolve('release', name + '-v' + version + '.apk')
const sha = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex')
assert.equal(await sha(path), (await readFile(path + '.sha256', 'utf8')).split(' ')[0])
const run = (tool, args) => execFileSync(join(bin, tool), args, { encoding: 'utf8' })
const cert = (await readFile('android/RELEASE_CERT_SHA256', 'utf8')).trim()
assert.match(cert, /^[a-f0-9]{64}$/)
const verify = run('apksigner', ['verify', '--verbose', '--print-certs', path])
assert.ok(verify.includes('certificate SHA-256 digest: ' + cert))
assert.match(verify, /v2 scheme.*true/)
assert.match(verify, /v3 scheme.*true/)
run('zipalign', ['-c', '-P', '16', '4', path])
const badge = run('aapt', ['dump', 'badging', path])
assert.match(badge, /package: name='com.shanhe.liezhen'/)
assert.ok(badge.includes("versionName='" + version + "'"))
assert.ok(!badge.includes('application-debuggable'))
assert.deepEqual(
  badge.split('\n').filter((x) => x.startsWith('uses-permission')),
  ["uses-permission: name='android.permission.INTERNET'"],
)
const names = async (root) =>
  (await readdir(root, { recursive: true, withFileTypes: true }))
    .filter((v) => v.isFile())
    .map((v) => join(v.parentPath, v.name).slice(root.length + 1))
    .sort()
const tmp = await mkdtemp(join(tmpdir(), 'slz-apk-'))
try {
  execFileSync('unzip', ['-q', path, '-d', tmp])
  const web = resolve('dist/web'),
    app = join(tmp, 'assets/www')
  const actual = await names(app),
    expected = (await names(web)).filter((s) => s !== 'offline.js' && !s.startsWith('studio/'))
  assert.deepEqual(actual, expected)
  for (const name of expected) {
    if (name === 'index.html') {
      const mobile = await readFile(join(app, name), 'utf8')
      assert.equal(
        mobile.replace('\n<meta name="shanhe-apk" content="http://106.14.239.62:12027/">', ''),
        await readFile(join(web, name), 'utf8'),
      )
    } else assert.equal(await sha(join(app, name)), await sha(join(web, name)), name)
  }
  assert.equal(await sha(join(tmp, 'res/raw/game_ca.pem')), await sha('android/res/raw/game_ca.pem'))
  const dex = await readFile(join(tmp, 'classes.dex'))
  assert.ok(dex.includes('https://106.14.239.62:12027'))
  assert.ok(!dex.includes('10.0.2.2:19277'))
  assert.ok(!dex.includes('addJavascriptInterface'))
  assert.ok(dex.includes('image/jpeg') && dex.includes('portrait'))
  assert.equal(actual.filter((name) => name.startsWith('faces/')).length, 22)
  console.log(
    '✓ 正式 APK · 文件摘要、签名证书、v2/v3、对齐、仅联网权限、禁调试、联机信任证书与地址、' +
      actual.length +
      ' 项内置资源均通过',
  )
} finally {
  await rm(tmp, { recursive: true, force: true })
}
