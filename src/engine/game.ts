import { useTreasure } from './treasures'
import { saveDraft } from './drafts'
import { navalAction } from './river'
import {
  words,
  rule,
  integer,
  own,
  type Player,
  type World,
  type Action,
  type Reply,
  type RNG,
} from './types'
import { heroes } from './roster'
import { planOrder } from './expansion'
import { claimVolume } from './albums'
import { shopping } from './recruit'
import { society } from './guild'
import { mustering, prepare } from './accord'
import { advance, sync, nextSeason, availableBases } from './world'
import { challenge, giveOrder } from './war'
import { reward, build, upkeep, organize, educate } from './management'
export { forgeCost, fieldCost, busy, assigned, speedCost, manualGate, reinforce } from './management'
const civic = ['tax', 'trade', 'tech', 'enlistSoldiers', 'buyOrders', 'fort', 'develop', 'release', 'repair']
const military = ['march', 'withdraw', 'lineup', 'fill']
const commerce = ['draw', 'wish', 'buy', 'charge', 'style', 'redeem']
const training = ['train', 'skill', 'rank', 'exchange', 'learn']
function execute(w: World, p: Player, a: Action, random: RNG): Reply {
  const l = w.lords[p.id]
  if (mustering(w)) {
    if (a.type === 'chat' && a.to === 'world' && a.tile === undefined) return society(w, p, a)
    return prepare(w, p.id, a, availableBases(w))
  }
  rule(!w.accord || a.type !== 'charge', '好友约战关闭模拟充值')
  rule(!w.finished || ['nextSeason', 'chat', 'seen', 'profile'].includes(a.type), '本季已结算')
  if (commerce.includes(a.type)) return shopping(p, a, w.now, random)
  if (civic.includes(a.type)) return upkeep(w, p, a)
  if (military.includes(a.type)) return organize(w, p, a)
  if (training.includes(a.type)) return educate(p, a)
  switch (a.type) {
    case 'equip':
    case 'unequip':
    case 'refine':
      return useTreasure(p, a)
    case 'draftSave':
    case 'draftDelete':
      return saveDraft(w, p, a)
    case 'plan':
      return planOrder(w, p, a)
    case 'album':
      return claimVolume(p, a)
    case 'nextSeason':
      return { text: nextSeason(w, p.id) }
    case 'login':
    case 'quest':
      return reward(w, p, a)
    case 'river':
      return navalAction(w, p, a, random)
    case 'commandStep':
    case 'commandAuto':
      return giveOrder(w, p, a)
    case 'commandBegin':
    case 'challenge':
      return challenge(w, p, a)
    case 'build':
    case 'speed':
    case 'cancel':
      return build(w, p, a)
    case 'seen':
      p.seen = p.reports[0]?.id ?? 0
      return { text: '' }
    case 'profile': {
      const name = words(a.name, 10),
        bio = words(a.bio ?? '', 50, 0),
        avatar = integer(a.avatar, heroes.length - 1)
      rule(!Object.values(w.lords).some((v) => v.name === name && v.id !== p.id), '名号已被使用')
      rule(!!p.roster[avatar], '请先获得此武将')
      l.name = name
      l.bio = bio
      l.avatar = avatar
      return { text: '名帖已更新' }
    }
    case 'unprotect':
      rule(l.peace > w.now, '已无保护')
      l.peace = w.now
      return { text: '已解除保护期' }
    default:
      return society(w, p, a)
  }
}
/** Only return a new world after every rule and expense has succeeded. */
export function transact(world: World, id: string, a: Action, now: number, random: RNG) {
  rule(a && typeof a.type === 'string' && a.type.length <= 30, '军令格式有误')
  rule(own(world.players, id) && !world.lords[id].bot, '无权操作该主公')
  const w = structuredClone(world)
  advance(w, now)
  const reply = execute(w, w.players[id], a, random)
  w.serial++
  sync(w)
  return { world: w, reply }
}
