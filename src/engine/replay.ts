import type { Battle, Unit, LandKind, Turn } from './types'
import { heroes, pastSkillNames } from './roster'

/** Position numbers are local to each side, even with fewer than three officers. */
export function deployment(f: Battle): (Unit | undefined)[] {
  return Array.from({ length: 6 }, (_, i) => (i < 3 ? f.left : f.right).units[i % 3])
}
export const isSkill = (t: Turn, u: Unit) =>
  t.title === heroes[u.id].skill || t.title === pastSkillNames[u.id]
export function breakdown(f: Battle, end = f.rounds.length) {
  const units = deployment(f)
  const stats = units.map((u) => ({
    hp: u?.hp ?? 0,
    damage: 0,
    healed: 0,
    suffered: 0,
    absorbed: 0,
    guard: 0,
    shield: 0,
    critical: 0,
    casts: 0,
    defeats: 0,
    controls: 0,
  }))
  // Old reports do not identify the source of ongoing fire. Do not credit it to the victim.
  let unattributed = 0
  for (let i = 0; i < Math.min(end, f.rounds.length); i++) {
    const turn = f.rounds[i],
      a = stats[turn.actor]
    const source = turn.title === '灼烧' ? (turn.source === undefined ? undefined : stats[turn.source]) : a
    if (isSkill(turn, units[turn.actor]!)) a.casts++
    for (const h of turn.hits) {
      const target = stats[h.to]
      target.hp -= h.amt
      if (h.amt > 0) {
        target.suffered += h.amt
        if (source) {
          source.damage += h.amt
          if (target.hp === 0) source.defeats++
        } else unattributed += h.amt
      }
      if (h.crit && source) source.critical++
      if (h.note === '眩晕' && h.to !== turn.actor && source) source.controls++
      if (h.amt < 0) a.healed -= h.amt
      if (h.shield) {
        a.shield += h.shield
        target.guard += h.shield
      }
      if (h.absorbed) {
        target.guard = Math.max(0, target.guard - h.absorbed)
        target.absorbed += h.absorbed
      }
    }
  }
  return { units, stats, unattributed }
}
export function battleground(terrain: LandKind) {
  if (terrain === '林地') return 'war-wood'
  if (terrain === '渡口') return 'war-ford'
  if (['州府', '要关', '郡城', '帝都', '营寨'].includes(terrain)) return 'war-gate'
  if (['矿脉', '丘陵', '古迹'].includes(terrain)) return 'war-highland'
  return 'battle'
}
