import assert from 'node:assert/strict'
// Use only in isolated single-player test pages. No test hook is compiled into the game.
export async function drawPreset(p, ids, pool) {
  assert.ok(ids.length === 1 || ids.length === 10)
  const draws = ids.flatMap((id) => {
    if (id == null) return [0.56, 0.374]
    assert.ok(pool.includes(id))
    return [0.012, 0.73, (pool.indexOf(id) + 0.37) / pool.length]
  })
  await p.evaluate((samples) => {
    const original = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1 && samples.length) {
        array[0] = Math.floor(samples.shift() * 4294967296)
        if (!samples.length) delete crypto.getRandomValues
        return array
      }
      return original(array)
    }
  }, draws)
  await p
    .getByText(ids.length === 1 ? '招募一次' : '招募十次', { exact: true })
    .filter({ visible: true })
    .first()
    .click()
}
export async function allTen(p) {
  const skip = p.locator('.legendSkipAll:visible')
  const cards = p.locator('.reveal:not(.single) .heroCard').nth(9)
  await skip.or(cards).first().waitFor()
  if (await skip.isVisible()) await skip.click()
  await cards.waitFor()
}
