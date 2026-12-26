import { integer, rule, choice, type Dispatch } from './types'

export const tactics = [
  { key: 'gather', name: '蓄势', cost: 0, aim: 'free', detail: '本合照常交战，额外积蓄 1 点军势。' },
  {
    key: 'focus',
    name: '集火',
    cost: 1,
    aim: 'enemy',
    detail: '指定一支敌军，本合其防御降低 20%，我军普攻优先攻击它。',
  },
  {
    key: 'defend',
    name: '坚守',
    cost: 1,
    aim: 'ally',
    detail: '所选友军立即获得初始兵力 24% 的护盾。总护盾上限为初始兵力的 55%。',
  },
  {
    key: 'mend',
    name: '救急',
    cost: 2,
    aim: 'ally',
    detail: '为存活的友军恢复初始兵力的 20%，清除灼烧、虚弱与眩晕。',
  },
  {
    key: 'signal',
    name: '督战',
    cost: 2,
    aim: 'ally',
    detail: '所选友军本合速度 +30，解除眩晕，行动时必定施展战法。受制或溃退仍会失去行动。',
  },
  {
    key: 'ignite',
    name: '火矢',
    cost: 3,
    aim: 'enemy',
    detail: '点燃敌军，连续两次行动前各受初始兵力 13% 的伤害。雨天减为 8%，风天提高到 16%。',
  },
] as const

export const maxPoints = 5
export const firstPoints = 2
export function directive(kind: unknown, target: unknown): Dispatch {
  return {
    kind: choice(
      kind,
      tactics.map((t) => t.key),
    ),
    target: integer(target, 5, -1),
  }
}

export function enact(order: Dispatch, points: number) {
  const t = tactics.find((a) => a.key === order.kind)
  rule(t, '所选指令不存在')
  rule(points >= t.cost, '军势不足')
  const { target } = order
  rule(
    t.aim === 'free'
      ? target === -1
      : t.aim === 'ally'
        ? target >= 0 && target < 3
        : target >= 3 && target < 6,
    '指令目标不符',
  )
  return { tactic: t, points: Math.min(maxPoints, points + 1 - t.cost + Number(t.key === 'gather')) }
}
