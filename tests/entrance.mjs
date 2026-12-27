import sharp from 'sharp'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { serverHarness } from './server-harness.mjs'
import { pools, heroes } from '../src/engine/roster.ts'
import { drawPreset } from './draw-helpers.mjs'
const out = resolve('.local/cinema')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
let service
const failures = []
const opts = process.argv.slice(2)
const run = (k) => !opts.length || opts.includes(k)
const btn = (p, name) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
async function open(width, height, mode = 'normal', web = false) {
  const p = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 900,
    isMobile: width < 900,
    reducedMotion: mode === 'calm' ? 'reduce' : 'no-preference',
    locale: 'zh-CN',
  })
  p.setDefaultTimeout(18000)
  p.on('pageerror', (e) => failures.push(e.toString()))
  p.on('console', (e) => {
    if (e.type() === 'error') failures.push(e.text().slice(-320))
  })
  if (mode === 'fallback')
    await p.addInitScript(() => {
      Object.defineProperty(window, 'WebGL2RenderingContext', { value: undefined })
    })
  if (!web) await p.context().setOffline(true)
  await p.goto(web ? service.url : pathToFileURL(resolve('dist/web/index.html')).href)
  await btn(p, '单人征战').click()
  await p.locator('.board').waitFor()
  await p.locator('.dockBtn.draw:visible').first().click()
  await p.locator('.drawBtns').waitFor()
  return p
}
const data = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('slz.local.1')).players.lord)
async function ready(p, id, mode = 'still') {
  const s = p.locator('.legendScene:visible')
  await s.waitFor()
  await s
    .locator('..')
    .locator('.legendScene[data-mode="' + mode + '"]')
    .waitFor()
  assert.equal(await s.getAttribute('data-actor'), String(id))
  assert.equal((await s.locator('h2').textContent()).trim(), heroes[id].name)
  assert.equal(await s.locator('.fiveSuns svg').count(), 5)
  assert.equal(await s.locator('.heroCard').count(), 0)
  assert.equal(await s.locator('.legendArtName').innerText(), heroes[id].skill)
  if (mode === 'still') {
    assert.equal(
      await s.locator('canvas').evaluate((c) => !!c.getContext('webgl2')?.getParameter(0x1f02)),
      true,
    )
  }
}
async function snap(p, name, delay = 300) {
  await p.waitForTimeout(delay)
  await p.screenshot({ path: resolve(out, name + '.jpg'), quality: 93 })
  const bad = await p.evaluate(() => {
    const box = (s) => s.getBoundingClientRect()
    const all = Array.from(
      document.querySelectorAll(
        '.legendBar button,.legendHands button,.legendCaption>*,.legendSource,.legendRaiment button,.legendShoot,.reveal button',
      ),
    ).filter((v) => v.getClientRects().length)
    const bad = all.filter((v) => {
      const b = box(v)
      return (
        (v.matches('.legendBar button') && v.scrollWidth > v.clientWidth + 2) ||
        b.x < -2 ||
        b.right > innerWidth + 2 ||
        b.y < -2 ||
        b.bottom > innerHeight + 2
      )
    })
    for (const b of all.filter((item) => item.matches('button'))) {
      const r = box(b)
      if (!b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) bad.push(b)
    }
    return bad.map((b) => b.outerHTML.slice(0, 105))
  })
  assert.deepEqual(bad, [], name + ' ' + bad.join(' '))
}
async function single() {
  const p = await open(1440, 900, 'normal', true)
  await drawPreset(p, [0], pools[2])
  await ready(p, 0)
  await snap(p, 'web-release')
  const first = await data(p)
  assert.equal(first.draws.length, 1)
  await btn(p, '近观').click()
  const x = await p.locator('.legendCanvas').boundingBox()
  await p.mouse.move(0.3 * x.width, x.height / 2)
  await p.mouse.down()
  await p.mouse.move(0.2 * x.width, x.height * 0.51, { steps: 6 })
  await p.mouse.up()
  await snap(p, 'web-orbit', 570)
  await btn(p, '隐藏界面').click()
  await snap(p, 'web-clean', 710)
  await btn(p, '显示界面').click()
  await btn(p, '重播').click()
  await p.locator('.legendScene[data-mode=enter]').waitFor()
  await btn(p, '跳过').click()
  await ready(p, 0)
  assert.deepEqual((await data(p)).draws, first.draws)
  await btn(p, '详情').click()
  await btn(p, '登场').click()
  await ready(p, 0)
  await btn(p, '下一位').click()
  await ready(p, 1)
  await snap(p, 'web-brother')
  await btn(p, '上一位').click()
  await ready(p, 0)
  await p.keyboard.press('Escape')
  await btn(p, '返回').click()
  await btn(p, '收下').click()
  await drawPreset(p, [0], pools[2])
  await ready(p, 0)
  const next = await data(p)
  assert.equal(next.draws.length, 2)
  assert.equal(next.roster[0].copies, first.roster[0].copies + 1)
  assert.equal(next.stock.badge, first.stock.badge + 3)
  assert.match(await p.locator('.legendGain').innerText(), /信物 \+1.*功勋 \+3/)
  await btn(p, '收下').click()
  await btn(p, '招募记录').click()
  await p.getByText('重温登场', { exact: true }).first().click()
  await ready(p, 0)
  await p.reload()
  await btn(p, '继续征战').click()
  assert.deepEqual((await data(p)).draws, next.draws)
  console.log('✓ 网页单抽、定格转身、近观、隐藏界面、重播、图鉴相邻人物、重复信物、记录和重载')
  await p.close()
}
async function batch() {
  const p = await open(390, 844)
  const sequence = [3, null, 2, 2, null, null, null, 6, null, null]
  await drawPreset(p, sequence, pools[2])
  await ready(p, 3)
  await p.evaluate(() => window.dispatchEvent(new Event('shanhe:sleep')))
  await p.waitForTimeout(2250)
  assert.equal(await p.locator('.legendScene').getAttribute('data-actor'), '3')
  await p.evaluate(() => window.dispatchEvent(new Event('shanhe:wake')))
  await snap(p, 'ten-phone', 410)
  await p.locator('.legendScene[data-actor="2"]').waitFor()
  await btn(p, '跳过此将').click()
  await ready(p, 2)
  assert.match(await p.locator('.legendGain').textContent(), /信物/)
  await btn(p, '全部跳过').click()
  await p.locator('.pullList .heroCard').nth(9).waitFor()
  await snap(p, 'ten-all')
  const start = await data(p)
  assert.equal(start.draws.length, 10)
  assert.deepEqual(
    start.draws
      .slice()
      .reverse()
      .map((r) => (heroes[r.id].rarity === 5 ? r.id : null)),
    sequence,
  )
  assert.equal(await p.locator('.pullList .grade5').count(), 4)
  await btn(p, '回看五星').click()
  await p.keyboard.press('Escape')
  await btn(p, '回看五星').click()
  await btn(p, '全部跳过').click()
  await btn(p, '收下').click()
  assert.deepEqual((await data(p)).draws, start.draws)
  await drawPreset(p, [null], pools[2])
  await p.locator('.reveal.single .grade3').waitFor()
  assert.equal(await p.locator('.legendScene').count(), 0)
  console.log(
    '✓ 断网十连中四个五星按顺序登场，自动下一位、跳过此将、跳过全部、返回键和回看无重复发奖，普通三星保留原显示',
  )
  await p.close()
}
async function phone() {
  const p = await open(390, 844)
  await drawPreset(p, [3], pools[2])
  await ready(p, 3)
  for (const [width, height] of [
    [390, 844],
    [820, 390],
    [600, 336],
    [568, 320],
    [480, 320],
    [320, 568],
    [360, 760],
    [768, 1024],
    [960, 720],
  ]) {
    await p.setViewportSize({ width, height })
    await snap(p, 'device-' + width, 410)
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await btn(p, '近观').click()
  await snap(p, 'mobile-close', 740)
  await p.close()
  console.log('✓ 断网独立文件、九种宽高、横竖切换与手机近观')
}
async function studio() {
  for (const web of [false, true]) {
    if (web) service ??= await serverHarness()
    const p = await open(web ? 1440 : 390, web ? 900 : 844, web ? 'normal' : 'calm', web)
    const view = p.locator('.photoStudio')
    const live = p.locator('.legendScene:visible')
    const shoot = async (name) => {
      const picked = p.waitForEvent('download', { timeout: 13000 })
      await btn(p, '保存留影').click()
      const download = await picked
      assert.match(download.suggestedFilename(), /^山河列阵_赵云_龙吟雪夜_\d+\.jpg$/)
      const file = resolve(out, name + '.jpg')
      await download.saveAs(file)
      const jpg = sharp(file)
      const { format, width, height } = await jpg.metadata()
      assert.equal(format, 'jpeg')
      assert.ok(width >= 640 && height >= 900)
      assert.ok((await jpg.stats()).entropy > 4.2)
      return [width, height]
    }
    const own = await data(p)
    await p.locator('.bannerHero:visible').filter({ hasText: '赵云' }).click()
    await btn(p, '衣装').click()
    await btn(p, '立体试穿').click()
    await ready(p, 0)
    await btn(p, '留影').click()
    await view.waitFor()
    await btn(p, '蓄势').click()
    await btn(p, '下一处景色').click()
    assert.equal(await live.getAttribute('data-ground'), 'lightcourt')
    await btn(p, '远近').click()
    await p.getByRole('slider', { name: '调节远近' }).fill('0.77')
    await btn(p, '高低').click()
    await p.getByRole('slider', { name: '调节高低' }).fill('0.08')
    await btn(p, '动作').click()
    await p.getByRole('slider', { name: '调节动作' }).fill('2.25')
    await p.waitForTimeout(410)
    await p.screenshot({ path: resolve(out, web ? 'studio-web.jpg' : 'studio-phone.jpg'), quality: 94 })
    const [w, h] = await shoot(web ? 'photo-web' : 'photo-file')
    assert.equal(w > h, web)
    await btn(p, '隐藏取景工具').click()
    await p.locator('.studioDesk').waitFor({ state: 'hidden' })
    await btn(p, '显示取景工具').click()
    await btn(p, '重置取景').click()
    assert.equal(await live.getAttribute('data-ground'), 'frostgate')
    await p.keyboard.press('ArrowRight')
    await btn(p, '交锋').click()
    await shoot(web ? 'photo-battle' : 'photo-portrait')
    if (web) {
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [480, 320],
        [568, 320],
        [685, 385],
        [820, 390],
        [768, 1024],
        [1440, 900],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(360)
        assert.deepEqual(
          await view.evaluate((root) =>
            Array.from(root.querySelectorAll('button,input,.studioHead,.studioDesk'))
              .filter((el) => {
                const b = el.getBoundingClientRect()
                return (
                  b.top < 0 ||
                  b.bottom > innerHeight + 1 ||
                  b.left < 0 ||
                  b.right > innerWidth + 1 ||
                  (el.tagName !== 'INPUT' && el.scrollWidth > el.clientWidth + 3)
                )
              })
              .map((el) => el.getAttribute('aria-label') || el.className),
          ),
          [],
          String(width),
        )
        await p.screenshot({ path: resolve(out, 'plate-' + width + '.jpg'), quality: 93 })
      }
    }
    await p.keyboard.press('Escape')
    await view.waitFor({ state: 'hidden' })
    await ready(p, 0)
    assert.deepEqual((await data(p)).roster, own.roster)
    await btn(p, '下一位').click()
    await ready(p, 1)
    await p.close()
  }
  console.log('✓ 立体留影 · 网页及本地文件、调节镜头、选动作与底景、回退、八种窗口和四张 JPEG 实际解码')
}
async function texture() {
  service ??= await serverHarness()
  const p = await open(1140, 730, 'normal', true)
  let requested = 0
  await p.route('**/faces/visage-d.js', async (r) => {
    requested++
    if (requested === 1)
      await r.fulfill({ status: 200, contentType: 'application/javascript', body: '/* interrupted */' })
    else await r.continue()
  })
  const stage = p.locator('.legendScene')
  await drawPreset(p, [6], pools[2])
  await ready(p, 6)
  assert.equal(await stage.getAttribute('data-visage'), '0')
  await btn(p, '收下').click()
  for (const id of [6, 4]) {
    await drawPreset(p, [id], pools[2])
    await ready(p, id)
    assert.equal(await stage.getAttribute('data-visage'), String(id === 6 ? 14 : 12))
    await btn(p, '收下').click()
  }
  assert.equal((await data(p)).draws.length, 3)
  assert.equal(requested, 2)
  assert.equal(await p.locator('script[src*="/faces/"]').count(), 0)
  await p.close()
  console.log('✓ 人物面貌 · 纹理损坏仍可招募、下次恢复、同组缓存、独立身份索引')
}
async function fitting() {
  const p = await open(1440, 900)
  const close = () => p.keyboard.press('Escape')
  const actor = p.locator('.legendScene:visible')
  const rack = () => p.locator('.legendRaiment button:visible').click()
  const set = async (style, title, id = 0) => {
    await rack()
    await btn(p, '试穿' + title).click()
    await ready(p, id)
    assert.equal(await actor.getAttribute('data-outfit'), style)
    assert.equal(await actor.locator('.legendRaiment button').innerText(), title)
  }
  const before = await data(p)
  await p.locator('.bannerHero:visible').filter({ hasText: '赵云' }).click()
  await btn(p, '衣装').click()
  await btn(p, '立体试穿').click()
  await ready(p, 0)
  assert.equal(await actor.getAttribute('data-ground'), 'frostgate')
  await snap(p, 'attire-web', 810)
  await btn(p, '近观').click()
  await set('solar', '青雷破晓')
  await btn(p, '全身').waitFor()
  await snap(p, 'attire-near', 770)
  await btn(p, '全身').click()
  await set('ink', '水墨丹心')
  await snap(p, 'attire-ink', 690)
  await set('foil', '金箔流光')
  await snap(p, 'attire-foil', 660)
  await set('base', '本相')
  await set('paint', '龙吟雪夜')
  await btn(p, '重播').click()
  await p.locator('.legendScene[data-mode=enter]').waitFor()
  await btn(p, '跳过').click()
  await ready(p, 0)
  assert.equal(await actor.getAttribute('data-outfit'), 'paint')
  await btn(p, '下一位').click()
  await ready(p, 1)
  assert.equal(await actor.getAttribute('data-outfit'), 'base')
  await set('paint', '金阙擎苍', 1)
  assert.equal(await actor.getAttribute('data-ground'), 'tiderise')
  await snap(p, 'attire-guan', 680)
  await btn(p, '上一位').click()
  await ready(p, 0)
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [480, 320],
    [820, 390],
    [320, 568],
    [768, 1024],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    await snap(p, 'ward-' + width, 520)
    await rack()
    await p.locator('.legendRack button').last().waitFor()
    await p.waitForTimeout(360)
    const bounds = await p.locator('.legendRack').evaluate((node) => {
      const box = node.getBoundingClientRect()
      const drawer = node.closest('.drawer')
      const rack = node.closest('.legendPick')
      return [
        box.left >= -1,
        box.right <= innerWidth + 1,
        drawer.getBoundingClientRect().bottom <= innerHeight + 1,
        rack.scrollWidth <= rack.clientWidth + 2,
        node.childElementCount,
      ]
    })
    assert.deepEqual(bounds, [true, true, true, true, 5], String(width))
    await p.screenshot({ path: resolve(out, 'rack-' + width + '.jpg'), quality: 94 })
    await close()
    await p.locator('.legendRack').waitFor({ state: 'hidden' })
    await ready(p, 0)
  }
  await close()
  await btn(p, '立体试穿').waitFor()
  const after = await data(p)
  assert.deepEqual(after.roster, before.roster)
  for (const item of ['badge', 'jade', 'seal']) assert.equal(after.stock[item], before.stock[item])
  await p.locator('.lookPane .gold:visible').first().click()
  await p.locator('.askBox .gold:visible').click()
  await btn(p, '正在穿戴').waitFor()
  const worn = await data(p)
  assert.equal(worn.roster[0].dress, 'paint')
  await close()
  await close()
  await drawPreset(p, [0], pools[2])
  await ready(p, 0)
  assert.equal(await actor.getAttribute('data-outfit'), 'paint')
  assert.match(await actor.locator('.legendRaiment').innerText(), /龙吟雪夜/)
  await snap(p, 'attire-draw', 640)
  await btn(p, '收下').click()
  await drawPreset(p, [0, null, null, null, null, null, null, null, null, null], pools[2])
  await ready(p, 0)
  assert.equal(await actor.getAttribute('data-outfit'), 'paint')
  await p.locator('.legendSkipAll').click()
  await btn(p, '收下').click()
  assert.equal((await data(p)).draws.length, 11)
  await p.reload()
  await btn(p, '继续征战').click()
  await p.locator('.board').waitFor()
  assert.equal((await data(p)).roster[0].dress, 'paint')
  await p.close()
  console.log('✓ 五种立体外观、保留近观、七种窗口、相邻武将、试穿不扣费、实装后单抽与十连、存档保持')
}
async function stillArt() {
  const p = await open(390, 844, 'fallback')
  await p.locator('.bannerHero').filter({ hasText: '赵云' }).click()
  await btn(p, '登场').click()
  await ready(p, 0, 'art')
  await p.locator('.legendRaiment button').click()
  await btn(p, '试穿青雷破晓').click()
  await ready(p, 0, 'art')
  assert.match(await p.locator('.legendArt i').getAttribute('style'), /solar0.webp/)
  await snap(p, 'attire-fallback')
  await p.close()
  console.log('✓ 无WebGL也能在图鉴中试穿并查看对应的全屏原画')
}
async function alternative() {
  for (const mode of ['calm', 'fallback', 'loss']) {
    const p = await open(390, 844, mode)
    await drawPreset(p, [599], pools[2])
    if (mode === 'loss') {
      await ready(p, 599)
      await p
        .locator('.legendCanvas')
        .evaluate((e) => e.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
    }
    await ready(p, 599, mode === 'calm' ? 'still' : 'art')
    await snap(p, 'mode-' + mode, 1100)
    await btn(p, '收下').click()
    assert.equal((await data(p)).draws.length, 1)
    await p.close()
  }
  console.log('✓ 减少动态效果、无 WebGL、上下文丢失都保留单抽结果和操作')
}
try {
  if (run('single')) {
    service = await serverHarness()
    await single()
  }
  if (run('batch')) await batch()
  if (run('phone')) await phone()
  if (run('other')) await alternative()
  if (run('fitting')) await fitting()
  if (run('studio')) await studio()
  if (run('texture')) await texture()
  if (run('art')) await stillArt()
  assert.deepEqual(failures, [])
} catch (e) {
  for (const c of browser.contexts())
    for (const p of c.pages()) await p.screenshot({ path: resolve(out, 'failure.jpg') }).catch(() => {})
  console.error(failures)
  throw e
} finally {
  await browser.close()
  await service?.close()
}
