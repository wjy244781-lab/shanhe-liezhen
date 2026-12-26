export type Stock = 'grain' | 'wood' | 'stone' | 'iron' | 'coin'
export type Currency = Stock | 'jade' | 'book' | 'badge' | 'seal'
export type Bag = Record<Currency, number>
export type Cost = Partial<Bag>
export type Building =
  | 'hall'
  | 'farm'
  | 'lumber'
  | 'quarry'
  | 'forge'
  | 'market'
  | 'barracks'
  | 'store'
  | 'college'
  | 'wall'
  | 'camp'
  | 'inn'
export type Work = { kind: Building; ends: number; start: number; cost: Cost }
export type LandKind =
  | '山脊'
  | '河流'
  | '渡口'
  | '林地'
  | '沃野'
  | '丘陵'
  | '矿脉'
  | '郡城'
  | '州府'
  | '要关'
  | '帝都'
  | '营寨'
  | '古迹'
export type Tile = {
  id: number
  x: number
  y: number
  zone: number
  kind: LandKind
  name: string
  lv: number
  produce: Stock
  blocked: boolean
  town: boolean
  wall: number
}
export type Claim = { by: string; since: number; fort: number; develop: number; until: number }
export type Siege = { by?: string; hp: number; recover: number }
export type Officer = {
  lv: number
  xp: number
  rank: number
  copies: number
  ability: number
  manual: number
  dress: string
  styles: string[]
}
export type Plan = '锋矢' | '方圆' | '雁行' | '冲车' | '奇袭'
export type Task = '征战' | '驻防' | '屯田' | '扫荡' | '归营' | '侦察'
export type Order = {
  kind: Task
  from: number
  to: number
  path: number[]
  begin: number
  end: number
  cost: number
  plan: Plan
}
export type Team = { ids: number[]; troops: number; plan: Plan; order?: Order; guard?: number }
export type Departure = { lord: string; slot: number; face: number; order: Order }
export type Weather = '晴' | '雨' | '雾' | '风'
export type Equipment = { id: number; lv: number }
export type Treasure = Equipment & { holder?: number }
export type Unit = {
  equipment?: Equipment
  id: number
  dress?: string
  lv: number
  rank: number
  ability: number
  manual: number
  hp: number
}
export type Force = { name: string; plan: Plan; units: Unit[]; buff: number; morale: number }
export type Hit = {
  to: number
  amt: number
  shield?: number
  absorbed?: number
  crit?: boolean
  note?: string
}
export type Turn = { round: number; actor: number; source?: number; title: string; hits: Hit[] }
export type Dispatch = { kind: 'gather' | 'focus' | 'defend' | 'mend' | 'signal' | 'ignite'; target: number }
export type CommandPost = {
  id: number
  seed: number
  slot: number
  stage: number
  stratagem: number
  squad: Force
  orders: Dispatch[]
}
export type Readiness = {
  round: number
  points: number
  positions: { index: number; hp: number; guard: number; bad: string[]; good: string[] }[]
}
export type Battle = {
  pending?: Readiness
  left: Force
  right: Force
  weather: Weather
  terrain: LandKind
  rounds: Turn[]
  leftHp: number
  rightHp: number
  win: boolean
  reason: string
}
export type Report = {
  commands?: Dispatch[]
  treasure?: number
  merit?: number
  silk?: number
  stratagem?: number
  id: number
  time: number
  tile: number
  kind: string
  text: string
  won: boolean
  defense?: boolean
  fight?: Battle
  recon?: Force
  guardCount?: number
  loot?: Cost
  xp?: number
}
export type ResultCard = { id: number; fresh: boolean; time: number; banner: string }
export type QuestKey =
  | 'land'
  | 'heroes'
  | 'level'
  | 'hall'
  | 'draws'
  | 'victory'
  | 'alliance'
  | 'fort'
  | 'city'
  | 'capital'
  | 'raid'
  | 'campaign'
  | 'develop'
  | 'drill'
  | 'teach'
  | 'skin'
  | 'recruit'
  | 'donate'
  | 'build'
  | 'scout'
  | 'pvp'
