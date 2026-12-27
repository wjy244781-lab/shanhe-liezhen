// Create the signing identity once. The build command never replaces it.
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdir, access, writeFile, chmod } from 'node:fs/promises'
import { resolve, join } from 'node:path'
const qa = process.argv.includes('--qa')
const directory = resolve(
  qa ? '.local/android/debug-key' : process.env.SHANHE_SIGNING_DIR || '.local/keys/android',
)
const store = join(directory, 'release.p12'),
  pass = join(directory, 'release.pass')
process.umask(0o077)
await mkdir(directory, { recursive: true, mode: 0o700 })
for (const path of [store, pass]) {
  if (
    await access(path).then(
      () => true,
      () => false,
    )
  )
    throw new Error('目录中已有签名材料，未覆盖 ' + path)
}
await writeFile(pass, randomBytes(36).toString('base64url') + '\n', { mode: 0o600, flag: 'wx' })
execFileSync(
  'keytool',
  [
    '-genkeypair',
    '-alias',
    'shanhe',
    '-dname',
    qa ? 'CN=Shanhe Local Tests' : 'CN=Shanhe Liezhen Android Release, O=Shanhe Liezhen',
    '-keystore',
    store,
    '-storetype',
    'PKCS12',
    '-storepass:file',
    pass,
    '-keyalg',
    'RSA',
    '-keysize',
    '4096',
    '-sigalg',
    'SHA256withRSA',
    '-validity',
    '18262',
    '-noprompt',
  ],
  { stdio: 'inherit' },
)
await chmod(store, 0o600)
console.log('密钥已在本机构建目录生成，请将整个签名目录安全备份。', directory)
