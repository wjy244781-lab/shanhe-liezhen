import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Play } from './simulation'
import { fight, makeUnit, troopCount, plans } from '../src/engine/battle'
import { tactics, enact, firstPoints } from '../src/engine/directives'
import { stageScene, stageForce, previewCommand } from '../src/engine/war'
import { battlePlan } from '../src/engine/episodes'
import { breakdown } from '../src/engine/replay'
import { validateSolo } from '../src/engine/save'
import { view, finish } from '../src/engine/world'
import { heroes } from '../src/engine/roster'
import { seeded, type Dispatch, type Force, type CommandPost, type Weather } from '../src/engine/types'

const start = { type: 'commandBegin', slot: 0, plan: '锋矢', stratagem: 0, stage: 0 }
const gather: Dispatch = { kind: 'gather', target: -1 }
const send = (g: Play, kind: string, target = -1) => {
  const c = g.p.command!
  return g.act({ type: 'commandStep', id: c.id, round: c.orders.length + 1, kind, target })
}
const auto = (g: Play) => {
  const c = g.p.command!
  return g.act({ type: 'commandAuto', id: c.id, round: c.orders.length + 1 })
}
function copy<T>(v: T): T {
  return JSON.parse(JSON.stringify(v))
}

test('逐合指挥保持原始开局，立即托管及只蓄势与一键战斗逐事件相同', () => {
  for (let i = 0; i < 32; i++) {
    const a = new Play(718 + i),
      b = new Play(718 + i)
    const launch = { ...start, plan: plans[i % 5], stratagem: i % 3 }
    a.act({ ...launch, type: 'challenge' })
    b.act(launch)
    assert.equal(b.p.orders, 29)
    assert.equal(b.p.reports.length, 0)
    assert.equal(b.p.stage, 0)
    if (i % 2) auto(b)
    else while (b.p.command) send(b, 'gather')
    const [r] = a.p.reports,
      [q] = b.p.reports
    assert.deepEqual(q.fight, r.fight)
    assert.equal(q.merit, r.merit)
    assert.equal(q.xp, r.xp)
    assert.deepEqual(b.p.stock, a.p.stock)
    assert.deepEqual(b.p.teams, a.p.teams)
    assert.deepEqual(b.p.roster, a.p.roster)
    assert.deepEqual(b.p.treasures, a.p.treasures)
  }
})
test('续战只按开局阵容发经验，跨指令、时间和存档仍能精确重放，不重复发奖', () => {
  const g = new Play()
  g.act(start)
  send(g, 'defend', 0)
  const before = g.p.command!,
    a = previewCommand(before).battle
  assert.deepEqual([a.pending?.points, a.pending?.round], [2, 2])
  assert.equal(a.rounds[0].title, '令·坚守')
  assert.equal(a.rounds[0].hits[0].shield, Math.round(a.left.units[0].hp * 0.24))
  assert.equal(a.win, false)
  const final = previewCommand(before, true).battle
  g.wait(18000)
  g.act({ type: 'lineup', slot: 0, ids: [3, 2], plan: '奇袭' })
  g.w = validateSolo(copy(g.w))
  assert.deepEqual(previewCommand(g.p.command!).battle, a)
  auto(g)
  assert.equal(g.p.reports.length, 1)
  const record = g.p.reports[0]
  assert.deepEqual(record.fight, final)
  assert.ok(record.won)
  assert.deepEqual(record.commands, [{ kind: 'defend', target: 0 }])
  const invalid = copy(g.w)
  invalid.players.lord.reports[0].commands![0].target = 1
  assert.throws(() => validateSolo(invalid))
  assert.equal(record.xp, 90)
  assert.deepEqual([g.p.roster[0].lv, g.p.roster[0].xp], [2, 20])
  assert.equal(g.p.stage, 1)
  assert.equal(g.p.orders, 29)
  assert.equal(g.p.treasures?.length, 1)
  assert.equal(g.p.command, undefined)
  assert.equal(g.p.teams[0].plan, '奇袭')
  assert.throws(() => g.act({ type: 'commandAuto', id: before.id, round: 2 }))
  const prev = g.p.stock.jade
  g.act(start)
  assert.notEqual(g.w.players.lord.command?.id, before.id)
  auto(g)
  assert.equal(g.p.orders, 29)
  assert.equal(g.p.reports[0].xp, 0)
  assert.equal(g.p.stock.jade, prev)
  assert.equal(g.p.treasures?.length, 1)
  validateSolo(copy(g.w))
})
test('军势消耗与上限、手令版本、敌我目标和伪造存档逐项检查', () => {
  const g = new Play()
  g.act(start)
  const c = g.p.command!
  const snapshot = copy(g.w)
  const move = { type: 'commandStep', id: c.id, round: 1, kind: 'defend', target: 0 }
  for (const req of [
    start,
    { ...start, type: 'challenge' },
    { ...move, id: c.id + 1 },
    { ...move, round: 2 },
    { ...move, kind: '歧路' },
    { ...move, kind: 'focus' },
    { ...move, target: 3 },
    { ...move, target: -1 },
    { ...move, target: 1.2 },
    { ...move, target: '0' },
    { ...move, kind: 'ignite', target: 4 },
    { ...move, kind: 'gather' },
  ]) {
    assert.throws(() => g.act(req))
    assert.deepEqual(copy(g.w), snapshot)
  }
  assert.equal(enact(gather, firstPoints).points, 4)
  assert.equal(enact(gather, 4).points, 5)
  assert.equal(enact({ kind: 'ignite', target: 4 }, 3).points, 1)
  send(g, 'gather')
  assert.throws(() => g.act(move))
  assert.throws(() => send(g, 'focus', 3), '溃退目标不可选')
  const edits: ((p: CommandPost) => void)[] = [
    (c) => c.seed++,
    (c) => c.id++,
    (c) => (c.stage = 26),
    (c) => (c.squad.units[0].hp = 0),
    (c) => (c.squad.units[1].id = 0),
    (c) => (c.squad.morale = 140),
    (c) => (c.squad.units[0].manual = 999),
    (c) => (c.slot = 15),
    (c) => c.orders.push({ kind: 'mend', target: 5 }),
    (c) => c.orders.push({ kind: 'signal', target: 9 }),
    (c) => (c.orders = Array(10).fill(gather)),
    (c) => (c.orders = [{ kind: 'ignite', target: 4 }]),
  ]
  for (const edit of edits) {
    const saved = copy(g.w)
    edit(saved.players.lord.command!)
    assert.throws(() => validateSolo(saved))
  }
  assert.ok(g.p.command)
  finish(g.w, 'lord', '群雄逐鹿')
  g.act({ type: 'nextSeason' })
  assert.equal(g.p.command, undefined)
  assert.equal(g.p.stage, 0)
})
test('指令实际改变攻击、防御、速度与状态，火矢随天气和持续时间变化', () => {
  const f = (ids: number[]): Force => ({
    name: '守营',
    buff: 0,
    morale: 100,
    plan: '方圆',
    units: ids.map((id) => makeUnit(id, 5000, 1)),
  })
  const ours = f([0, 3, 2]),
    theirs = f([24, 25, 30])
  const run = (orders: Dispatch[], weather: Weather = '晴') =>
    fight(ours, theirs, weather, '沃野', () => 0.99, orders)
  const focus = run([{ kind: 'focus', target: 5 }])
  const standard = run([gather])
  const attacks = focus.rounds.filter((t) => t.actor < 3 && t.title === '普攻')
  assert.equal(attacks.length, 3)
  assert.ok(attacks.every((t) => t.hits[0].to === 5))
  const front = run([{ kind: 'focus', target: 3 }])
  assert.ok(front.rightHp < standard.rightHp)
  // The depleted enemy vanguard retaliates with fewer soldiers. The other two are unchanged.
  assert.ok(standard.leftHp < front.leftHp)
  const incoming = (p: typeof front) => p.rounds.filter((t) => t.actor >= 3).map((t) => t.hits[0].amt)
  assert.deepEqual(incoming(standard), [1285, 1155, 837])
  assert.deepEqual(incoming(front), [1285, 1155, 752])
  const signal = run([{ kind: 'signal', target: 0 }])
  assert.equal(signal.rounds[1].actor, 0)
  assert.equal(signal.rounds[1].title, heroes[0].skill)
  const mend = run([gather, { kind: 'mend', target: 0 }])
  const heal = mend.rounds.find((t) => t.title === '令·救急')!.hits[0]
  assert.ok(heal.amt < 0 && -heal.amt <= 1000)
  for (const [weather, n] of [
    ['雨', 400],
    ['风', 800],
    ['晴', 650],
  ] as const) {
    const burn = run([gather, { kind: 'ignite', target: 5 }, gather], weather)
    const hits = burn.rounds.filter((t) => t.title === '灼烧')
    assert.deepEqual(
      hits.map((t) => t.hits[0].amt),
      [n, n],
    )
    assert.ok(hits.every((t) => t.source === 0 && t.actor === 5))
    assert.equal(breakdown(burn).unattributed, 0)
  }
})
test('联机指挥各自独立，单方军令和选择不出现在他人视图', () => {
  const g = new Play(814, ['ally'])
  g.act(start)
  g.act(start, 'ally')
  send(g, 'gather')
  const observer = view(g.w, 'ally')
  assert.equal(observer.players.lord, undefined)
  assert.equal(observer.players.ally.command?.orders.length, 0)
  assert.equal(g.p.command?.orders.length, 1)
  assert.throws(() => g.act({ type: 'commandAuto', id: g.p.command!.id, round: 2 }, 'ally'))
  auto(g)
  assert.ok(g.w.players.ally.command)
})
test('24 关 × 3 种军议逐合重算，历史事件保持不变，最终回放与结算一致', (t) => {
  let total = 0,
    decisions = 0
  const used = new Set<string>()
  for (let stage = 0; stage < 24; stage++)
    for (let c = 0; c < 3; c++)
      for (let i = 0; i < 12; i++) {
        const seed = 10000 * stage + 100 * c + i
        const rng = seeded(700 + seed)
        const left: Force = {
          name: '汉军',
          buff: 8,
          plan: plans[i % 5],
          morale: 100,
          units: Array.from({ length: 3 }, (_, j) =>
            makeUnit(
              (seed * 3 + j) % 600,
              Math.round(((350 + stage * 93 + stage * stage * 2) * ((i % 3) + 2)) / 3),
              stage + 4,
              j,
            ),
          ),
        }
        const { mine, foe, scene } = battlePlan(stage, c, left, stageForce(stage), stageScene(stage))
        const orders: Dispatch[] = []
        const calc = () => fight(mine, foe, scene.weather, scene.terrain, seeded(seed), orders)
        let b = calc()
        assert.equal(b.rounds.length, 0)
        while (b.pending) {
          const p = b.pending
          assert.ok(p.round <= 10 && p.points <= 5 && p.points >= 1)
          const valid = tactics.filter((t) => t.cost <= p.points)
          const t = valid[Math.floor(rng() * valid.length)]
          used.add(t.key)
          const options = p.positions.filter((u) => u.hp > 0 && u.index < 3 === (t.aim === 'ally'))
          const target = t.aim === 'free' ? -1 : options[Math.floor(rng() * options.length)].index
          orders.push({ kind: t.key, target })
          const next = calc()
          assert.deepEqual(next.rounds.slice(0, b.rounds.length), b.rounds)
          assert.ok(next.rounds.length > b.rounds.length)
          b = next
          decisions++
        }
        total++
        const { stats } = breakdown(b)
        assert.equal(
          stats.slice(0, 3).reduce((n, s) => n + s.hp, 0),
          b.leftHp,
        )
        assert.equal(
          stats.slice(3).reduce((n, s) => n + s.hp, 0),
          b.rightHp,
        )
        assert.ok(b.leftHp <= troopCount(mine) && b.rightHp <= troopCount(foe))
        assert.deepEqual(b, fight(mine, foe, scene.weather, scene.terrain, seeded(seed), orders, true))
      }
  assert.equal(used.size, 6)
  t.diagnostic(total + ' 战，' + decisions + ' 次手令，各回合事件与最终记录一致')
})
