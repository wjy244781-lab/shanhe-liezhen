import { buildOffline } from './offline.mjs'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile, cp } from 'node:fs/promises'
import { resolve } from 'node:path'
const out = resolve('dist/web')
await mkdir(out, { recursive: true })
await cp('public', out, { recursive: true, force: true })
await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2022', 'chrome110', 'safari16.4'],
  minify: true,
  legalComments: 'linked',
  charset: 'utf8',
  outdir: out,
  entryNames: 'app',
  assetNames: 'fonts/[name]',
  external: ['./art/*', '../public/music/*'],
  loader: { '.woff2': 'file', '.woff': 'file' },
  define: { 'process.env.NODE_ENV': '"production"' },
})
await build({
  entryPoints: ['server/server.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  charset: 'utf8',
  outfile: 'dist/server.mjs',
})
for (const family of ['ma-shan-zheng', 'noto-serif-sc']) {
  const path = 'node_modules/@fontsource/' + family
  const content = await readFile(path + '/LICENSE', 'utf8').catch(() =>
    readFile(path + '/LICENSE.txt', 'utf8'),
  )
  await writeFile(out + '/fonts/' + family + '-license.txt', content)
}
console.log('Web client → dist/web/index.html  ·  multiplayer → dist/server.mjs')
const licenses = await Promise.all(
  ['react', 'react-dom', 'scheduler', 'lucide-react'].map(
    async (pkg) => pkg + '\n\n' + (await readFile('node_modules/' + pkg + '/LICENSE', 'utf8')),
  ),
)
await writeFile(
  out + '/THIRD-PARTY.txt',
  licenses.join('\n\n--------------------\n\n') + '\n\nFont licenses are included in the fonts/ directory.\n',
)
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const offline = await buildOffline(out, version)
console.log(
  'Offline cache · ' +
    Object.keys(offline.assets).length +
    ' files · ' +
    (offline.bytes / 1048576).toFixed(1) +
    ' MiB · ' +
    offline.revision.slice(0, 12),
)
