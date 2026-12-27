// Runs after test:android:entrance, only in the project-owned emulator with a
// disposable offline game. The production build never exposes a DevTools port.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { writeFile, mkdir } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import sharp from 'sharp'
const serial = process.env.ANDROID_SERIAL
assert.match(serial || '', /^emulator-\d+$/)
const adb = (...cmd) =>
  execFileSync('adb', ['-s', serial, ...cmd], { timeout: 18000, maxBuffer: 16 * 1024 * 1024 })
const root = '.local/android/screens/'
const screen = async (key) => writeFile(root + key + '.png', adb('exec-out', 'screencap', '-p'))
const endpoint = 'http://127.0.0.1:19431'
assert.equal(
  (await (await fetch(endpoint + '/json/version')).json())['Android-Package'],
  'com.shanhe.liezhen.qa',
)
const browser = await chromium.connectOverCDP(endpoint, { noDefaults: true, timeout: 9000 })
const page = browser.contexts()[0].pages()[0]
const btn = (name) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
const base = () => page.evaluate(() => JSON.parse(localStorage.getItem('slz.local.1')).players.lord)
const error = []
try {
  assert.equal(page.url(), 'https://10.0.2.2:19277/')
  page.on('pageerror', (e) => error.push(e.message))
  page.setDefaultTimeout(30000)
  await mkdir(root, { recursive: true })
  if (!(await page.locator('.bannerHero:visible').count())) {
    await page.reload({ waitUntil: 'domcontentloaded' })
    await btn('继续征战').click()
    await page.locator('.dockBtn.draw:visible').first().click()
  }
  const initial = await base()
  assert.equal(initial.roster[0].dress, 'paint')
  await page.locator('.bannerHero:visible').filter({ hasText: '赵云' }).click()
  await btn('衣装').click()
  await btn('立体试穿').click()
  await btn('留影').click()
  await btn('交锋').click()
  await btn('下一处景色').click()
  await btn('远近').click()
  await page.getByRole('slider', { name: '调节远近' }).fill('0.86')
  await delay(1100)
  await screen('androidStudio30')
  await btn('保存留影').click()
  await delay(2500)
  await screen('androidPicker30')
  const inspect = () => {
    const xml = '/sdcard/slz-studio-layout.xml'
    adb('shell', 'uiautomator', 'dump', xml)
    return adb('exec-out', 'cat', xml).toString()
  }
  let xml = inspect()
  if (!/com\.android\.documentsui/.test(xml)) {
    await delay(1800)
    xml = inspect()
  }
  assert.match(xml.slice(0, 1000), /com\.android\.documentsui/)
  const leaf = xml.match(/山河列阵_赵云_龙吟雪夜_\d{12,15}(?:\.jpg)?/)?.[0]
  assert.ok(leaf, '保存对话框需要一个新建图片的名称')
  const file = leaf.replace(/\.jpg$/, '') + '.jpg'
  const button = xml.match(
    /<node [^>]*resource-id="android:id\/button1"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/,
  )
  assert.ok(button, '系统文档选择器的保存按钮')
  const [a, b, x, y] = button.slice(1).map(Number)
  assert.ok(x > a && y > b)
  const tap = (x, y) => adb('shell', 'input', 'tap', String(Math.round(x)), String(Math.round(y)))
  tap((x + a) / 2, (b + y) / 2)
  await delay(2400)
  const data = adb('exec-out', 'cat', '/sdcard/Download/' + file)
  const jpg = sharp(data)
  const { width, height, format } = await jpg.metadata()
  assert.equal(format, 'jpeg')
  assert.ok(height > width && height >= 1200 && width >= 600)
  assert.ok((await jpg.stats()).entropy > 4.2)
  await writeFile(root + 'androidPortrait30.jpg', data)
  adb('shell', 'input', 'keyevent', 'BACK')
  await btn('留影').waitFor()
  await page.locator('.legendScene[data-mode=still][data-outfit=paint]').waitFor()
  const final = await base()
  assert.deepEqual(final.roster, initial.roster)
  assert.deepEqual(final.draws, initial.draws)
  assert.deepEqual(error, [])
  console.log(
    '✓ Android 系统文件选择器导出武将留影、读回并解码 JPEG、原生返回、存档与招募记录无变化',
    width,
    height,
    data.length,
  )
} catch (e) {
  await screen('androidError30').catch(() => {})
  throw e
} finally {
  await browser.close()
}
