import {
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
  type ButtonHTMLAttributes,
} from 'react'
import { X, ChevronLeft, Check, Star, ChevronRight, Wind, CloudFog, Sun, CloudRain } from 'lucide-react'
import { heroes, clans, backs, panelColumns } from '../engine/roster'
import { items } from '../engine/economy'
import {
  type World,
  type Player,
  type Building,
  type Plan,
  type Lord,
  type Reply,
  type Action,
  type Cost,
  type Currency,
  type Officer,
  type Weather,
} from '../engine/types'
import type { FrontierPlan } from '../engine/expansion'
import type { Prefs } from '../sound'
import { raiment } from '../engine/solar'
export type Page =
  | 'city'
  | 'heroes'
  | 'hero'
  | 'draw'
  | 'drawlog'
  | 'drawinfo'
  | 'cards'
  | 'summon'
  | 'team'
  | 'edit'
  | 'march'
  | 'plan'
  | 'reports'
  | 'battle'
  | 'drill'
  | 'spar'
  | 'story'
  | 'treasures'
  | 'advice'
  | 'analysis'
  | 'river'
  | 'quests'
  | 'guild'
  | 'season'
  | 'rivals'
  | 'shop'
  | 'profile'
  | 'map'
  | 'guide'
  | 'chat'
  | 'tile'
  | 'stock'
  | 'settings'
  | 'more'
  | 'mail'
  | 'leaderboard'
  | 'lord'
  | 'intel'
  | 'roster'
  | 'outfit'
  | 'solar'
export interface Screen {
  fromTurn?: number
  name: Page
  building?: Building
  plan?: Plan
  id?: number
  slot?: number
  tab?: string
  data?: unknown
  other?: string
}
export type Open = (name: Page, args?: Omit<Screen, 'name'>, replace?: boolean) => void
export type Confirm = (title: string, body: ReactNode, run: () => unknown, ok?: string) => void
export type Context = {
  expansion?: FrontierPlan
  w: World
  p: Player
  l: Lord
  now: number
  code?: string
  page?: Screen
  depth: number
  settings: Prefs
  set: (v: Partial<Prefs>) => void
  open: Open
  back: () => void
  close: () => void
  quit: () => void
  focus: (n: number, select?: boolean, slot?: number) => void
  send: (a: Action, silent?: boolean) => Promise<Reply | undefined>
  toast: (s: string) => void
  confirm: Confirm
}
export const AppContext = createContext<Context>(null!)
export const useGame = () => useContext(AppContext)
export const weatherIcons: Record<Weather, typeof Sun> = { 晴: Sun, 风: Wind, 雨: CloudRain, 雾: CloudFog }
export const weatherInfo: Record<Weather, string> = {
  晴: '天朗气清，无额外修正',
  风: '弓兵伤害提高 15%',
  雾: '弓兵伤害降低 11%',
  雨: '火攻威力降低 34%，粮草产量提高 25%',
}
export const nums = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
export const posName = ['先锋', '中军', '后军']
export const fmt = (n: number) => Math.floor(n).toLocaleString('en-US')
export const compact = (n: number) => (n > 99999 ? (n / 10000).toFixed(1) + '万' : fmt(n))
export const showClock = (t: number) =>
  new Date(t).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
