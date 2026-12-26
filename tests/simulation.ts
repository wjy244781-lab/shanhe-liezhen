import { advance, createWorld, addPlayer, sync } from '../src/engine/world'
import { transact } from '../src/engine/game'
import { seeded, type Action, type World, type Plan, type Task } from '../src/engine/types'
export const epoch = Date.UTC(2026, 11, 26, 8, 0, 0)
export class Play {
  w: World
  random = seeded(480)
  constructor(seed = 718, others: string[] = []) {
    this.w = createWorld('lord', '明川', epoch, seed, others.length ? 'online' : 'solo')
    for (const user of others) addPlayer(this.w, user, '太守' + user)
    sync(this.w)
  }
  get p() {
    return this.w.players.lord
  }
  get l() {
    return this.w.lords.lord
  }
  act(a: Action, id = 'lord') {
    const { world, reply } = transact(this.w, id, a, this.w.now, this.random)
    this.w = world
    return reply
  }
  wait(ms: number) {
    advance(this.w, this.w.now + ms)
  }
  march(tile: number, kind: Task = '征战', plan: Plan = '锋矢', slot = 0) {
    this.act({ type: 'march', tile, slot, plan, kind })
    const o = this.p.teams[slot].order!
    this.wait(o.end - this.w.now)
    const back = this.p.teams[slot].order
    if (back?.kind === '归营') this.wait(back.end - this.w.now)
    return this.p.reports[0]
  }
}
