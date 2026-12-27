import { allTen } from './draw-helpers.mjs'
import { createWorld, advance } from '../src/engine/world.ts'
import { duels } from './duel.ts'
import { frontier as plan } from '../src/engine/expansion.ts'
import { throne } from '../src/engine/map.ts'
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
  const browserContext = await browser.newContext({
    viewport: { width: w, height: h },
    locale: 'zh-CN',
    isMobile: w <= 850,
    hasTouch: w <= 850,
  })
  const p = await browserContext.newPage()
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
async function cardPlacement(p) {
  const result = await p.locator('.galleryList:visible').evaluateAll((lists) => {
    const errors = []
    for (const el of lists) {
      const cards = [...el.children],
        lastInColumn = new Map()
      const first = cards[0]?.getBoundingClientRect()
      if (first && el.closest('.wishDrawer,.drillPick') && el.clientHeight < first.height + 3) {
        errors.push(['卡片首行可见高度', el.clientHeight, first.height])
      }
      for (const item of cards) {
        const r = item.getBoundingClientRect()
        const col = Math.round(r.x)
        if (r.height < 90 || r.top < (lastInColumn.get(col) ?? -Infinity) - 1) {
          errors.push([item.getAttribute('aria-label'), r.height, r.top, lastInColumn.get(col)])
          break
        }
        lastInColumn.set(col, r.bottom)
      }
    }
    return errors
  })
  assert.deepEqual(result, [], '武将卡片不可叠放或压扁 ' + JSON.stringify(result))
}
async function snap(p, n) {
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(250)
  await p.screenshot({ path: resolve(qa, n + '.jpg'), quality: 92 })
  await cardPlacement(p)
  const overflow = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.drillChoices,.drillBonds,.drillCode,.drillBooks,.drillWing,.drillPlan,.drillGround,.drillEqual,.drillFoot,.drillPick,.drillRows,.drillPortrait,.drillScape,.dispatchList,.commandDesk,.commandText,.commandTargets,.commandFooter,.commandTop,.commandKinds,.leadLaunch,.diptych,.silkView,.silkNav,.silkTypes,.silkLabel,.jadeRoutes,.seatModal,.seatsGrid,.seatPick,.pavilion,.pavilionHead,.musterCard,.musterList,.musterPerson,.accordChat,.moveBase,.musterEnd,.invitation,.onlineType,.solarChoice,.solarCount,.artZoom,.solarActions,.solarWallet,.lookGrid,.silkConfirm,.mentor,.adviserDesk,.reviewPaper,.directive,.coachOdds,.coachFacts,.studyRow,.highlights,.meritIndex,.treasuryList,.treasureDetail,.treasureHero,.treasureBody,.treasureAttributes,.refineLine,.onBearer,.relicStep,.heroGear,.council,.councilFooter,.chapterActions,.chapterCouncil,.chapterTreasure,.bearerList,.bearerQuery,.finalBanner,.rivalBoard,.rivalRows,.rivalNumbers,.rivalName,.rivalTimes,.difficulty,.draftBook,.draftList,.draftRow,.draftSave,.draftDetails,.draftTrio,.draftFilter,.draftEnd,.riverPage,.riverPrep,.riverOrders,.fleetCover,.riverRewards,.riverCurrent,.riverRanking,.shipOptions,.riverGoal,.sorties,.prediction,.forecast,.simRow,.forecastFoot,.formHint,.frontierMap,.frontierSheet,.planSteps,.planOptions,.goalChip,.albumBody,.volumeList,.albumIntro,.albumSelect,.albumRewards,.folio,.battleStats,.statsGrid,.archiveBody,.resLine,.upperHud,.panelHead,.panelBody,.panelFoot,.tilePanel,.drawer,.drawBody,.reveal,.armyStats,.arrange,.hDetail,.bannerArts,.chapterScene,.cardInfo,.buildingGrid,.storeGrid,.heroPane,.lookPane,.cityInner,.forceStrip,.squadCards,.regiment,.warOfficer',
      ),
    ]
      .filter(
        (e) => e.offsetWidth && e.scrollWidth > e.clientWidth + 2 && !e.matches('.regiment,.bannerArts'),
      )
      .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
  )
  if (overflow.length) failures.push('Horizontal overflow ' + n + ' ' + JSON.stringify(overflow))
}
// Reordering the vanguard can turn a close first encounter into a defeat.
// Check the loss path before spending another order and choosing a strategy.
async function finishOpening(p) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await shown(p, '.finalBanner').waitFor()
    const state = (await save(p)).players.lord
    if (state.stage === 1) {
      assert.equal(state.treasures.length, 1)
      assert.equal(state.reports[0].won, true)
      return attempt
    }
    assert.equal(state.stage, 0)
    assert.equal(state.treasures?.length ?? 0, 0)
    assert.equal(state.reports[0].won, false)
    assert.equal(state.reports[0].xp, 20)
    assert.equal(await btn(p, '下一关').count(), 0)
    await btn(p, '返回').click()
    await btn(p, '战前军议').click()
    await btn(p, '分粮壮行').click()
    await btn(p, '采纳军议').click()
    await shown(p, '.campaignDetail .gold').click()
    await btn(p, '跳过').click()
  }
  assert.fail('桃园结义连续多次未过')
}
async function setback() {
  const p = await open(390, 844)
  const world = createWorld('lord', '东山客', Date.now(), 31, 'solo')
  const player = world.players.lord
  player.teams[0].ids = [3, 0, 2]
  await p.evaluate((s) => localStorage.setItem('slz.local.1', JSON.stringify(s)), world)
  await p.reload()
  await btn(p, '继续征战').click()
  await dock(p, 'story')
  await shown(p, '.campaignDetail .gold').click()
  await btn(p, '跳过').click()
  assert.equal(await finishOpening(p), 1)
  const final = (await save(p)).players.lord
  assert.equal(final.reports[0].stratagem, 1)
  assert.equal(final.orders, player.orders - 2)
  assert.equal(final.teams[0].troops, player.teams[0].troops)
  await btn(p, '下一关').click()
  await shown(p, '.chapterName h2').filter({ hasText: '黄巾再起' }).waitFor()
  await p.close()
  console.log('首关失利后返回、军议重战与通关通过，核对两次耗令、失利经验、兵力与宝物')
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
  await btn(p, '路线').click()
  await snap(p, '18-path')
  await p.keyboard.press('Escape')
  await p.locator('.routeBrief').waitFor({ state: 'hidden' })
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
  await allTen(p)
  await p.waitForTimeout(1220)
  assert.equal(await p.locator('.reveal .heroCard').count(), 10)
  await snap(p, '08-ten')
  assert.equal((await save(p)).players.lord.draws.length, 10)
  await close(p)
  await dock(p, 'heroes')
  await name(p, '图鉴').click()
  assert.equal(await p.locator('.galleryList .heroCard').count(), 600)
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
  await btn(p, '查看战绩').click()
  assert.equal(await p.locator('.statsGrid:not(.top)').count(), 6)
  await snap(p, '19-stats')
  await btn(p, '回战场').click()
  await finishOpening(p)
  await btn(p, '下一关').click()
  await p.locator('.chapterName h2').filter({ hasText: '黄巾再起' }).waitFor()
  await snap(p, '20-next')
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
async function drafts() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [360, 708],
  ]) {
    const p = await open(width, height)
    await btn(p, '单人征战').click()
    await dock(p, 'team')
    await btn(p, '编队').click()
    await snap(p, width + '-edit-with-book')
    const start = (await save(p)).players.lord.teams
    await btn(p, '阵容簿').click()
    assert.equal(await p.locator('.draftRow').count(), 5)
    await btn(p, '锁定先锋').click()
    assert.ok(
      (await p.locator('.draftTrio > span:first-child b').allTextContents()).every((s) => s === '赵云'),
    )
    await snap(p, width + '-recommend')
    await p.getByLabel('阵容名称').fill('龙胆救援')
    await btn(p, '存入阵容簿').click()
    await btn(p, '套用龙胆救援').waitFor()
    assert.deepEqual((await save(p)).players.lord.teams, start)
    await btn(p, '推荐阵容').click()
    await btn(p, '套用攻城破壁').click()
    assert.equal(await shown(p, '.formOptions .on').innerText(), '冲车')
    await btn(p, '阵容簿').click()
    await p.getByLabel('阵容名称').fill('攻城突围先锋队')
    await btn(p, '存入阵容簿').click()
    await btn(p, '套用攻城突围先锋队').waitFor()
    await snap(p, width + '-drafts')
    const target = (await save(p)).players.lord.drafts[0]
    await btn(p, '套用攻城突围先锋队').click()
    await btn(p, '保存编队').click()
    await p.locator('.editTeam').waitFor({ state: 'hidden' })
    const field = (await save(p)).players.lord.teams[0]
    assert.equal(field.plan, '冲车')
    assert.deepEqual(field.ids, target.ids)
    await p.reload()
    await btn(p, '继续征战').click()
    await dock(p, 'team')
    await btn(p, '编队').click()
    await btn(p, '阵容簿').click()
    await btn(p, '我的预设').click()
    await btn(p, '移除攻城突围先锋队').click()
    await btn(p, '确认移除').click()
    await p.locator('.draftRow').nth(1).waitFor({ state: 'hidden' })
    assert.equal((await save(p)).players.lord.drafts.length, 1)
    await btn(p, '套用龙胆救援').click()
    await btn(p, '保存编队').click()
    await p.locator('.editTeam').waitFor({ state: 'hidden' })
    assert.deepEqual((await save(p)).players.lord.teams[0].ids, start[0].ids)
    await p.close()
  }
  console.log('阵容簿通过 · 桌面和三种触屏窗口、推荐、锁定先锋、两份预设、套用、调兵、重载及移除')
}
async function river() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [360, 708],
  ]) {
    const p = await open(width, height)
    await btn(p, '单人征战').click()
    if (width === 1440 || width === 820) await dock(p, 'story')
    else if (width === 390) await dock(p, 'more')
    else await btn(p, '签到').click()
    await btn(p, '江上会战').click()
    await p.locator('.riverPage').waitFor()
    const data = (await save(p)).players.lord
    await snap(p, width + '-river')
    await btn(p, '会战规则').click()
    await p.locator('.drawer').waitFor()
    await p.keyboard.press('Escape')
    await btn(p, '楼船夜渡').click()
    await snap(p, width + '-tower')
    await btn(p, '阵型推演').click()
    await btn(p, '推演奇袭').click()
    await btn(p, '采用奇袭').click()
    await btn(p, '赤壁横江').click()
    await snap(p, width + '-fireboat')
    await btn(p, '芦汀游哨').click()
    await p.locator('.riverPage .formOptions nav button').first().click()
    await btn(p, '出战 · 1 军令').click()
    await p.locator('.warScene').waitFor()
    await p.waitForTimeout(480)
    await snap(p, width + '-river-fight')
    await btn(p, '跳过').click()
    await btn(p, '回到会战').waitFor()
    await snap(p, width + '-river-settled')
    const played = await save(p)
    const record = played.river.records.lord
    assert.equal(record.attempts, 1)
    assert.ok(record.points > 0)
    assert.equal(played.players.lord.teams[0].troops, data.teams[0].troops)
    assert.equal(played.players.lord.reports[0].kind, '芦汀游哨')
    await btn(p, '回到会战').click()
    await p.locator('.riverRanking .me').waitFor()
    await snap(p, width + '-river-results')
    if (width === 1440) {
      for (let i = 0; i < 4; i++) {
        await btn(p, '出战 · 1 军令').click()
        await btn(p, '跳过').click()
        await btn(p, '回到会战').click()
      }
      assert.equal(await btn(p, '今日已战满').isDisabled(), true)
      assert.equal((await save(p)).river.records.lord.attempts, 5)
      await snap(p, width + '-river-final')
    }
    await close(p)
    await btn(p, '战报').click()
    await btn(p, '前往会战').click()
    await p.locator('.riverPage').waitFor()
    await p.reload()
    await btn(p, '继续征战').click()
    await p.locator('.board').waitFor()
    assert.equal((await save(p)).river.records.lord.attempts, width === 1440 ? 5 : 1)
    await p.close()
  }
  console.log('江上会战通过 · 三路船队、规则、推演与出战、回放、贡献榜、满次数和续玩')
}
async function forecasts() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [360, 708],
  ]) {
    const p = await open(width, height)
    await btn(p, '单人征战').click()
    await dock(p, 'story')
    const initial = (await save(p)).players.lord
    await btn(p, '阵型推演').click()
    assert.equal(await p.locator('button.simRow').count(), 5)
    const sample = await p.locator('button.simRow').allTextContents()
    await snap(p, width + '-forecasts')
    await btn(p, '推演雁行').click()
    await btn(p, '采用雁行').click()
    assert.equal(await p.locator('.formOptions .on').innerText(), '雁行')
    await btn(p, '阵型推演').click()
    assert.deepEqual(await p.locator('button.simRow').allTextContents(), sample)
    await p.keyboard.press('Escape')
    await p.locator('.forecast').waitFor({ state: 'hidden' })
    const after = (await save(p)).players.lord
    assert.equal(after.orders, initial.orders)
    assert.deepEqual(after.teams, initial.teams)
    assert.deepEqual(after.reports, initial.reports)
    await snap(p, width + '-story-sim')
    await close(p)
    await btn(p, '前往主线').click()
    await btn(p, '出征').click()
    await snap(p, width + '-march-sim')
    await btn(p, '阵型推演').click()
    await btn(p, '推演奇袭').click()
    await snap(p, width + '-march-sim-table')
    await btn(p, '采用奇袭').click()
    assert.equal((await save(p)).players.lord.teams[0].order, undefined)
    await btn(p, '确认征战').click()
    assert.equal((await save(p)).players.lord.teams[0].order.plan, '奇袭')
    await p.close()
  }
  console.log('阵型推演通过 · 四种窗口、列传和出征、重复样本、独立预览与实际下令')
}
async function frontier() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [360, 708],
  ]) {
    const p = await open(width, height)
    await btn(p, '单人征战').click()
    await btn(p, '天下地图').click()
    await btn(p, '规划去洛阳').click()
    const state = await save(p)
    const route = plan(state, state.players.lord, { tile: throne, approach: '稳进' })
    const direct = plan(state, state.players.lord, { tile: throne, approach: '直取' })
    assert.equal(await p.locator('.waypoint').count(), route.path.length - 1)
    await snap(p, width + '-front')
    await p.locator('.planOptions button').last().click()
    assert.equal(await p.locator('.waypoint').count(), direct.path.length - 1)
    await p.locator('.planOptions button').first().click()
    await btn(p, '标记并定位首站').click()
    await p.locator('.tilePlan').waitFor()
    const current = await save(p)
    assert.equal(current.players.lord.goal.tile, throne)
    assert.equal(current.players.lord.teams[0].order, undefined)
    await snap(p, width + '-front-tile')
    await p.locator('.tilePlan').click()
    await btn(p, '取消目标').waitFor()
    await p.locator('.frontier .panelFoot').getByRole('button', { name: '前往下一格' }).click()
    await p.locator('.tilePlan').waitFor()
    await close(p)
    await snap(p, width + '-front-board')
    await btn(p, '前往下一格').click()
    if (width === 1440 || width === 820) {
      await btn(p, '出征').click()
      await btn(p, '确认征战').click()
      assert.equal((await save(p)).players.lord.teams[0].order.to, route.next)
      await snap(p, width + '-front-running')
      await p.waitForFunction(
        (n) => JSON.parse(localStorage.getItem('slz.local.1')).land[n]?.by === 'lord',
        route.next,
      )
    } else await close(p)
    await p.reload()
    await btn(p, '继续征战').click()
    await btn(p, '查看开拓目标').click()
    if (width === 1440 || width === 820)
      assert.equal(await p.locator('.waypoint').count(), route.path.length - 2)
    await btn(p, '取消目标').click()
    await p.locator('.frontier').waitFor({ state: 'hidden' })
    assert.equal((await save(p)).players.lord.goal, undefined)
    await p.close()
  }
  console.log('沙盘开拓通过 · 计算切换、标记、实际占领、重算下一格、读档与撤销')
}
async function grids() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [320, 640],
    [568, 320],
    [768, 1024],
    [360, 710],
  ]) {
    const p = await open(width, height)
    await btn(p, '单人征战').click()
    const check = async (name, total) => {
      const gallery = shown(p, '.galleryList')
      await gallery.waitFor()
      assert.equal(await gallery.locator('.heroCard').count(), total)
      await snap(p, width + '-grid-' + name)
      const last = gallery.locator('.heroCard').last()
      await last.scrollIntoViewIfNeeded()
      await last.click({ trial: true })
      await cardPlacement(p)
    }
    await dock(p, 'heroes')
    await btn(p, '图鉴').click()
    await check('roster', 600)
    await close(p)
    await dock(p, 'team')
    await btn(p, '编队').click()
    await check('army', 12)
    await close(p)
    await dock(p, 'shop')
    await btn(p, '功勋换将').click()
    await check('shop', 600)
    await close(p)
    await dock(p, 'draw')
    await snap(p, width + '-grid-draw')
    await shown(p, '.wish').click()
    await check('wish', 100)
    const last = shown(p, '.galleryList').locator('.heroCard').last()
    const label = await last.getAttribute('aria-label')
    await last.click()
    await shown(p, '.wish').filter({ hasText: label }).waitFor()
    await p.close()
  }
  console.log('选将布局通过 · 七种视口检查全部图鉴、编队、功勋换将与心愿卡片的行距，滚至末张并设置心愿')
}
async function drill() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [320, 640],
    [568, 320],
    [768, 1024],
    [360, 710],
  ]) {
    const p = await open(width, height)
    await btn(p, '单人征战').click()
    await dock(p, 'heroes')
    await btn(p, '图鉴').click()
    await shown(p, 'input[aria-label="搜索武将"]').fill('朔山反戈')
    await btn(p, '董承').click()
    const before = (await save(p)).players.lord
    assert.equal(before.roster[359], undefined)
    await shown(p, '.signature').filter({ hasText: '血诏还戈' }).waitFor()
    await snap(p, width + '-tryHero')
    await btn(p, '试用').click()
    await btn(p, '青旗中军 · 董承').waitFor()
    await snap(p, width + '-trySeat')
    assert.equal(await btn(p, '青旗中军兵书').innerText(), '先登')
    await btn(p, '青旗中军兵书').click()
    await snap(p, width + '-tryBooks')
    await btn(p, '试配铁衣').click()
    assert.equal(await btn(p, '青旗中军兵书').innerText(), '铁衣')
    await p.getByLabel('青旗阵容', { exact: true }).selectOption('0')
    await p.getByLabel('赤旗阵容', { exact: true }).selectOption('6')
    await btn(p, '交换两军').click()
    await btn(p, '青旗中军 · 周瑜').waitFor()
    await p.getByLabel('演武地势', { exact: true }).selectOption('渡口')
    await p.getByLabel('演武天气', { exact: true }).selectOption('风')
    await p.getByLabel('演武规格', { exact: true }).selectOption('2')
    await p.getByLabel('赤旗阵型', { exact: true }).selectOption('锋矢')
    await btn(p, '换一局').click()
    await snap(p, width + '-drill')
    await btn(p, '青旗先锋 · 黄盖').click()
    await snap(p, width + '-drillPick')
    const box = shown(p, '.drillPick')
    await box.locator('input').fill('荀灌')
    await box.getByRole('button', { name: '荀灌', exact: true }).click()
    await btn(p, '青旗先锋 · 荀灌').click()
    await btn(p, '撤下').click()
    await btn(p, '添加青旗后军').click()
    await box.locator('input').fill('关平')
    await box.getByRole('button', { name: '关平', exact: true }).click()
    await btn(p, '青旗后军 · 关平').waitFor()
    await btn(p, '青旗后军 · 关平').click()
    await box.locator('input').fill('周瑜')
    await box.getByRole('button', { name: '周瑜', exact: true }).click()
    await btn(p, '青旗先锋 · 关平').waitFor()
    await btn(p, '演武谱').click()
    const code = await shown(p, '.drillCode input[readonly]').inputValue()
    assert.match(code, /^SH1-002222-/)
    await snap(p, width + '-drillCode')
    await p.keyboard.press('Escape')
    await p.getByLabel('青旗阵容', { exact: true }).selectOption('own0')
    await btn(p, '青旗先锋 · 赵云').waitFor()
    await btn(p, '演武谱').click()
    const txt = shown(p, '#drillImport')
    await txt.fill('SH1-000-1234')
    await btn(p, '载入对阵').click()
    assert.match(await shown(p, '.drillCode [role=status]').innerText(), /格式/)
    await txt.fill(code)
    await btn(p, '载入对阵').click()
    await btn(p, '青旗后军 · 周瑜').waitFor()
    await btn(p, '自动交战').click()
    await btn(p, '跳过').click()
    await shown(p, '.drillBattle .finalBanner').waitFor()
    const result = await shown(p, '.finalBanner p').innerText()
    await snap(p, width + '-drillResult')
    await btn(p, '回演武场').click()
    const after = (await save(p)).players.lord
    for (const k of ['orders', 'teams', 'roster', 'reports', 'pity', 'command', 'stage', 'draws', 'reserve'])
      assert.deepEqual(after[k], before[k], k)
    assert.match(result, /第 2 局/)
    await close(p)
    await p.close()
  }
  console.log(
    '演武场通过 · 7 种窗口、旧战法名、未招募武将试用、两军调位与换将、兵书、导入我军、演武谱校验和自动交战',
  )
}
async function spar() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
  ]) {
    const p = await open(width, height)
    const world = createWorld('lord', '东山客', Date.now(), 718, 'solo')
    await p.evaluate((s) => localStorage.setItem('slz.local.1', JSON.stringify(s)), world)
    await p.reload()
    await btn(p, '继续征战').click()
    await dock(p, 'story')
    await btn(p, '亲自指挥').click()
    await btn(p, '领军出战').click()
    await shown(p, '.commandDesk').waitFor()
    const before = (await save(p)).players.lord
    await close(p)
    await dock(p, 'more')
    await btn(p, '演武场').click()
    await btn(p, '规则').click()
    await shown(p, '.drillGuide').waitFor()
    await p.keyboard.press('Escape')
    await snap(p, width + '-drillBase')
    await btn(p, '阵型推演').click()
    await shown(p, '.simRow.labels').waitFor()
    await p.keyboard.press('Escape')
    await btn(p, '自动交战').click()
    await btn(p, '跳过').click()
    const result = await shown(p, '.finalBanner p').innerText()
    await btn(p, '回演武场').click()
    await btn(p, '亲自指挥').click()
    await btn(p, '蓄势').click()
    await btn(p, '下令 · 蓄势').click()
    await btn(p, '跳过').click()
    await shown(p, '.commandDesk').waitFor()
    await btn(p, '火矢').click()
    await snap(p, width + '-drillOrder')
    await btn(p, '托管余下回合').click()
    await btn(p, '确认托管').click()
    await btn(p, '跳过').click()
    assert.equal(await shown(p, '.finalBanner p').innerText(), result)
    await btn(p, '查看战绩').click()
    await shown(p, '.statsGrid').waitFor()
    await btn(p, '战后推演').click()
    await shown(p, '.reviewPaper').waitFor()
    await snap(p, width + '-drillReview')
    const after = (await save(p)).players.lord
    for (const k of ['orders', 'teams', 'roster', 'reports', 'pity', 'command', 'stage', 'draws', 'reserve'])
      assert.deepEqual(after[k], before[k], k)
    await close(p)
    await dock(p, 'story')
    await shown(p, '.commandDesk').waitFor()
    assert.equal(await shown(p, '.warHead>span').innerText(), '第 1 合')
    await p.close()
  }
  console.log(
    '演武与列传独立 · 3 种窗口、有真实对局进行时试阵、五阵预览、手令、托管、复盘、返回列传核验原回合',
  )
}
async function command() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [320, 640],
    [568, 320],
    [768, 1024],
    [360, 710],
  ]) {
    const p = await open(width, height)
    const world = createWorld('lord', '东山客', Date.now(), 718, 'solo')
    await p.evaluate((snapshot) => localStorage.setItem('slz.local.1', JSON.stringify(snapshot)), world)
    if (width === 360) await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.reload()
    await btn(p, '继续征战').click()
    await dock(p, 'story')
    const initial = (await save(p)).players.lord
    await btn(p, '亲自指挥').scrollIntoViewIfNeeded()
    await snap(p, width + '-leadMenu')
    await btn(p, '亲自指挥').click()
    await snap(p, width + '-leadOpening')
    await btn(p, '领军出战').click()
    await shown(p, '.commandDesk').waitFor()
    assert.equal((await save(p)).players.lord.orders, initial.orders - 1)
    assert.equal(await p.locator('.commandKinds button').count(), 6)
    assert.equal(await shown(p, '.commandPower span').innerText(), '2/5')
    assert.equal(await shown(p, '.warHead>span').innerText(), '第 1 合')
    await btn(p, '火矢').click()
    assert.equal(await btn(p, '军势不足').isDisabled(), true)
    await btn(p, '坚守').click()
    await btn(p, '战场指定诸葛亮').click()
    await snap(p, width + '-defend')
    assert.equal(await btn(p, '选择诸葛亮').getAttribute('aria-pressed'), 'true')
    assert.match(await shown(p, '.commandText b').innerText(), /护盾 \+141/)
    await btn(p, '督战').click()
    await btn(p, '选择赵云').click()
    assert.match(await shown(p, '.commandText b').innerText(), /孤枪照夜/)
    await btn(p, '集火').click()
    await p.locator('.commandTargets button').last().click()
    await snap(p, width + '-focus')
    assert.equal(await p.locator('.east.marked').count(), 1)
    await btn(p, '蓄势').click()
    await btn(p, '下令 · 蓄势').click()
    if (width !== 360) await btn(p, '跳过').click()
    await shown(p, '.commandDesk').waitFor()
    assert.equal(await shown(p, '.commandPower span').innerText(), '4/5')
    const saved = (await save(p)).players.lord
    assert.deepEqual(saved.command.orders, [{ kind: 'gather', target: -1 }])
    const hp = await p.locator('.warOfficer small').allTextContents()
    await btn(p, '战斗记录').click()
    await shown(p, '.logLine').waitFor()
    assert.equal(await p.locator('.dispatchList>div').count(), 1)
    assert.match(await shown(p, '.dispatchList').innerText(), /蓄势/)
    await btn(p, '返回指挥').click()
    await btn(p, '战绩').click()
    await shown(p, '.battleStats').waitFor()
    assert.equal(await btn(p, '战后推演').count(), 0)
    await btn(p, '返回指挥').click()
    if (width === 390 || width === 1440) {
      await p.reload()
      await btn(p, '继续征战').click()
    } else await close(p)
    if (width === 390 || width === 1440) {
      await p.keyboard.press('h')
      await btn(p, '军略').click()
      await btn(p, '继续指挥').click()
    } else await dock(p, 'story')
    await shown(p, '.commandDesk').waitFor()
    assert.equal(await shown(p, '.warHead>span').innerText(), '第 2 合')
    assert.deepEqual(await p.locator('.warOfficer small').allTextContents(), hp)
    await btn(p, '救急').click()
    await btn(p, '选择赵云').click()
    assert.match(await shown(p, '.commandText b').innerText(), /恢复 118 兵/)
    await btn(p, '火矢').click()
    await snap(p, width + '-ignite')
    const manual = width === 1440 || width === 320 || width === 820
    if (manual) {
      await btn(p, '下令 · 火矢').click()
      await btn(p, '跳过').click()
      if ((await save(p)).players.lord.command) await shown(p, '.commandDesk').waitFor()
    }
    if ((await save(p)).players.lord.command) {
      await btn(p, '托管余下回合').click()
      await btn(p, '确认托管').click()
      if (width !== 360) await btn(p, '跳过').click()
    }
    await shown(p, '.finalBanner').waitFor()
    await snap(p, width + '-commandResult')
    const done = (await save(p)).players.lord
    assert.equal(done.command, undefined)
    assert.equal(done.orders, initial.orders - 1)
    assert.equal(done.teams[0].troops, initial.teams[0].troops)
    assert.equal(done.reports.length, 1)
    const r = done.reports[0]
    assert.ok(r.won)
    assert.ok(r.text.includes('临阵指挥'))
    assert.equal(
      r.fight.rounds.some((x) => x.title === '令·火矢'),
      manual,
    )
    await btn(p, '战斗记录').click()
    assert.equal(await p.locator('.logLine').count(), r.fight.rounds.length)
    assert.match(await shown(p, '.logIntro').innerText(), /桃园结义 · 桃园故交/)
    if (manual) await name(p, '主公令 · 火矢').waitFor()
    await shown(p, '.dispatchList').scrollIntoViewIfNeeded()
    assert.match(await shown(p, '.dispatchList').innerText(), manual ? /火矢/ : /第 2 合起由武将/)
    await snap(p, width + '-commandLog')
    await btn(p, '战场').click()
    await btn(p, '下一关').click()
    await shown(p, '.chapterList .on').waitFor()
    assert.match(await shown(p, '.chapterList .on').innerText(), /02/)
    await p.close()
  }
  console.log(
    '临阵指挥通过 · 7 种窗口、六种指令预览、点选敌我、跨页续战、刷新读档、逐合动画与托管结算、无损与下一关',
  )
}

