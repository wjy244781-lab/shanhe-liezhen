import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join, sep } from 'node:path'

const hash = (b) => createHash('sha256').update(b).digest('hex')
// Enumerate only public, static game files. Never derive the list from user requests.
export async function buildOffline(root, version) {
  const allowed =
    /^(?:index\.html|summon\.js|faces\/visage-[d-y]\.js|app\.(?:js|css)|crest\.svg|manifest\.webmanifest|icons\/[\w-]+\.png|art\/[\w-]+\.webp|fonts\/[\w.-]+\.woff2?|music\/[\w-]+\.mp3)$/
  const paths = (await readdir(root, { recursive: true }))
    .map((s) => s.split(sep).join('/'))
    .filter((p) => allowed.test(p))
    .sort()
  const assets = {}
  let bytes = 0
  for (const path of paths) {
    const data = await readFile(join(root, path))
    assets[path] = [hash(data), data.length]
    bytes += data.length
  }
  const bundle = { version, assets, bytes, revision: hash(JSON.stringify([version, assets])) }
  await build({
    entryPoints: ['scripts/offline-worker.mjs'],
    outfile: join(root, 'offline.js'),
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    charset: 'utf8',
    define: { __BUNDLE__: JSON.stringify(bundle) },
  })
  return bundle
}
