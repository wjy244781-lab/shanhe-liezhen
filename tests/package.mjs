import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { serverHarness } from './server-harness.mjs'
const { name, version } = JSON.parse(await readFile('package.json', 'utf8'))
const label = name + '-v' + version
const file = 'release/' + label + '.zip'
assert.equal(
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex'),
  (await readFile(file + '.sha256', 'utf8')).split(' ')[0],
)
const tmp = await mkdtemp(join(tmpdir(), 'shanhe-pack-'))
const dir = join(tmp, label)
let service, browser
try {
  execFileSync('unzip', ['-q', file, '-d', tmp])
  assert.ok(!existsSync(join(dir, 'data')))
  assert.ok(!existsSync(join(dir, 'backups')))
  const list = async (root) =>
    (await readdir(root, { recursive: true, withFileTypes: true }))
      .filter((item) => item.isFile())
      .map((item) => join(item.parentPath, item.name).slice(root.length + 1))
      .sort()
  const web = join(dir, 'web')
  const source = join('dist', 'web')
  const files = await list(web)
  assert.deepEqual(files, await list(source))
  for (const sky of ['summit', 'peachisle', 'tiderise', 'frostgate', 'lightcourt']) {
    assert.ok(files.includes('art/' + sky + '.webp'), sky)
  }
  assert.equal(files.filter((file) => file.startsWith('faces/')).length, 22)
  for (const item of files) {
    assert.ok(
      (await readFile(join(web, item))).equals(await readFile(join(source, item))),
      '解压后文件与构建产物不一致 ' + item,
    )
  }
  assert.equal(await readFile(join(dir, 'server.mjs'), 'utf8'), await readFile('dist/server.mjs', 'utf8'))
  console.log('✓ 解压后核验 ' + files.length + ' 个网页文件及服务器内容')
  assert.equal(await readFile(join(dir, 'backup.mjs'), 'utf8'), await readFile('scripts/backup.mjs', 'utf8'))
  for (const book of ['PLAY.md', 'OPERATIONS.md', 'ROSTER.md']) {
    assert.equal(await readFile(join(dir, book), 'utf8'), await readFile(join('docs', book), 'utf8'))
  }
  assert.equal(
    await readFile(join(dir, 'RELEASE_CERT_SHA256'), 'utf8'),
    await readFile('android/RELEASE_CERT_SHA256', 'utf8'),
  )
  assert.equal(
    await readFile(join(dir, 'ANDROID.md'), 'utf8'),
    (await readFile('docs/ANDROID.md', 'utf8')).replace(
      '../android/RELEASE_CERT_SHA256',
      'RELEASE_CERT_SHA256',
    ),
  )
  assert.ok((await stat(join(dir, 'start.sh'))).mode & 0o100)
  const executablePath = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].find((f) => f && existsSync(f))
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--disable-dev-shm-usage', '--no-sandbox', '--no-proxy-server'],
  })
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('requestfailed', (r) => errors.push(r.url()))
  await p.context().setOffline(true)
  await p.goto(pathToFileURL(join(dir, 'web/index.html')).href)
  await p.getByRole('button', { name: '单人征战', exact: true }).click({ timeout: 8000 })
  await p.locator('.board').waitFor({ timeout: 8000 })
  await p.waitForFunction(() => !!localStorage.getItem('slz.local.1'))
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(600)
  await p.locator('.dockBtn.heroes:visible').first().click()
  await p.getByRole('button', { name: '四时衣冠', exact: true }).click()
  await p.getByRole('button', { name: '全幅鉴赏', exact: true }).click()
  const width = await p.locator('.solarPrint img').evaluate(async (image) => {
    await image.decode()
    return image.naturalWidth
  })
  assert.equal(width, 1024)
  await p.keyboard.press('Escape')
  await p.getByRole('button', { name: '关闭', exact: true }).first().click()
  await p.locator('.dockBtn.heroes:visible').first().click()
  await p.getByRole('button', { name: '赵云', exact: true }).first().click()
  await p.getByRole('button', { name: '衣装', exact: true }).first().click()
  await p.getByRole('button', { name: '并排鉴赏', exact: true }).first().click()
  await p.locator('.silkPiece .paint i').waitFor()
  const paintings = await p.locator('.silkPiece i').evaluateAll((items) =>
    Promise.all(
      items.map(async (item) => {
        const picture = new Image()
        picture.src = getComputedStyle(item).backgroundImage.slice(5, -2)
        await picture.decode()
        return [picture.src.split('/').pop(), picture.naturalWidth, picture.naturalHeight]
      }),
    ),
  )
  assert.deepEqual(paintings, [
    ['hero0.webp', 1024, 1536],
    ['finery0.webp', 1024, 1536],
  ])
  await p.keyboard.press('Escape')
  await p.getByRole('button', { name: '关闭', exact: true }).first().click()
  await p.locator('.dockBtn.story:visible').first().click()
  const press = (name) => p.getByRole('button', { name, exact: true }).first().click({ timeout: 8000 })
  await press('亲自指挥')
  await press('领军出战')
  const emblems = p.locator('.commandDesk .commandEmblem')
  await emblems.first().waitFor({ timeout: 8000 })
  assert.equal(await emblems.count(), 6)
  assert.deepEqual(
    await emblems.first().evaluate(async (el) => {
      const pic = new Image()
      pic.src = getComputedStyle(el).backgroundImage.slice(5, -2)
      await pic.decode()
      return [pic.src.split('/').pop(), pic.naturalWidth, pic.naturalHeight]
    }),
    ['drums.webp', 1536, 1024],
  )
  await press('蓄势')
  await press('下令 · 蓄势')
  await p.waitForFunction(
    () => {
      const player = JSON.parse(localStorage.getItem('slz.local.1')).players.lord
      return player.command?.orders.length === 1 || player.reports[0]?.commands?.length === 1
    },
    undefined,
    { timeout: 8000 },
  )
  console.log('✓ 断网核对三套画像、六道手令、指挥开局和落盘')
  const current = () => p.evaluate(() => JSON.parse(localStorage.getItem('slz.local.1')).players.lord)
  const real = await current()
  await press('关闭')
  await p.locator('.dockBtn.more:visible').first().click()
  await press('演武场')
  const trialBg = await p.locator('.drillYard .panelBody').evaluate(async (node) => {
    const url = getComputedStyle(node).backgroundImage.match(/url\("([^"]+)"\)/)?.[1]
    const img = new Image()
    img.src = url
    await img.decode()
    return [url.split('/').pop(), img.naturalWidth, img.naturalHeight]
  })
  assert.deepEqual(trialBg, ['war-college.webp', 1536, 1024])
  await press('演武谱')
  assert.match(await p.locator('.drillCode input[readonly]').inputValue(), /^SH1-/)
  await p.keyboard.press('Escape')
  await press('自动交战')
  await press('跳过')
  await p.locator('.drillBattle .finalBanner').waitFor({ timeout: 8000 })
  assert.deepEqual((await current()).command, real.command)
  assert.deepEqual((await current()).reports, real.reports)
  console.log('✓ 断网演武与列传进度相互独立')
  assert.deepEqual(errors, [])
  await p.close()
  service = await serverHarness(join(dir, 'server.mjs'))
  assert.deepEqual(await (await fetch(service.url + '/api/health')).json(), { ok: true, version })
  const manifest = await (await fetch(service.url + '/manifest.webmanifest')).json()
  for (const i of manifest.icons) assert.ok((await fetch(new URL(i.src, service.url))).ok)
  const worker = await fetch(service.url + '/offline.js')
  assert.match(worker.headers.get('content-type'), /javascript/)
  assert.match(worker.headers.get('cache-control'), /no-cache/)
  assert.equal(await worker.text(), await readFile('dist/web/offline.js', 'utf8'))
  const run = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [join(dir, 'backup.mjs'), ...args], {
        cwd: dir,
        env: { ...process.env, GAME_DATA: service.data, GAME_BACKUPS: join(tmp, 'backups') },
        encoding: 'utf8',
      }),
    )
  const copy = run('create')
  assert.equal(run('check', copy.dir).sha256, copy.sha256)
  const recovered = join(tmp, 'recovered')
  assert.equal(run('restore', copy.dir, recovered).sha256, copy.sha256)
  await service.restart(recovered)
  const html = await (await fetch(service.url)).text()
  assert.match(html, /山河列阵/)
  console.log(
    '✓ ZIP digest, clean extraction, disconnected Chromium, new save and standalone HTTP server v' + version,
  )
} finally {
  await browser?.close()
  await service?.close()
  await rm(tmp, { recursive: true, force: true })
}
