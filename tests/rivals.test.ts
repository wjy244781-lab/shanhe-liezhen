import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createWorld,
  advance,
  availableBases,
  addPlayer,
  view,
  finish,
  nextSeason,
} from '../src/engine/world'
import { rivalTurn, rivalInterval, rivals, rivalry } from '../src/engine/rivals'
import { throne, starts, neighbors, tiles, ally } from '../src/engine/map'
import { validateSolo } from '../src/engine/save'
import { maxTroops, holdings } from '../src/engine/economy'
import { claim, keepTime } from '../src/engine/war'
import { Play, epoch } from './simulation'

test('五路诸侯从库存征兵，受军令、资源、营建队列与外派位置约束', () => {
  const g = new Play()
  const w = g.w
  for (const r of rivals) {
    assert.equal(new Set([...r.army, ...r.guard]).size, 6)
    assert.ok([...r.army, ...r.guard].every((n) => Number.isInteger(n)))
  }
  const p = w.players.npc0
  const team = p.teams[0]
  const old = team.troops
  team.troops = 420
  p.reserve = 135
  p.orders = 0
  p.stock.grain = p.stock.coin = p.stock.iron = p.stock.wood = p.stock.stone = p.stock.jade = 0
  p.checkin = p.day
  p.lastTax = w.now
  rivalTurn(w)
  assert.equal(team.troops, 555)
  assert.ok(team.troops < old)
  assert.equal(p.reserve, 0)
  assert.equal(p.stock.grain, 0)
  assert.equal(p.orders, 0)
  assert.equal(p.works.length, 0)
  assert.equal(team.order, undefined)
  const b = w.players.npc1
  assert.ok(b.works.length > 0)
  assert.equal(b.built.hall, 1)
  assert.equal(b.orders, 29)
  assert.ok(b.stock.grain < 11000)
  assert.equal(b.teams[1].ids.length, 0)
  const n = structuredClone(b.teams[0])
  rivalTurn(w)
  assert.deepEqual(b.teams[0], n)
  validateSolo(JSON.parse(JSON.stringify(w)))
})

test('保护期、互不侵犯与预约集结生效，盟友不会抢先攻打正在行军或围城的目标', () => {
  const g = new Play()
  g.act({ type: 'found', name: '天河' })
  g.act({ type: 'enlist', target: 'npc0' })
  const w = g.w,
    l = w.lords.npc0
  const tile = neighbors[l.home].find((n) => !tiles[n].town && tiles[n].lv === 1)!
  g.act({ type: 'mark', tile, minutes: 5 })
  g.wait(45000)
  assert.notEqual(g.w.players.npc0.teams[0].order?.to, tile)
  g.wait(255000)
  g.act({ type: 'mark', tile, minutes: 0 })
  g.wait(g.w.aiAt - g.w.now)
  assert.equal(g.w.players.npc0.teams[0].order?.to, tile)
  const opponent = g.w.lords.npc2
  const guild = g.w.leagues[opponent.guild]
  g.act({ type: 'treaty', target: guild.id })
  const second = neighbors[l.home].find((n) => n !== tile && !tiles[n].town)!
  claim(g.w, second, opponent.id)
  g.w.aiTurn = 102
  g.w.land[second].until = 0
  g.act({ type: 'mark', tile: second, minutes: 0 })
  g.wait(g.w.aiAt - g.w.now)
  assert.notEqual(g.w.players.npc0.teams[0].order?.to, second)
  const city = tiles.find((t) => t.town && t.id !== throne && t.lv === 4)!
  const support = neighbors[city.id][0]
  claim(g.w, support, 'npc0')
  g.w.damage[city.id] = { by: 'lord', recover: g.w.now + 300000, hp: 2 }
  g.act({ type: 'mark', tile: city.id, minutes: 0 })
  g.wait(g.w.aiAt - g.w.now)
  assert.notEqual(g.w.players.npc0.teams[0].order?.to, city.id)
  assert.equal(g.w.damage[city.id].by, 'lord')
})

test('集结时盟友会让开玩家已经派兵的地块，单人安民保护不会随新手保护过期', () => {
  for (const level of ['安民', '逐鹿', '鏖兵'] as const) {
    const g = new Play()
    g.w.difficulty = level
    g.act({ type: 'found', name: '涿鹿' })
    g.act({ type: 'enlist', target: 'npc0' })
    const tile = neighbors[g.l.home].find((n) => tiles[n].lv === 1)!
    g.act({ type: 'mark', tile, minutes: 0 })
    g.act({ type: 'march', slot: 0, kind: '征战', tile, plan: '锋矢' })
    assert.equal(g.p.teams[0].order?.to, tile)
    rivalTurn(g.w)
    assert.notEqual(g.w.players.npc0.teams[0].order?.to, tile)
  }
  const g = new Play()
  g.w.difficulty = '安民'
  g.l.peace = 0
  const n = neighbors[g.w.lords.npc2.home][0]
  claim(g.w, n, g.l.id)
  for (let i = 0; i < 100; i++) g.wait(60000)
  assert.equal(g.w.land[n].by, 'lord')
  assert.equal(g.w.land[throne], undefined)
})

