import { raiment, silkWallet } from './solar'
import { heroes, costumeNames, costumeSeries, pools, clans, type Clan, type Rarity } from './roster'
import { addOfficer, pay, record, grant } from './economy'
import {
  rule,
  integer,
  pick,
  choice,
  type RNG,
  type Action,
  type Reply,
  type Player,
  type Cost,
  type ResultCard,
} from './types'

export const packs = ['群星入汉', '将门有约', '乡里访贤'] as const
export type Pack = (typeof packs)[number]
export const jadePacks = [
  { price: 6, jade: 360 },
  { price: 30, jade: 1980 },
  { price: 68, jade: 4760 },
  { price: 128, jade: 9600 },
  { price: 328, jade: 26240 },
  { price: 648, jade: 54000 },
]
export const storeGoods: { name: string; desc: string; price: Cost; gift: Cost }[] = [
  {
    name: '行军辎重',
    desc: '粮、木、石、铁各 3000',
    price: { jade: 240 },
    gift: { grain: 3000, stone: 3000, wood: 3000, iron: 3000 },
  },
  { name: '太学藏卷', desc: '获得 36 本兵书', price: { jade: 320 }, gift: { book: 36 } },
  { name: '金错刀', desc: '获得 8000 铜钱', price: { jade: 300 }, gift: { coin: 8000 } },
  { name: '招贤令匣', desc: '获得 10 枚招贤令', price: { badge: 150 }, gift: { seal: 10 } },
  { name: '军功犒赏', desc: '获得 500 玉璧', price: { badge: 75 }, gift: { jade: 500 } },
]
export { pools }
export const bannerInfo = [
  {
    name: packs[0],
    title: '龙骧九野',
    tag: '常驻招募',
    info: '全部武将均有机会结识。可指定一位五星武将作为心愿。',
    art: 0,
  },
  {
    name: packs[1],
    title: '归心如故',
    tag: '阵营招募',
    info: '只招募所选阵营的武将。与常驻招募共用保底次数。',
    art: 3,
  },
  {
    name: packs[2],
    title: '千金市骨',
    tag: '铜钱招募',
    info: '访求四方贤能。可获得三星、四星武将。',
    art: 2,
  },
]
export const freeInterval = 6 * 3600000
export const pityMax = 30
export const rates = (pack: Pack) => (pack === packs[2] ? [0.91, 0.09, 0] : [0.66, 0.28, 0.06])
export const stylePrice = (_id: number, style: string): Cost =>
  style === 'solar' || style === ''
    ? {}
    : style === 'paint'
      ? { jade: 1280 }
      : style === 'foil'
        ? { badge: 20 }
        : { jade: 360 }
export function stylesFor(id: number) {
  const look = raiment(id)
  return [
    { id: '', label: '本相', desc: '初见时的装束。' },
    ...(id < costumeNames.length
      ? [{ id: 'paint', label: costumeNames[id], desc: '典藏衣装 · 「' + costumeSeries[id] + '」系列' }]
      : []),
    { id: 'ink', label: '水墨丹心', desc: '水墨绘卷 · 宣纸、飞墨与朱印。' },
    { id: 'foil', label: '金箔流光', desc: '流光绘卷 · 金箔纹饰与浮动光尘。' },
    ...(look ? [{ id: 'solar', label: look.title, desc: look.term + ' · ' + look.line }] : []),
  ]
}
export function drawCost(p: Player, banner: Pack, n: number, now: number): Cost {
  if (banner === packs[2]) return { coin: n * (n === 10 ? 450 : 500) }
  if (banner === packs[0] && n === 1 && now >= p.freeAt) return {}
  const seal = Math.min(n, p.stock.seal)
  return { seal, jade: (n - seal) * (banner === packs[1] ? 200 : n === 10 ? 144 : 160) }
}
export function draw(p: Player, banner: Pack, n: number, clan: Clan, time: number, random: RNG): Reply {
  rule(n === 1 || n === 10, '招募数量有误')
  const cost = drawCost(p, banner, n, time)
  pay(p, cost)
  if (!Object.keys(cost).length) p.freeAt = time + freeInterval
  const out: ResultCard[] = []
  const normal = banner === packs[2],
    focus = banner === packs[1]
  for (let i = 0; i < n; i++) {
    const roll = random()
    const rarity: Rarity = normal
      ? roll < 0.09
        ? 4
        : 3
      : p.pity >= pityMax - 1 || roll < 0.06
        ? 5
        : p.lucky >= 9 || roll < 0.34
          ? 4
          : 3
    if (!normal) {
      p.pity = rarity === 5 ? 0 : p.pity + 1
      p.lucky = rarity >= 4 ? 0 : p.lucky + 1
    }
    const list = pools[rarity - 3].filter((id) => !focus || heroes[id].clan === clan)
    const id = !focus && rarity === 5 && random() < 0.35 ? p.selected : pick(list, random)
    out.push({ id, fresh: addOfficer(p, id), time, banner })
  }
  record(p, 'draws', n)
  p.draws = [...out.slice().reverse(), ...p.draws].slice(0, 200)
  return { text: '招得 ' + out.length + ' 位武将', draw: out }
}
export function shopping(p: Player, a: Action, now: number, random: RNG): Reply {
  switch (a.type) {
    case 'draw':
      return draw(p, choice(a.banner, packs), integer(a.n, 10, 1), choice(a.clan, clans), now, random)
    case 'wish': {
      const id = integer(a.id, heroes.length - 1)
      rule(heroes[id].rarity === 5, '请在五星武将中选择')
      p.selected = id
      return { text: '已选择 ' + heroes[id].name }
    }
    case 'style': {
      const id = integer(a.id, heroes.length - 1),
        h = p.roster[id]
      rule(h, '请先招募这位武将')
      const s = choice(
        a.style,
        stylesFor(id).map((s) => s.id),
      )
      if (s && !h.styles.includes(s)) {
        rule(a.buy === true, '请先解锁此外观')
        if (s === 'solar') rule(silkWallet(p).available > 0, '绣笺不足，列传累计每两星可得一张')
        else pay(p, stylePrice(id, s))
        h.styles.push(s)
        record(p, 'skin')
      }
      h.dress = s
      return { text: '已更换外观' }
    }
    case 'redeem': {
      const id = integer(a.id, heroes.length - 1)
      const price = [12, 45, 140][heroes[id].rarity - 3]
      pay(p, { badge: price })
      addOfficer(p, id)
      return { text: '已兑换 ' + heroes[id].name }
    }
    case 'charge': {
      const tier = jadePacks[integer(a.index, jadePacks.length - 1)]
      rule(a.simulated === true, '请先确认模拟充值')
      rule(p.stock.jade + tier.jade <= 10000000, '玉璧已满')
      grant(p, { jade: tier.jade })
      p.transactions.unshift({ time: now, label: '模拟充值 ' + tier.price + ' 元档', amount: tier.jade })
      p.transactions = p.transactions.slice(0, 60)
      return { text: '模拟到账 ' + tier.jade + ' 玉璧 · 未发生实际扣款', rewards: { jade: tier.jade } }
    }
    case 'buy': {
      const item = storeGoods[integer(a.index, storeGoods.length - 1)]
      pay(p, item.price)
      grant(p, item.gift)
      return { text: '已兑换 ' + item.name, rewards: item.gift }
    }
    default:
      throw new Error('未知交易')
  }
}
