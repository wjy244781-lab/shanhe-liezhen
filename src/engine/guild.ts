import { tiles, ally } from './map'
import {
  rule,
  integer,
  words,
  type World,
  type Guild,
  type Player,
  type Action,
  type Reply,
  type Letter,
} from './types'
import { pay, record } from './economy'
export function note(p: Player, time: number, text: string) {
  p.notes.unshift({ time, text })
  p.notes = p.notes.slice(0, 60)
}
export function notice(w: World, text: string) {
  w.notices.unshift({ time: w.now, text })
  w.notices = w.notices.slice(0, 48)
}
export const guildMembers = (w: World, id: string) =>
  Object.values(w.lords).filter((l) => l.guild === id && !!id)
export const guildPower = (w: World, id: string) => guildMembers(w, id).reduce((s, l) => s + l.power, 0)
export const guildCost = (g: Guild) => (1 + g.tech) * 1500
export const isOfficer = (g: Guild, id: string) => g.owner === id || g.deputies.includes(id)
export function form(w: World, owner: string, name: string): Guild {
  const id = 'g' + w.serial++
  const g = (w.leagues[id] = {
    id,
    owner,
    name,
    notice: '盟友可借地出征，合兵攻城。',
    targetAt: 0,
    funds: 0,
    tech: 0,
    friends: [],
    offers: [],
    open: true,
    pending: [],
    deputies: [],
    record: {},
  })
  w.lords[owner].guild = id
  return g
}
function removeMember(w: World, id: string) {
  const l = w.lords[id],
    g = w.leagues[l.guild]
  if (!g) return
  g.deputies = g.deputies.filter((v) => v !== id)
  l.guild = ''
  if (g.owner === id) {
    const next = guildMembers(w, g.id).sort((a, b) => Number(a.bot) - Number(b.bot) || b.power - a.power)[0]
    if (next) g.owner = next.id
    else {
      for (const other of Object.values(w.leagues)) {
        other.friends = other.friends.filter((s) => s !== g.id)
        other.offers = other.offers.filter((s) => s !== g.id)
      }
      delete w.leagues[g.id]
    }
  }
  for (const p of Object.values(w.players))
    for (const t of p.teams) {
      if (t.guard !== undefined && !ally(w, p.id, w.land[t.guard]?.by)) delete t.guard
    }
}
function join(w: World, id: string, g: Guild) {
  rule(!w.lords[id].guild, '已有同盟')
  rule(guildMembers(w, g.id).length < 8, '该同盟人数已满')
  w.lords[id].guild = g.id
  for (const l of Object.values(w.leagues)) l.pending = l.pending.filter((m) => m !== id)
  if (w.lords[g.owner].bot && !w.lords[id].bot) {
    g.owner = id
    g.deputies = []
  }
  note(w.players[id], w.now, '你已加入「' + g.name + '」。')
  notice(w, w.lords[id].name + ' 加入了「' + g.name + '」。')
}
export function canRead(w: World, id: string, m: Letter) {
  return m.to === 'world' || m.to === w.lords[id].guild || m.to === id || m.from === id
}
function letter(w: World, id: string, to: string, text: string, tile?: number) {
  const msg: Letter = { id: w.serial++, from: id, to, time: w.now, text, tile }
  w.messages.push(msg)
  if (w.messages.length > 350) w.messages.splice(0, w.messages.length - 350)
}
export function society(w: World, p: Player, a: Action): Reply {
  const id = p.id,
    l = w.lords[id],
    g = w.leagues[l.guild]
  const target = typeof a.target === 'string' ? a.target : ''
  const person = Object.values(w.lords).find((o) => o.id === target)
  const group = Object.values(w.leagues).find((o) => o.id === target)
  switch (a.type) {
    case 'chat': {
      const text = words(a.text, 140, 1, 'NFC'),
        to = words(a.to, 48)
      rule(
        to === 'world' ||
          to === l.guild ||
          !!Object.values(w.lords).find((o) => o.id === to && !o.bot && o.id !== id),
        '不可向此人发送',
      )
      rule(!w.messages.some((m) => m.from === id && m.time > w.now - 800), '稍后再发言')
      const pos = a.tile === undefined ? undefined : integer(a.tile, tiles.length - 1)
      letter(w, id, to, text, pos)
      return { text: '' }
    }
    case 'found': {
      rule(!l.guild, '请先退出已有同盟')
      const name = words(a.name, 8, 2)
      rule(!Object.values(w.leagues).some((v) => v.name === name), '同盟名称已被使用')
      pay(p, { coin: 800 })
      form(w, id, name)
      for (const guild of Object.values(w.leagues)) guild.pending = guild.pending.filter((m) => m !== id)
      notice(w, l.name + ' 创立了「' + name + '」。')
      return { text: '同盟已成立' }
    }
    case 'join': {
      rule(!l.guild && group, '无法申请该同盟')
      if (group.open) {
        join(w, id, group)
        return { text: '已加入 ' + group.name }
      }
      rule(!group.pending.includes(id), '已提交申请')
      group.pending.push(id)
      note(w.players[group.owner], w.now, l.name + ' 申请加入同盟。')
      return { text: '已递交申请' }
    }
  }
  rule(g, '请先加入同盟')
  switch (a.type) {
    case 'leave':
      removeMember(w, id)
      return { text: '已退出同盟' }
    case 'donate': {
      const amount = integer(a.n, 2000, 200)
      rule(amount % 200 === 0, '捐献数额须为 200 的倍数')
      pay(p, { coin: amount })
      g.funds += amount
      g.record[id] = (g.record[id] ?? 0) + amount
      p.stock.badge += amount / 200
      record(p, 'donate')
      return { text: '捐献成功，获得功勋 ' + amount / 200 }
    }
    case 'enlist': {
      rule(person?.bot && !person.guild && g.owner === id, '只可邀请未结盟的诸侯')
      pay(p, { coin: 1200 })
      join(w, target, g)
      return { text: '已招揽 ' + person.name }
    }
  }
  rule(isOfficer(g, id), '需要同盟管理权限')
  switch (a.type) {
    case 'guildPolicy':
      g.open = a.open === true
      g.notice = words(a.notice, 100, 0)
      return { text: '盟务已更新' }
    case 'review': {
      rule(person && g.pending.includes(target), '申请已失效')
      if (a.allow === true) join(w, target, g)
      else g.pending = g.pending.filter((a) => a !== target)
      return { text: '申请已处理' }
    }
    case 'mark': {
      if (a.tile === undefined) {
        delete g.target
        g.targetAt = 0
        return { text: '集结已取消' }
      }
      const n = integer(a.tile, tiles.length - 1)
      rule(!tiles[n].blocked, '不可在此集结')
      g.target = n
      const minutes = integer(a.minutes ?? 1, 120)
      g.targetAt = w.now + minutes * 60000
      letter(w, id, g.id, '号令全盟，' + (minutes ? minutes + ' 分钟后' : '立即') + '集结于此。', n)
      return { text: '已发布集结令' }
    }
    case 'guildTech': {
      rule(g.tech < 10 && g.funds >= guildCost(g), '同盟资金不足或科技已满')
      g.funds -= guildCost(g)
      g.tech++
      return { text: '同盟科技升至 ' + g.tech + ' 级' }
    }
    case 'treaty': {
      rule(group && group.id !== g.id, '无法与此盟议和')
      if (g.friends.includes(group.id)) {
        g.friends = g.friends.filter((n) => n !== group.id)
        group.friends = group.friends.filter((n) => n !== g.id)
        notice(w, g.name + ' 与 ' + group.name + ' 终止了互不侵犯盟约。')
        return { text: '已解除盟约' }
      }
      if (g.offers.includes(group.id) || w.lords[group.owner].bot) {
        g.offers = g.offers.filter((s) => s !== group.id)
        group.offers = group.offers.filter((s) => s !== g.id)
        g.friends.push(group.id)
        group.friends.push(g.id)
        notice(w, g.name + ' 与 ' + group.name + ' 订立互不侵犯盟约。')
        return { text: '已缔结盟约' }
      }
      rule(!group.offers.includes(g.id), '已发出盟约邀请')
      group.offers.push(g.id)
      note(w.players[group.owner], w.now, g.name + ' 邀请我盟缔结互不侵犯盟约。')
      return { text: '已送出盟书' }
    }
    case 'decline': {
      rule(group, '无此同盟')
      g.offers = g.offers.filter((n) => n !== group.id)
      group.offers = group.offers.filter((n) => n !== g.id)
      return { text: '已撤销盟书' }
    }
  }
  rule(g.owner === id && person && person.guild === g.id && person.id !== id, '仅盟主可管理盟友')
  switch (a.type) {
    case 'dismiss':
      removeMember(w, target)
      note(w.players[target], w.now, '你被移出了 ' + g.name)
      return { text: '已移出同盟' }
    case 'promote':
      rule(!person.bot, '不可任命电脑诸侯')
      if (g.deputies.includes(target)) g.deputies = g.deputies.filter((n) => n !== target)
      else {
        rule(g.deputies.length < 2, '副盟主名额已满')
        g.deputies.push(target)
      }
      return { text: '副盟主任命已更新' }
    case 'transfer':
      rule(!person.bot, '不可移交给电脑诸侯')
      g.owner = target
      g.deputies = g.deputies.filter((n) => n !== target)
      return { text: '盟主已移交' }
    default:
      throw new Error('未知盟务')
  }
}
