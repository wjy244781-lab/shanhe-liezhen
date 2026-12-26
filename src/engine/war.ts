import { directive } from './directives'
import { silkEarned } from './solar'
import { battlePlan, grade, spoils } from './episodes'
import { equipped, potency } from './treasures'
import {
  rule,
  clamp,
  integer,
  choice,
  seeded,
  type Task,
  type Plan,
  type World,
  type Player,
  type Force,
  type Order,
  type Tile,
  type Report,
  type Cost,
  type Reply,
  type Action,
  type Team,
  type Battle,
  type CommandPost,
  type Dispatch,
} from './types'
import { heroes, mix, byName, pools } from './roster'
import {
  tiles,
  neighbors,
  weather,
  throne,
  route,
  connection,
  ally,
  truce,
  homeOwner,
  dist,
  mapLabel,
} from './map'
import { fight, plans, makeUnit, divide, troopCount } from './battle'
import {
  teamLimit,
  pay,
  grant,
  stageNames,
  stageReward,
  record,
  holdings,
  landLimit,
  reserveLimit,
  gainXp,
  items,
  harvest,
} from './economy'
import { notice, note } from './guild'

export const tasks: Task[] = ['征战', '屯田', '扫荡', '驻防', '侦察']
export const newPeace = 15 * 60000
export const keepTime = 120000
export const intelLife = 180000
export function recentIntel(p: Player, tile: number, now: number) {
  if (!(p.intel[tile] > now)) return
  return p.reports.find((r) => r.tile === tile && r.kind === '侦察' && r.time + intelLife > now)
}
export function addReport(w: World, p: Player, data: Omit<Report, 'id' | 'time'>) {
  const id = w.serial++
  const report = { ...data, id, time: w.now }
  p.reports.unshift(report)
  p.reports = p.reports.slice(0, 40)
  return id
}
export function recalc(w: World, p: Player) {
  const l = w.lords[p.id],
    own = holdings(w, p.id)
  l.lands = own.length
  l.cities = own.filter((t) => t.town).length
  l.hall = p.built.hall
  l.stage = p.stage
  l.power =
    p.built.hall * 90 +
    l.honor +
    own.reduce(
      (s, t) => s + (t.town ? 200 : 14) * t.lv + 50 * w.land[t.id].fort + 10 * w.land[t.id].develop,
      0,
    )
}
export function updateClaimant(w: World) {
  if (w.finished) {
    w.holdAt = 0
    delete w.claimant
    return
  }
  const key = w.land[throne]?.by
  const owner = key && w.lords[key]
  const eligible = owner
    ? Object.values(w.lords)
        .filter((l) => ally(w, owner.id, l.id))
        .reduce((s, l) => s + l.cities, 0)
    : 0
  const next = owner && eligible >= 3 ? owner.id : undefined
  if (w.claimant !== next) {
    w.claimant = next
    w.holdAt = next ? w.now + keepTime : 0
  }
}
export function claim(w: World, id: number, by: string) {
  const old = w.land[id]
  w.land[id] = { by, fort: 0, since: w.now, develop: 0, until: w.now + 30000 }
  delete w.damage[id]
  if (old && old.by !== by) {
    const p = w.players[old.by]
    note(p, w.now, mapLabel(tiles[id]) + ' 被 ' + w.lords[by].name + ' 占领。')
    recalc(w, p)
    for (const player of Object.values(w.players))
      for (const t of player.teams) if (t.guard === id && !ally(w, player.id, by)) delete t.guard
  }
  recalc(w, w.players[by])
  if (tiles[id].town) {
    notice(w, w.lords[by].name + ' 攻下了 ' + tiles[id].name + '。')
    updateClaimant(w)
  }
}
export const canOrder = (s: Team) => !!s && !!s.ids.length && !s.order
export function forceOf(w: World, p: Player, i: number, morale = 100, plan?: Plan, defend = false): Force {
  const l = w.lords[p.id],
    s = p.teams[i]
  return {
    name: l.name,
    plan: plan ?? s.plan,
    units: s.ids.map((id, pos) => {
      const { lv, rank, manual, ability, dress } = p.roster[id]
      const equipment = equipped(p, id)
      return {
        id,
        lv,
        rank,
        manual,
        ability,
        dress,
        ...(equipment ? { equipment } : {}),
        hp: divide(s.troops, s.ids.length, pos),
      }
    }),
    buff:
      2 * p.built.college +
      (w.leagues[l.guild]?.tech ?? 0) * 2 +
      p.tech[1] * 3 +
      (defend ? p.built.wall * 8 : 0),
    morale,
  }
}
const guardHP = [0, 530, 870, 1330, 1980, 2840, 3920, 5100, 6550, 8250, 10500]
const guardLv = [0, 1, 2, 4, 6, 10, 14, 18, 23, 28, 34]
export function garrison(w: World, t: Tile, training = false): Force {
  const l = training ? undefined : homeOwner(w, t.id)
  const fort = training ? 0 : (w.land[t.id]?.fort ?? 0)
  const siege = !training && w.damage[t.id]?.recover > w.now
  const lv = l ? clamp(2 + l.hall, 3, 9) : clamp(t.lv + fort, 1, 10)
  const strength = Math.round(
    guardHP[lv] * (t.town && !training ? 1.15 : 1) * (siege ? 0.58 : 1) * (1 + ((w.season - 1) % 3) * 0.04),
  )
  const ids: number[] = []
  const seed = mix(w.seed + t.id * 17 + lv),
    rng = seeded(seed)
  const pool = pools[lv >= 8 ? 2 : lv >= 5 ? 1 : 0]
  while (ids.length < 3) {
    const id = pool[Math.floor(rng() * pool.length)]
    if (!ids.includes(id)) ids.push(id)
  }
  return {
    name: l ? l.name + '城卫' : t.town ? t.name + '守军' : t.kind === '营寨' ? '流寇' : '守备军',
    plan: plans[seed % 3],
    units: ids.map((id, i) => makeUnit(id, divide(strength, 3, i), guardLv[lv], lv >= 7 ? i + 1 : 0)),
    buff: l ? w.players[l.id]?.built.wall * 5 || l.hall * 5 : 0,
    morale: 100,
  }
}
export function defenders(w: World, n: number, attacker: string) {
  const list: { p: Player; i: number }[] = []
  for (const p of Object.values(w.players)) {
    if (ally(w, attacker, p.id) || !ally(w, p.id, w.land[n]?.by)) continue
    p.teams.forEach((t, i) => {
      const onSite = t.guard === n || (t.guard === undefined && w.lords[p.id].home === n)
      if (onSite && !t.order && t.ids.length && t.troops > 0) list.push({ p, i })
    })
  }
  return list.sort((a, b) => b.p.teams[b.i].troops - a.p.teams[a.i].troops)
}
export function assault(p: Player, s: Team, plan: Plan) {
  return (
    34 +
    (plan === '冲车' ? 65 : 0) +
    p.tech[2] * 12 +
    s.ids.reduce(
      (n, id) =>
        n +
        (heroes[id].arm === '盾' ? 19 : 8) +
        (p.roster[id].manual === 6 ? 20 : 0) +
        potency(equipped(p, id), '摧城'),
      0,
    )
  )
}
export function moraleAt(p: Player, cost: number) {
  return clamp(Math.round(103 - cost * 0.48 + p.built.inn * 2), 65, 100)
}
export type Travel = {
  path: number[]
  cost: number
  duration: number
  rations: number
  morale: number
  orders: number
}
export function travel(w: World, p: Player, i: number, to: number, kind: Task): Travel | null {
  const s = p.teams[i],
    l = w.lords[p.id]
  if (!s || !tiles[to] || tiles[to].blocked) return null
  const bases =
    s.guard !== undefined
      ? [s.guard]
      : [
          l.home,
          ...holdings(w, p.id)
            .filter((t) => w.land[t.id].fort || t.town)
            .map((t) => t.id),
        ]
  const best = bases
    .map((b) => route(w, p.id, b, to))
    .filter((o) => !!o)
    .sort((a, b) => a.cost - b.cost)[0]
  if (!best) return null
  const { path, cost } = best
  const fast = s.ids.filter((id) => heroes[id].arm === '骑').length
  const speed = 1 + fast * 0.08 + p.built.inn * 0.07 + p.tech[3] * 0.06
  const duration =
    Math.ceil(((2.6 + cost * 0.33) / speed) * (kind === '侦察' ? 0.55 : 1) + (kind === '屯田' ? 6 : 0)) * 1000
  const rations = Math.ceil((45 + cost * 3 + s.troops * 0.022) * (kind === '侦察' ? 0.25 : 1))
  return { path, cost, duration, rations, morale: moraleAt(p, cost), orders: kind === '屯田' ? 2 : 1 }
}
export function marchIssue(w: World, p: Player, i: number, to: number, kind: Task, r: Travel | null) {
  const s = p.teams[i],
    l = w.lords[p.id],
    claim = w.land[to],
    owner = claim?.by,
    t = tiles[to]
  if (w.finished) return '本季已结算'
  if (!t || t.blocked || !r) return '山河阻隔，无法抵达'
  if (!s || i >= teamLimit(p) || !s.ids.length) return '请先编成部队'
  if (s.order) return '部队在外执行军令'
  if (s.troops < Math.max(100, s.ids.length * 30)) return '兵力不足，请先补兵'
  if (kind === '征战') {
    if (ally(w, p.id, owner)) return '不可进攻己方或同盟领土'
    if (truce(w, p.id, owner)) return '双方已缔结互不侵犯盟约'
    if (owner && claim.until > w.now) return '地块处于休战期'
    if (owner && w.lords[owner].peace > w.now) return '对方尚在保护期'
    if (owner && l.peace > w.now) return '我方尚在保护期，可在主公详情中解除'
    if (!connection(w, p.id, to)) return '需与己方或盟友的领地相邻'
    if (l.lands >= landLimit(p) && !t.town && !homeOwner(w, to)) return '领地已满，请升级太守府或放弃领地'
  }
  if (kind === '驻防' && (!owner || !ally(w, p.id, owner))) return '只能驻守己方与盟友的土地'
  if (kind === '驻防' && s.guard === to) return '部队已在此驻防'
  if ((kind === '扫荡' || kind === '屯田') && (owner !== p.id || to === l.home))
    return '请选择已占领的野外领地'
  if (kind === '屯田' && t.town) return '城关无法屯田'
  if (kind === '侦察' && dist(l.home, to) > 14 && !neighbors[to].some((n) => ally(w, p.id, w.land[n]?.by)))
    return '侦察限主城十四格或前线邻地'
  if (p.orders < r.orders) return '军令不足，每 40 秒恢复一枚'
  if (p.stock.grain < r.rations) return '行军粮草不足'
  return ''
}
export function depart(w: World, p: Player, slot: number, to: number, kind: Task, plan: Plan) {
  const s = p.teams[slot],
    r = travel(w, p, slot, to, kind)
  const err = marchIssue(w, p, slot, to, kind, r)
  rule(!err && r, err)
  pay(p, { grain: r.rations })
  p.orders -= r.orders
  s.plan = plan
  delete s.guard
  s.order = {
    kind,
    plan,
    from: r.path[0],
    to,
    path: r.path,
    cost: r.cost,
    begin: w.now,
    end: w.now + r.duration,
  }
  return s.order
}
function back(w: World, p: Player, s: Team, path: number[], seconds: number) {
  if (!path.length) path = [w.lords[p.id].home]
  delete s.guard
  s.order = {
    kind: '归营',
    from: path[0],
    to: path.at(-1)!,
    path,
    begin: w.now,
    end: w.now + seconds * 1000,
    cost: 0,
    plan: s.plan,
  }
}
export function withdraw(w: World, p: Player, s: Team) {
  const o = s.order
  rule(o?.kind !== '归营', '部队已在归营途中')
  if (o) {
    const n = Math.max(1, Math.ceil(((o.path.length - 1) * (w.now - o.begin)) / (o.end - o.begin)))
    back(w, p, s, o.path.slice(0, n + 1).reverse(), Math.ceil((w.now - o.begin) * 0.00055) + 1)
  } else {
    rule(s.guard !== undefined, '部队已在营中')
    const home = w.lords[p.id].home
    const r = route(w, p.id, s.guard, home)
    back(w, p, s, r?.path ?? [s.guard, home], Math.max(2, Math.ceil((r?.cost ?? 10) * 0.12)))
  }
}
function wounded(p: Player, s: Team, hp: number) {
  const lost = Math.max(0, s.troops - hp)
  s.troops = hp
  const ret = Math.round(lost * (0.28 + p.tech[4] * 0.05))
  p.reserve = Math.min(reserveLimit(p), p.reserve + ret)
  return lost
}
function settle(w: World, p: Player, i: number, o: Order) {
  const t = tiles[o.to],
    s = p.teams[i],
    l = w.lords[p.id],
    own = w.land[t.id]
  const fail = (text: string) => addReport(w, p, { tile: t.id, kind: o.kind, won: false, text })
  if (o.kind === '驻防') {
    if (!ally(w, p.id, own?.by)) return fail('目标已易主，部队归营。')
    s.guard = t.id
    return addReport(w, p, { tile: t.id, kind: o.kind, won: true, text: '部队到达，进入防御状态。' })
  }
  if (o.kind === '侦察') {
    const units = defenders(w, t.id, p.id),
      d = units[0]
    const f = d ? forceOf(w, d.p, d.i, 100, undefined, !!homeOwner(w, t.id)) : garrison(w, t)
    p.intel[t.id] = w.now + intelLife
    record(p, 'scout')
    return addReport(w, p, {
      tile: t.id,
      kind: o.kind,
      won: true,
      recon: f,
      guardCount: units.length,
      text:
        (units.length ? '驻军 ' + units.length + ' 队，首队 ' : '守军 ') +
        f.name +
        ' · ' +
        f.plan +
        '阵 · 兵力 ' +
        troopCount(f) +
        ' · ' +
        f.units.map((u) => heroes[u.id].name + ' Lv.' + u.lv).join('、') +
        '。情报有效三分钟。',
    })
  }
  if (o.kind === '屯田') {
    if (own?.by !== p.id) return fail('目标已易主，屯田取消。')
    const loot = { [t.produce]: harvest(t, own.develop) * 16 }
    grant(p, loot)
    record(p, 'raid')
    return addReport(w, p, {
      tile: t.id,
      kind: o.kind,
      won: true,
      text: '运回一批' + items[t.produce] + '。',
      loot,
    })
  }
  const train = o.kind === '扫荡'
  if (train && own?.by !== p.id) return fail('失去领地，扫荡取消。')
  if (!train) {
    if (ally(w, p.id, own?.by)) return fail('友军已接管目标。')
    if (truce(w, p.id, own?.by)) return fail('双方已缔结互不侵犯盟约，部队归营。')
    if (!connection(w, p.id, t.id)) return fail('补给线被截断，未能作战。')
    if (own && (own.until > w.now || w.lords[own.by].peace > w.now || l.peace > w.now))
      return fail('目标已进入保护期。')
    if (l.lands >= landLimit(p) && !t.town && !homeOwner(w, t.id)) return fail('主城领地已满。')
  }
  const def = train ? undefined : defenders(w, t.id, p.id)[0]
  const city = train ? undefined : homeOwner(w, t.id)
  const left = forceOf(w, p, i, moraleAt(p, o.cost), o.plan)
  const right = def ? forceOf(w, def.p, def.i, 100, undefined, !!city) : garrison(w, t, train)
  const result = fight(left, right, weather(w), t.kind, seeded(mix(w.seed + w.serial * 257 + t.id)))
  const lost = wounded(p, s, result.leftHp)
  const xp = Math.round((16 + t.lv * 17) * (result.win ? 1 : 0.38) * (train ? 1.6 : 1))
  gainXp(p, s.ids, xp)
  let text = '我军损失 ' + lost + ' 兵。'
  if (def) {
    const ds = def.p.teams[def.i]
    const loss = wounded(def.p, ds, result.rightHp)
    gainXp(def.p, ds.ids, Math.ceil(xp * 0.7))
    if (result.win) delete ds.guard
    addReport(w, def.p, {
      tile: t.id,
      defense: true,
      won: !result.win,
      kind: city || t.town ? '守城' : '驻防',
      fight: result,
      text:
        l.name +
        ' 攻击了 ' +
        mapLabel(t) +
        '。我方损失 ' +
        loss +
        ' 兵。' +
        (result.win ? '本队已败退。' : '已击退来敌。'),
      xp: Math.ceil(xp * 0.7),
    })
  }
  const loot: Cost = {}
  if (result.win) {
    record(p, 'victory')
    if (train) {
      loot.coin = 60 * t.lv
      loot.book = 1 + Math.floor(t.lv / 3)
      text += '扫荡完成。'
    } else {
      const siege = assault(p, s, o.plan)
      const leftWall = (w.damage[t.id]?.recover > w.now ? w.damage[t.id].hp : t.wall) - siege
      const remaining = def && defenders(w, t.id, p.id).some((v) => v.p.id !== def.p.id || v.i !== def.i)
      if (remaining) {
        text += '仍有其他部队驻守，请继续进攻。'
      } else if (city) {
        const victim = w.players[city.id]
        for (const k of ['grain', 'wood', 'stone', 'iron', 'coin'] as const) {
          const amount = Math.min(Math.floor(victim.stock[k] * 0.09), 2000)
          victim.stock[k] -= amount
          loot[k] = amount
        }
        city.peace = w.now + 10 * 60000
        if (p.goal?.tile === city.home) delete p.goal
        text += '攻破主城，缴获府库物资。敌方休战十分钟。'
        notice(w, l.name + ' 突破了 ' + city.name + ' 的城防。')
        record(p, 'pvp')
        l.honor += 60
      } else if (t.town && leftWall > 0) {
        w.damage[t.id] = { by: p.id, hp: leftWall, recover: w.now + 300000 }
        text += '城防 -' + siege + '，尚余 ' + leftWall + '。五分钟内继续进攻。'
      } else {
        claim(w, t.id, p.id)
        text += '已占领' + t.name + '。'
        loot[t.produce] = harvest(t) * 3
        loot.badge = t.town ? 20 : 2
        if (own) {
          l.honor += 25
          record(p, 'pvp')
        }
        if (t.kind === '古迹' && !p.relics.includes(t.id)) {
          p.relics.push(t.id)
          loot.seal = 2
          loot.jade = 160
        }
        if (t.kind === '营寨') loot.book = 5
        if (t.town) {
          loot.jade = t.lv * 60
          loot.seal = 2
        }
      }
    }
    grant(p, loot)
  } else text += '整顿兵马，择日再战。'
  // The landholder receives a record even when the fighting was done by an ally or militia.
  if (!train && own && def?.p.id !== own.by) {
    const held = w.land[t.id]?.by === own.by
    const outcome = !result.win
      ? '击退了来敌。'
      : city && city.peace > w.now
        ? '主城被突破，休战十分钟。'
        : held
          ? '前线失利，领地仍在我方。'
          : '已失守。'
    addReport(w, w.players[own.by], {
      tile: t.id,
      defense: true,
      won: !result.win,
      kind: def ? '协防' : '城防',
      fight: result,
      text: l.name + ' 进攻' + mapLabel(t) + '，' + (def ? right.name + ' 协防。' : '') + outcome,
    })
  }
  recalc(w, p)
  return addReport(w, p, { tile: t.id, kind: o.kind, won: result.win, text, fight: result, loot, xp })
}
export function arrive(w: World, p: Player, i: number) {
  const s = p.teams[i],
    o = s.order!
  delete s.order
  if (o.kind === '归营' || w.finished) return
  settle(w, p, i, o)
  if (s.guard === undefined)
    back(w, p, s, o.path.slice().reverse(), Math.max(1, Math.ceil((o.end - o.begin) * 0.00045)))
}
export function stageForce(n: number): Force {
  const [name, names] = stageNames[n]
  const lv = 1 + Math.round(n * 1.38)
  return {
    name,
    plan: plans[n % plans.length],
    buff: Math.floor(n * 0.55),
    morale: 100,
    units: names
      .split(' ')
      .map((k, i) =>
        makeUnit(byName[k], Math.round(280 + n * 62 + n * n * 2.2), lv, n >= 8 ? ((i + n) % 8) + 1 : 0),
      ),
  }
}
// Each encounter has its own terrain and forecast, shared by the briefing and battle engine.
const storyTerrain = [
  '沃野',
  '丘陵',
  '要关',
  '要关',
  '郡城',
  '沃野',
  '渡口',
  '营寨',
  '要关',
  '渡口',
  '沃野',
  '渡口',
  '渡口',
  '丘陵',
  '渡口',
  '林地',
  '林地',
  '丘陵',
  '沃野',
  '郡城',
  '要关',
  '丘陵',
  '渡口',
  '州府',
] as const
const storySky = [
  '晴',
  '雾',
  '雨',
  '风',
  '晴',
  '风',
  '雾',
  '晴',
  '雨',
  '风',
  '晴',
  '风',
  '雨',
  '风',
  '雾',
  '晴',
  '雾',
  '风',
  '晴',
  '雨',
  '雾',
  '晴',
  '风',
  '晴',
] as const
export function stageScene(n: number) {
  return { terrain: storyTerrain[n], weather: storySky[n] }
}
export function challenge(w: World, p: Player, a: Action): Reply {
  rule(!p.command, '当前列传仍在指挥中，请先完成这一战')
  const slot = integer(a.slot, teamLimit(p) - 1),
    s = p.teams[slot],
    n = integer(a.stage, stageNames.length - 1)
  rule(n <= p.stage, '须先通过前置战役')
  rule(canOrder(s) && s.guard === undefined, '请选择营中的部队')
  rule(s.troops >= 100, '请先补充兵力')
  const plan = choice(a.plan, plans)
  const practice = n < p.stage
  const stratagem = a.stratagem === undefined ? 0 : integer(a.stratagem, 2)
  if (!practice) {
    rule(p.orders > 0, '军令不足')
    p.orders--
  }
  s.plan = plan
  const squad = forceOf(w, p, slot, 100, plan)
  const seed = mix(w.serial + 173 * n + w.seed)
  if (a.type === 'commandBegin') {
    p.command = { id: w.serial, stage: n, stratagem, slot, squad, orders: [], seed }
    return { text: '大军就绪，请下令' }
  }
  const { mine, foe, scene, chosen } = battlePlan(n, stratagem, squad, stageForce(n), stageScene(n))
  const fightScene = fight(mine, foe, scene.weather, scene.terrain, seeded(seed))
  return resolveChapter(w, p, n, stratagem, chosen?.name, fightScene)
}

