import { throne } from '../engine/map'
import { nearby } from '../engine/counsel'
import { holdings } from '../engine/economy'
import type { Context, Page } from './shared'

export function smartTarget(g: Context) {
  const { w, p, l } = g
  if (g.expansion?.next !== undefined) return g.expansion.next
  return nearby(w, p)[0]?.id ?? l.home
}
export function goTask(g: Context, to: string) {
  if (to === 'target') return g.focus(smartTarget(g))
  if (to === 'throne') return g.focus(throne)
  if (to === 'owned') {
    const tile = holdings(g.w, g.l.id).find((t) => t.id !== g.l.home && !t.town)
    if (!tile) g.toast('请先占领一块相邻的土地')
    return g.focus(tile?.id ?? smartTarget(g))
  }
  if (to === 'town') return g.open('map', { tab: '城关' })
  if (to === 'army') return g.open('team', { tab: '征兵' })
  return g.open(to as Page)
}
