/** 演武以独立的配置和随机序列调用正式战斗。这里没有 World、Player 或交易入口。 */
import { fight, plans } from './battle'
import { heroes, byName, links, techniques, mix, type Arm } from './roster'
import { seeded, rule, integer, type Plan, type Force, type Dispatch, type Report } from './types'

export const grounds = ['沃野', '林地', '渡口', '丘陵', '要关'] as const
export const skies = ['晴', '雨', '风', '雾'] as const
export const standards = [
  { name: '初阵', lv: 1, ability: 1, hp: 600 },
  { name: '精锐', lv: 20, ability: 5, hp: 1300 },
  { name: '百战', lv: 40, ability: 10, hp: 2200 },
] as const
export type Trainee = { id: number; manual: number }
export type Detachment = { plan: Plan; units: Trainee[] }
export type Drill = {
  left: Detachment
  right: Detachment
  weather: (typeof skies)[number]
  terrain: (typeof grounds)[number]
  standard: number
  sample: number
}

function template(name: string, plan: Plan, names: string) {
  return { name, plan, ids: names.split(' ').map((h) => byName[h]) }
}
export const companies = [
  template('桃园同心', '方圆', '刘备 关羽 张飞'),
  template('虎牢飞将', '锋矢', '高顺 吕布 陈宫'),
  template('星落五丈', '雁行', '赵云 诸葛亮 姜维'),
  template('孙氏龙骧', '奇袭', '孙坚 孙策 孙尚香'),
  template('洛水清谈', '雁行', '曹植 甄宓 曹丕'),
  template('魏武虎卫', '锋矢', '许褚 曹操 典韦'),
  template('赤壁东风', '雁行', '黄盖 周瑜 小乔'),
  template('白衣过江', '方圆', '吕蒙 陆逊 蒋钦'),
  template('长安夜色', '奇袭', '吕布 貂蝉 王允'),
  template('西凉飞骑', '锋矢', '马腾 马超 庞德'),
  template('黄天雷动', '雁行', '张梁 张角 张宝'),
  template('洛阳风雪', '方圆', '司马师 司马懿 司马昭'),
  template('水镜论道', '雁行', '黄承彦 司马徽 庞统'),
  template('南中藤甲', '方圆', '兀突骨 祝融 孟获'),
  template('楼船破浪', '奇袭', '王濬 杜预 王浑'),
  template('晋室兰台', '奇袭', '荀灌 羊徽瑜 王元姬'),
]
export function detachment(ids: number[], plan: Plan): Detachment {
  return { plan, units: ids.map((id) => ({ id, manual: 0 })) }
}
export function company(index: number): Detachment {
  const c = companies[integer(index, companies.length - 1)]
  return detachment(c.ids, c.plan)
}
const homeField: Record<Arm, Drill['terrain']> = { 枪: '渡口', 骑: '沃野', 弓: '林地', 盾: '丘陵' }
export function createDrill(id?: number): Drill {
  const base: Drill = {
    left: company(2),
    right: company(1),
    weather: '晴',
    terrain: '沃野',
    standard: 1,
    sample: 1,
  }
  if (id === undefined) return base
  const h = heroes[integer(id, heroes.length - 1)]
  // 同组人物优先，再从同阵营补足前锋与后卫。中军带先登，便于观察战法。
  const peers = [
    ...new Set([
      ...links.filter((l) => l.members.includes(id)).flatMap((l) => l.members),
      ...heroes.filter((v) => v.clan === h.clan).map((v) => v.id),
    ]),
  ].filter((x) => x !== id)
  const front = peers.slice(0, 4).find((v) => heroes[v].arm === '盾' || heroes[v].arm === '枪') ?? peers[0]
  const rear = peers.find((v) => v !== front)!
  const left = detachment([front, id, rear], h.role === '谋略' || h.role === '辅佐' ? '雁行' : '锋矢')
  left.units[1].manual = 4
  return { ...base, left, right: company(companies[1].ids.includes(id) ? 0 : 1), terrain: homeField[h.arm] }
}

