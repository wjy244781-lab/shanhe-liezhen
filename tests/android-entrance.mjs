// Only the isolated emulator package enables WebView inspection.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { drawPreset } from './draw-helpers.mjs'
import { pools } from '../src/engine/roster.ts'

const endpoint = 'http://127.0.0.1:19431'
const target = await (await fetch(endpoint + '/json/version')).json()
assert.equal(target['Android-Package'], 'com.shanhe.liezhen.qa')
const browser = await chromium.connectOverCDP(endpoint, { noDefaults: true, timeout: 9000 })
const page = browser.contexts()[0].pages()[0]
const errors = []
const saves = '.local/android/screens'
const btn = (name) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
const shot = async (name) => {
  await mkdir(saves, { recursive: true })
  if (/^emulator-\d+$/.test(process.env.ANDROID_SERIAL || '')) {
    const data = execFileSync('adb', ['-s', process.env.ANDROID_SERIAL, 'exec-out', 'screencap', '-p'], {
      maxBuffer: 16 * 1024 * 1024,
    })
    await writeFile(saves + '/' + name + '.png', data)
  }
}
const wait = async (mode) =>
  page.locator('.legendScene[data-mode="' + mode + '"]').waitFor({ timeout: 28000 })
try {
  assert.equal(page.url(), 'https://10.0.2.2:19277/')
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(-270))
  })
  page.setDefaultTimeout(25000)
  await page.reload({ waitUntil: 'domcontentloaded' })
  // Reset only the private test package's disposable single-player run.
  await page.evaluate(() => {
    localStorage.removeItem('slz.local.1')
    localStorage.removeItem('slz.local.2')
    localStorage.removeItem('slz.local.3')
    localStorage.removeItem('slz.prefs.1')
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await btn('单人征战').click()
  await page.locator('.board').waitFor()
  await page.locator('.enterMap').waitFor({ state: 'hidden' })
  await page.locator('.dockBtn.draw:visible').first().click()
  await page.locator('.drawBtns').waitFor()
  await page.evaluate(() => {
    const draw = WebGL2RenderingContext.prototype.drawElements
    const frames = []
    window.checkFrames = frames
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      if (this.canvas.classList?.contains('legendCanvas') && args[1] > 48000) {
        const now = Math.round(performance.now())
        if (!frames.length || now - frames.at(-1)[0] > 10)
          frames.push([now, this.drawingBufferWidth, this.drawingBufferHeight])
      }
      return draw.apply(this, args)
    }
  })
  await drawPreset(page, [3], pools[2])
  await wait('enter')
  await wait('still')
  await page.waitForTimeout(1100)
  await shot('androidFive28')
  const result = await page.evaluate(() => {
    const c = document.querySelector('.legendCanvas'),
      gl = c.getContext('webgl2')
    const t = window.checkFrames
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      driver: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'n/a',
      size: [c.width, c.height],
      frames: t.length,
      from: t.at(0),
      to: t.at(-1),
      actual: document.querySelector('.legendCaption h2').textContent,
      cards: document.querySelectorAll('.legendScene .heroCard').length,
      rewards: JSON.parse(localStorage.getItem('slz.local.1')).players.lord.draws.length,
    }
  })
  console.log(result)
  assert.equal(result.actual, '孙尚香')
  assert.equal(result.rewards, 1)
  assert.equal(result.cards, 0)
  assert.ok(result.frames > 2)
  await btn('近观').click()
  await page.waitForTimeout(960)
  await shot('androidOrbit28')
  await btn('重播').click()
  await wait('enter')
  await btn('跳过').click()
  await wait('still')
  await btn('收下').click()
  await drawPreset(page, [6, null, null, null, 0, null, 0, null, null, null], pools[2])
  await page.locator('.legendScene[data-actor="6"]').waitFor()
  await btn('跳过此将').click()
  await page.locator('.legendScene[data-actor="0"]').waitFor()
  await wait('still')
  await shot('androidBatch28')
  // An ADB screenshot can span the transition to the last actor. The two
  // consecutive five-star officers have the same ID, so check the counter.
  await btn('查看结果').click()
  await page.locator('.pullList .heroCard').nth(9).waitFor()
  assert.equal(await page.locator('.pullList .grade5').count(), 3)
  await btn('回看五星').click()
  await btn('全部跳过').click()
  await btn('收下').click()
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem('slz.local.1')).players.lord.draws.length),
    11,
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await btn('继续征战').click()
  await page.locator('.board').waitFor()
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem('slz.local.1')).players.lord.draws.length),
    11,
  )
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('slz.local.1')).players.lord)
  const back = async () => {
    assert.equal(
      await page.evaluate(() => window.dispatchEvent(new Event('shanhe:back', { cancelable: true }))),
      false,
    )
    await page.waitForTimeout(240)
  }
  const before = await read()
  const model = page.locator('.legendScene[data-actor="0"]')
  await page.locator('.dockBtn.draw:visible').first().click()
  await page.locator('.bannerHero:visible').filter({ hasText: '赵云' }).click()
  await btn('衣装').click()
  await btn('立体试穿').click()
  await wait('still')
  assert.equal(await model.getAttribute('data-outfit'), 'paint')
  await page.waitForTimeout(720)
  await shot('androidApparel29')
  const rack = () => page.locator('.legendRaiment button:visible').click()
  await rack()
  await btn('试穿青雷破晓').waitFor()
  await page.waitForTimeout(350)
  await shot('androidWardrobe29')
  await back()
  await page.locator('.legendRack').waitFor({ state: 'hidden' })
  await wait('still')
  await rack()
  await btn('试穿青雷破晓').click()
  await wait('still')
  assert.equal(await model.getAttribute('data-outfit'), 'solar')
  await page.waitForTimeout(620)
  await shot('androidSeason29')
  await back()
  await btn('立体试穿').waitFor()
  const after = await read()
  assert.deepEqual(after.roster, before.roster)
  for (const item of ['badge', 'jade', 'seal']) assert.equal(after.stock[item], before.stock[item])
  await page.locator('.lookPane .gold:visible').first().click()
  await page.locator('.askBox .gold:visible').click()
  await btn('正在穿戴').waitFor()
  assert.equal((await read()).roster[0].dress, 'paint')
  await back()
  await btn('衣装').waitFor()
  await back()
  await drawPreset(page, [0], pools[2])
  await wait('still')
  assert.equal(await model.getAttribute('data-outfit'), 'paint')
  assert.match(await model.locator('.legendRaiment').innerText(), /龙吟雪夜/)
  await page.waitForTimeout(740)
  await shot('androidWorn29')
  await btn('收下').click()
  assert.equal((await read()).draws.length, 12)
  console.log('✓ 安卓立体试穿、切换节气、逐层返回、试穿免费、穿戴后招募同步')
  assert.deepEqual(errors, [])
  console.log('✓ Android WebView 单抽五星、近观、重播、十连多五星、跳过与保留记录')
} catch (error) {
  await shot('androidError28').catch(() => {})
  console.error(
    errors,
    (
      await page
        .locator('body')
        .innerText()
        .catch(() => '')
    ).slice(-250),
  )
  throw error
} finally {
  await browser.close()
}
