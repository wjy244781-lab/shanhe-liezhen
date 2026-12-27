// Run only against our QA package and the loopback test server, never the
// public game. The QA variant uses a different application ID and signing key.
import { chromium } from 'playwright-core'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
import { Player } from './api-client.mjs'
const device = 'http://127.0.0.1:19431'
const endpoint = await (await fetch(device + '/json/version')).json()
assert.equal(endpoint['Android-Package'], 'com.shanhe.liezhen.qa')
const browser = await chromium.connectOverCDP(device, { noDefaults: true, timeout: 8000 })
const page = browser.contexts()[0].pages()[0]
const errors = []
const names = randomBytes(4).toString('hex')
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const show = (selector) => page.locator(selector).filter({ visible: true }).first()
async function auth(name) {
  await button('初次征战，注册账号').click()
  await page.locator('[autocomplete=username]').fill(name)
  await page.locator('[type=password]').fill('test-only-' + names)
  await button('注册并登录').click()
  await button('创建战局').waitFor()
}
try {
  assert.equal(page.url(), 'https://10.0.2.2:19277/')
  page.setDefaultTimeout(25000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  const info = await page.evaluate(async () => ({
    engine: document.createElement('canvas').getContext('webgl2')?.getParameter(0x1f02),
    health: await (await fetch('/api/health')).json(),
    secure: window.isSecureContext,
    apk: !!document.querySelector('meta[name="shanhe-apk"]'),
    signedIn: !!(await (await fetch('/api/session')).json()).id,
  }))
  console.log(info)
  assert.ok(info.secure && info.apk && info.health.ok)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await button('联机征战').click()
  if (info.signedIn) await button('退出账号').click()
  await auth('朝露' + names)
  await button('好友约战').click()
  await button('创建战局').click()
  const code = await show('.invitation b').innerText()
  assert.match(code, /^[A-F0-9]{8}$/)
  const desktop = new Player({ url: 'http://127.0.0.1:19277' })
  desktop.id = (await desktop.api('register', { name: '烟舟' + names, password: 'offline-qa-' + names })).id
  const w = await desktop.enter(code, '赤壁客')
  await page.locator('.musterPerson').nth(1).waitFor()
  await desktop.act({ type: 'ready', value: true, revision: w.accord.revision })
  await show('.musterPerson .ready').waitFor()
  await button('我已就绪').click()
  await button('鸣鼓开战').click()
  await button('确认开战').click()
  await page.locator('.board').waitFor()
  await page.locator('.enterMap').waitFor({ state: 'hidden' })
  assert.ok((await desktop.poll()).accord.launched)
  await show('.dockBtn.draw').click()
  const drawResult = page.waitForResponse(
    (r) => r.url().endsWith('/api/act') && r.request().postDataJSON()?.action?.type === 'draw',
  )
  await page.getByText('招募十次', { exact: true }).filter({ visible: true }).first().click()
  assert.equal((await drawResult).status(), 200)
  const count = await page.evaluate(
    async (code) =>
      await (
        await fetch('/api/poll', {
          method: 'POST',
          headers: { 'X-Shanhe': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        })
      ).json(),
    code,
  )
  assert.equal(count.world.players[count.id].draws.length, 10)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await button('联机征战').click()
  await show('.roomList button').click()
  await page.locator('.board').waitFor()
  assert.deepEqual(errors, [])
  console.log('安卓 HTTPS 联机通过 · 注册、手机开局、桌面入席、相互就绪、开战、十连和重进')
} catch (e) {
  console.error(
    (
      await page
        .locator('body')
        .innerText()
        .catch(() => '')
    ).slice(0, 350),
    errors,
  )
  throw e
} finally {
  await browser.close()
}