export function replaceTrainee(d: Detachment, at: number, id: number): Detachment {
  integer(id, heroes.length - 1)
  integer(at, Math.min(2, d.units.length))
  const prev = d.units.findIndex((u) => u.id === id)
  const units = d.units.slice()
  if (prev < 0) units[at] = { id, manual: 0 }
  else if (at === units.length) units.push(...units.splice(prev, 1))
  else [units[at], units[prev]] = [units[prev], units[at]]
  return { ...d, units }
}
export function removeTrainee(d: Detachment, at: number): Detachment {
  integer(at, d.units.length - 1)
  rule(d.units.length > 1, '每一方至少保留一名武将')
  return { ...d, units: d.units.filter((_, i) => i !== at) }
}
export function readManual(d: Detachment, at: number, manual: number): Detachment {
  integer(at, d.units.length - 1)
  integer(manual, techniques.length - 1)
  return { ...d, units: d.units.map((u, i) => (at === i ? { ...u, manual } : u)) }
}
function validateTeam(d: Detachment) {
  rule(plans.includes(d.plan), '阵型不在演武场内')
  rule(d.units.length > 0 && d.units.length <= 3, '每方需要一到三名武将')
  for (const u of d.units) {
    integer(u.id, heroes.length - 1)
    integer(u.manual, techniques.length - 1)
  }
  rule(new Set(d.units.map((u) => u.id)).size === d.units.length, '同一武将不能在同一军中出现两次')
}

export function drillForces(d: Drill) {
  const { hp, lv, ability } = standards[integer(d.standard, standards.length - 1)]
  integer(d.sample, 999, 1)
  rule(grounds.includes(d.terrain) && skies.includes(d.weather), '此演武场地或天气未开放')
  const ready = (s: Detachment, name: string): Force => {
    validateTeam(s)
    return {
      name,
      plan: s.plan,
      units: s.units.map((u) => ({ ...u, lv, ability, hp, rank: 0 })),
      buff: 0,
      morale: 100,
    }
  }
  return { left: ready(d.left, '青旗军'), right: ready(d.right, '赤旗军') }
}

export function drillReport(d: Drill, moves?: Dispatch[], auto = false): Report {
  const { left, right } = drillForces(d)
  const f = fight(left, right, d.weather, d.terrain, seeded(mix(d.sample * 7919 + 713)), moves, auto)
  return {
    kind: '演武切磋',
    id: 0,
    time: 0,
    tile: 0,
    won: f.win,
    text: '第 ' + d.sample + ' 局 · 青旗余 ' + f.leftHp + ' 兵，赤旗余 ' + f.rightHp + ' 兵。演武不计战功。',
    fight: f,
    ...(moves ? { commands: moves } : {}),
  }
}

// 演武谱是公开对阵配置，不包含账号、存档、随机抽卡进度或服务器数据。
// 固定宽度的十进制编码。每员使用三位图鉴序号和一位兵书号，同军按前中后排列。
const digits = (n: number) => n.toString().padStart(3, '0')
export function writeDrill(d: Drill): string {
  drillForces(d)
  const unitCode = (s: Detachment) =>
    plans.indexOf(s.plan) + s.units.map((u) => digits(u.id + 1) + u.manual).join('')
  return [
    'SH1',
    digits(d.sample) + d.standard + grounds.indexOf(d.terrain) + skies.indexOf(d.weather),
    unitCode(d.left),
    unitCode(d.right),
  ].join('-')
}
export function readDrill(raw: string): Drill {
  const s = raw.trim().toUpperCase()
  rule(/^SH1-\d{6}-\d(?:\d{4}){1,3}-\d(?:\d{4}){1,3}$/.test(s), '演武谱格式有误，请粘贴以 SH1 开头的完整内容')
  const [, base, blue, red] = s.split('-')
  const from = (code: string): Detachment => ({
    plan: plans[Number(code[0])],
    units: code
      .slice(1)
      .match(/.{4}/g)!
      .map((x) => ({ id: Number(x.slice(0, 3)) - 1, manual: Number(x[3]) })),
  })
  const d: Drill = {
    sample: Number(base.slice(0, 3)),
    standard: Number(base[3]),
    terrain: grounds[Number(base[4])],
    weather: skies[Number(base[5])],
    left: from(blue),
    right: from(red),
  }
  drillForces(d)
  return d
}
