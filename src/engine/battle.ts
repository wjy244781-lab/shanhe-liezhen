import { enact, firstPoints } from './directives'
import { potency, statsOf } from './treasures'
import { heroes, arts, bonds, armEdge } from './roster'
import {
  rule,
  type Dispatch,
  type Readiness,
  pick,
  type Unit,
  type Force,
  type Hit,
  type Turn,
  type Plan,
  type Battle,
  type RNG,
  type Weather,
  type LandKind,
} from './types'
export const formations: Record<Plan, string> = {
  锋矢: '前两轮兵刃伤害 +22%，防御 -8%',
  方圆: '全程防御 +18%，行动速度 -12',
  雁行: '谋略和治疗 +20%，弓兵伤害 +8%',
  冲车: '攻城破坏 +65，造成伤害 -8%',
  奇袭: '前两轮速度 +27，暴击率 +12%',
}
export const plans = Object.keys(formations) as Plan[]
export function rating(u: Unit) {
  const h = heroes[u.id],
    additions = statsOf(u.equipment),
    f = 1 + (u.lv - 1) * 0.024 + u.rank * 0.065
  return {
    atk: Math.round(h.atk * f) + additions.atk,
    def: Math.round(h.def * f) + additions.def,
    wit: Math.round(h.wit * f) + additions.wit,
    spd: Math.round(h.spd * (1 + (f - 1) / 2)) + additions.spd,
  }
}
export function forceValue(f: Force) {
  const units = f.units.filter((u) => u.hp > 0)
  const v = units.reduce((n, u) => {
    const { atk, def, wit, spd } = rating(u)
    return (
      n +
      ((u.hp * (Math.max(atk, wit) * 0.5 + def * 0.3 + spd * 0.2)) / 90) *
        (1 + (u.ability - 1) * 0.022 + (u.manual ? 0.09 : 0))
    )
  }, 0)
  return Math.round((v * (1 + f.buff / 100 + bonds(units.map((u) => u.id)).length * 0.055) * f.morale) / 100)
}
export function makeUnit(id: number, hp: number, lv: number, manual = 0): Unit {
  return { id, hp, lv, rank: 0, ability: Math.max(1, Math.ceil(lv / 5)), manual }
}
export function divide(n: number, count: number, i: number) {
  return Math.floor(n / count) + Number(i < n % count)
}
export function troopCount(f: Force) {
  return f.units.reduce((s, u) => s + u.hp, 0)
}
export function fight(
  left: Force,
  right: Force,
  weather: Weather,
  terrain: LandKind,
  random: RNG,
  commands?: readonly Dispatch[],
  finish = false,
): Battle {
  let points = firstPoints
  const teams = [left, right]
  const fighters = teams.flatMap((team, side) => {
    const bond = bonds(team.units.map((u) => u.id)).length
    return team.units.map((u, pos) => {
      const h = heroes[u.id],
        stats = rating(u),
        t = team.plan
      const terrainBoost =
        (h.arm === '骑' && terrain === '沃野') ||
        (h.arm === '弓' && terrain === '林地') ||
        (h.arm === '枪' && terrain === '渡口') ||
        (h.arm === '盾' && ['丘陵', '要关', '州府', '帝都', '郡城'].includes(terrain))
      const f =
        (team.morale / 100) *
        (1 + team.buff / 100 + 0.055 * bond + (terrainBoost ? 0.09 : 0)) *
        (t === '冲车' ? 0.92 : 1)
      const defense = t === '方圆' ? 1.18 : t === '锋矢' ? 0.92 : 1
      const swift = stats.spd + (u.manual === 4 ? 22 : 0) - (t === '方圆' ? 12 : 0)
      return {
        ...u,
        ...stats,
        side,
        pos,
        f,
        defense,
        swift,
        t,
        h,
        max: u.hp,
        index: side * 3 + pos,
        stun: 0,
        fire: 0,
        burn: 0,
        burningFrom: undefined as number | undefined,
        weak: 0,
        guard: 0,
        boost: 0,
        exposed: 0,
        saved: false,
      }
    })
  })
  type F = (typeof fighters)[number]
  const living = (side: number) => fighters.filter((u) => u.side === side && u.hp > 0)
  const low = (arr: F[]) => arr.reduce((a, b) => (a.hp / a.max <= b.hp / b.max ? a : b))
  const strong = (arr: F[]) => arr.reduce((a, b) => (a.hp >= b.hp ? a : b))
  const fastest = (arr: F[]) => arr.reduce((a, b) => (a.swift >= b.swift ? a : b))
  const turns: Turn[] = []
  const both = () => living(0).length > 0 && living(1).length > 0
  let round = 0
  const speed = (a: F) => a.swift + (round < 3 ? potency(a.equipment, '先机') + (a.t === '奇袭' ? 27 : 0) : 0)
  function event(a: F, title: string, hits: Hit[], source?: number) {
    if (hits.length)
      turns.push({ round, actor: a.index, title, hits, ...(source === undefined ? {} : { source }) })
  }
  function restore(target: F, amount: number): Hit {
    const actual = Math.max(0, Math.min(Math.round(amount), target.max - target.hp))
    target.hp += actual
    return { to: target.index, amt: -actual, note: actual ? '恢复' : '已满' }
  }
  function guard(target: F, amount: number): Hit {
    const inc = Math.max(0, Math.min(Math.round(amount), Math.floor(target.max * 0.55) - target.guard))
    target.guard += inc
    return { to: target.index, amt: 0, shield: inc, note: '护盾' }
  }
  function wound(target: F, raw: number, note = '', crit = false): Hit {
    let amount = Math.max(
      1,
      Math.round(raw * (target.manual === 3 ? 0.86 : 1) * (1 - potency(target.equipment, '坚壁'))),
    )
    const absorbed = Math.min(target.guard, amount)
    target.guard -= absorbed
    amount -= absorbed
    if (amount >= target.hp && !target.saved && target.manual === 8) {
      amount = Math.max(0, target.hp - Math.max(1, Math.round(target.max * 0.15)))
      note = '不屈'
      target.saved = true
    }
    const real = Math.min(target.hp, amount)
    target.hp -= real
    return {
      to: target.index,
      amt: real,
      ...(absorbed ? { absorbed } : {}),
      crit,
      note: target.hp === 0 ? '溃退' : note || (absorbed ? '格挡' : ''),
    }
  }
  for (round = 1; round <= 10 && both(); round++) {
    // Stop before consuming any randomness from a round that has not been ordered yet.
    if (commands && round > commands.length && !finish) break
    let focus: F | undefined
    let signal: F | undefined
    if (commands && round <= commands.length) {
      const order = commands[round - 1]
      const { tactic, points: next } = enact(order, points)
      points = next
      const lead = living(0)[0]
      const target = fighters.find((u) => u.index === order.target && u.hp > 0)
      if (order.kind !== 'gather') {
        rule(target, '该位置无可用部队')
        const title = '令·' + tactic.name
        switch (order.kind) {
          case 'focus':
            focus = target
            event(lead, title, [{ to: target.index, amt: 0, note: '集火' }])
            break
          case 'defend':
            event(lead, title, [guard(target, target.max * 0.24)])
            break
          case 'mend':
            target.fire = 0
            target.stun = 0
            target.weak = 0
            event(lead, title, [restore(target, target.max * 0.2)])
            break
          case 'signal':
            target.stun = 0
            signal = target
            event(lead, title, [{ to: target.index, amt: 0, note: '督战' }])
            break
          case 'ignite': {
            const fire = target.max * (weather === '雨' ? 0.08 : weather === '风' ? 0.16 : 0.13)
            if (!target.fire || target.burn <= fire) {
              target.burningFrom = lead.index
              target.burn = fire
            }
            target.fire = 2
            event(lead, title, [{ to: target.index, amt: 0, note: '灼烧' }])
            break
          }
        }
      }
    }
    const sequence = fighters
      .filter((a) => a.hp > 0)
      .map((a) => ({ a, initiative: speed(a) + (a === signal ? 30 : 0) + random() * 10 }))
      .sort((x, y) => y.initiative - x.initiative)
    for (const { a } of sequence) {
      if (!both()) break
      if (a.hp <= 0) continue
      if (a.fire > 0) {
        a.fire--
        event(a, '灼烧', [wound(a, a.burn, '灼烧')], a.burningFrom)
        if (!a.hp) continue
      }
      if (a.manual === 5 && a.hp < a.max) event(a, '济军', [restore(a, a.max * 0.04)])
      if (a.stun > 0) {
        a.stun--
        event(a, '受制', [{ to: a.index, amt: 0, note: '眩晕' }])
        continue
      }
      const allies = living(a.side),
        enemies = () => living(1 - a.side)
      const foe = enemies(),
        front = foe[0],
        back = foe.at(-1)!
      const hits: Hit[] = []
      const proc =
        a === signal ||
        (round === 1 && a.manual === 4) ||
        random() < 0.35 + 0.025 * a.ability + (a.pos === 1 ? 0.045 : 0) + potency(a.equipment, '妙算')
      const skill = proc ? arts[a.h.art].kind : 'basic'
      const power =
        (proc ? 1 + (a.ability - 1) * 0.06 : 1) *
        a.f *
        (a.boost >= round ? 1.16 : 1) *
        (a.weak > 0 ? 0.54 : 1)
      const base = (a.hp * 0.105 + a.max * 0.08 + 10) * power
      const support = base * (a.wit / 98) * (a.t === '雁行' ? 1.2 : 1) * (a.manual === 2 ? 1.16 : 1)
      const benefit = 1 + potency(a.equipment, '济世')
      const heal = (target: F, amount: number) => restore(target, amount * benefit)
      const shield = (target: F, amount: number) => guard(target, amount * benefit)
      const hit = (victim: F | undefined, mult: number, magic = false, note = '') => {
        if (!victim || victim.hp <= 0) return 0
        const crit = random() < 0.06 + (a.t === '奇袭' && round <= 2 ? 0.12 : 0) + (a.manual === 7 ? 0.1 : 0)
        const edge = armEdge[a.h.arm] === victim.h.arm ? 1.22 : armEdge[victim.h.arm] === a.h.arm ? 0.85 : 1
        const strat = magic
          ? (a.t === '雁行' ? 1.2 : 1) * (a.manual === 2 ? 1.16 : 1)
          : (a.t === '锋矢' && round < 3 ? 1.22 : 1) * (a.manual === 1 ? 1.16 : 1)
        const off = magic ? a.wit : a.atk
        const def =
          (magic ? victim.wit * 0.65 + victim.def * 0.35 : victim.def) *
          (victim === focus ? 0.8 : 1) *
          (victim.exposed >= round ? 0.73 : 1) *
          victim.defense *
          (victim.pos === 0 ? 1.09 : 1)
        const bow =
          a.h.arm === '弓'
            ? (weather === '风' ? 1.15 : weather === '雾' ? 0.89 : 1) * (a.t === '雁行' ? 1.08 : 1)
            : 1
        const raw =
          base *
          mult *
          (round <= 2 ? 1 + potency(a.equipment, '破军') : 1) *
          ((off + 26) / (def + 30)) ** 1.32 *
          (0.91 + random() * 0.18) *
          (crit ? 1.48 : 1) *
          strat *
          edge *
          bow
        const result = wound(victim, raw, note || (edge > 1 ? '克制' : ''), crit)
        hits.push(result)
        return result.amt
      }
      const rain = weather === '雨' && a.manual !== 6 ? 0.66 : 1
      const ignite = (e: F, amount: number) => {
        if (!e.fire || e.burn <= amount) {
          e.burn = amount
          e.burningFrom = a.index
        }
        e.fire = 2
      }
      switch (skill) {
        case 'pierce':
          hit(back, 1.85)
          break
        case 'sweep':
          foe.slice(0, 2).forEach((e) => hit(e, e.hp < e.max / 2 ? 1.37 : 0.99))
          break
        case 'stun':
          front.stun = 1
          foe.slice(0, 2).forEach((e) => hit(e, 0.78, true, e === front ? '眩晕' : ''))
          break
        case 'volley':
          for (let i = 0; i < 3 && enemies().length; i++) hit(pick(enemies(), random), 0.76)
          break
        case 'rally':
          allies.forEach((e) => {
            e.boost = round + 1
            hits.push({ to: e.index, amt: 0, note: '振奋' })
          })
          hit(front, 1.16, true)
          break
        case 'fire':
          foe.forEach((e) => {
            hit(e, 0.55 * rain, true, '灼烧')
            ignite(e, support * 0.22 * rain)
          })
          break
        case 'duel':
          a.exposed = round + 1
          hit(front, 1.21)
          hit(enemies()[0], 1.17)
          break
        case 'weaken':
          back.weak = 2
          hit(back, 1.56, true, '虚弱')
          break
        case 'heal':
          allies.forEach((e) => {
            e.fire = 0
            hits.push(heal(e, support * 0.66))
          })
          hit(front, 0.5, true)
          break
        case 'guard':
          allies.forEach((e) => hits.push(shield(e, support * 0.45)))
          hit(front, 0.76, true)
          break
        case 'storm':
          foe.forEach((e) => hit(e, 0.54 + 0.075 * round, true))
          break
        case 'crush':
          front.stun = 1
          front.exposed = round + 1
          hit(front, 1.38, false, '眩晕')
          break
        case 'hunt': {
          const u = low(foe)
          hit(u, 1.8)
          if (u.hp === 0) hit(enemies()[0], 1.3)
          break
        }
        case 'raid':
          foe.slice(-2).forEach((e) => hit(e, 0.58 + speed(a) / 215))
          break
        case 'drain': {
          const n = hit(front, 1.45, true)
          hits.push(heal(low(allies), n * 0.64))
          break
        }
        case 'break':
          front.exposed = round + 2
          hit(front, 0.84, false, '破甲')
          hit(foe[1] ?? front, 1.1)
          break
        case 'support': {
          const u = low(allies)
          u.stun = u.weak = u.fire = 0
          hits.push(heal(u, support * 1.08), shield(u, support * 0.63))
          hit(front, 0.56, true)
          break
        }
        case 'block':
          hits.push(shield(a, base * 0.94))
          hit(strong(foe), 1.39)
          break
        case 'flank':
          hit(front, 1)
          hit(back, 1.07)
          if (front === back) hit(front, 0.43)
          break
        case 'cleanse': {
          const target = low(allies)
          allies.forEach((u) => {
            u.stun = u.fire = u.weak = u.exposed = 0
            hits.push(heal(u, support * 0.48))
          })
          hits.push(shield(target, support * 0.61))
          break
        }
        case 'ballista':
          for (let i = 0; i < 3 && enemies().length; i++) {
            const e = strong(enemies())
            if (i === 2) e.exposed = Math.max(e.exposed, round + 1)
            hit(e, 0.68, false, i === 2 ? '破甲' : '')
          }
          break
        case 'feint':
          front.weak = Math.max(1, front.weak)
          back.stun = 1
          hit(front, 0.61, true, '虚弱')
          hit(back, 0.77, true, '眩晕')
          break
        case 'remedy':
          for (let i = 0; i < 2; i++) {
            const u = low(allies)
            u.fire = 0
            hits.push(heal(u, support * (i ? 0.71 : 1.17)))
          }
          break
        case 'flood':
          allies.forEach((u) => {
            u.fire = 0
          })
          foe.forEach((e) => hit(e, weather === '雨' || terrain === '渡口' ? 0.85 : 0.66, true, '水攻'))
          break
        case 'capture': {
          const u = foe.find((e) => e.pos === 1) ?? front
          hit(u, 1.63)
          if (u.stun || u.exposed >= round || u.weak) hit(u, 1.14, false, '追击')
          break
        }
        case 'drum':
          allies.forEach((u) => {
            u.stun = 0
            u.boost = round + 1
            hits.push({ to: u.index, amt: 0, note: '振奋' })
          })
          hits.push(shield(allies[0], support * 0.51))
          hit(front, 0.68, true)
          break
        case 'fury':
          hit(front, 1.35 + 1.49 * (1 - a.hp / a.max))
          hits.push(shield(a, base * 0.49))
          break
        case 'divine': {
          const u = strong(foe)
          u.boost = 0
          u.weak = Math.max(1, u.weak)
          hit(u, 1.14, true, '虚弱')
          hits.push(heal(low(allies), support * 0.64))
          break
        }
        case 'patrol':
          hits.push(shield(allies[0], base * 0.72))
          if (allies.length > 1) hits.push(shield(allies.at(-1)!, base * 0.56))
          hit(front, 0.98)
          break
        case 'brand': {
          const burning = back.fire > 0
          hit(back, (burning ? 2.36 : 1.3) * rain, true, burning ? '引爆' : '灼烧')
          if (burning) back.fire = 0
          else ignite(back, support * 0.28 * rain)
          break
        }
        case 'snare': {
          const e = fastest(foe)
          e.weak = Math.max(e.weak, 1)
          const deep = weather === '雨' || terrain === '渡口'
          if (deep) e.stun = 1
          hit(e, 1.35, true, deep ? '眩晕·虚弱' : '虚弱')
          break
        }
        case 'shatter': {
          const e = foe.reduce((u, v) => (u.guard >= v.guard ? u : v))
          const shielded = e.guard > 0
          hit(e, shielded ? 2.6 : 1.6, false, shielded ? '碎壁·破甲' : '破甲')
          e.exposed = Math.max(e.exposed, round + 1)
          break
        }
        case 'falcon': {
          hit(fastest(foe), 0.95)
          if (enemies().length) hit(low(enemies()), 1.02, false, '追射')
          if (weather === '风' && enemies().length) hit(low(enemies()), 0.62, false, '乘风')
          break
        }
        case 'relief': {
          const e = allies.reduce((u, v) => (u.max - u.hp >= v.max - v.hp ? u : v))
          const critical = e.hp < e.max / 2
          e.weak = 0
          hits.push(heal(e, support * 1.59))
          if (critical) hits.push(shield(e, support * 0.77))
          break
        }
        case 'rampart': {
          const fortified = ['丘陵', '要关', '郡城', '州府', '帝都'].includes(terrain)
          for (const e of allies) hits.push(shield(e, base * (fortified ? 0.53 : 0.35)))
          hit(front, 0.96)
          break
        }
        case 'borrow': {
          const e = foe.find((u) => u.boost >= round)
          const recipient = strong(allies)
          if (e) e.boost = 0
          hit(e ?? front, e ? 2.12 : 1.25, true, e ? '夺势' : '')
          recipient.boost = round + 1
          hits.push({ to: recipient.index, amt: 0, note: '振奋' })
          break
        }
        case 'basic':
          hit(a.side === 0 && focus?.hp ? focus : a.manual === 7 ? back : front, 1, a.wit > a.atk + 10)
      }
      if (a.weak > 0) a.weak--
      event(a, proc ? a.h.skill : '普攻', hits)
    }
  }
  const hp = (side: number) => living(side).reduce((n, u) => n + u.hp, 0)
  const leftHp = hp(0),
    rightHp = hp(1)
  const pending = commands && !finish && both() && round <= 10
  if (commands) rule(round > commands.length, '战斗已经结束')
  if (pending) {
    const status: Readiness = {
      round,
      points,
      positions: fighters.map((u) => ({
        index: u.index,
        hp: u.hp,
        guard: u.guard,
        bad: u.hp
          ? [
              u.stun ? '眩晕' : '',
              u.fire ? '灼烧×' + u.fire : '',
              u.weak ? '虚弱' : '',
              u.exposed >= round ? '破绽' : '',
            ].filter(Boolean)
          : [],
        good: u.hp ? [u.guard ? '护盾 ' + u.guard : '', u.boost >= round ? '振奋' : ''].filter(Boolean) : [],
      })),
    }
    return {
      left,
      right,
      weather,
      terrain,
      rounds: turns,
      leftHp,
      rightHp,
      win: false,
      reason: '等待军令',
      pending: status,
    }
  }
  const win =
    leftHp > 0 &&
    (rightHp === 0 || leftHp / Math.max(1, troopCount(left)) > rightHp / Math.max(1, troopCount(right)))
  return {
    left,
    right,
    weather,
    terrain,
    rounds: turns,
    leftHp,
    rightHp,
    win,
    reason: !leftHp || !rightHp ? '全军溃退' : '十合已尽，按剩余兵力比例裁定',
  }
}
