import { tiles, throne, weather, wetDuration } from './map'
import { heroes } from './roster'
import {
  rule,
  clamp,
  type Player,
  type QuestKey,
  type Cost,
  type Stock,
  type Currency,
  type Building,
  type World,
  type Officer,
  type Tile,
} from './types'
export const items: Record<Currency, string> = {
  grain: '粮草',
  wood: '木材',
  stone: '石料',
  iron: '铁矿',
  coin: '铜钱',
  jade: '玉璧',
  book: '兵书',
  badge: '功勋',
  seal: '招贤令',
}
export const goods: Stock[] = ['grain', 'wood', 'stone', 'iron', 'coin']
export const moneyKeys = Object.keys(items) as Currency[]
export const buildings: Record<
  Building,
  { name: string; desc: string; cost: number; max: number; income?: Stock }
> = {
  hall: { name: '太守府', desc: '提高领地上限，开放更高等阶的建筑与兵书。', cost: 1.5, max: 10 },
  farm: { name: '屯田所', desc: '增加粮食产量。征兵与行军均需粮草。', cost: 0.76, max: 10, income: 'grain' },
  lumber: {
    name: '伐木坊',
    desc: '增加木材产量。木材可兴建城内设施与要塞。',
    cost: 0.68,
    max: 10,
    income: 'wood',
  },
  quarry: {
    name: '采石场',
    desc: '增加石料产量。高阶建筑与城墙需要大量石料。',
    cost: 0.72,
    max: 10,
    income: 'stone',
  },
  forge: {
    name: '冶铁坊',
    desc: '增加铁矿产量。铁矿用于锻造军械和征兵。',
    cost: 0.78,
    max: 10,
    income: 'iron',
  },
  market: {
    name: '商市',
    desc: '提高铜钱产量、征税收益与资源交易比率。',
    cost: 0.9,
    max: 10,
    income: 'coin',
  },
  barracks: { name: '练兵场', desc: '提高部队带兵上限与预备兵恢复速度。', cost: 1.2, max: 10 },
  store: { name: '仓廪', desc: '提高四种物资的生产上限与预备兵上限。', cost: 0.82, max: 10 },
  college: { name: '太学', desc: '每级使全军伤害提高 2%，降低研读兵书的花费。', cost: 1.14, max: 10 },
  wall: { name: '城垣', desc: '每级提高主城驻守部队伤害 8%，加强城防守军。', cost: 0.95, max: 10 },
  camp: { name: '点将台', desc: '升至 2、4、6 级时分别解锁第二、三、四支部队。', cost: 1.08, max: 6 },
  inn: { name: '驿站', desc: '每级加快行军速度、降低远征士气损失。', cost: 1.04, max: 10 },
}
export const buildingIds = Object.keys(buildings) as Building[]
export const researches = [
  { name: '灌溉', desc: '每级使四种物资产出提升 6%' },
  { name: '强弩', desc: '每级为全军增加 3% 伤害' },
  { name: '工巧', desc: '每级增加攻城破坏 12 点' },
  { name: '传烽', desc: '每级加快行军 6%' },
  { name: '军医', desc: '每级返还 5% 战损为预备兵' },
]
export function techCost(lv: number): Cost {
  return { coin: 500 + 450 * lv, book: 3 + lv * 2, iron: 300 + 250 * lv }
}
export const storage = (p: Player) => 12000 + p.built.store * 10000
export const landLimit = (p: Player) => 14 + 9 * p.built.hall + 2 * p.built.camp
export const teamLimit = (p: Player) => Math.min(4, 1 + Math.floor(p.built.camp / 2))
export const reserveLimit = (p: Player) => 4000 + 1000 * p.built.store + 500 * p.built.barracks
export const manualCost = (p: Player, n: number) =>
  n === 0 ? 0 : Math.ceil((6 + n * 2) * (1 - p.built.college * 0.04))