export type CampaignPlan = { tile: number; approach: '直取' | '稳进' }
export type Lineup = { ids: number[]; plan: Plan }
export type Draft = Lineup & { key: number; title: string }
export type Player = {
  command?: CommandPost
  treasures?: Treasure[]
  merits?: number[]
  drafts?: Draft[]
  goal?: CampaignPlan
  id: string
  stock: Bag
  built: Record<Building, number>
  works: Work[]
  roster: Record<number, Officer>
  albums?: number[]
  teams: Team[]
  reserve: number
  orders: number
  ordersAt: number
  reports: Report[]
  seen: number
  draws: ResultCard[]
  pity: number
  lucky: number
  selected: number
  freeAt: number
  day: number
  login: number
  checkin: number
  daily: Partial<Record<QuestKey, number>>
  dailyTaken: number[]
  total: Partial<Record<QuestKey, number>>
  claimed: number[]
  stage: number
  chapters: number[]
  lastTax: number
  transactions: { time: number; label: string; amount: number }[]
  medals: string[]
  notes: { time: number; text: string }[]
  relics: number[]
  joinedAt: number
  tech: number[]
  drillAt: number
  intel: Record<number, number>
}
export interface Lord {
  id: string
  name: string
  avatar: number
  home: number
  guild: string
  bot: boolean
  peace: number
  power: number
  lands: number
  cities: number
  hall: number
  stage: number
  honor: number
  bio: string
}
export type Guild = {
  id: string
  name: string
  owner: string
  notice: string
  target?: number
  targetAt: number
  funds: number
  tech: number
  friends: string[]
  offers: string[]
  open: boolean
  pending: string[]
  deputies: string[]
  record: Record<string, number>
}
export type Letter = { id: number; from: string; to: string; time: number; text: string; tile?: number }
export type Tally = {
  season: number
  victor: string
  alliance: string
  time: number
  score: number
  cause: string
}
export type RiverRecord = { attempts: number; points: number; best: number; wins: number }
export type RiverEvent = { day: number; seats: number; records: Record<string, RiverRecord> }
export const difficulties = ['安民', '逐鹿', '鏖兵'] as const
export type Difficulty = (typeof difficulties)[number]
export type World = {
  accord?: { revision: number; ready: string[]; launched?: number }
  difficulty?: Difficulty
  aiTurn?: number
  river?: RiverEvent
  version: 1
  seed: number
  serial: number
  now: number
  start: number
  aiAt: number
  season: number
  mode: 'solo' | 'online'
  name: string
  creator: string
  lords: Record<string, Lord>
  players: Record<string, Player>
  leagues: Record<string, Guild>
  land: Record<number, Claim>
  damage: Record<number, Siege>
  marches: Departure[]
  messages: Letter[]
  notices: { text: string; time: number }[]
  history: Tally[]
  claimant?: string
  holdAt: number
  finished?: Tally
  votes: string[]
}
export type Action = { type: string; [key: string]: unknown }
export type Reply = {
  aborted?: boolean
  text: string
  draw?: ResultCard[]
  report?: number
  rewards?: Cost
  focus?: number
}
export type RNG = () => number
export const own = (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k)
export function rule(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message)
}
export function integer(v: unknown, max: number, min = 0): number {
  rule(typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max, '数值超出范围')
  return v
}
export function choice<T extends string>(v: unknown, set: readonly T[]): T {
  rule(typeof v === 'string' && set.includes(v as T), '无效选项')
  return v as T
}
export function words(v: unknown, max: number, min = 1, normalization: 'NFKC' | 'NFC' = 'NFKC'): string {
  rule(typeof v === 'string', '文字有误')
  const s = v
    .normalize(normalization)
    .trim()
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
  rule(s.length <= max && s.length >= min, '请输入 ' + min + ' 至 ' + max + ' 个字')
  return s
}
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export const pick = <T>(list: readonly T[], roll: RNG) => list[Math.floor(roll() * list.length)]
export function seeded(seed: number): RNG {
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
