import { allTen } from './draw-helpers.mjs'
import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'
import { cp, mkdtemp, rm, readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { serverHarness } from './server-harness.mjs'
import { buildOffline } from '../scripts/offline.mjs'

const dir = await mkdtemp(join(tmpdir(), 'shanhe-offline-'))
const web = join(dir, 'web')
const browserPath = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find((f) => f && existsSync(f))
const sha = (buf) => createHash('sha256').update(buf).digest('hex')
const screens = resolve('.local/browser')
await mkdir(screens, { recursive: true })
const errors = []
const pack = JSON.parse(await readFile('package.json', 'utf8'))
let browser, p, service
const click = async (name) => p.getByRole('button', { name, exact: true }).first().click()
const state = async (name) => p.getByText(name, { exact: true }).first().waitFor()
async function picture(name) {
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(250)
  assert.ok(await p.locator('.offlinePack').evaluate((e) => e.scrollWidth <= e.clientWidth + 2))
  await p.screenshot({ path: join(screens, name + '.jpg'), quality: 92 })
}
const cachesForGame = async () =>
  p.evaluate(async () => (await caches.keys()).filter((c) => c.includes('#game-')))
const snapshot = async () =>
  p.evaluate(async () => {
    const names = await caches.keys()
    const index = names.find((c) => c.endsWith('#directory'))
    if (!index) return null
    const ptr = await (await caches.open(index)).match(new URL('./offline-index', location.href))
    return ptr ? ptr.json() : null
  })
async function view(width, height) {
  const context = await browser.newContext({
    locale: 'zh-CN',
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(String(e)))
  page.setDefaultTimeout(14000)
  await page.goto(service.url)
  await page.getByRole('button', { name: '单人征战' }).waitFor()
  return page
}
try {
  await cp('dist/web', web, { recursive: true })
  await cp('dist/server.mjs', join(dir, 'server.mjs'))
  service = await serverHarness(join(dir, 'server.mjs'))
  browser = await chromium.launch({
    executablePath: browserPath,
    headless: true,
    args: [
      '--disable-dev-shm-usage',
      '--no-sandbox',
      '--no-proxy-server',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
    ],
  })
  p = await view(390, 844)
  const manifest = await p.evaluate(async () =>
    (await fetch(document.querySelector('link[rel=manifest]').href)).json(),
  )
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.short_name, '山河列阵')
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'))
  assert.deepEqual(
    await p.evaluate(async () => [
      await caches.keys(),
      (await navigator.serviceWorker.getRegistrations()).length,
    ]),
    [[], 0],
  )
  await click('离线资源')
  await state('下载单人资源')
  await picture('390-offline')
  await click('下载离线资源')
  await click('取消下载')
  await state('已取消下载')
  assert.equal(await snapshot(), null)
  assert.deepEqual(await cachesForGame(), [])
  const art = join(web, 'art/archive.webp')
  const source = await readFile(art)
  const corrupt = Buffer.from(source)
  corrupt[130] ^= 1
  await writeFile(art, corrupt)
  await click('下载离线资源')
  await state('资源校验失败，请刷新后重试。')
  assert.equal(await snapshot(), null)
  assert.deepEqual(await cachesForGame(), [])
  await writeFile(art, source)
  await click('下载离线资源')
  await state('可以离线征战')
  await picture('390-ready')
  const info = await snapshot()
  assert.equal(info.version, pack.version)
  assert.equal(Object.keys(info.assets).filter((name) => name.startsWith('faces/')).length, 22)
  assert.ok(Object.keys(info.assets).length > 300)
  assert.equal(info.assets['art/archive.webp'][0], sha(source))
  assert.deepEqual(await cachesForGame(), [info.name])
  const paths = await p.evaluate(
    async (key) =>
      (await (await caches.open(key)).keys()).map((r) => new URL(r.url).pathname.slice(1)).sort(),
    info.name,
  )
  assert.deepEqual(paths, Object.keys(info.assets).sort())
  assert.ok(!paths.some((n) => n.includes('api/') || n.includes('sqlite') || n.includes('login')))
  assert.ok(paths.includes('art/skin45.webp') && paths.includes('music/war.mp3') && paths.includes('app.js'))
  assert.ok(
    [
      'art/summit.webp',
      'art/peachisle.webp',
      'art/frostgate.webp',
      'art/lightcourt.webp',
      'art/tiderise.webp',
      'music/constellation.mp3',
      'summon.js',
    ].every((k) => paths.includes(k)),
  )
  console.log('已核对安装清单、按需下载与取消、等长损坏文件拒收、' + paths.length + ' 份静态文件与 API 隔离')
  await p.setViewportSize({ width: 820, height: 390 })
  await picture('820-ready')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.evaluate(async (key) => (await caches.open(key)).delete('./art/skin45.webp'), info.name)
  await click('返回')
  await click('离线资源')
  await state('资源需要修复')
  await click('修复资源')
  await state('可以离线征战')
  const fixed = await snapshot()
  assert.notEqual(fixed.name, info.name)
  assert.ok(
    await p.evaluate(
      async (key) => !!(await (await caches.open(key)).match('./art/skin45.webp')),
      fixed.name,
    ),
  )
  assert.deepEqual(await cachesForGame(), [fixed.name])
  const css = join(web, 'app.css')
  const original = await readFile(css, 'utf8')
  const changed = original + '\n/*offline test revision*/\n'
  await writeFile(css, changed)
  const next = await buildOffline(web, pack.version + '-next')
  await writeFile(css, original)
  await p.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    await reg.update()
  })
  await state('有新版可下载')
  await click('更新离线资源')
  await state('资源校验失败，请刷新后重试。')
  assert.equal((await snapshot()).name, fixed.name)
  assert.deepEqual(await cachesForGame(), [fixed.name])
  await writeFile(css, changed)
  await click('更新离线资源')
  await state('可以离线征战')
  const now = await snapshot()
  assert.equal(now.revision, next.revision)
  assert.deepEqual(await cachesForGame(), [now.name])
  console.log('资源缺失可修复，升级失败仍能使用上一版本，切换成功后释放旧版')
  await click('返回')
  await click('单人征战')
  await p.locator('.board').waitFor()
  // The running board has a 500 ms clock. pagehide flushes the latest tick, so
  // compare the exact save bytes around cache deletion after that flush.
  const live = await p.evaluate(() => JSON.parse(localStorage.getItem('slz.local.1')))
  assert.ok(live)
  await p.waitForTimeout(610)
  await p.reload()
  await click('离线资源')
  await state('可以离线征战')
  const key = await p.evaluate(() => localStorage.getItem('slz.local.1'))
  assert.ok(key)
  const last = JSON.parse(key)
  assert.equal(last.seed, live.seed)
  assert.equal(last.start, live.start)
  assert.ok(last.now >= live.now)
  assert.deepEqual(last.players.lord.roster, live.players.lord.roster)
  await click('移除')
  await click('确认移除')
  await state('下载单人资源')
  assert.deepEqual(await cachesForGame(), [])
  assert.equal(await snapshot(), null)
  assert.equal(await p.evaluate(() => localStorage.getItem('slz.local.1')), key)
  await click('下载离线资源')
  await state('可以离线征战')
  const base = service.url
  await service.close()
  service = undefined
  await p.context().setOffline(true)
  await p.reload()
  await state('继续征战')
  const probe = await p.evaluate(async () => {
    const head = await fetch('./music/valley.mp3', { headers: { Range: 'bytes=0-159' } })
    const tail = await fetch('./music/valley.mp3', { headers: { Range: 'bytes=-17' } })
    const invalid = await fetch('./music/war.mp3', { headers: { Range: 'bytes=99999999999-' } })
    const absent = await fetch('./api/health').then(
      () => false,
      () => true,
    )
    const art = await fetch('./art/skin45.webp')
    const bitmap = await createImageBitmap(await art.blob())
    return [
      head.status,
      (await head.arrayBuffer()).byteLength,
      tail.status,
      (await tail.arrayBuffer()).byteLength,
      invalid.status,
      absent,
      bitmap.width > 1000,
    ]
  })
  assert.deepEqual(probe, [206, 160, 206, 17, 416, true, true])
  await click('继续征战')
  await p.locator('.board').waitFor()
  await p.locator('.dockBtn.draw:visible').first().click()
  await p.locator('.bannerHero').filter({ hasText: '赵云' }).first().click()
  await click('登场')
  await p.locator('.legendScene[data-mode=enter]').waitFor()
  await click('跳过')
  await p.locator('.legendScene[data-mode=still]').waitFor()
  assert.ok(await p.locator('.legendCanvas').evaluate((el) => !!el.getContext('webgl2')))
  await p.keyboard.press('Escape')
  await click('衣装')
  await click('立体试穿')
  await p.locator('.legendScene[data-mode=still][data-outfit=paint][data-ground=frostgate]').waitFor()
  await p.locator('.legendRaiment button').click()
  await click('试穿青雷破晓')
  await p.locator('.legendScene[data-mode=still][data-outfit=solar]').waitFor()
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await p.getByText('招募十次', { exact: true }).first().click()
  await allTen(p)
  assert.equal(await p.locator('.reveal .heroCard').count(), 10)
  await p.waitForTimeout(1200)
  await p.screenshot({ path: join(screens, '390-offline-ten.jpg'), quality: 92 })
  const nextTab = await p.context().newPage()
  await p.close()
  p = nextTab
  p.setDefaultTimeout(13000)
  await p.goto(base + '/index.html')
  await click('继续征战')
  await p.locator('.board').waitFor()
  assert.equal(
    await p.evaluate(() => JSON.parse(localStorage.getItem('slz.local.1')).players.lord.draws.length),
    10,
  )
  await p.locator('.dockBtn.heroes:visible').first().click()
  await click('四时衣冠')
  await click('全幅鉴赏')
  const solarSize = await p.locator('.solarPrint img').evaluate(async (img) => {
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  })
  assert.deepEqual(solarSize, [1024, 1536])
  assert.deepEqual(errors, [])
  console.log(
    '移除不影响存档，关闭服务并断网后重开、十连、续玩、音轨分段、节气全幅、立体换装和典藏画面均通过',
  )
} catch (err) {
  if (p) {
    console.error(
      'page',
      errors,
      (
        await p
          .locator('body')
          .innerText()
          .catch(() => '')
      ).slice(0, 480),
    )
    await p.screenshot({ path: join(screens, 'pwa-error.jpg') }).catch(() => {})
  }
  throw err
} finally {
  await browser?.close()
  await service?.close()
  await rm(dir, { recursive: true, force: true })
}
