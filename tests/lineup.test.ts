import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Play } from './simulation'
import { addOfficer } from '../src/engine/economy'
import { byName, heroes, backs, bonds } from '../src/engine/roster'
import { suggest, previewDraft, maxDrafts } from '../src/engine/drafts'
import { plans, forceValue } from '../src/engine/battle'
import { validateSolo } from '../src/engine/save'
import { view, nextSeason, finish } from '../src/engine/world'
import { forceOf, assault } from '../src/engine/war'
import { breakdown } from '../src/engine/replay'

test('从 1.6 版存档原样继承将册、衣装、心愿、保底、会战和战报，再接纳新将', () => {
  const g = new Play()
  const file = JSON.parse(readFileSync('tests/fixtures/solo-v1.6.json', 'utf8'))
  g.w = validateSolo(structuredClone(file))
  assert.deepEqual(g.p.roster, file.players.lord.roster)
  assert.deepEqual(g.p.draws, file.players.lord.draws)
  assert.equal(g.p.pity, 10)
  assert.equal(g.p.lucky, 1)
  assert.equal(g.p.selected, byName.司马徽)
  assert.equal(g.p.roster[503].dress, 'paint')
  assert.equal(backs.indexOf(heroes[503].panel), 37)
  assert.deepEqual(g.p.albums, [0])
  assert.deepEqual(g.w.river, file.river)
  assert.deepEqual(g.p.reports, file.players.lord.reports)
  assert.equal(breakdown(g.p.reports[0].fight!).unattributed, 0)
  assert.equal(g.p.drafts, undefined)
  g.act({ type: 'wish', id: byName.荀灌 })
  g.p.stock.badge = 140
  g.act({ type: 'redeem', id: byName.荀灌 })
  g.p.stock.jade = 1280
  g.act({ type: 'style', id: byName.荀灌, style: 'paint', buy: true })
  assert.equal(g.p.roster[599].dress, 'paint')
  assert.equal(g.p.roster[503].dress, 'paint')
  assert.equal(g.p.pity, 10)
  validateSolo(g.w)
})

test('阵容推荐只用本军可用武将，锁定先锋，预览可补兵、战力、羁绊与确认结果一致', (t) => {
  const g = new Play()
  g.p.built.camp = 4
  for (const h of heroes) addOfficer(g.p, h.id)
  g.act({ type: 'lineup', slot: 1, plan: '奇袭', ids: [4, 5, 6] })
  const before = structuredClone(g.w)
  const start = performance.now()
  const values = suggest(g.p, 0)
  t.diagnostic('全员在册五阵推荐用时 ' + Math.round(performance.now() - start) + ' 毫秒')
  assert.deepEqual(
    values.map((r) => r.plan),
    plans,
  )
  assert.deepEqual(g.w, before)
  assert.deepEqual(values, suggest(g.p, 0))
  for (const d of values) {
    assert.equal(new Set(d.ids).size, 3)
    assert.equal(
      d.ids.some((i) => [4, 5, 6].includes(i)),
      false,
    )
    const info = previewDraft(g.w, g.p, 0, d)
    g.act({ type: 'lineup', slot: 0, ...d })
    assert.equal(g.p.teams[0].troops, info.troops)
    assert.equal(forceValue(forceOf(g.w, g.p, 0)), info.score)
    assert.deepEqual(bonds(d.ids), info.links)
    assert.equal(assault(g.p, g.p.teams[0], d.plan), info.siege)
    g.w = structuredClone(before)
  }
  assert.ok(suggest(g.p, 0, byName.荀灌).every((d) => d.ids[0] === 599))
  assert.deepEqual(suggest(g.p, 0, 4), [])
  assert.match(previewDraft(g.w, g.p, 0, { ids: [4], plan: '锋矢' }).blocked, /他军/)
  const small = new Play()
  small.p.roster = { 0: small.p.roster[0] }
  assert.ok(suggest(small.p, 0, 0).every((d) => d.ids.length === 1 && d.ids[0] === 0))
  assert.deepEqual(suggest(small.p, 1), [])
})
test('阵容簿保存不调兵，拒绝重名、超量、非法内容及重复操作，跨季保留且对他人私密', () => {
  const g = new Play()
  const base = { type: 'draftSave', title: '江畔', ids: [2, 0, 3], plan: '雁行' }
  for (const invalid of [
    { ids: [] },
    { ids: [0, 0] },
    { ids: [599] },
    { ids: [0, 2, 3, 60] },
    { ids: [-1] },
    { plan: '自创' },
    { title: '   ' },
    { title: '一二三四五六七八九十字' },
  ])
    assert.throws(() => g.act({ ...base, ...invalid }))
  const before = structuredClone(g.p.teams)
  g.act(base)
  assert.deepEqual(g.p.teams, before)
  assert.throws(() => g.act(base), /已用/)
  const key = g.p.drafts![0].key
  for (let i = 1; i < maxDrafts; i++) g.act({ ...base, title: '备用' + i })
  assert.throws(() => g.act({ ...base, title: '最后' }), /已满/)
  g.act({ type: 'draftDelete', key })
  assert.throws(() => g.act({ type: 'draftDelete', key }))
  const records = structuredClone(g.p.drafts)
  assert.equal(records!.length, maxDrafts - 1)
  for (const damage of [{ key: -1 }, { ids: [1, 1] }, { ids: [599] }, { plan: '未知阵' }, { title: '' }]) {
    const altered = JSON.parse(JSON.stringify(g.w))
    Object.assign(altered.players.lord.drafts[0], damage)
    assert.throws(() => validateSolo(altered), /阵容簿/)
  }
  g.w = validateSolo(JSON.parse(JSON.stringify(g.w)))
  finish(g.w, 'lord', '胜')
  nextSeason(g.w, 'lord')
  assert.deepEqual(g.p.drafts, records)
  const battle = new Play(428, ['guest'])
  battle.act(base)
  assert.equal(view(battle.w, 'guest').players.lord, undefined)
})