export const leftTime = (ms: number) => {
  const n = Math.max(0, Math.ceil(ms / 1000))
  if (n < 60) return n + '秒'
  if (n < 3600) return Math.floor(n / 60) + '分' + (n % 60 ? String(n % 60).padStart(2, '0') + '秒' : '')
  if (n < 86400) return Math.floor(n / 3600) + '时' + Math.floor((n % 3600) / 60) + '分'
  return Math.floor(n / 86400) + '天' + Math.floor((n % 86400) / 3600) + '时'
}
export const coords = (t: { x: number; y: number }) => t.x + 1 + '，' + (t.y + 1)
export const icons = {
  grain: 0,
  wood: 1,
  stone: 2,
  iron: 3,
  coin: 4,
  jade: 5,
  book: 6,
  badge: 7,
  city: 8,
  heroes: 9,
  team: 10,
  map: 11,
  seal: 12,
  guild: 13,
  story: 14,
  shop: 15,
}
export function Sprite({
  k,
  size = 32,
  className = '',
}: {
  k: keyof typeof icons | number
  size?: number
  className?: string
}) {
  const i = typeof k === 'number' ? k : icons[k]
  return (
    <i
      aria-hidden
      className={'sprite ' + className}
      style={{
        width: size,
        height: size,
        backgroundPosition: ((i % 4) * 100) / 3 + '% ' + (Math.floor(i / 4) * 100) / 3 + '%',
      }}
    />
  )
}
export function Amount({
  k,
  n,
  show = false,
  small = false,
}: {
  k: Currency
  n?: number
  show?: boolean
  small?: boolean
}) {
  return (
    <span className={'amt ' + (small ? 'small' : '')} title={items[k]}>
      <Sprite k={k} size={small ? 18 : 23} />
      {show ? items[k] : ''}
      {n === undefined ? '' : compact(n)}
    </span>
  )
}
export function CostLine({
  cost,
  check = false,
  labels = false,
}: {
  cost: Cost
  check?: boolean
  labels?: boolean
}) {
  const { p } = useGame()
  return (
    <span className="cost">
      {Object.entries(cost)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => (
          <span className={check && p.stock[k as Currency] < v ? 'bad' : ''} key={k}>
            <Amount k={k as Currency} n={v} show={labels} />
          </span>
        ))}
    </span>
  )
}
export function Btn({
  primary,
  danger,
  tiny,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; danger?: boolean; tiny?: boolean }) {
  return (
    <button
      className={'btn ' + (primary ? 'gold ' : danger ? 'danger ' : '') + (tiny ? 'tiny ' : '') + className}
      {...props}
    >
      {children}
    </button>
  )
}
export function IconBtn({
  title,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={'iconBtn ' + className} title={title} aria-label={title} {...props}>
      {children}
    </button>
  )
}
export function Tag({ children, accent = false }: { children: ReactNode; accent?: boolean }) {
  return <span className={'tag ' + (accent ? 'accent' : '')}>{children}</span>
}
export function Heading({ title, aside }: { title: ReactNode; aside?: ReactNode }) {
  return (
    <div className="heading">
      <h3>{title}</h3>
      {aside}
    </div>
  )
}
export function Empty({ children, go, label }: { children: ReactNode; go?: () => void; label?: string }) {
  return (
    <div className="empty">
      <div className="knot">◇</div>
      <div>{children}</div>
      {go && (
        <Btn onClick={go}>
          {label || '前往'}
          <ChevronRight size={15} />
        </Btn>
      )}
    </div>
  )
}
export function Progress({ v, max = 100, className = '' }: { v: number; max?: number; className?: string }) {
  return (
    <div className={'track ' + className}>
      <i style={{ width: Math.max(0, Math.min(100, (v / (max || 1)) * 100)) + '%' }} />
    </div>
  )
}
export function Tabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[]
  value: T
  onChange: (s: T) => void
}) {
  return (
    <nav className="tabs">
      {options.map((n) => (
        <button className={n === value ? 'on' : ''} key={n} onClick={() => onChange(n)}>
          {n}
        </button>
      ))}
    </nav>
  )
}
export function Panel({
  title,
  sub,
  children,
  className = '',
  head,
  foot,
  wide = false,
  small = false,
  backdrop = true,
}: {
  title: ReactNode
  sub?: ReactNode
  children: ReactNode
  className?: string
  head?: ReactNode
  foot?: ReactNode
  wide?: boolean
  small?: boolean
  backdrop?: boolean
}) {
  const { back, close, depth } = useGame()
  return (
    <div
      className={'panelWrap ' + (backdrop ? 'shade' : 'clear')}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) back()
      }}
    >
      <section
        role="dialog"
        aria-label={typeof title === 'string' ? title : undefined}
        className={'panel ' + (wide ? 'wide ' : small ? 'slim ' : '') + className}
      >
        <header className="panelHead">
          {depth > 1 && (
            <IconBtn title="返回" onClick={back}>
              <ChevronLeft />
            </IconBtn>
          )}
          <div className="panelTitle">{title}</div>
          <div className="panelSub">{sub}</div>
          <div className="stretch" />
          {head}
          <IconBtn title="关闭" onClick={close}>
            <X strokeWidth={1.45} />
          </IconBtn>
        </header>
        <div className="panelBody">{children}</div>
        {foot && <div className="panelFoot">{foot}</div>}
      </section>
    </div>
  )
}
export const portraits = (id: number, dress = '', detail = false) => {
  const solar = dress === 'solar' && raiment(id)
  if (solar || (detail && id >= 0 && id < 24))
    return {
      backgroundImage:
        'url("./art/' + (solar ? 'solar' : dress === 'paint' ? 'finery' : 'hero') + id + '.webp")',
      backgroundPosition: 'center 20%',
      backgroundSize: 'cover',
    } as CSSProperties
  const h = heroes[id] || heroes[0],
    n = panelColumns(h.panel)
  const m = n - 1
  const file = dress === 'paint' ? 'skin' + backs.indexOf(h.panel) : h.panel
  const px = Math.round(((h.cell % n) * 10000) / (n - 1)) / 100
  const py = Math.round((Math.floor(h.cell / n) * 10000) / (m - 1)) / 100
  return {
    backgroundImage: 'url("./art/' + file + '.webp")',
    backgroundPosition: px + '% ' + py + '%',
    backgroundSize: n * 100 + '% ' + m * 100 + '%',
  } as CSSProperties
}
export function Portrait({
  id,
  dress = '',
  className = '',
  detail = false,
}: {
  id: number
  dress?: string
  className?: string
  detail?: boolean
}) {
  const h = heroes[id]
  if (!h) return null
  return (
    <div className={'portrait ' + className + ' ' + dress} aria-label={h.name + '画像'} role="img">
      <i style={portraits(id, dress, detail)} />
      {dress === 'ink' && <span>印</span>}
    </div>
  )
}
export function Avatar({ id, dress, size = 50 }: { id: number; dress?: string; size?: number }) {
  return (
    <div className="avatar" style={{ width: size, height: size }}>
      <Portrait id={id} dress={dress} />
    </div>
  )
}
export function Stars({ n }: { n: number }) {
  return (
    <div className="stars" aria-label={n + '星'}>
      {Array.from({ length: n }, (_, i) => (
        <Star key={i} size={11} strokeWidth={1.4} fill="currentColor" />
      ))}
    </div>
  )
}
export function Card({
  id,
  officer,
  missing,
  active,
  extra,
  onClick,
  delay = 0,
  disabled = false,
}: {
  id: number
  officer?: Officer
  missing?: boolean
  active?: boolean
  extra?: ReactNode
  onClick?: () => void
  delay?: number
  disabled?: boolean
}) {
  const h = heroes[id]
  return (
    <button
      style={{ animationDelay: delay + 'ms' }}
      className={'heroCard grade' + h.rarity + (active ? ' selected' : '') + (missing ? ' missing' : '')}
      onClick={onClick}
      disabled={disabled}
      aria-label={h.name}
    >
      <Portrait id={id} dress={officer?.dress} />
      <span className={'clan c' + clans.indexOf(h.clan)}>{h.clan}</span>
      <span className="cardLvl">{officer ? 'Lv.' + officer.lv : missing ? '未得' : h.arm + '兵'}</span>
      {extra}
      <div className="cardInfo">
        <Stars n={h.rarity} />
        <b>{h.name}</b>
        {officer && officer.rank > 0 && <em>+{officer.rank}</em>}
      </div>
      {active && (
        <span className="cardPick">
          <Check size={15} />
        </span>
      )}
    </button>
  )
}
export function Drawer({
  title,
  children,
  close,
}: {
  title: ReactNode
  children: ReactNode
  close: () => void
}) {
  return (
    <div
      className="drawerShade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
      >
        <header>
          <h2>{title}</h2>
          <IconBtn title="返回" onClick={close}>
            <X />
          </IconBtn>
        </header>
        {children}
      </section>
    </div>
  )
}
export function Stepper({
  max,
  n,
  onChange,
  step = 100,
}: {
  max: number
  n: number
  onChange: (n: number) => void
  step?: number
}) {
  return (
    <div className="stepper">
      <input
        type="range"
        min="0"
        max={Math.max(1, max)}
        value={Math.min(n, max)}
        step={max < step * 2 ? 1 : step}
        onChange={(e) => onChange(+e.target.value)}
      />
      <input
        type="number"
        value={Math.min(n, max)}
        min={0}
        max={max}
        onChange={(e) => onChange(Math.max(0, Math.min(max, Math.floor(+e.target.value))))}
      />
      <Btn tiny onClick={() => onChange(max)}>
        最大
      </Btn>
    </div>
  )
}