export const maxOrders = 30
export const orderSpan = 40000
export const bldLimit = (p: Player) => (p.built.hall >= 5 ? 3 : 2)
export const nextLevel = (lv: number) => 45 + lv * 25
export const rankNeed = (h: Officer) => h.rank + 1
export const maxLevel = 40
export const maxSkill = 10
export function trainCost(h: Officer): Cost {
  return { coin: 60 + h.lv * 30, book: 1 + Math.floor(h.lv / 8) }
}
export function trainingBundle(p: Player, h: Officer) {
  let n = 0
  let coin = 0,
    book = 0
  for (; n < 5 && h.lv + n < maxLevel; n++) {
    const fee = trainCost({ ...h, lv: h.lv + n })
    if (p.stock.coin < coin + fee.coin! || p.stock.book < book + fee.book!) break
    coin += fee.coin!
    book += fee.book!
  }
  return { n, cost: { coin, book } }
}
export const tuition = (h: Officer): Cost => ({ book: 3 * h.ability, coin: 180 * h.ability })
export const officerLimit = (p: Player, id: number) =>
  410 + 145 * p.built.barracks + 34 * p.roster[id].lv + p.roster[id].rank * 42
export const maxTroops = (p: Player, i: number) =>
  p.teams[i].ids.reduce((n, id) => n + officerLimit(p, id), 0)
export const troopCost = (n: number): Cost => ({
  grain: Math.ceil(n * 0.67),
  iron: Math.ceil(n * 0.26),
  coin: Math.ceil(n * 0.07),
})
export function missing(p: Player, cost: Cost) {
  return moneyKeys.filter((k) => p.stock[k] + 0.000001 < (cost[k] ?? 0))
}
export function pay(p: Player, cost: Cost) {
  const absent = missing(p, cost)
  rule(!absent.length, absent.map((k) => items[k]).join('、') + '不足')
  for (const key of moneyKeys) if (cost[key]) p.stock[key] = Math.max(0, p.stock[key] - cost[key]!)
}
export function grant(p: Player, rewards: Cost) {
  for (const key of moneyKeys) if (rewards[key]) p.stock[key] += rewards[key]!
}
export function bldCost(p: Player, k: Building) {
  const n = p.built[k],
    unit = buildings[k].cost * Math.pow(n, 1.45)
  return {
    wood: Math.round(unit * 330),
    stone: Math.round(unit * (k === 'wall' ? 550 : 385)),
    iron: Math.round(unit * 132),
    coin: Math.round(unit * 65),
  }
}
export function bldTime(p: Player, k: Building) {
  return Math.ceil(p.built[k] ** 1.42 * 6 * buildings[k].cost) * 1000
}
export function bldIssue(p: Player, k: Building) {
  const n = p.built[k]
  if (p.works.some((x) => x.kind === k)) return '正在营建'
  if (n >= buildings[k].max) return '已达上限'
  if (k !== 'hall' && n > p.built.hall) return '需要太守府 ' + n + ' 级'
  if (p.works.length >= bldLimit(p)) return '营建队列已满'
  const lack = missing(p, bldCost(p, k))
  return lack.length ? lack.map((k) => items[k]).join('、') + '不足' : ''
}
export const holdings = (w: World, id: string) =>
  Object.entries(w.land)
    .filter(([, v]) => v.by === id)
    .map(([i]) => tiles[Number(i)])
export const titleOf = (w: World, by: string, id: number) =>
  w.lords[by]?.home === id ? w.lords[by].name + '府' : w.land[id]?.fort ? '要塞' : tiles[id].name
