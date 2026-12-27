// The Android client has no runtime Maven dependencies. Use Android SDK 36,
// D8 and apksigner directly so a complete local build can run offline.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { resolve, join, basename } from 'node:path'
import { strict as assert } from 'node:assert'
const qa = process.argv.includes('--qa')
const sdk = resolve(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '.local/android/sdk')
const keyDir = resolve(
  qa ? '.local/android/debug-key' : process.env.SHANHE_SIGNING_DIR || '.local/keys/android',
)
const tools = join(sdk, 'build-tools', '36.0.0')
const jar = join(sdk, 'platforms', 'android-36', 'android.jar')
const store = join(keyDir, 'release.p12')
const pass = join(keyDir, 'release.pass')
for (const file of [jar, join(tools, 'd8'), store, pass, 'dist/web/index.html']) {
  await access(file).catch(() => {
    throw Error('缺少 ' + file + '，请参阅 docs/ANDROID.md')
  })
}
const app = JSON.parse(await readFile('package.json', 'utf8'))
const [major, minor, patch] = app.version.split('.').map(Number)
assert.ok([major, minor, patch].every((n) => Number.isInteger(n) && n >= 0 && n <= 999))
const code = major * 1000000 + minor * 1000 + patch
const origin = qa ? 'https://10.0.2.2:19277' : 'https://106.14.239.62:12027'
const publish = qa ? 'http://10.0.2.2:19277/' : 'http://106.14.239.62:12027/'
const pkg = 'com.shanhe.liezhen' + (qa ? '.qa' : '')
const base = resolve(qa ? '.local/android' : 'release')
await mkdir(base, { recursive: true })
const temp = await mkdtemp(join(base, '.apk-'))
const name = app.name + '-v' + app.version + (qa ? '-qa' : '') + '.apk'
const run = (prog, args, settings = {}) => execFileSync(prog, args, { stdio: 'inherit', ...settings })
const get = (prog, args) => execFileSync(prog, args, { encoding: 'utf8' })
const tool = (name) => join(tools, name)
try {
  const manifest = join(temp, 'AndroidManifest.xml')
  const res = join(temp, 'res')
  const assets = join(temp, 'assets')
  const www = join(assets, 'www')
  const classes = join(temp, 'classes')
  const dex = join(temp, 'dex')
  await cp('android/res', res, { recursive: true })
  await mkdir(join(res, 'drawable-nodpi'), { recursive: true })
  await cp('public/icons/tiger-mask-512.png', join(res, 'drawable-nodpi/tiger.png'))
  await mkdir(classes)
  await mkdir(dex)
  await cp('dist/web', www, {
    recursive: true,
    filter: (path) => !['offline.js', 'studio'].includes(basename(path)),
  })
  const html = join(www, 'index.html')
  await writeFile(
    html,
    (await readFile(html, 'utf8')).replace(
      '<head>',
      '<head>\n<meta name="shanhe-apk" content="' + publish + '">',
    ),
  )
  const source = join(temp, 'BuildSettings.java')
  await writeFile(
    source,
    'package com.shanhe.liezhen; final class BuildSettings {static final boolean QA=' +
      qa +
      '; static final String ORIGIN="' +
      origin +
      '";}',
  )
  let xml = await readFile('android/AndroidManifest.xml', 'utf8')
  if (qa) {
    xml = xml
      .replace('<application ', '<application android:debuggable="true" ')
      .replace('android:label="山河列阵"', 'android:label="山河列阵·测试"')
    const net = join(res, 'xml/network_security_config.xml')
    await writeFile(net, (await readFile(net, 'utf8')).replace('106.14.239.62', '10.0.2.2'))
    await cp('.local/android/test-key/test.crt', join(res, 'raw/game_ca.pem'))
  }
  await writeFile(manifest, xml)
  const compiled = join(temp, 'resources.zip'),
    unsigned = join(temp, 'base.apk')
  run(tool('aapt2'), ['compile', '--dir', res, '-o', compiled])
  run(tool('aapt2'), [
    'link',
    '-I',
    jar,
    '--manifest',
    manifest,
    '--version-code',
    String(code),
    '--version-name',
    app.version,
    '--rename-manifest-package',
    pkg,
    '-A',
    assets,
    '-0',
    'mp3',
    '-0',
    'webp',
    '-0',
    'woff2',
    '-0',
    'woff',
    '-o',
    unsigned,
    compiled,
  ])
  const javaFiles = (await readdir('android/java'))
    .filter((n) => n.endsWith('.java'))
    .map((n) => join('android/java', n))
  run('javac', [
    '-encoding',
    'UTF-8',
    '-source',
    '8',
    '-target',
    '8',
    '-Xlint:-options',
    '-g:none',
    '-bootclasspath',
    jar,
    '-classpath',
    tool('core-lambda-stubs.jar'),
    '-d',
    classes,
    ...javaFiles,
    source,
  ])
  const bytecode = (await readdir(classes, { recursive: true }))
    .filter((n) => n.endsWith('.class'))
    .map((n) => join(classes, n))
  run(tool('d8'), ['--release', '--lib', jar, '--min-api', '26', '--output', dex, ...bytecode])
  run('zip', ['-q', '-X', '-0', unsigned, 'classes.dex'], { cwd: dex })
  const aligned = join(temp, 'aligned.apk'),
    signed = join(temp, name)
  run(tool('zipalign'), ['-P', '16', '4', unsigned, aligned])
  run(tool('apksigner'), [
    'sign',
    '--ks',
    store,
    '--ks-pass',
    'file:' + pass,
    '--ks-key-alias',
    'shanhe',
    '--ks-type',
    'PKCS12',
    '--v1-signing-enabled',
    'false',
    '--v2-signing-enabled',
    'true',
    '--v3-signing-enabled',
    'true',
    '--v4-signing-enabled',
    'false',
    '--out',
    signed,
    aligned,
  ])
  run(tool('zipalign'), ['-c', '-P', '16', '4', signed])
  const verification = get(tool('apksigner'), ['verify', '--verbose', '--print-certs', signed])
  assert.match(verification, /v2 scheme.*true/)
  assert.match(verification, /v3 scheme.*true/)
  const fingerprint = verification.match(/certificate SHA-256 digest: ([a-f0-9]+)/)?.[1]
  assert.ok(fingerprint)
  if (!qa) {
    const expected = await readFile('android/RELEASE_CERT_SHA256', 'utf8').catch(() => null)
    if (expected && !process.env.SHANHE_ALLOW_SEPARATE_SIGNER)
      assert.equal(fingerprint, expected.trim(), '签名身份与已发布的游戏不同')
  }
  const badge = get(tool('aapt'), ['dump', 'badging', signed])
  assert.ok(badge.includes("name='" + pkg + "' versionCode='" + code + "' versionName='" + app.version + "'"))
  assert.equal(badge.includes('application-debuggable'), qa)
  assert.ok(badge.includes("targetSdkVersion:'36'"))
  assert.ok(badge.includes("launchable-activity: name='com.shanhe.liezhen.GameActivity'"))
  const paths = get('unzip', ['-Z1', signed]).trim().split('\n')
  for (const file of paths) {
    assert.ok(!file.match(/\.(keystore|p12|pass|key|jks|sqlite|apk|env)$/))
    assert.ok(
      file.startsWith('assets/www/') ||
        file.startsWith('res/') ||
        file.startsWith('META-INF/') ||
        ['classes.dex', 'AndroidManifest.xml', 'resources.arsc'].includes(file),
      file,
    )
  }
  const assetsCount = paths.filter((p) => p.startsWith('assets/www/')).length
  const files = await readdir(www, { recursive: true, withFileTypes: true })
  assert.equal(files.filter((p) => p.isFile()).length, assetsCount)
  console.log(
    'Android',
    pkg,
    'v' + app.version,
    code,
    '·',
    assetsCount,
    '个资源 · zipalign、v2 和 v3 签名通过',
  )
  console.log('签名证书 SHA-256', fingerprint)
  const sum = createHash('sha256')
    .update(await readFile(signed))
    .digest('hex')
  await rename(signed, join(base, name))
  await writeFile(join(base, name + '.sha256'), sum + '  ' + name + '\n')
  console.log(join(base, name), sum)
} finally {
  await rm(temp, { recursive: true, force: true })
}
