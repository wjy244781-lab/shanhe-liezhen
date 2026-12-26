import { tiles, neighbors, ally, truce, homeOwner } from './map'
import type { World, Player, Action, Reply, CampaignPlan } from './types'
import { integer, choice, rule } from './types'
import { landLimit } from './economy'

export const approaches = ['稳进', '直取'] as const
export type Approach = (typeof approaches)[number]
export type FrontierPlan = {
  target: number
  approach: Approach
  path: number[]
  next?: number
  peak: number
  gates: number
  opponents: number
  need: number
  spare: number
  status: '推进' | '在手' | '阻断'
  reason: string
}

// Conquest is not travel. Each step must open a new adjacent tile.
// All allied footholds are valid sources. Other people's capitals never act as bridges.
export function frontier(w: World, p: Player, goal: CampaignPlan): FrontierPlan {
  const { tile: target, approach } = goal
  const by = p.id,
    l = w.lords[by]
  const spare = Math.max(0, landLimit(p) - l.lands)
  const output: FrontierPlan = {
    target,
    approach,
    path: [],
    peak: 0,
    gates: 0,
    opponents: 0,
    need: 0,
    spare,
    status: '阻断',
    reason: '',
  }
  const blocked = (reason: string): FrontierPlan => ({ ...output, status: '阻断', reason })
  const control = w.land[target]
  if (!tiles[target] || tiles[target].blocked) return blocked('山河阻隔，无法开拓')
  if (ally(w, by, control?.by))
    return { ...output, status: '在手', path: [target], reason: '我方或盟友已占领目标' }
  if (truce(w, by, control?.by)) return blocked('目标受互不侵犯盟约保护')
  const homes = new Set(Object.values(w.lords).map((v) => v.home))
  const sources = Object.entries(w.land)
    .filter(([, land]) => ally(w, by, land.by))
    .map(([i]) => +i)
  const cost = new Int32Array(tiles.length).fill(2147483647)
  const link = new Int32Array(tiles.length).fill(-1)
  const buckets: number[][] = [sources]
  for (const n of sources) cost[n] = 0
  for (let i = 0; i < buckets.length; i++) {
    for (const n of buckets[i] ?? []) {
      if (cost[n] !== i) continue
      if (n === target) {
        const path = []
        for (let a = target; a >= 0; a = link[a]) path.push(a)
        output.path = path.reverse()
        output.next = output.path[1]
        output.status = '推进'
        const rest = output.path.slice(1)
        for (const id of rest) {
          const t = tiles[id]
          if (t.town) output.gates++
          else if (!homes.has(id)) output.need++
          if (w.land[id]) output.opponents++
          output.peak = Math.max(output.peak, t.lv)
        }
        const next = output.next
        if (next !== undefined) {
          const holder = w.land[next]
          if (holder && Math.max(l.peace, w.lords[holder.by].peace, holder.until) > w.now)
            output.reason = '下一站处于保护或休战期'
          else if (!spare && !tiles[next].town && !homes.has(next))
            output.reason = '领地已满，请升级太守府或放弃一块领地'
        }
        return output
      }
      for (const to of neighbors[n]) {
        if (cost[to] <= i) continue
        const tile = tiles[to],
          land = w.land[to]
        if (to !== target && land) {
          if (homes.has(to) || truce(w, by, land.by)) continue
          if (approach === '稳进' || Math.max(l.peace, w.lords[land.by].peace, land.until) > w.now) continue
        }
        const weight = approach === '直取' ? 1 : 12 + tile.lv * tile.lv + Math.ceil(tile.wall / 3)
        const added = i + weight
        if (added >= cost[to]) continue
        cost[to] = added
        link[to] = n
        ;(buckets[added] ??= []).push(to)
      }
    }
  }
  return blocked(approach === '稳进' ? '通道被其他势力阻断，试试直取' : '通道被主城、盟约或保护地阻断')
}
export function planOrder(w: World, p: Player, a: Action): Reply {
  if (a.cancel === true) {
    delete p.goal
    return { text: '已取消目标' }
  }
  const tile = integer(a.tile, tiles.length - 1)
  rule(!tiles[tile].blocked, '险地无法设为目标')
  rule(!ally(w, p.id, w.land[tile]?.by), '目标已在己方或同盟手中')
  const approach = choice(a.approach, approaches)
  p.goal = { tile, approach }
  return { text: '已标记 ' + (homeOwner(w, tile)?.name ?? tiles[tile].name) }
}
