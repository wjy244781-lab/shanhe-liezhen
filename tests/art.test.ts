import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { couture } from '../src/engine/wardrobe'
import { heroes, backs, panelColumns, costumeNames, costumeSeries, byName } from '../src/engine/roster'
import { calendar } from '../src/engine/solar'
import { roster } from '../scripts/roster'

test('图鉴与游戏同源，全部普通及典藏画像可解码且无空白或整块重复', async (t) => {
  assert.ok(roster === (await readFile('docs/ROSTER.md', 'utf8')), '请用 npm run roster 刷新武将手册')
  const seen = new Set<string>()
  const art = await readFile('docs/ART.md', 'utf8')
  for (const [id, key] of backs.entries()) {
    const cols = panelColumns(key),
      rows = cols - 1
    const list = heroes.filter((h) => h.panel === key)
    assert.equal(list.length, cols * rows)
    assert.deepEqual(
      list.map((h) => h.cell),
      Array.from({ length: cols * rows }, (_, j) => j),
    )
    for (const name of [key, 'skin' + id]) {
      assert.ok(art.includes('## ' + name + '.webp'), name)
      const atlas = sharp('public/art/' + name + '.webp')
      const { width, height } = await atlas.metadata()
      assert.ok(width >= 1000 && height >= 1000 && width === height, name)
      const size = 16,
        stride = cols * size
      const pixels = await atlas
        .resize(stride, rows * size, { fit: 'fill' })
        .greyscale()
        .raw()
        .toBuffer()
      for (const h of list) {
        const l = (h.cell % cols) * size,
          top = Math.floor(h.cell / cols) * size
        const focal = []
        for (let y = 2; y < size - 2; y++)
          for (let x = 2; x < size - 2; x++) focal.push(pixels[(top + y) * stride + l + x])
        const sig = Buffer.from(focal).toString('base64')
        assert.ok(Math.max(...focal) - Math.min(...focal) > 18, h.name + ' 空白图')
        assert.ok(!seen.has(sig), h.name + ' 重复图 ' + name)
        seen.add(sig)
      }
    }
  }
  assert.equal(seen.size, 2 * heroes.length)
  t.diagnostic(backs.length * 2 + ' 张图集，' + seen.size + ' 个不同画像区域')
})

test('每卷衣装名与图集一一对应，旧系列可检索，沿用档案编号', () => {
  assert.equal(couture.length, backs.length)
  assert.equal(new Set(costumeNames).size, 600)
  assert.equal(byName.张皇后, 75)
  assert.equal(byName.吕氏, 133)
  assert.equal(costumeNames[0], '龙吟雪夜')
  assert.equal(costumeNames[599], '银戟冲霄')
  assert.equal(costumeSeries[byName.司马徽], '兰亭墨雨')
  for (const [k, panel] of backs.entries()) {
    const group = heroes.filter((h) => h.panel === panel)
    assert.equal(couture[k].length, group.length)
    assert.equal(new Set(group.map((h) => costumeSeries[h.id])).size, 1)
    for (const h of group) {
      assert.match(costumeNames[h.id], /^\p{Script=Han}{4}$/u)
      assert.equal(costumeNames[h.id], couture[k][h.cell])
      assert.ok(costumeSeries[h.id])
      assert.ok(!costumeSeries.includes(costumeNames[h.id]))
    }
  }
})

test('四卷本相与典藏单幅立绘共 48 张，与节气绘卷各自独立', async (t) => {
  const art = await readFile('docs/ART.md', 'utf8')
  const seen = new Set<string>()
  for (const h of heroes.slice(0, 24)) {
    for (const key of ['hero', 'finery', 'solar']) {
      const name = key + h.id + '.webp'
      assert.ok(art.includes('## ' + name), name)
      const image = sharp('public/art/' + name)
      const { width, height } = await image.metadata()
      assert.deepEqual([width, height], [1024, 1536], name)
      const crop = await image.resize(36, 54).greyscale().raw().toBuffer()
      assert.ok(Math.max(...crop) - Math.min(...crop) > 64, name)
      const signature = crop.toString('base64')
      assert.ok(!seen.has(signature), name)
      seen.add(signature)
    }
  }
  assert.equal(seen.size, 72)
  t.diagnostic('24 位武将，每人三张独立全幅画像')
})

test('二十四张节气全幅立绘原尺寸可解码、非空且各不相同', async (t) => {
  const art = await readFile('docs/ART.md', 'utf8')
  const unique = new Set<string>()
  for (const look of calendar) {
    const name = 'solar' + look.id + '.webp'
    assert.ok(art.includes('## ' + name), name)
    const image = sharp('public/art/' + name)
    const { width, height } = await image.metadata()
    assert.equal(width, 1024, name)
    assert.equal(height, 1536, name)
    const crop = await image.resize(36, 54).greyscale().raw().toBuffer()
    assert.ok(Math.max(...crop) - Math.min(...crop) > 64, name)
    unique.add(crop.toString('base64'))
  }
  assert.equal(unique.size, 24)
  t.diagnostic('24 张 1024 × 1536 的独立节气画像')
})

test('六道手令的图标与战斗指挥台一一对应，图像各自独立', async () => {
  const sig = new Set<string>()
  const image = sharp('public/art/drums.webp')
  const { width, height } = await image.metadata()
  assert.deepEqual([width, height], [1536, 1024])
  assert.ok((await readFile('docs/ART.md', 'utf8')).includes('## drums.webp'))
  for (let i = 0; i < 6; i++) {
    const pixels = await image
      .clone()
      .extract({ left: (i % 3) * 512, top: Math.floor(i / 3) * 512, width: 512, height: 512 })
      .resize(24, 24)
      .greyscale()
      .raw()
      .toBuffer()
    assert.ok(Math.max(...pixels) - Math.min(...pixels) > 48)
    sig.add(pixels.toString('base64'))
  }
  assert.equal(sig.size, 6)
})

test('二十四关场景和宝物图集逐格校验，画面独立且没有空白条目', async (t) => {
  const signatures = new Set<string>()
  const sheets = [...Array.from({ length: 8 }, (_, i) => 'epic' + (i + 1)), 'treasureA', 'treasureB']
  for (const sheet of sheets) {
    const atlas = sharp('public/art/' + sheet + '.webp'),
      { width, height } = await atlas.metadata()
    const cols = sheet.startsWith('epic') ? 1 : 4
    assert.equal(width / height, cols === 1 ? 1 : 4 / 3)
    assert.ok(height >= 1000)
    const w = width / cols,
      h = height / 3
    for (let i = 0; i < 3 * cols; i++) {
      const crop = await atlas
        .clone()
        .extract({ left: (i % cols) * w, top: Math.floor(i / cols) * h, width: w, height: h })
        .resize(24, 12, { fit: 'fill' })
        .greyscale()
        .raw()
        .toBuffer()
      const sig = crop.toString('base64')
      assert.ok(Math.max(...crop) - Math.min(...crop) > 32, sheet + ' 格 ' + i)
      assert.ok(!signatures.has(sig))
      signatures.add(sig)
    }
  }
  assert.equal(signatures.size, 48)
  t.diagnostic('10 张图集，48 个不同的战役场景和宝物')
})