async function diptych() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [768, 1024],
    [320, 640],
    [360, 710],
    [568, 320],
  ]) {
    const p = await open(width, height)
    await btn(p, '单人征战').click()
    await dock(p, 'heroes')
    const before = (await save(p)).players.lord
    await btn(p, '赵云').click()
    assert.match(await shown(p, '.heroInfo .bigPortrait i').getAttribute('style'), /hero0\.webp/)
    await btn(p, '衣装').click()
    assert.match(await shown(p, '.wardrobe .bigPortrait i').getAttribute('style'), /finery0\.webp/)
    await btn(p, '并排鉴赏').click()
    const box = shown(p, '.diptych')
    const ensure = async (label, want, aspect) => {
      await p.locator('.drawer:has(.diptych) > header h2').filter({ hasText: label }).waitFor()
      const sizes = await box.locator('.silkPiece').evaluateAll(async (els) => {
        return await Promise.all(
          els.map(async (el) => {
            const rect = el.getBoundingClientRect()
            const src = getComputedStyle(el.querySelector('.portrait i')).backgroundImage.slice(5, -2)
            const img = new Image()
            img.src = src
            await img.decode()
            const f = el.closest('.silkView').getBoundingClientRect()
            return [
              rect.width,
              rect.height,
              src,
              rect.left >= f.left - 1 &&
                rect.right <= f.right + 1 &&
                rect.top >= f.top - 1 &&
                rect.bottom <= f.bottom + 1,
            ]
          }),
        )
      })
      assert.equal(sizes.length, want.length)
      for (const [index, [w, h, src, inside]] of sizes.entries()) {
        assert.ok(src.endsWith('/' + want[index] + '.webp'), src)
        assert.ok(
          w > 85 && h > 104 && Math.abs(w / h - aspect) < 0.01 && inside,
          JSON.stringify({ width, height, sizes }),
        )
      }
    }
    await ensure('赵云 · 龙吟雪夜', ['hero0', 'finery0'], 2 / 3)
    await snap(p, width + '-compare')
    await btn(p, '单幅查看本相').click()
    await ensure('赵云 · 本相', ['hero0'], 2 / 3)
    await btn(p, '水墨').click()
    await box.locator('.portrait.ink').waitFor()
    await btn(p, '流光').click()
    await box.locator('.portrait.foil').waitFor()
    await btn(p, '节气').click()
    await ensure('赵云 · 青雷破晓', ['solar0'], 2 / 3)
    await btn(p, '恢复并排').click()
    await ensure('赵云 · 青雷破晓', ['hero0', 'solar0'], 2 / 3)
    await btn(p, '上一位武将').click()
    await ensure('荀灌 · 银戟冲霄', ['moon30', 'skin45'], 3 / 4)
    await snap(p, width + '-compareLast')
    if (width === 390) {
      const area = await box.locator('.silkView').boundingBox()
      const cdp = await p.context().newCDPSession(p)
      const point = (x) => [{ x, y: area.y + area.height * 0.5, id: 1 }]
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(295) })
      for (let x = 265; x >= 85; x -= 30)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x) })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await cdp.detach()
    } else await p.keyboard.press('ArrowRight')
    await ensure('赵云 · 青雷破晓', ['hero0', 'solar0'], 2 / 3)
    await btn(p, '典藏').click()
    await btn(p, '下一位武将').click()
    await btn(p, '单幅查看金阙擎苍').click()
    await ensure('关羽 · 金阙擎苍', ['finery1'], 2 / 3)
    await snap(p, width + '-finery')
    await btn(p, '试穿').click()
    await shown(p, '.lookPane h2').filter({ hasText: '金阙擎苍' }).waitFor()
    const after = (await save(p)).players.lord
    assert.equal(before.stock.jade, after.stock.jade)
    assert.equal(before.stock.badge, after.stock.badge)
    assert.deepEqual(after.roster, before.roster)
    await btn(p, '并排鉴赏').click()
    await box.waitFor()
    await p.keyboard.press('Escape')
    await box.waitFor({ state: 'hidden' })
    assert.equal(await shown(p, '.lookPane h2').innerText(), '金阙擎苍')
    await close(p)
    await dock(p, 'heroes')
    await btn(p, '图鉴').click()
    const search = shown(p, 'input[aria-label="搜索武将"]')
    await search.fill('飞雪凤鸣')
    assert.equal(await p.locator('.galleryList .heroCard').count(), 20)
    await search.fill('银枪照庭')
    assert.equal(await p.locator('.galleryList .heroCard').count(), 1)
    await btn(p, '董承').click()
    await btn(p, '衣装').click()
    await btn(p, '并排鉴赏').click()
    await ensure('董承 · 银枪照庭', ['river9', 'skin25'], 4 / 5)
    await btn(p, '下一位武将').click()
    await ensure('司马徽 · 白羽飞泉', ['moon11', 'skin26'], 3 / 4)
    await p.close()
  }
  console.log(
    '衣装鉴赏通过 · 七种窗口、本相与典藏单幅、触屏翻页、首尾切换、四种外观、图集比例、系列与专名检索、预览不扣费',
  )
}
async function albums() {
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [360, 710],
  ]) {
    const p = await open(w, h)
    await btn(p, '单人征战').click()
    await dock(p, 'heroes')
    await btn(p, '画册').click()
    const jade = (await save(p)).players.lord.stock.jade
    await snap(p, w + '-vol1')
    await btn(p, '领取奖励').click()
    await p.locator('.albumRewards .done').waitFor()
    assert.equal((await save(p)).players.lord.stock.jade, jade + 80)
    if (w === 1440) await p.locator('.volumeList:visible button').nth(26).click()
    else await p.getByLabel('选择画卷').filter({ visible: true }).selectOption('26')
    await btn(p, '司马徽 · 白羽飞泉').waitFor()
    await p.locator('.toast').waitFor({ state: 'hidden' })
    await snap(p, w + '-album')
    await btn(p, '看本相').click()
    assert.match(await p.locator('.folio .portrait i').first().getAttribute('style'), /moon11/)
    await btn(p, '看典藏').click()
    await btn(p, '司马徽 · 白羽飞泉').click()
    assert.match(await p.locator('.wardrobe:visible .bigPortrait .paint i').getAttribute('style'), /skin26/)
    await snap(p, w + '-albumPaint')
    await btn(p, '同卷画册 ›').click()
    await btn(p, '司马徽 · 白羽飞泉').waitFor()
    if (w !== 1440) {
      await btn(p, '下一卷').click()
      await btn(p, '轲比能 · 金鹰奉日').waitFor()
      await btn(p, '上一卷').click()
    }
    if (w === 1440) await p.locator('.volumeList:visible button').nth(38).click()
    else await p.getByLabel('选择画卷').filter({ visible: true }).selectOption('38')
    await btn(p, '蔡瑁 · 碧翎邀月').waitFor()
    await snap(p, w + '-river-army')
    if (w === 1440) await p.locator('.volumeList:visible button').nth(45).click()
    else await p.getByLabel('选择画卷').filter({ visible: true }).selectOption('45')
    await btn(p, '荀灌 · 银戟冲霄').waitFor()
    await snap(p, w + '-orchid')
    await btn(p, '荀灌 · 银戟冲霄').click()
    assert.match(await p.locator('.wardrobe:visible .bigPortrait .paint i').getAttribute('style'), /skin45/)
    await snap(p, w + '-orchid-costume')
    await close(p)
    await dock(p, 'heroes')
    await btn(p, '图鉴').click()
    await p.getByLabel('搜索武将').fill('兰亭墨雨')
    assert.equal(await p.locator('.galleryList .heroCard').count(), 12)
    await p.getByLabel('搜索武将').fill('观星')
    await btn(p, '司马徽').waitFor()
    await p.close()
  }
  console.log('群英画册通过 · 电脑及三种触屏视口、领取、切换本相与典藏、回看同卷和检索')
}
async function combat() {
  const p = await open(1440, 900)
  const { w, index } = duels()
  await p.evaluate((s) => localStorage.setItem('slz.local.1', JSON.stringify(s)), w)
  await p.reload()
  await btn(p, '继续征战').click()
  const range = p.getByLabel('回放进度')
  for (const [i, r] of index.entries()) {
    assert.ok(r.cursor > 0)
    await btn(p, '战报').click()
    await p.locator('.reportList article').nth(i).getByRole('button', { name: '回放' }).click()
    await btn(p, '暂停').click()
    await range.fill(String(r.cursor))
    await p.locator('.abilityCue').filter({ hasText: r.title }).waitFor()
    await p.waitForTimeout(200)
    await snap(p, 'duel-' + r.key)
    assert.ok(
      await p
        .locator('.impactLabel')
        .first()
        .evaluate(
          (el) =>
            +getComputedStyle(el).zIndex > +getComputedStyle(document.querySelector('.battleFX')).zIndex &&
            el.innerText.trim().length > 0,
        ),
      '伤害与恢复数值应覆盖粒子层',
    )
    assert.ok(
      await p.locator('.battleFX').evaluate((el) => {
        const buf = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
        return buf.some((v, i) => i % 4 === 3 && v > 0)
      }),
    )
    assert.equal(Number(await range.inputValue()), r.cursor)
    await btn(p, '2×').click()
    await btn(p, '4×').click()
    await btn(p, '播放').click()
    await p.waitForFunction((n) => Number(document.querySelector('.controls input').value) > n, r.cursor)
    await btn(p, '跳过').click()
    await btn(p, '战绩').click()
    const stats = await p.locator('.statsGrid:not(.top)').allInnerTexts()
    assert.equal(stats.length, 6)
    if (!i) await snap(p, 'duel-breakdown')
    await close(p)
  }
  await p.close()
  console.log('战斗视觉回归通过 · 十组真实战报、技能画面、暂停定位、倍速、战绩')
}
async function army() {
  const p = await open(1440, 900)
  await btn(p, '单人征战').click()
  await dock(p, 'city')
  await p.locator('.buildingGrid button').filter({ hasText: '点将台' }).click()
  await btn(p, '开始营建').click()
  await name(p, '工期').click()
  await shown(p, '.research .gold').click()
  await shown(p, '.askBox .gold').click()
  await close(p)
  await dock(p, 'heroes')
  await btn(p, '赵云').click()
  await btn(p, '连升 5 级').click()
  await btn(p, '确认升级').click()
  assert.equal((await save(p)).players.lord.roster[0].lv, 6)
  await close(p)
  await dock(p, 'team')
  await p.locator('.troopChoice button').nth(1).click()
  await btn(p, '编队').click()
  for (const id of ['关平', '关兴', '张苞']) await btn(p, id).click()
  await btn(p, '保存编队').click()
  await btn(p, '前往出征').click()
  await btn(p, '出征').click()
  assert.match(await p.locator('.march .troopChoice .active').innerText(), /第二军/)
  await btn(p, '确认征战').click()
  const teams = (await save(p)).players.lord.teams
  assert.equal(teams[0].order, undefined)
  assert.equal(teams[1].order.kind, '征战')
  await p.close()
  console.log('营建点将台、连续研习、第二军编成与指定出征通过')
}
async function solar() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [768, 1024],
    [320, 640],
    [360, 710],
  ]) {
    const p = await open(width, height)
    if (width === 360) await p.emulateMedia({ reducedMotion: 'reduce' })
    const world = createWorld('lord', '东山客', Date.now(), 718, 'solo')
    await p.evaluate((snapshot) => localStorage.setItem('slz.local.1', JSON.stringify(snapshot)), world)
    await p.reload()
    await btn(p, '继续征战').click()
    await dock(p, 'heroes')
    await btn(p, '四时衣冠').click()
    assert.equal(await shown(p, '.solarTitle h2').innerText(), '青雷破晓')
    await btn(p, '前往列传').waitFor()
    assert.equal(await p.locator('.solarPainting .solarSky').count(), width === 360 ? 0 : 1)
    await snap(p, width + '-spring')
    await btn(p, '夏').click()
    await name(p, '流萤照弦').waitFor()
    await snap(p, width + '-summer')
    await btn(p, '秋').click()
    await btn(p, '关羽 · 丹桂照关').click()
    await name(p, '丹桂照关').waitFor()
    await snap(p, width + '-autumn')
    await btn(p, '冬').click()
    await btn(p, '诸葛亮 · 雪霁观辰').click()
    await btn(p, '全幅鉴赏').click()
    await shown(p, '.solarPrint img').evaluate((img) => img.decode())
    await snap(p, width + '-zoom')
    if (width === 390) {
      const touch = await p.context().newCDPSession(p)
      const point = (x) => [{ x, y: 400, id: 1 }]
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(300) })
      for (let x = 260; x >= 100; x -= 40)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x) })
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await touch.detach()
    } else await p.keyboard.press('ArrowRight')
    await shown(p, 'img[alt*=孤鹤封江]').waitFor()
    await btn(p, '下一幅').click()
    await shown(p, 'img[alt*=寒鸦裁雪]').waitFor()
    await btn(p, '下一幅').click()
    await shown(p, 'img[alt*=一川新柳]').waitFor()
    if (width === 1440) {
      const seen = new Set()
      for (let n = 0; n < 24; n++) {
        const image = shown(p, '.solarPrint img')
        const src = await image.evaluate(async (el) => {
          await el.decode()
          return el.src
        })
        assert.ok(!seen.has(src))
        seen.add(src)
        await btn(p, '下一幅').click()
      }
      assert.equal(seen.size, 24)
    }
    await p.keyboard.press('Escape')
    await btn(p, '赵云 · 青雷破晓').click()
    await btn(p, '前往列传').click()
    await btn(p, '战前军议').click()
    await btn(p, '分粮壮行').click()
    await btn(p, '采纳军议').click()
    await shown(p, '.campaignDetail .gold').click()
    await btn(p, '跳过').click()
    await finishOpening(p)
    await shown(p, '.silkReward').waitFor()
    await snap(p, width + '-silk')
    await shown(p, '.silkReward').click()
    await shown(p, '.wearSolar').click()
    await snap(p, width + '-unlock')
    await shown(p, '.askBox .gold').click()
    await name(p, '正在穿戴').waitFor()
    const officer = (await save(p)).players.lord.roster[0]
    assert.deepEqual(officer.styles, ['solar'])
    assert.equal(officer.dress, 'solar')
    await snap(p, width + '-worn')
    await shown(p, '.solarActions .link').click()
    await shown(p, '.lookGrid .active.solar, .lookGrid .active .solar').waitFor()
    await snap(p, width + '-wardrobe')
    await shown(p, '.lookGrid button').click()
    await btn(p, '穿戴').click()
    await name(p, '正在穿戴').waitFor()
    await shown(p, '.lookGrid button:last-child').click()
    await btn(p, '穿戴').click()
    await name(p, '正在穿戴').waitFor()
    await p.reload()
    await btn(p, '继续征战').click()
    await dock(p, 'heroes')
    await p.getByLabel('搜索武将').filter({ visible: true }).first().fill('惊蛰')
    await shown(p, '.galleryList .heroCard .solar').waitFor()
    assert.equal(await p.locator('.galleryList .heroCard').count(), 1)
    await btn(p, '赵云').click()
    assert.match(await shown(p, '.bigPortrait .solar i').getAttribute('style'), /solar0.webp/)
    await snap(p, width + '-heroSolar')
    await p.close()
  }
  console.log('四时衣冠通过 · 六种窗口、全幅翻页与 24 图解码、首战绣笺、确认并穿戴、换装与保存、节气检索')
}
async function counsel() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [360, 710],
    [320, 640],
    [768, 1024],
  ]) {
    const p = await open(width, height)
    await btn(p, '单人征战').click()
    await p.locator('.board').waitFor()
    const initial = (await save(p)).players.lord
    const ask = async () => {
      if (await btn(p, '军师').isVisible()) await btn(p, '军师').click()
      else {
        await dock(p, 'more')
        await btn(p, '问策').click()
      }
    }
    await ask()
    await shown(p, '.coachOdds b').waitFor()
    await snap(p, width + '-counsel')
    const plan = (await shown(p, '.coachOdds span').innerText()).split(' · ')[1].slice(0, 2)
    await btn(p, '查看出征').click()
    assert.equal(await p.locator('.formOptions .on').innerText(), plan)
    await btn(p, '返回').click()
    await btn(p, '内政').click()
    await snap(p, width + '-advisor-hall')
    await btn(p, '查看太守府').click()
    assert.match(await p.locator('.workDetail h3').innerText(), /太守府/)
    await btn(p, '返回').click()
    await btn(p, '军略').click()
    await snap(p, width + '-advisor-war')
    const prepared = (await save(p)).players.lord
    assert.deepEqual(prepared.teams, initial.teams)
    assert.equal(prepared.orders, initial.orders)
    assert.equal(prepared.stock.book, initial.stock.book)
    await btn(p, '前往列传').click()
    await shown(p, '.campaignDetail .gold').click()
    await btn(p, '跳过').click()
    await btn(p, '查看战绩').click()
    await btn(p, '战后推演').click()
    assert.equal(await p.locator('.studyRow:not(.top)').count(), 5)
    assert.equal(await p.locator('.studyRow em').count(), 1)
    await snap(p, width + '-after-action')
    await close(p)
    if (width === 1440) {
      await p.keyboard.press('h')
      await p.locator('.adviserDesk').waitFor()
    } else await ask()
    await btn(p, '军略').click()
    await btn(p, '查看宝物').click()
    await p.locator('.treasury').waitFor()
    await btn(p, '返回').click()
    await btn(p, '战后推演').click()
    assert.equal(await p.locator('.studyRow.best').count(), 1)
    await btn(p, '重播').click()
    await shown(p, '.warScene').waitFor()
    assert.equal((await save(p)).players.lord.reports.length, 1)
    await close(p)
    await ask()
    await btn(p, '指南').click()
    await name(p, '行军指南').waitFor()
    await p.close()
  }
  console.log('军师问策通过 · 六种窗口，选地与推演、内政定位、军略培养、双入口战后推演、重播与快捷键')
}
async function treasures() {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 390],
    [360, 708],
    [320, 640],
  ]) {
    const p = await open(width, height)
    await btn(p, '单人征战').click()
    await dock(p, 'story')
    await snap(p, width + '-epic')
    await btn(p, '战前军议').click()
    await btn(p, '林间试弓').click()
    await snap(p, width + '-council')
    await btn(p, '采纳军议').click()
    assert.match(await shown(p, '.chapterName p').innerText(), /林地 · 风/)
    await btn(p, '阵型推演').click()
    assert.match(await shown(p, '.prediction').innerText(), /林地 · 风/)
    await p.keyboard.press('Escape')
    await btn(p, '战前军议').click()
    await btn(p, '分粮壮行').click()
    await btn(p, '采纳军议').click()
    await shown(p, '.campaignDetail .gold').click()
    await btn(p, '跳过').click()
    await finishOpening(p)
    await shown(p, '.wonRelic').waitFor()
    await snap(p, width + '-spoils')
    const record = (await save(p)).players.lord
    assert.equal(record.reports[0].stratagem, 1)
    assert.equal(record.treasures[0].id, 0)
    await shown(p, '.wonRelic').click()
    assert.equal(await p.locator('.treasureGrid button').count(), 24)
    await btn(p, '精炼').click()
    await snap(p, width + '-refine')
    await btn(p, '确认精炼').click()
    assert.equal((await save(p)).players.lord.treasures[0].lv, 2)
    await btn(p, '选择武将').click()
    await p.getByLabel('查找武将').fill('赵云')
    await btn(p, '选择赵云').click()
    await btn(p, '确认佩戴').click()
    await shown(p, '.bearerName').waitFor()
    assert.equal((await save(p)).players.lord.treasures[0].holder, 0)
    await shown(p, '.treasureHero h2').click()
    assert.ok(await shown(p, '.treasury .panelTitle').evaluate((e) => e.clientWidth + 1 >= e.scrollWidth))
    await snap(p, width + '-vault')
    await shown(p, '.bearerName').click()
    await shown(p, '.heroGear').scrollIntoViewIfNeeded()
    assert.match(await shown(p, '.heroGear').innerText(), /桃园双结/)
    await snap(p, width + '-heroGear')
    await shown(p, '.heroGear').click()
    await btn(p, '更换武将').click()
    await btn(p, '选择诸葛亮').click()
    await btn(p, '确认佩戴').click()
    assert.equal((await save(p)).players.lord.treasures[0].holder, 2)
    await btn(p, '万里江山图').click()
    await snap(p, width + '-endRelic')
    await btn(p, '前往列传').click()
    await p.locator('.chapterName h2').filter({ hasText: '黄巾再起' }).waitFor()
    await p.reload()
    await btn(p, '继续征战').click()
    await dock(p, 'more')
    await btn(p, '宝物库').click()
    assert.match(await shown(p, '.bearerName').innerText(), /诸葛亮/)
    await btn(p, '卸下').click()
    await btn(p, '确认卸下').click()
    assert.deepEqual((await save(p)).players.lord.treasures, [{ id: 0, lv: 2 }])
    await p.close()
  }
  // Exercise the legacy-save migration with a previously cleared campaign.
  const legacy = createWorld('lord', '西陵客', Date.now(), 138, 'solo')
  legacy.players.lord.stage = 24
  legacy.players.lord.chapters = Array.from({ length: 24 }, (_, i) => i)
  legacy.lords.lord.stage = 24
  const full = await open(1440, 900)
  await full.evaluate((snapshot) => localStorage.setItem('slz.local.1', JSON.stringify(snapshot)), legacy)
  await full.reload()
  await btn(full, '继续征战').click()
  await dock(full, 'more')
  await btn(full, '宝物库').click()
  assert.equal(await full.locator('.treasureGrid button.owned').count(), 24)
  await btn(full, '赤羽扇').click()
  await snap(full, '1440-vault-full')
  await btn(full, '复盘补星').click()
  assert.equal(await shown(full, '.chapterName h2').innerText(), '桃园结义')
  await btn(full, '返回').click()
  await btn(full, '万里江山图').click()
  await shown(full, '.treasureOrigin').click()
  await btn(full, '战前军议').click()
  await btn(full, '传檄诸军').click()
  await snap(full, '1440-epilogue')
  await full.close()
  console.log(
    '山河秘藏通过 · 5 种窗口的列传、军议与推演一致、首通领取、精炼、佩戴、详情、调将、追溯来源、续档与卸下',
  )
}
async function rivals() {
  for (const [w, h, level] of [
    [1440, 900, '鏖兵'],
    [390, 844, '安民'],
    [820, 390, '逐鹿'],
    [360, 710, '鏖兵'],
  ]) {
    const p = await open(w, h)
    await btn(p, '征战存档').click()
    await btn(p, level).click()
    await snap(p, w + '-difficulty')
    await btn(p, '在此起兵').click()
    await p.locator('.board').waitFor()
    assert.equal((await save(p)).difficulty, level)
    const link = async () => {
      await p.locator('.seasonLink').click()
      await btn(p, '诸侯军情').click()
      await p.locator('.rivalBoard').waitFor()
      assert.equal(await p.locator('.rivalRows article').count(), 5)
    }
    await link()
    await snap(p, w + '-rivals')
    await btn(p, '名帖·鹰扬军').click()
    await name(p, '诸侯名帖').waitFor()
    await btn(p, '返回').click()
    await btn(p, '定位·锦官营').click()
    await p.locator('.rivalRows').waitFor({ state: 'hidden' })
    await p.reload()
    await btn(p, '继续征战').click()
    await p.locator('.board').waitFor()
    assert.equal((await save(p)).difficulty, level)
    if (w === 1440 || w === 390) {
      await btn(p, '设置').click()
      await btn(p, '保存并返回标题').click()
      const initial = Date.now() - 45 * 60000 - 34000
      const world = createWorld('lord', '云麾', initial, 1951, 'solo', '河洛风云', undefined, '鏖兵')
      for (let m = 1; m <= 45; m++) advance(world, initial + m * 60000)
      advance(world, Date.now())
      await p.evaluate((w) => localStorage.setItem('slz.local.1', JSON.stringify(w)), world)
      await p.reload()
      await btn(p, '继续征战').click()
      await link()
      await snap(p, w + '-rivals-later')
    }
    await p.close()
  }
  console.log('诸侯军情通过 · 三档难度、名帖、定位、读档、四种窗口及发展中战局')
}
async function archives() {
  const p = await open(1440, 900)
  const archive = async () => btn(p, '征战存档').click()
  const exit = async () => {
    await btn(p, '设置').click()
    await btn(p, '保存并返回标题').click()
  }
  const raw = (key) => p.evaluate((k) => localStorage.getItem(k), key)
  await btn(p, '单人征战').click()
  await p.locator('.board').waitFor()
  const first = await save(p)
  await exit()
  await archive()
  await btn(p, '卷二').click()
  await btn(p, '益州').click()
  await p.getByLabel('主公名号').fill('星落')
  await snap(p, '15-origins')
  await btn(p, '在此起兵').click()
  await p.locator('.board').waitFor()
  const second = JSON.parse(await raw('slz.local.2'))
  assert.equal(second.lords.lord.name, '星落')
  assert.equal(
    Math.floor(second.lords.lord.home / 1080) * 3 + Math.floor((second.lords.lord.home % 54) / 18),
    6,
  )
  assert.equal(first.seed, (await save(p)).seed)
  await exit()
  await archive()
  await snap(p, '16-archives')
  await btn(p, '另起新局').click()
  await btn(p, '在此起兵').click()
  await btn(p, '取消').click()
  assert.equal(second.seed, JSON.parse(await raw('slz.local.2')).seed)
  await btn(p, '在此起兵').click()
  await btn(p, '确认替换').click()
  await p.locator('.board').waitFor()
  assert.equal(second.seed, JSON.parse(await raw('slz.local.2.backup')).seed)
  await exit()
  await p.evaluate(() => localStorage.setItem('slz.local.2', '{"invalid":true}'))
  await btn(p, '继续征战').click()
  await btn(p, '恢复备份').click()
  await btn(p, '确认替换').click()
  await p.locator('.board').waitFor()
  assert.equal(second.seed, JSON.parse(await raw('slz.local.2')).seed)
  const q = await p.context().newPage()
  await q.goto(service.url)
  await btn(q, '继续征战').click()
  await q.locator('.board').waitFor()
  await p.locator('.entrance').first().waitFor()
  await q.close()
  await p.setViewportSize({ width: 390, height: 844 })
  await archive()
  await btn(p, '卷三').click()
  await snap(p, '17-origins-phone')
  await p
    .locator('.archiveBody input[type=file]')
    .setInputFiles({ name: 'wrong.json', mimeType: 'application/json', buffer: Buffer.from('{"invalid":1}') })
  await p.locator('.archiveBody [role=alert]').waitFor()
  assert.equal(await raw('slz.local.3'), null)
  await p.locator('.archiveBody input[type=file]').setInputFiles({
    name: 'first.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(first)),
  })
  await p.locator('.board').waitFor()
  assert.equal(JSON.parse(await raw('slz.local.3')).seed, first.seed)
  await exit()
  await archive()
  await btn(p, '卷一').click()
  await btn(p, '进入此卷').click()
  assert.equal(await raw('slz.recent'), '1')
  assert.equal(JSON.parse(await raw('slz.local.2')).seed, second.seed)
  await p.close()
  console.log('三卷独立、选州起兵、覆盖确认、损坏恢复、跨窗口接管和手机导入通过')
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
  await btn(p, '路线').tap()
  await snap(p, w + '-preview')
  await p.locator('.drawer header button').tap()
  await close(p)
  for (const page of ['heroes', 'team', 'shop', 'guild', 'story', 'draw', 'more']) {
    await dock(p, page)
    await snap(p, w + '-' + page)
    if (page === 'story') {
      await shown(p, '.campaignDetail .gold').click()
      await shown(p, '.warScene').waitFor()
      await snap(p, w + '-battle')
      await btn(p, '跳过').click()
      await btn(p, '查看战绩').click()
      await snap(p, w + '-stats')
      await btn(p, '回战场').click()
      await finishOpening(p)
      await btn(p, '下一关').click()
    }
    if (page === 'draw') {
      await name(p, '招募十次').click()
      await allTen(p)
      await p.waitForTimeout(1100)
      await snap(p, w + '-ten')
    }
    await close(p)
  }
  await p.close()
  console.log(w + '×' + h + ' 离线包手机视口与触摸通过')
}
async function receipt() {
  const p = await open(1280, 768)
  await btn(p, '联机征战').click()
  await btn(p, '初次征战，注册账号').click()
  await p.locator('[autocomplete=username]').fill('飞鸿客')
  await p.locator('[type=password]').fill('local-qa-receipt')
  await btn(p, '注册并登录').click()
  await btn(p, '创建战局').click()
  await p.locator('.board').waitFor()
  let forwarded = true,
    actionCount = 0,
    requests = [],
    settled = []
  await p.route('**/api/act', async (route) => {
    const data = route.request().postDataJSON()
    if (data.action.type !== 'charge') return route.continue()
    requests.push(data)
    // Drop both replies after the commit, then drop both requests before the commit.
    if (forwarded) {
      const response = await route.fetch()
      assert.equal(response.status(), 200)
    }
    actionCount++
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{' })
  })
  await p.route('**/api/resolve', async (route) => {
    // The real poll timer keeps running during screenshots. Interrupt that
    // response too until the player actually presses the reconnect button.
    if (await p.evaluate(() => !!document.documentElement.dataset.interrupted)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{' })
    }
    const res = await route.fetch()
    settled.push(await res.json())
    await route.fulfill({ response: res })
  })
  await dock(p, 'shop')
  await name(p, '模拟充值').click()
  async function charge(interruptSync = true) {
    if (interruptSync)
      await p.evaluate(() => {
        document.documentElement.dataset.interrupted = '1'
      })
    await shown(p, '.storeItem .gold').click()
    await btn(p, '确认模拟').click()
    if (interruptSync) await btn(p, '重新同步').waitFor()
  }
  await charge()
  await snap(p, '1280-check-receipt')
  assert.equal(actionCount, 2)
  assert.equal(requests[0].nonce, requests[1].nonce)
  await btn(p, '重新同步').evaluate((el) =>
    el.addEventListener(
      'click',
      () => {
        delete document.documentElement.dataset.interrupted
      },
      { once: true, capture: true },
    ),
  )
  await btn(p, '重新同步').click()
  await btn(p, '重新同步').waitFor({ state: 'hidden' })
  const own = settled[0].world.players[settled[0].id]
  assert.equal(own.transactions.length, 1)
  assert.equal(own.stock.jade, 4040)
  assert.equal(requests[0].asId, settled[0].id)
  forwarded = false
  await charge()
  assert.equal(actionCount, 4)
  assert.equal(requests[2].nonce, requests[3].nonce)
  assert.notEqual(requests[0].nonce, requests[2].nonce)
  await p.reload()
  await btn(p, '联机征战').click()
  await shown(p, '.roomList button').click()
  await p.locator('.board').waitFor()
  await p.waitForFunction(() => !Object.keys(sessionStorage).some((k) => k.startsWith('slz.order.')))
  const result = settled.at(-1)
  assert.equal(result.reply.aborted, true)
  assert.equal(result.world.players[result.id].transactions.length, 1)
  assert.equal(result.world.players[result.id].stock.jade, 4040)
  // A third order succeeds without a click through ordinary polling.
  forwarded = true
  await dock(p, 'shop')
  await name(p, '模拟充值').click()
  await charge(false)
  await name(p, '账簿').click()
  await p.locator('.shopPage .plainList .jade').nth(1).waitFor()
  assert.equal(actionCount, 6)
  assert.equal(requests[4].nonce, requests[5].nonce)
  assert.equal(new Set(requests.map((r) => r.nonce)).size, 3)
  const recovered = settled.at(-1)
  assert.equal(recovered.world.players[recovered.id].transactions.length, 2)
  assert.equal(recovered.world.players[recovered.id].stock.jade, 4400)
  assert.equal(
    await p.evaluate(() => Object.keys(sessionStorage).some((k) => k.startsWith('slz.order.'))),
    false,
  )
  // A stale tab must never render the response for a different account.
  await p.route('**/api/poll', async (route) => {
    const r = await route.fetch()
    const body = await r.json()
    await route.fulfill({ json: { ...body, id: 'changed' } })
  })
  await shown(p, '.entrance').waitFor()
  await p.close()
  console.log('回执核对通过 · 手动与自动同步均只执行一次，送达前双中断在刷新后核销，身份发生变化退回标题')
}
async function pavilion() {
  const sign = async (p, n) => {
    await btn(p, '初次征战，注册账号').click()
    await p.locator('[autocomplete=username]').fill(n)
    await p.locator('[type=password]').fill('qa-local-' + n)
    await btn(p, '注册并登录').click()
    await btn(p, '创建战局').waitFor()
  }
  const a = await open(1440, 900)
  await btn(a, '联机征战').click()
  await sign(a, '丹阳侯')
  await btn(a, '好友约战').click()
  await a.getByPlaceholder('新战局名称').fill('清江会猎')
  await snap(a, '1440-fairChoose')
  await btn(a, '创建战局').click()
  const code = await shown(a, '.invitation b').innerText()
  assert.match(code, /^[A-F0-9]{8}$/)
  assert.ok(await btn(a, '鸣鼓开战').isDisabled())
  assert.equal(await a.locator('.board').count(), 0)
  await snap(a, '1440-await')
  const link = service.url + '/#join=' + code
  const b = await open(390, 844, link)
  await shown(b, '.inviteSeed').waitFor()
  await sign(b, '云梦客')
  assert.equal(await b.getByPlaceholder('八位邀请码').inputValue(), code)
  await btn(b, '加入战局').click()
  await a.locator('.musterPerson').nth(1).waitFor()
  await b.locator('.musterPerson').nth(1).waitFor()
  assert.ok(!b.url().includes('#join='))
  await btn(a, '我已就绪').click()
  await shown(b, '.musterPerson .ready').waitFor()
  await snap(b, '390-seat')
  await b.getByLabel('更换起兵地').selectOption({ index: 1 })
  await btn(b, '换地').click()
  await btn(b, '确认换地').click()
  await btn(a, '我已就绪').waitFor()
  assert.equal(await b.locator('.musterPerson .ready').count(), 0)
  await btn(a, '帐中议事').click()
  await a.getByLabel('帐中发言').fill('东渡江水，取道荆州。')
  await btn(a, '发送消息').click()
  await b.getByLabel('新消息').waitFor()
  await b.getByRole('button', { name: /帐中议事/ }).click()
  await name(b, '东渡江水，取道荆州。').waitFor()
  await b.getByLabel('帐中发言').fill('我军已至，听候军令。')
  await btn(b, '发送消息').click()
  await name(a, '我军已至，听候军令。').waitFor()
  await snap(b, '390-councilChat')
  await snap(a, '1440-councilChat')
  await btn(b, '返回标题').click()
  await btn(b, '联机征战').click()
  await shown(b, '.roomList button').click()
  await b.locator('.musterPerson').nth(1).waitFor()
  await shown(a, '.musterTabs button').click()
  const c = await open(820, 390, link)
  await sign(c, '北辰使者')
  await btn(c, '加入战局').click()
  await a.locator('.musterPerson').nth(2).waitFor()
  await snap(c, '820-seat')
  await btn(c, '九州起兵图').click()
  assert.equal(await c.locator('.seatModal .seatsGrid button').count(), 9)
  await shown(c, '.seatModal .seatsGrid button:enabled').click()
  await snap(c, '820-pickBase')
  await btn(c, '确认换地').click()
  await c.locator('.seatModal').waitFor({ state: 'detached' })
  await c.locator('.moveBase .btn:disabled').waitFor()
  await btn(c, '我已就绪').click()
  await shown(a, '.musterPerson .ready').waitFor()
  await btn(a, '请离北辰使者').click()
  await btn(a, '确认请离').click()
  await btn(c, '联机征战').waitFor()
  await name(c, '候场席位已释放，已返回标题').waitFor()
  await c.close()
  await a.locator('.musterPerson').nth(2).waitFor({ state: 'detached' })
  for (const [width, height] of [
    [320, 640],
    [768, 1024],
    [820, 390],
    [360, 710],
    [1440, 900],
  ]) {
    await a.setViewportSize({ width, height })
    await snap(a, width + '-pavilion')
    if (width === 320 || width === 768) {
      await btn(a, '九州起兵图').click()
      await snap(a, width + '-chooseSeat')
      await a.keyboard.press('Escape')
    }
  }
  await btn(b, '我已就绪').click()
  await btn(a, '我已就绪').click()
  await name(a, '诸军已齐，可以开战').waitFor()
  await snap(a, '1440-agreed')
  await snap(b, '390-agreed')
  await btn(a, '鸣鼓开战').click()
  await btn(a, '确认开战').click()
  await a.locator('.board').waitFor()
  await b.locator('.board').waitFor()
  await btn(a, '玉璧').click()
  await shown(a, '.fairShop').waitFor()
  assert.equal(await a.locator('.shopPage .storeGrid').count(), 0)
  await snap(a, '1440-fairShop')
  await btn(b, '玉璧').click()
  await shown(b, '.fairShop').waitFor()
  await snap(b, '390-fairShop')
  await btn(b, '查看画册').click()
  await shown(b, '.albumBody').waitFor()
  await btn(a, '挑战列传').click()
  await shown(a, '.campaignDetail').waitFor()
  await b.reload()
  await btn(b, '联机征战').click()
  await shown(b, '.roomList button').click()
  await b.locator('.board').waitFor()
  await b.locator('.playerBadge').click()
  await shown(b, '.accordSeal').waitFor()
  await a.close()
  await b.close()
  console.log(
    '好友约战通过 · 邀请链接、三账号同场、实时议事、换地、撤席与重进、六种窗口、共同开战与无充值商行',
  )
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
  await close(a)
  await btn(a, '天下地图').click()
  await btn(a, '帝都洛阳').click()
  await btn(a, '同盟集结').click()
  await a.getByLabel('集结时间').selectOption('15')
  await btn(a, '发布军令').click()
  await b.locator('.link').filter({ hasText: '集结' }).filter({ hasText: '洛阳' }).waitFor()
  await btn(b, '规划').click()
  await b.locator('.frontier').waitFor()
  await snap(b, '390-allied-route')
  for (const actor of [a, b]) {
    await close(actor)
    await dock(actor, 'more')
    await btn(actor, '江上会战').click()
  }
  await btn(a, '出战 · 1 军令').click()
  await b.locator('.riverRanking button').filter({ hasText: '红叶客' }).waitFor()
  await btn(b, '出战 · 1 军令').click()
  for (const actor of [a, b]) {
    await btn(actor, '跳过').click()
    await btn(actor, '回到会战').click()
    await actor.locator('.riverRanking button').nth(1).waitFor()
    assert.equal(await actor.locator('.riverGoal.reached').count(), 1)
  }
  await snap(a, '1280-cooperative-river')
  await b.locator('.riverRanking').scrollIntoViewIfNeeded()
  await snap(b, '390-cooperative-river')
  await a.close()
  await b.close()
  console.log(
    '联机双浏览器通过 · 分别注册、创建、分享口令、入局、聊天、同盟成员实时同步，约时集结与接令规划、两人会战实时榜单',
  )
}
try {
  service = await serverHarness()
  const cases = {
    solo: stockSite,
    setback,
    archives,
    grids,
    rivals,
    treasures,
    solar,
    counsel,
    army,
    frontier,
    forecasts,
    drafts,
    river,
    albums,
    diptych,
    drill,
    spar,
    command,
    combat,
    portrait: () => mobile(390, 844),
    landscape: () => mobile(820, 390),
    online,
    pavilion,
    receipt,
  }
  for (const c of process.argv.slice(2)) assert.ok(Object.hasOwn(cases, c), '未知浏览器测试 ' + c)
  for (const [name, run] of Object.entries(cases))
    if (process.argv.length <= 2 || process.argv.slice(2).includes(name)) await run()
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