// Commands are stored only as a short list plus the opening snapshot. Recompute with
// the same seed on every action, independent of time, map battles and team changes.
export function previewCommand(post: CommandPost, finish = false) {
  const { mine, foe, scene, chosen } = battlePlan(
    post.stage,
    post.stratagem,
    post.squad,
    stageForce(post.stage),
    stageScene(post.stage),
  )
  const battle = fight(mine, foe, scene.weather, scene.terrain, seeded(post.seed), post.orders, finish)
  return { battle, chosen }
}

export function giveOrder(w: World, p: Player, a: Action): Reply {
  const post = p.command
  rule(post && a.id === post.id && a.round === post.orders.length + 1, '指挥回合已变化，请查看最新战况')
  rule(a.type === 'commandStep' || a.type === 'commandAuto', '未知指令')
  const finish = a.type === 'commandAuto'
  if (!finish) post.orders.push(directive(a.kind, a.target))
  const { battle, chosen } = previewCommand(post, finish)
  if (battle.pending) return { text: '军令已达' }
  delete p.command
  return resolveChapter(w, p, post.stage, post.stratagem, chosen?.name, battle, post.orders)
}

function resolveChapter(
  w: World,
  p: Player,
  n: number,
  stratagem: number,
  proposal: string | undefined,
  fightScene: Battle,
  commands?: Dispatch[],
): Reply {
  const practice = n < p.stage
  const won = fightScene.win
  const loot: Cost = !practice && won ? stageReward(n) : {}
  const merit = grade(fightScene)
  const previousSilk = silkEarned(p)
  const treasure = won ? spoils(p, n, merit, loot) : undefined
  const silk = silkEarned(p) - previousSilk
  if (won) grant(p, loot)
  const xp = practice ? 0 : won ? 90 + 20 * n : 20
  if (!practice) {
    gainXp(
      p,
      fightScene.left.units.map((u) => u.id),
      xp,
    )
    if (won) {
      p.stage++
      p.chapters.push(n)
      record(p, 'victory')
      record(p, 'campaign')
      w.lords[p.id].stage = p.stage
    }
  }
  const text = [
    practice ? '复盘演练' : won ? '破阵告捷' : '暂且休整',
    commands ? '临阵指挥' : '',
    proposal,
    merit ? merit + ' 星' : '',
    treasure ? '获得' + treasure.name : '',
    silk ? '获得绣笺 ×' + silk : '',
    '演武无实际兵损',
  ]
    .filter(Boolean)
    .join(' · ')
  return {
    text,
    report: addReport(w, p, {
      tile: w.lords[p.id].home,
      kind: stageNames[n][0],
      ...(commands ? { commands } : {}),
      merit,
      stratagem,
      ...(treasure ? { treasure: treasure.id } : {}),
      ...(silk ? { silk } : {}),
      won,
      text,
      loot,
      xp,
      fight: fightScene,
    }),
  }
}
