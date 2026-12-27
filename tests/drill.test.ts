import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import {
  type Drill,
  company,
  companies,
  createDrill,
  detachment,
  drillForces,
  drillReport,
  grounds,
  skies,
  standards,
  writeDrill,
  readDrill,
  replaceTrainee,
  removeTrainee,
  readManual,
} from '../src/engine/drill'
import { fieldArts } from '../src/engine/signatures'
import { heroes, pastSkillNames, techniques, arts, byName, mix } from '../src/engine/roster'
import { isSkill, breakdown } from '../src/engine/replay'
import { fight, plans } from '../src/engine/battle'
import { seeded, type Dispatch } from '../src/engine/types'
import { Play } from './simulation'
import { validateSolo } from '../src/engine/save'
test('演武场原画可解码，武将战法新旧名称依然识别，旧档中的回放数值不变', async () => {
  const bg = sharp('public/art/war-college.webp')
  const { width, height } = await bg.metadata()
  assert.deepEqual([width, height], [1536, 1024])
  await bg.resize(100, 60).raw().toBuffer()
  assert.ok((await readFile('docs/ART.md', 'utf8')).includes('## war-college.webp'))
  const keys = Object.keys(fieldArts)
  assert.equal(keys.length, 300)
  assert.equal(new Set(heroes.map((h) => h.skill)).size, 600)
  assert.deepEqual(new Set(keys), new Set(heroes.slice(60, 360).map((h) => h.name)))
  assert.equal(pastSkillNames.filter(Boolean).length, 300)
  assert.equal(pastSkillNames[byName.关平], '霜星回澜')
  assert.equal(pastSkillNames[byName.董承], '朔山反戈')
  for (const h of heroes) {
    assert.match(h.skill, /^\p{Script=Han}{4}$/u)
    if (!pastSkillNames[h.id]) continue
    const b = drillReport(createDrill(h.id)).fight!
    const original = breakdown(b)
    const turn = b.rounds.find((t) => t.actor === 1 && isSkill(t, b.left.units[1]))!
    assert.ok(turn)
    turn.title = pastSkillNames[h.id]!
    assert.notEqual(turn.title, h.skill)
    assert.ok(isSkill(turn, b.left.units[1]))
    assert.deepEqual(breakdown(b), original)
  }
  const g = new Play()
  const old = drillReport(createDrill(359))
  old.id = 1
  old.time = g.w.now
  old.tile = g.l.home
  old.kind = '征战'
  for (const t of old.fight!.rounds) if (t.title === heroes[359].skill) t.title = '朔山反戈'
  g.p.reports = [old]
  const read = validateSolo(JSON.parse(JSON.stringify(g.w)))
  const log = read.players.lord.reports[0].fight!
  assert.ok(log.rounds.some((t) => t.title === '朔山反戈'))
  assert.ok(breakdown(log).stats[1].casts > 0)
})

test('六百位武将默认试用均在首合发动战法，重复演练、演武谱和逐合蓄势完全复现', (t) => {
  const seen = new Set<number>(),
    list = new Set<string>()
  let wins = 0
  for (const h of heroes) {
    const d = createDrill(h.id),
      a = drillReport(d)
    assert.equal(a.fight!.left.units[1].id, h.id)
    assert.equal(a.fight!.left.units[1].manual, 4)
    assert.ok(
      a.fight!.rounds.some((x) => x.round === 1 && x.actor === 1 && x.title === h.skill),
      h.name,
    )
    const code = writeDrill(d)
    list.add(code)
    const b = readDrill(code.toLowerCase())
    assert.deepEqual(b, d)
    assert.deepEqual(drillReport(b), a)
    assert.equal(a.xp, undefined)
    assert.equal(a.loot, undefined)
    const moves: Dispatch[] = []
    let q = drillReport(b, moves)
    while (q.fight?.pending) {
      assert.ok(moves.length < 10)
      moves.push({ kind: 'gather', target: -1 })
      q = drillReport(b, moves)
    }
    assert.deepEqual(q.fight, a.fight)
    if (a.won) wins++
    seen.add(h.art)
  }
  assert.equal(list.size, heroes.length)
  assert.equal(seen.size, arts.length)
  assert.ok(wins > 0 && wins < heroes.length)
  t.diagnostic(
    '默认首合触发 ' + seen.size + ' 类战法，青旗军 ' + wins + ' 胜 ' + (heroes.length - wins) + ' 负',
  )
})

