import { readFile, writeFile } from 'node:fs/promises'
import { calendar } from '../src/engine/solar.ts'
import { volumes } from '../src/engine/albums.ts'
import { heroes, arts, clans, links, costumeNames, costumeSeries, pools } from '../src/engine/roster.ts'
import { strict as assert } from 'node:assert'

export const roster = [
  '# 山河列阵 · 群英绘卷',
  '',
  '共 ' +
    heroes.length +
    ' 位武将，分为 ' +
    volumes.length +
    ' 卷。五星 ' +
    pools[2].length +
    ' 位，四星 ' +
    pools[1].length +
    ' 位，三星 ' +
    pools[0].length +
    ' 位。',
  '',
  clans.map((c) => c + ' ' + heroes.filter((h) => h.clan === c).length + ' 人').join('　·　'),
  '',
  '人物取材于汉末三国、两晋史传、古典小说及民间传说。阵营、兵种、星级和战法用于游戏。可用 Ctrl+F 查找姓名、衣装和战法，也可在游戏内「武将」的图鉴与画册浏览，点开典藏画像试穿。每人还有水墨与流光两种绘卷效果。',
  '',
  '## 四时衣冠',
  '',
  '每累计两颗列传星，可得一张绣笺。绣笺可以任选一件已招募武将的节气衣装，衣装与星级跨赛季保留。衣装改变画像、五星登场造型和氛围效果，不影响战斗属性。选中任意五星可立体试穿。',
  '',
  '| 节气 | 武将 | 衣装 | 题词 |',
  '| --- | --- | --- | --- |',
  ...calendar.map((t) => '| ' + [t.term, heroes[t.id].name, t.title, t.line].join(' | ') + ' |'),
  '',
  ...volumes.flatMap((v, i) => [
    '## 卷 ' + (i + 1) + '　' + v.title,
    '',
    v.story,
    '',
    '典藏系列　' + costumeSeries[v.members[0].id],
    '',
    '| 武将 | 阵营 | 兵种 | 星级 | 战法 | 类型 | 典藏衣装 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...v.members.map(
      (h) =>
        '| ' +
        [h.name, h.clan, h.arm, h.rarity, h.skill, arts[h.art].name, costumeNames[h.id]].join(' | ') +
        ' |',
    ),
    '',
  ]),
  '## 战法类型',
  '',
  '| 类型 | 效果 |',
  '| --- | --- |',
  ...arts.map((a) => '| ' + a.name + ' | ' + a.text + ' |'),
  '',
  '## 羁绊',
  '',
  '同军中至少有两名成员即可触发对应的羁绊。',
  '',
  '| 名称 | 成员 |',
  '| --- | --- |',
  ...links.map((l) => '| ' + l.name + ' | ' + l.members.map((id) => heroes[id].name).join('、') + ' |'),
  '',
].join('\n')
if (process.argv[1]?.endsWith('roster.ts')) {
  if (process.argv.includes('--check'))
    assert.ok((await readFile('docs/ROSTER.md', 'utf8')) === roster, '请重新生成武将手册')
  else await writeFile('docs/ROSTER.md', roster)
}