test('联机各州预留空位，晚加入仍可满员，诸侯私有信息不出现在玩家视图', () => {
  const w = createWorld('lord', '云麾', epoch, 824, 'online')
  for (let m = 1; m <= 70; m++) advance(w, epoch + m * 60000)
  assert.equal(availableBases(w).length, 10)
  assert.equal(rivalInterval(w), 95000)
  assert.ok(w.lords.npc0.lands > 1)
  assert.ok(Object.values(w.players).some((p) => p.teams[1].guard !== undefined))
  for (let i = 0; i < 10; i++) addPlayer(w, 'p' + i, '新军' + i)
  assert.equal(availableBases(w).length, 0)
  assert.deepEqual(Object.keys(view(w, 'p9').players), ['p9'])
})

test('单人难度与行动次数随存档，长时间离线限制追赶，换季只重置行动次数', () => {
  for (const level of ['安民', '逐鹿', '鏖兵'] as const) {
    const w = createWorld('lord', '远帆', epoch, 3519, 'solo', '天际', undefined, level)
    advance(w, w.now + 45000)
    assert.equal(w.aiTurn, 1)
    const next = w.aiAt - w.now
    assert.equal(next, rivalInterval(w))
    const a = validateSolo(JSON.parse(JSON.stringify(w)))
    assert.equal(a.difficulty, level)
    advance(a, a.now + 7200000)
    assert.equal(a.aiTurn, 1)
    assert.ok(a.aiAt > a.now)
    finish(a, 'lord', '演练')
    nextSeason(a, 'lord')
    assert.equal(a.aiTurn, 0)
    assert.equal(a.difficulty, level)
    for (const patch of [{ difficulty: '无效' }, { aiTurn: -1 }, { aiTurn: 3.3 }]) {
      assert.throws(() => validateSolo({ ...JSON.parse(JSON.stringify(a)), ...patch }))
    }
  }
  const old = new Play().w
  delete old.aiTurn
  delete old.difficulty
  assert.equal(rivalry(validateSolo(old)).interval, 68)
})

test('八州三档持续推进，核对战损、出兵、守城、争鼎门槛和帝都归属', (t) => {
  const victories = new Set<string>()
  for (const mode of ['安民', '逐鹿', '鏖兵'] as const) {
    let guarded = 0,
      throneTimes: number[] = []
    for (const [i, home] of starts.entries()) {
      const w = createWorld('lord', '望川', epoch, 84721 + i * 541, 'solo', '九州', home, mode)
      for (let m = 1; m <= 345 && !w.finished; m++) {
        advance(w, epoch + m * 60000)
        if (m % 40 === 0) validateSolo(JSON.parse(JSON.stringify(w)))
        if (m === 55) guarded += Object.values(w.players).filter((p) => p.teams[1].guard !== undefined).length
        if ((w.aiTurn ?? 0) < rivalry(w).throneTurn) assert.equal(w.land[throne], undefined)
        for (const l of Object.values(w.lords)) {
          const p = w.players[l.id]
          for (const team of p.teams.slice(0, 2)) {
            if (team.guard !== undefined) assert.ok(ally(w, l.id, w.land[team.guard].by))
            if (team.order?.kind === '征战' && mode === '安民') assert.notEqual(team.order.to, throne)
          }
          if (m % 25 === 0) {
            assert.equal(holdings(w, p.id).length, l.lands)
            assert.ok(Object.values(p.stock).every((v) => v >= 0 && Number.isFinite(v)))
            assert.ok(p.teams.every((s, slot) => s.troops <= maxTroops(p, slot)))
          }
        }
      }
      validateSolo(JSON.parse(JSON.stringify(w)))
      if (mode === '安民') {
        assert.equal(w.finished, undefined)
        assert.equal(w.land[throne], undefined)
      }
      if (w.finished) {
        const winner = w.land[throne].by
        victories.add(winner)
        assert.equal(w.finished.victor, w.lords[winner].name)
        assert.ok(w.lords[winner].cities >= 3)
        assert.ok(w.finished.time - w.land[throne].since >= keepTime)
        throneTimes.push(Math.ceil((w.finished.time - epoch) / 60000))
      }
    }
    assert.ok(guarded >= 20)
    if (mode !== '安民') assert.ok(throneTimes.length >= 4)
    t.diagnostic(
      mode +
        ' · 55 分钟时共 ' +
        guarded +
        ' 支诸侯驻军 · 345 分钟内定鼎 ' +
        throneTimes.length +
        ' 局 ' +
        throneTimes.join('、'),
    )
  }
  assert.ok(victories.size >= 3)
})
