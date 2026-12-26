import { type Action, type World, type Reply, integer, rule } from './types'
import { spawnOptions, tiles, zones } from './map'
import { nowDay } from './economy'
import { notice } from './guild'
import { newPeace } from './war'

export const mustering = (w: World) => w.mode === 'online' && !!w.accord && w.accord.launched === undefined
export const commanders = (w: World) => Object.values(w.lords).filter((l) => !l.bot)
export function canLaunch(w: World) {
  const roster = commanders(w)
  return mustering(w) && roster.length >= 2 && roster.every((l) => w.accord!.ready.includes(l.id))
}
export function changeSeats(w: World) {
  if (mustering(w)) {
    w.accord!.revision++
    w.accord!.ready = []
  }
}
export function checkRoster(w: World, revision: unknown) {
  rule(mustering(w), '只有约战候场时可操作')
  rule(revision === w.accord!.revision, '席位已有变化，请重新确认')
}
// Server uses this inside the same transaction as the membership update.
export function releaseSeat(w: World, actor: string, target: string, revision: unknown) {
  checkRoster(w, revision)
  const lord = commanders(w).find((l) => l.id === target)
  rule(lord, '此席位已不存在')
  rule(actor === target || actor === w.creator, '只有房主能请离其他主公')
  delete w.land[lord.home]
  delete w.players[target]
  delete w.lords[target]
  w.messages = w.messages.filter((m) => m.from !== target && m.to !== target)
  const others = commanders(w)
  if (!others.length) return true
  if (target === w.creator) w.creator = others[0].id
  changeSeats(w)
  notice(w, lord.name + ' 已离席。' + w.lords[w.creator].name + ' 为房主。')
  return false
}

export function prepare(w: World, id: string, a: Action, vacant: number[]): Reply {
  checkRoster(w, a.revision)
  const c = w.accord!,
    l = w.lords[id]
  switch (a.type) {
    case 'ready': {
      rule(typeof a.value === 'boolean', '请确认就绪状态')
      c.ready = c.ready.filter((v) => v !== id)
      if (a.value) c.ready.push(id)
      return { text: a.value ? '已就绪' : '已取消就绪' }
    }
    case 'chooseBase': {
      const tile = integer(a.tile, tiles.length - 1)
      rule(spawnOptions.includes(tile) && vacant.includes(tile), '该席位已被占用')
      w.land[tile] = { ...w.land[l.home], since: w.now }
      delete w.land[l.home]
      l.home = tile
      changeSeats(w)
      notice(w, l.name + ' 改在' + zones[tiles[tile].zone] + '起兵，请重新就绪。')
      return { text: '已调整起兵地，请全员重新就绪' }
    }
    case 'launch': {
      rule(w.creator === id, '只有房主能鸣鼓开战')
      rule(canLaunch(w), '至少两位主公并且全员就绪才能开战')
      c.launched = w.now
      c.ready = []
      w.start = w.now
      w.aiAt = w.now + 45000
      for (const commander of Object.values(w.lords)) {
        const p = w.players[commander.id]
        p.joinedAt = p.ordersAt = w.now
        p.day = nowDay(w.now)
        commander.peace = commander.bot ? w.now : w.now + newPeace
        w.land[commander.home].since = w.now
        for (const m of p.notes) m.time = w.now
      }
      notice(w, '战鼓已响，诸侯同时起兵。约战关闭模拟充值，开局后不再接受新成员。')
      return { text: '鸣鼓开战' }
    }
    default:
      throw new Error('候场期间不能执行此军令')
  }
}
