// Package the source sprite atlases. The compiled textures in public/ are ready to use;
// original production PNGs stay outside the distribution.
import sharp from 'sharp'
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
const src = process.env.ART_SOURCE || '.local/masters'
const out = 'public/art'
await mkdir(out, { recursive: true })
const all = (await readdir(src))
  .filter((n) => n.endsWith('.png'))
  .map((n) => n.slice(0, -4))
  .sort()
const portrait = /^(leads|crowns|blades|orchid|skin\d+|star\d+|moon\d+|river\d+)$/
const meta = []
for (const name of all) {
  const file = path.join(src, name + '.png')
  const img = sharp(file)
  const { width, height, hasAlpha } = await img.metadata()
  if (name === 'crest-mask' || name === 'crest-warrior') {
    await mkdir('public/icons', { recursive: true })
    const masked = name === 'crest-mask'
    for (const size of masked ? [512] : [192, 512]) {
      const filename = 'tiger-' + (masked ? 'mask-' : '') + size + '.png'
      await img
        .clone()
        .resize(size, size)
        .removeAlpha()
        .png({ palette: true, quality: 98, effort: 8 })
        .toFile('public/icons/' + filename)
    }
    const prompt = await readFile(path.join(src, name + '.txt'), 'utf8')
    meta.push('## ' + name + ' · ' + (masked ? '圆形裁切图标' : '虎符图标') + '\n\n' + prompt.trim() + '\n')
    continue
  }
  const dest = out + '/' + name + '.webp'
  const prev = await stat(dest).catch(() => null)
  if (!prev || prev.mtimeMs < (await stat(file)).mtimeMs) {
    await img
      .webp({
        quality: /^visage-[d-y]$/.test(name)
          ? 87
          : /^(hero|finery)\d+$/.test(name)
            ? 89
            : portrait.test(name)
              ? 91
              : 94,
        alphaQuality: 100,
        effort: 5,
        smartSubsample: true,
      })
      .toFile(dest)
  }
  const prompt = await readFile(path.join(src, name + '.txt'), 'utf8').catch(() => null)
  if (prompt) meta.push('## ' + name + '.webp\n\n' + prompt.trim().replace(/[ \t]+$/gm, '') + '\n')
  console.log(
    name,
    width,
    height,
    hasAlpha ? 'RGBA' : 'RGB',
    Math.round((await stat(dest)).size / 1024) + 'KiB',
  )
}
await writeFile(
  'docs/ART.md',
  '# 《山河列阵》原画档案\n\n以下是内置 imagegen 生成的游戏原画与图集所用提示词。原画位于 public/art，已转为 WebP。启动图标位于 public/icons，按设备尺寸编成 PNG。skin0 至 skin45 分别参考 leads、crowns、blades、orchid、star1 至 star3、moon1 至 moon10、river1 至 river9、moon11 至 moon30 中对应位置的原创立绘。solar0 至 solar23 是武将编号 0 至 23 的二十四节气衣装，各自参考上述前四幅图集内对应人物的面部特征，独立重绘衣装、背景与动作。hero0 至 hero23 以及 finery0 至 finery23 分别参考前四幅本相图集与 skin0 至 skin3 中对应的典藏衣装，重绘为单幅鉴赏立绘。五星演出使用五幅背景。summit 为远山云海，peachisle 为桃花洲，tiderise 为潮生，frostgate 为雪关，lightcourt 为金庭，mithril 为甲片、织物及浮雕的灰阶纹样，visage-a 至 visage-y 每幅含四位五星的面部贴图。人物顺序见 src/summon/faces.ts。武将身体、脸型、发冠、服饰、兵器、骨骼与动作由 src/summon 内的代码生成。\n\n' +
    meta.join('\n'),
)
if (process.argv.includes('--review')) {
  const sheet = all.filter((s) => portrait.test(s))
  for (let k = 0; k < sheet.length; k += 6) {
    const part = sheet.slice(k, k + 6)
    const pieces = []
    for (let i = 0; i < part.length; i++) {
      const key = part[i],
        left = (i % 3) * 440,
        top = Math.floor(i / 3) * 465
      pieces.push({
        input: await sharp(out + '/' + key + '.webp')
          .resize(435, 435, { fit: 'fill' })
          .png()
          .toBuffer(),
        left,
        top,
      })
      pieces.push({
        input: Buffer.from(
          '<svg width="440" height="30" xmlns="http://www.w3.org/2000/svg"><text x="8" y="20" fill="white" font-size="17">' +
            key +
            '</text></svg>',
        ),
        left,
        top: top + 435,
      })
    }
    await sharp({
      create: { width: 1320, height: Math.ceil(part.length / 3) * 465, channels: 3, background: '#161a24' },
    })
      .composite(pieces)
      .jpeg({ quality: 89 })
      .toFile('.local/review/grid' + k / 6 + '.jpg')
  }
}