export function harvest(t: Tile, dev = 0) {
  return t.town
    ? 40 * t.lv
    : t.produce === 'coin'
      ? Math.round((14 + 8 * t.lv) * (1 + dev * 0.4))
      : Math.round((36 + 24 * t.lv) * (1 + dev * 0.4))
}
export function income(w: World, p: Player, rain = weather(w) === '雨') {
  const l = w.lords[p.id],
    lvl = w.leagues[l.guild]?.tech ?? 0
  const out: Record<Stock, number> = { grain: 280, wood: 230, stone: 220, iron: 160, coin: 100 }
  for (const k of buildingIds) {
    const g = buildings[k].income
    if (g) out[g] += p.built[k] * (g === 'coin' ? 44 : 100)
  }
  for (const t of holdings(w, p.id)) if (t.id !== l.home) out[t.produce] += harvest(t, w.land[t.id].develop)
  for (const k of goods) {
    let f = 1 + lvl * 0.04 + (k === 'coin' ? 0 : p.tech[0] * 0.06)
    if (rain && k === 'grain') f += 0.25
    if (w.season % 3 === 2 && k === 'iron') f += 0.35
    out[k] = Math.round(out[k] * f)
  }
  return out
}
export function accrue(w: World, p: Player, ms: number) {
  if (ms <= 0) return
  const rain = wetDuration(w, ms)
  const inc = income(w, p, rain === ms),
    cap = storage(p)
  if (rain > 0 && rain < ms) inc.grain += ((income(w, p, true).grain - inc.grain) * rain) / ms
  for (const k of goods) {
    const limit = k === 'coin' ? 1000000 : cap
    if (p.stock[k] < limit) p.stock[k] = Math.min(limit, p.stock[k] + (inc[k] * ms) / 60000)
  }
  p.reserve = Math.min(reserveLimit(p), p.reserve + ((135 + p.built.barracks * 55) * ms) / 60000)
}
export function gainXp(p: Player, ids: number[], xp: number) {
  for (const id of ids) {
    const h = p.roster[id]
    h.xp += xp
    while (h.lv < maxLevel && h.xp >= nextLevel(h.lv)) {
      h.xp -= nextLevel(h.lv)
      h.lv++
    }
    if (h.lv === maxLevel) h.xp = 0
  }
}
export function record(p: Player, k: QuestKey, n = 1) {
  p.total[k] = (p.total[k] ?? 0) + n
  p.daily[k] = (p.daily[k] ?? 0) + n
}
export function progress(w: World, p: Player, key: QuestKey, daily = false) {
  if (daily) return p.daily[key] ?? 0
  switch (key) {
    case 'land':
      return w.lords[p.id].lands
    case 'heroes':
      return Object.keys(p.roster).length
    case 'level':
      return Math.max(...Object.values(p.roster).map((s) => s.lv))
    case 'hall':
      return p.built.hall
    case 'alliance':
      return Number(!!w.lords[p.id].guild)
    case 'city':
      return w.lords[p.id].cities
    case 'capital':
      return Number(w.land[throne]?.by === p.id)
    case 'campaign':
      return p.stage
    default:
      return p.total[key] ?? 0
  }
}
export type Quest = { title: string; desc: string; key: QuestKey; goal: number; gift: Cost; goto: string }
function q(title: string, desc: string, key: QuestKey, goal: number, gift: Cost, goto: string): Quest {
  return { title, desc, key, goal, gift, goto }
}
export const quests = [
  q('初试锋芒', '出征并占领一块相邻的土地', 'land', 2, { jade: 320, grain: 1200, book: 5 }, 'target'),
  q('招贤纳士', '在招贤馆招募武将', 'draws', 1, { seal: 3, coin: 800 }, 'draw'),
  q('筑城安民', '将太守府升到二级', 'hall', 2, { stone: 1600, wood: 1600 }, 'city'),
  q('补充军需', '征募预备兵', 'recruit', 500, { iron: 1000, coin: 1200 }, 'army'),
  q('新野点兵', '通过第一关列传战役', 'campaign', 1, { jade: 480, book: 10 }, 'story'),
  q('步步为营', '领地数量达到六块', 'land', 6, { grain: 2000, seal: 3 }, 'target'),
  q('知己知彼', '完成一次侦察', 'scout', 1, { coin: 2400, book: 10 }, 'target'),
  q('韬光养晦', '任意武将升到五级', 'level', 5, { wood: 2500, stone: 2500 }, 'heroes'),
  q('固守疆界', '建成首座要塞', 'fort', 1, { book: 12, iron: 1300 }, 'owned'),
  q('开渠引水', '开发一块资源地', 'develop', 1, { jade: 400, coin: 1500 }, 'owned'),
  q('同舟共济', '创建或加入同盟', 'alliance', 1, { badge: 40, seal: 4 }, 'guild'),
  q('兵强马壮', '将太守府升到四级', 'hall', 4, { book: 24, jade: 640 }, 'city'),
  q('攻城拔寨', '占领任意一座城关', 'city', 1, { seal: 10, coin: 3000 }, 'town'),
  q('群英荟萃', '拥有三十位武将', 'heroes', 30, { book: 35, badge: 80 }, 'draw'),
  q('逐鹿中原', '拥有三座城关', 'city', 3, { jade: 1600, book: 50 }, 'town'),
  q('定鼎天下', '占领帝都洛阳', 'capital', 1, { jade: 3200, badge: 180 }, 'throne'),
]
export const dailies = [
  q('访贤', '招募武将', 'draws', 3, { seal: 1 }, 'draw'),
  q('劳军', '征兵', 'recruit', 800, { coin: 1000, grain: 1000 }, 'army'),
  q('战捷', '战斗胜利', 'victory', 3, { jade: 300, book: 6 }, 'target'),
  q('巡田', '部队屯田', 'raid', 1, { jade: 160 }, 'owned'),
  q('军学', '升级战法或学习兵书', 'teach', 1, { book: 8 }, 'heroes'),
  q('建功', '向同盟捐献', 'donate', 1, { badge: 24 }, 'guild'),
]
export function availableQuests(w: World, p: Player) {
  return [quests, dailies].flatMap((set, d) =>
    set.filter((q, i) => !(d ? p.dailyTaken : p.claimed).includes(i) && progress(w, p, q.key, !!d) >= q.goal),
  )
}
export const dailyGift = (n: number): Cost => ({
  jade: n % 7 === 0 ? 1200 : 240,
  seal: n % 7 === 0 ? 5 : 1,
  book: 4 + (n % 7),
})
export const nowDay = (time: number) => Math.floor((time + 28800000) / 86400000)
export const tax = (p: Player) => 400 + 250 * p.built.market
export const tradeRate = (p: Player) => clamp(0.55 + p.built.market * 0.035, 0.55, 0.9)
export const stageNames = [
  ['桃园结义', '刘备 关羽 张飞', '涿郡义勇聚乡里。试与三英一较阵法。'],
  ['黄巾再起', '张梁 张宝 张角', '山道雷声震动，须防敌军焚营。'],
  ['汜水关前', '胡轸 华雄 李儒', '关前铁骑列阵，枪兵可挡其锋。'],
  ['虎牢飞将', '高顺 吕布 陈宫', '陷阵营紧随飞将，先破盾阵。'],
  ['长安烽烟', '李傕 郭汜 董卓', '西凉军占据城阙，守成待变。'],
  ['易京白马', '赵云 公孙瓒 田豫', '白马义从来去如风，留心后军。'],
  ['官渡决战', '颜良 文丑 袁绍', '大戟士严阵以待，粮道关系胜败。'],
  ['乌巢劫火', '典韦 曹操 郭嘉', '火光映彻夜空，敌将得奇谋相助。'],
  ['千里单骑', '关平 关羽 周仓', '五关连营，刀光过处旌旗断。'],
  ['江东立业', '太史慈 孙策 周瑜', '长江天险，水军占尽风势。'],
  ['长坂惊雷', '张飞 赵云 刘备', '战马嘶鸣，枪骑同破重围。'],
  ['赤壁连环', '黄盖 周瑜 庞统', '烈焰顺风，宜备疗伤之策。'],
  ['合肥突围', '乐进 张辽 李典', '青骑渡水，须防突袭。'],
  ['定军山下', '张郃 夏侯渊 徐晃', '箭雨覆山，硬撼不如智取。'],
  ['白衣渡江', '周泰 吕蒙 陆逊', '江畔雾起，暗藏伏兵。'],
  ['夷陵长夜', '甘宁 陆逊 孙权', '连营绵延，火攻之患迫在眉睫。'],
  ['南征孟获', '孟获 祝融 马岱', '丛林密布，地形易守难攻。'],
  ['街亭秋风', '王平 姜维 诸葛亮', '失守山道则退无可退。'],
  ['五丈星沉', '张郃 司马懿 郭淮', '相持日久，须当速决。'],
  ['高平陵变', '司马师 司马昭 张春华', '兵临城下，庙堂风云突变。'],
  ['剑阁雄关', '廖化 姜维 诸葛瞻', '剑门栈道，守军死战不退。'],
  ['阴平奇兵', '文鸯 邓艾 钟会', '避开要道，奇军直抵腹地。'],
  ['西陵对垒', '丁奉 陆抗 诸葛恪', '强弩封江，战至最后一舟。'],
  ['万里归一', '羊祜 杜预 司马炎', '江潮平息，天下终待一人。'],
]
export const stageReward = (i: number): Cost => ({
  jade: i % 4 === 3 ? 640 : 160,
  book: 4 + i,
  coin: 700 + i * 140,
  seal: i % 4 === 3 ? 3 : 1,
})
export function newOfficer(): Officer {
  return { lv: 1, xp: 0, rank: 0, copies: 0, ability: 1, manual: 0, dress: '', styles: [] }
}
export function addOfficer(p: Player, id: number) {
  rule(!!heroes[id], '无此武将')
  const h = p.roster[id]
  if (h) {
    h.copies++
    p.stock.badge += heroes[id].rarity - 2
  } else p.roster[id] = newOfficer()
  return !h
}
