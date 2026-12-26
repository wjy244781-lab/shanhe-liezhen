import { equipped, potency } from './treasures'
import { forceValue, plans, rating } from './battle'
import { assault, forceOf } from './war'
import { officerLimit } from './economy'
import { heroes, bonds } from './roster'
import {
  choice,
  integer,
  rule,
  words,
  type Action,
  type Plan,
  type Player,
  type Reply,
  type World,
  type Lineup,
} from './types'
export const maxDrafts = 8
export function saveDraft(w: World, p: Player, a: Action): Reply {
  const drafts = (p.drafts ??= [])
  if (a.type === 'draftDelete') {
    const key = integer(a.key, w.serial)
    const pos = drafts.findIndex((d) => d.key === key)
    rule(pos >= 0, '此阵容已移除')
    drafts.splice(pos, 1)
    return { text: '已从阵容簿移除' }
  }
  rule(drafts.length < maxDrafts, '阵容簿已满')
  const title = words(a.title, 10)
  rule(
    drafts.every((d) => d.title !== title),
    '阵容名称已用',
  )
  rule(Array.isArray(a.ids) && a.ids.length > 0 && a.ids.length <= 3, '请编入一到三名武将')
  const ids = a.ids.map((i) => integer(i, heroes.length - 1))
  rule(ids.every((i) => p.roster[i]) && new Set(ids).size === ids.length, '尚未获得或重复的武将')
  const plan = choice(a.plan, plans)
  drafts.unshift({ key: w.serial, title, ids, plan })
  return { text: '阵容已存入「' + title + '」' }
}
export function previewDraft(w: World, p: Player, slot: number, draft: Lineup) {
  const taken = draft.ids.find((id) => p.teams.some((s, i) => i !== slot && s.ids.includes(id)))
  const cap = draft.ids.reduce((n, id) => n + officerLimit(p, id), 0)
  const troops = Math.min(cap, Math.floor(p.reserve + p.teams[slot].troops))
  const teams = [...p.teams]
  teams[slot] = { ids: draft.ids, plan: draft.plan, troops }
  const f = forceOf(w, { ...p, teams }, slot)
  return {
    blocked: taken !== undefined ? heroes[taken].name + '已在他军' : '',
    cap,
    troops,
    score: forceValue(f),
    siege: assault(p, teams[slot], draft.plan),
    links: bonds(draft.ids),
  }
}

export const roles: Record<Plan, string> = {
  锋矢: '兵刃强攻',
  方圆: '前军固守',
  雁行: '弓谋协同',
  冲车: '攻城破壁',
  奇袭: '先手突击',
}

// Rank each position independently before enumerating combinations. Ten candidates
// per position keep the search bounded even when all six hundred heroes are owned.
export function suggest(p: Player, slot: number, anchor?: number): Lineup[] {
  const busy = new Set(p.teams.flatMap((t, i) => (i === slot ? [] : t.ids)))
  const available = Object.keys(p.roster)
    .map(Number)
    .filter((id) => !busy.has(id))
  if (!available.length || (anchor !== undefined && !available.includes(anchor))) return []
  const stats = available.map((id) => {
    const o = p.roster[id],
      h = heroes[id],
      cap = officerLimit(p, id)
    const equipment = equipped(p, id)
    const { atk, def, wit, spd } = rating({ id, hp: cap, ...o, equipment })
    const base =
      (0.52 * Math.max(atk, wit) + 0.34 * def + 0.14 * spd) * (1 + o.ability * 0.022 + (o.manual ? 0.09 : 0))
    const main = h.role === '谋略' || h.role === '辅佐' ? wit : atk
    const utility: Record<Plan, number> = {
      锋矢: atk * 0.46 + (h.role === '骁勇' ? 12 : 0),
      方圆: def * 0.42 + (h.role === '辅佐' ? 14 : 0),
      雁行: wit * 0.4 + (h.arm === '弓' ? 18 : 0),
      冲车: (h.arm === '盾' ? 36 : 0) + (o.manual === 6 ? 56 : 0) + potency(equipment, '摧城') * 2,
      奇袭: spd * 0.43 + atk * 0.1 + (o.manual === 4 ? 14 : 0),
    }
    return {
      id,
      cap,
      base,
      utility,
      position: [
        def * 0.32 + (h.arm === '盾' ? 8 : 0),
        main * 0.22 + o.ability * 1.5,
        (h.role === '辅佐' ? 14 : 0) + main * 0.17,
      ],
    }
  })
  return plans.map((plan) => {
    const size = Math.min(3, available.length)
    const options = Array.from({ length: size }, (_, pos) =>
      stats
        .filter((h) => anchor === undefined || (pos === 0 ? h.id === anchor : h.id !== anchor))
        .map((h) => ({ id: h.id, value: (h.base + h.utility[plan] + h.position[pos]) * Math.sqrt(h.cap) }))
        .sort((a, b) => b.value - a.value || a.id - b.id)
        .slice(0, 10),
    )
    let best = -1,
      chosen: number[] = []
    const candidates: number[] = []
    function step(value: number) {
      if (candidates.length === size) {
        const weight = value * (1 + bonds(candidates).length * 0.055)
        if (weight > best) {
          chosen = [...candidates]
          best = weight
        }
        return
      }
      for (const c of options[candidates.length]) {
        if (candidates.includes(c.id)) continue
        candidates.push(c.id)
        step(value + c.value)
        candidates.pop()
      }
    }
    step(0)
    return { ids: chosen, plan }
  })
}
