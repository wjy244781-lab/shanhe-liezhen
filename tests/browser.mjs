import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { serverHarness } from './server-harness.mjs'
const executablePath = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find((f) => f && existsSync(f))
const qa = resolve('.local/browser')
await mkdir(qa, { recursive: true })
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--disable-dev-shm-usage', '--no-sandbox', '--no-proxy-server'],
})
let service
const failures = []
const btn = (page, name) => page.getByRole('button', { name, exact: true }).first()
const name = (page, s) => page.getByText(s, { exact: true }).filter({ visible: true }).first()
const shown = (page, query) => page.locator(query).filter({ visible: true }).first()
const close = async (page) => btn(page, '关闭').click()
const dock = async (page, item) => shown(page, '.dockBtn.' + item).click()
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('slz.local.1')))
async function open(w, h, url = service.url) {
  const p = await browser.newPage({
    viewport: { width: w, height: h },
    locale: 'zh-CN',
    isMobile: w <= 850,
    hasTouch: w <= 850,
  })
  p.setDefaultTimeout(9500)
  p.on('pageerror', (e) => failures.push('page: ' + String(e)))
  p.on('response', (r) => {
    if (r.status() >= 400) failures.push('HTTP ' + r.status() + ' ' + r.url())
  })
  p.on('console', (e) => {
    if (e.type() === 'error') failures.push('browser: ' + e.text())
  })
  await p.goto(url)
  await p.evaluate(() => document.fonts.ready)
  await shown(p, '.entrance').waitFor()
  return p
}
async function snap(p, n) {
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(250)
  await p.screenshot({ path: resolve(qa, n + '.jpg'), quality: 92 })
  const overflow = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.resLine,.upperHud,.panelHead,.panelBody,.panelFoot,.tilePanel,.drawer,.drawBody,.reveal,.armyStats,.arrange,.hDetail,.bannerArts,.chapterScene,.cardInfo,.buildingGrid,.storeGrid,.heroPane,.lookPane,.cityInner,.forceStrip,.squadCards,.regiment,.warOfficer',
      ),
    ]
      .filter(
        (e) => e.offsetWidth && e.scrollWidth > e.clientWidth + 2 && !e.matches('.regiment,.bannerArts'),
      )
      .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
  )
  if (overflow.length) failures.push('Horizontal overflow ' + n + ' ' + JSON.stringify(overflow))
}
async function stockSite() {
  const p = await open(1440, 900)
  await p.waitForTimeout(900)
  await snap(p, '01-title')
  await btn(p, '单人征战').click()
  await p.locator('.board').waitFor()
  await p.waitForTimeout(650)
  await snap(p, '02-world')
  const initial = await save(p)
  await btn(p, '放大').click()
  await btn(p, '缩小').click()
  await btn(p, '回到主城').click()
  await p.waitForTimeout(480)
  await p.locator('.board').click({ position: { x: 720, y: 450 } })
  await btn(p, '入城').click()
  await snap(p, '03-city')
  await btn(p, '开始营建').click()
  assert.equal((await save(p)).players.lord.works.length, 1)
  await name(p, '工期').click()
  await shown(p, '.research .gold').click()
  await shown(p, '.askBox .gold').click()
  assert.equal((await save(p)).players.lord.built.hall, 2)
  await close(p)
  await btn(p, '前往主线').click()
  await btn(p, '出征').click()
  await snap(p, '04-march')
  await btn(p, '确认征战').click()
  assert.equal((await save(p)).players.lord.teams[0].order.kind, '征战')
  await snap(p, '05-route')
  await btn(p, '领取主线奖励').waitFor()
  await btn(p, '领取主线奖励').click()
  await btn(p, '领取').click()
  assert.ok((await save(p)).players.lord.claimed.includes(0))
  await close(p)
  await btn(p, '战报').click()
  await btn(p, '回放').click()
  await shown(p, '.warScene').waitFor()
  await p.waitForTimeout(500)
  await snap(p, '06-replay')
  await btn(p, '跳过').click()
  await shown(p, '.finalBanner').waitFor()
  await btn(p, '战斗记录').click()
  assert.ok((await p.locator('.logLine').count()) > 0)
  await close(p)
  await dock(p, 'draw')
  await snap(p, '07-draw')
  await shown(p, '.wish').click()
  await shown(p, '.drawer .searchBox input').fill('吕布')
  await shown(p, '.drawer .heroCard').click()
  assert.equal((await save(p)).players.lord.selected, 6)
  await name(p, '招募十次').click()
  await shown(p, '.reveal:not(.single) .heroCard').waitFor()
  await p.waitForTimeout(1220)
  assert.equal(await p.locator('.reveal .heroCard').count(), 10)
  await snap(p, '08-ten')
  assert.equal((await save(p)).players.lord.draws.length, 10)
  await close(p)
  await dock(p, 'heroes')
  await name(p, '图鉴').click()
  assert.equal(await p.locator('.galleryList .heroCard').count(), 360)
  await snap(p, '09-catalog')
  await p.getByLabel('搜索武将').fill('董承')
  assert.equal(await p.locator('.galleryList .heroCard').count(), 1)
  await btn(p, '董承').click()
  await btn(p, '衣装').click()
  await p.locator('.bigPortrait .paint').waitFor()
  assert.match(await p.locator('.bigPortrait .paint i').getAttribute('style'), /skin25/)
  await close(p)
  await dock(p, 'heroes')
  await btn(p, '赵云').click()
  await btn(p, '衣装').click()
  await snap(p, '10-outfit')
  await shown(p, '.lookPane .gold').click()
  await shown(p, '.askBox .gold').click()
  assert.equal((await save(p)).players.lord.roster[0].dress, 'paint')
  await close(p)
  await dock(p, 'team')
  await btn(p, '编队').click()
  await shown(p, '.slotRow .iconBtn[title=下移]').click()
  await btn(p, '保存编队').click()
  assert.equal((await save(p)).players.lord.teams[0].ids[1], 0)
  await close(p)
  await dock(p, 'shop')
  await name(p, '模拟充值').click()
  const old = (await save(p)).players.lord.stock.jade
  await shown(p, '.storeItem .gold').click()
  await btn(p, '确认模拟').click()
  assert.equal((await save(p)).players.lord.stock.jade, old + 360)
  await close(p)
  await dock(p, 'story')
  await shown(p, '.campaignDetail .gold').click()
  await p.locator('.warScene').waitFor()
  await p.waitForTimeout(640)
  await snap(p, '11-story')
  await btn(p, '跳过').click()
  await close(p)
  await dock(p, 'guild')
  await p.getByPlaceholder('同盟名称', { exact: false }).fill('沧浪')
  await shown(p, '.panel .gold').click()
  assert.ok((await save(p)).lords.lord.guild)
  await close(p)
  await btn(p, '天下地图').click()
  await snap(p, '12-atlas')
  await close(p)
  await btn(p, '设置').click()
  const downloadPromise = p.waitForEvent('download')
  await btn(p, '导出存档').click()
  const file = await (await downloadPromise).path()
  const copy = JSON.parse(await readFile(file, 'utf8'))
  assert.equal(copy.seed, initial.seed)
  assert.equal(copy.players.lord.roster[0].dress, 'paint')
  await p.locator('.settingPane input[type=file]').setInputFiles(file)
  await btn(p, '确认覆盖').click()
  await btn(p, '设置').click()
  await btn(p, '保存并返回标题').click()
  await p.reload()
  await btn(p, '继续征战').click()
  await shown(p, '.board').waitFor()
  const resumed = await save(p)
  assert.equal(resumed.seed, copy.seed)
  assert.equal(resumed.players.lord.draws.length, 10)
  assert.equal(resumed.players.lord.roster[0].dress, 'paint')
  assert.equal(resumed.players.lord.transactions.length, 1)
  await p.close()
  console.log(
    '单人浏览器流程通过 · 地图、城建、行军、军务、战报、招募、图鉴、衣装、编队、商行、列传、同盟、导出、导入、续玩',
  )
}
async function mobile(w, h) {
  const url = pathToFileURL(resolve('dist/web/index.html')).toString()
  const p = await open(w, h, url)
  await btn(p, '单人征战').tap()
  await shown(p, '.board').waitFor()
  await p.waitForTimeout(400)
  await snap(p, w + '-board')
  await p.locator('.board').tap({ position: { x: Math.floor(w / 2), y: Math.floor(h / 2) } })
  await btn(p, '入城').tap()
  await snap(p, w + '-city')
  await close(p)
  await btn(p, '前往主线').tap()
  await btn(p, '出征').tap()
  await snap(p, w + '-march')
  await close(p)
  for (const page of ['heroes', 'team', 'shop', 'guild', 'story', 'draw', 'more']) {
    await dock(p, page)
    await snap(p, w + '-' + page)
    if (page === 'story') {
      await shown(p, '.campaignDetail .gold').click()
      await shown(p, '.warScene').waitFor()
      await snap(p, w + '-battle')
    }
    if (page === 'draw') {
      await name(p, '招募十次').click()
      await shown(p, '.reveal:not(.single) .heroCard').waitFor()
      await p.waitForTimeout(1100)
      await snap(p, w + '-ten')
    }
    await close(p)
  }
  await p.close()
  console.log(w + '×' + h + ' 离线包手机视口与触摸通过')
}
async function online() {
  const a = await open(1280, 720),
    b = await open(390, 844)
  for (const [p, n] of [
    [a, '红叶客'],
    [b, '白石居'],
  ]) {
    await btn(p, '联机征战').click()
    await btn(p, '初次征战，注册账号').click()
    await p.locator('[autocomplete=username]').fill(n)
    await p.locator('[type=password]').fill('local-QA-' + n)
    await btn(p, '注册并登录').click()
    await btn(p, '创建战局').waitFor()
  }
  await btn(a, '创建战局').click()
  await a.locator('.playerBadge').click()
  const code = await a.locator('.roomCode b').innerText()
  await close(a)
  await b.getByPlaceholder('八位邀请码').fill(code)
  await btn(b, '加入战局').click()
  await b.locator('.board').waitFor()
  await a.locator('.message').click()
  await a.getByPlaceholder('输入消息…').fill('江陵会师')
  await btn(a, '发送').click()
  await b.locator('.message').click()
  await name(b, '江陵会师').waitFor()
  await close(a)
  await close(b)
  await dock(a, 'guild')
  await a.getByPlaceholder('同盟名称', { exact: false }).fill('江陵盟')
  await shown(a, '.panel .gold').click()
  await name(a, '江陵盟').waitFor()
  await dock(b, 'guild')
  await b.locator('.guildCard').filter({ hasText: '江陵盟' }).getByRole('button', { name: '加入' }).click()
  await b.locator('.leagueHero h2').filter({ hasText: '江陵盟' }).waitFor()
  await name(a, '成员').click()
  await a.locator('.member').filter({ hasText: '白石居' }).waitFor()
  await snap(a, '13-alliance')
  await snap(b, '14-mobile-alliance')
  await a.close()
  await b.close()
  console.log('联机双浏览器通过 · 分别注册、创建、分享口令、入局、聊天、同盟成员实时同步')
}
try {
  service = await serverHarness()
  await stockSite()
  await mobile(390, 844)
  await mobile(820, 390)
  await online()
  assert.deepEqual(failures, [])
} catch (e) {
  for (const c of browser.contexts())
    for (const p of c.pages())
      if (!p.isClosed())
        await p
          .screenshot({ path: resolve(qa, 'failure-' + p.viewportSize()?.width + '.jpg') })
          .catch(() => {})
  console.error(failures.slice(0, 10))
  throw e
} finally {
  await browser.close()
  await service?.close()
}