test('十六套预设对阵覆盖地势、天气和规格，战力相同的镜像对阵允许跨军同名，均按正式规则结算', (t) => {
  let n = 0
  assert.equal(companies.length, 16)
  for (const i of companies.keys()) {
    const c = company(i)
    assert.equal(c.units.length, 3)
    assert.equal(new Set(c.units.map((u) => u.id)).size, 3)
    for (const weather of skies)
      for (const terrain of grounds)
        for (const standard of standards.keys()) {
          const d: Drill = {
            ...createDrill(),
            left: c,
            right: company(n % companies.length),
            weather,
            terrain,
            standard,
            sample: 1 + (n++ % 999),
          }
          const old = structuredClone(d)
          const { left, right } = drillForces(d)
          for (const u of [...left.units, ...right.units]) {
            assert.equal(u.rank, 0)
            assert.equal(u.equipment, undefined)
            for (const key of ['lv', 'ability', 'hp'] as const) assert.equal(u[key], standards[standard][key])
          }
          const direct = fight(left, right, weather, terrain, seeded(mix(d.sample * 7919 + 713)))
          const r = drillReport(readDrill(writeDrill(d)))
          assert.deepEqual(r.fight, direct)
          assert.equal(r.won, direct.win)
          assert.deepEqual(d, old)
        }
  }
  assert.equal(n, 960)
  t.diagnostic(n + ' 场正式规则对照')
})

test('换位和撤下保留随身兵书，双方可为一至三人，兵书、站位、试配和手令均可复现', () => {
  const d = createDrill()
  const origin = detachment([599, 1, 56], '奇袭')
  d.left = readManual(origin, 2, 8)
  assert.equal(origin.units[2].manual, 0)
  d.left = replaceTrainee(d.left, 0, 56)
  assert.deepEqual(d.left.units[0], { id: 56, manual: 8 })
  d.left = removeTrainee(d.left, 1)
  assert.deepEqual(
    d.left.units.map((u) => u.id),
    [56, 599],
  )
  d.left = replaceTrainee(d.left, 2, 56)
  assert.deepEqual(
    d.left.units.map((u) => u.id),
    [599, 56],
  )
  d.left = replaceTrainee(d.left, 2, 1)
  d.left = replaceTrainee(d.left, 1, 2)
  assert.equal(d.left.units[1].manual, 0)
  for (let a = 1; a <= 3; a++)
    for (let b = 1; b <= 3; b++)
      for (const k of techniques.keys())
        for (const formation of plans) {
          const f = {
            ...d,
            left: readManual(detachment([1, 2, 3].slice(0, a), formation), 0, k),
            right: detachment([1, 2, 3].slice(0, b), '锋矢'),
            sample: 999,
          }
          const encoded = writeDrill(f)
          assert.deepEqual(readDrill(encoded), f)
          const moves: Dispatch[] = [{ kind: 'defend', target: 0 }]
          const x = drillReport(f, moves, true)
          assert.deepEqual(drillReport(readDrill(encoded), moves, true), x)
          assert.equal(x.fight!.rounds[0].title, '令·坚守')
          assert.equal(x.fight!.pending, undefined)
        }
  assert.throws(() => removeTrainee(detachment([8], '奇袭'), 0))
  assert.throws(() => readManual(origin, 9, 2))
  assert.throws(() => replaceTrainee(origin, 0, 600))
})

test('演武谱拒收截断、未知版本、重复武将、越界和非法气候', () => {
  const sample = 'SH1-001100-00010-46008'
  assert.equal(writeDrill(readDrill(' ' + sample + ' ')), sample)
  for (const code of [
    '',
    sample + '#',
    sample.slice(0, -1),
    sample.replace('SH1', 'SH2'),
    sample.replace('46008', '46009'),
    sample.replace('001100', '001900'),
    sample.replace('001100', '001190'),
    sample.replace('001100', '000100'),
    sample.replace('001100', '001109'),
    sample.replace('00010', '00000'),
    sample.replace('00010', '90010'),
    sample.replace('00010', '000100011'),
    sample.replace('46008', '46010'),
    'SH1-001100-000000010002000300-00080',
    sample + '-00000',
    'SH1'.repeat(500),
  ])
    assert.throws(() => readDrill(code))
})
