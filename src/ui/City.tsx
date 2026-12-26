import { useState } from 'react'
import {
  Hourglass,
  Hammer,
  ChevronRight,
  ArrowRightLeft,
  BookOpen,
  Building2,
  Shield,
  Warehouse,
  Landmark,
  Timer,
  Swords,
  Compass,
} from 'lucide-react'
import {
  goods,
  items,
  buildings,
  buildingIds,
  bldLimit,
  bldCost,
  bldTime,
  bldIssue,
  income,
  storage,
  landLimit,
  maxOrders,
  orderSpan,
  reserveLimit,
  techCost,
  researches,
  tradeRate,
  tax,
} from '../engine/economy'
import { speedCost } from '../engine/game'
import type { Building, Stock as Material } from '../engine/types'
import {
  Btn,
  IconBtn,
  Heading,
  Tag,
  Progress,
  CostLine,
  Amount,
  Sprite,
  Stepper,
  Tabs,
  Panel,
  fmt,
  leftTime,
  useGame,
} from './shared'
const mapSpots: [Building, number, number][] = [
  ['hall', 56, 20],
  ['wall', 13, 28],
  ['market', 44, 59],
  ['barracks', 28, 77],
  ['college', 74, 43],
  ['camp', 31, 39],
  ['store', 85, 78],
  ['inn', 53, 87],
]
const icons: Partial<Record<Building, typeof Hammer>> = {
  hall: Landmark,
  wall: Shield,
  barracks: Swords,
  college: BookOpen,
  store: Warehouse,
  inn: Compass,
  camp: Building2,
}
export function StockLine() {
  const { p } = useGame()
  return (
    <div className="stockLine">
      {goods.map((k) => (
        <Amount key={k} k={k} n={p.stock[k]} small />
      ))}
    </div>
  )
}
export function City() {
  const { l, p, now, open, confirm, send, w, page } = useGame()
  const [tab, change] = useState(page?.tab || '城建')
  const [active, choose] = useState<Building>(page?.building ?? 'hall')
  const stock = income(w, p)
  const work = p.works.find((x) => x.kind === active),
    k = buildings[active],
    lv = p.built[active]
  const issue = bldIssue(p, active)
  const describe: Record<Building, string> = {
    hall: '领地上限 ' + landLimit(p) + ' 块，营建队列 ' + bldLimit(p) + ' 支',
    farm: '产粮 ' + stock.grain + ' / 分',
    lumber: '产木 ' + stock.wood + ' / 分',
    quarry: '产石 ' + stock.stone + ' / 分',
    forge: '产铁 ' + stock.iron + ' / 分',
    market: '铜钱 ' + stock.coin + ' / 分，交易比率 ' + Math.round(tradeRate(p) * 100) + '%',
    barracks: '每将带兵 +' + 145 * lv + '，预备兵每分 +' + (135 + lv * 55),
    store: '物资上限 ' + fmt(storage(p)) + '，预备兵上限 ' + fmt(reserveLimit(p)),
    camp: '可编成 ' + (1 + Math.floor(lv / 2)) + ' 支部队，领地 +' + 2 * lv,
    wall: '驻城部队伤害 +' + 8 * lv + '%',
    college: '全军伤害 +' + 2 * lv + '%，研读折扣 ' + 4 * lv + '%',
    inn: '行军速度 +' + lv * 7 + '%，远征士气 +' + lv * 2,
  }
  return (
    <Panel
      title={l.name + '府'}
      sub={'太守府 Lv.' + p.built.hall}
      head={
        <Btn tiny onClick={() => open('stock')}>
          府库 <ChevronRight size={14} />
        </Btn>
      }
      className="cityPage"
      wide
    >
      <div className="cityScene">
        <div className="townBackdrop" />
        {tab === '城建' && (
          <div className="townPoints">
            {mapSpots.map(([b, x, y]) => (
              <button
                className={b === active ? 'active' : ''}
                key={b}
                onClick={() => choose(b)}
                style={{ left: x + '%', top: y + '%' }}
              >
                {buildings[b].name}
                <em>{p.built[b]}</em>
                {p.works.some((t) => t.kind === b) && <Timer size={13} />}
              </button>
            ))}
          </div>
        )}
        <div className="cityQuick">
          <button onClick={() => open('team', { tab: '征兵' })}>
            <Sprite k="team" />
            征兵
          </button>
          <button onClick={() => open('stock', { tab: '贸易' })}>
            <Sprite k="coin" />
            贸易
          </button>
          <button onClick={() => open('story')}>
            <Sprite k="story" />
            演武
          </button>
        </div>
      </div>
      <div className="cityPane">
        <Tabs options={['城建', '太学', '工期']} value={tab} onChange={change} />
        <div className="cityInner">
          <StockLine />
          {tab === '城建' ? (
            <>
              <div className="buildingGrid">
                {buildingIds.map((b) => {
                  const d = buildings[b],
                    Icon = icons[b] || Building2,
                    doing = p.works.find((x) => x.kind === b)
                  return (
                    <button key={b} className={active === b ? 'active' : ''} onClick={() => choose(b)}>
                      {d.income ? <Sprite k={d.income} size={24} /> : <Icon size={21} />}
                      <span>
                        {d.name}
                        <small>{doing ? leftTime(doing.ends - now) : 'Lv.' + p.built[b]}</small>
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="workDetail">
                <Heading
                  title={k.name + '　Lv.' + lv}
                  aside={lv < k.max ? <Tag accent>可升至 {lv + 1} 级</Tag> : <Tag>最高级</Tag>}
                />
                <p>{k.desc}</p>
                <small className="jade">{describe[active]}</small>
                {work ? (
                  <div className="stack">
                    <Progress v={now - work.start} max={work.ends - work.start} />
                    <div className="line">
                      <span>营建中 · {leftTime(work.ends - now)}</span>
                      <Btn tiny onClick={() => change('工期')}>
                        管理工期
                      </Btn>
                    </div>
                  </div>
                ) : (
                  lv < k.max && (
                    <>
                      <CostLine cost={bldCost(p, active)} check />
                      <div className="line">
                        <span className="row">
                          <Hourglass size={16} />
                          {leftTime(bldTime(p, active))}
                        </span>
                        <Btn primary disabled={!!issue} onClick={() => send({ type: 'build', kind: active })}>
                          {issue || '开始营建'}
                        </Btn>
                      </div>
                    </>
                  )
                )}
              </div>
            </>
          ) : tab === '太学' ? (
            <>
              <Heading title="军政研修" aside={<Amount k="book" n={p.stock.book} />} />
              <p className="hint">每项研究上限为太学当前等级，最高五级。研修即时生效。</p>
              {researches.map((r, i) => {
                const n = p.tech[i]
                return (
                  <div className="research" key={r.name}>
                    <div className="line">
                      <b>
                        {r.name}　Lv.{n}
                      </b>
                      <Btn
                        tiny
                        primary
                        disabled={n >= 5 || n >= p.built.college}
                        onClick={() => send({ type: 'tech', index: i })}
                      >
                        {n >= 5 ? '已满级' : n >= p.built.college ? '太学等级不足' : '研修'}
                      </Btn>
                    </div>
                    <p>{r.desc}</p>
                    {n < 5 && <CostLine cost={techCost(n)} check />}
                  </div>
                )
              })}
            </>
          ) : (
            <>
              <Heading
                title="营建队列"
                aside={
                  <Tag>
                    {p.works.length} / {bldLimit(p)}
                  </Tag>
                }
              />
              {!p.works.length && <p className="hint">各队工匠已就绪，可在城建中升级设施。</p>}
              {p.works.map((v) => (
                <div className="research stack" key={v.kind}>
                  <div className="line">
                    <b>
                      {buildings[v.kind].name} → Lv.{p.built[v.kind] + 1}
                    </b>
                    <span>{leftTime(v.ends - now)}</span>
                  </div>
                  <Progress v={now - v.start} max={v.ends - v.start} />
                  <div className="line">
                    <Btn
                      tiny
                      onClick={() =>
                        confirm('取消营建', '工期进度将清零，返还全部建材。', () =>
                          send({ type: 'cancel', kind: v.kind }),
                        )
                      }
                    >
                      取消营建
                    </Btn>
                    <Btn
                      tiny
                      primary
                      onClick={() =>
                        confirm(
                          '立即完工',
                          <span>
                            消耗至多 <Amount k="jade" n={speedCost(v.ends - now)} /> 完成本次营建。
                          </span>,
                          () => send({ type: 'speed', kind: v.kind }),
                        )
                      }
                    >
                      加速 <Amount k="jade" n={speedCost(v.ends - now)} />
                    </Btn>
                  </div>
                </div>
              ))}
              <p className="hint">太守府达到五级，增派第三队工匠。</p>
              <Btn onClick={() => change('城建')}>回到城建</Btn>
            </>
          )}
        </div>
      </div>
    </Panel>
  )
}
export function Stock() {
  const { w, p, now, page, open, send } = useGame()
  const [tab, select] = useState(page?.tab || '物资')
  const [from, origin] = useState<Material>('wood'),
    [to, target] = useState<Material>('stone'),
    [n, change] = useState(1000)
  const max = Math.floor(p.stock[from]),
    amount = Math.min(n, max),
    gain = Math.floor(amount * tradeRate(p) * (from === 'coin' ? 1.6 : to === 'coin' ? 0.625 : 1))
  const inc = income(w, p),
    limit = storage(p)
  const cool = p.lastTax > 0 ? p.lastTax + 300000 - now : 0
  const picker = (v: Material, setter: (k: Material) => void) => (
    <select value={v} onChange={(e) => setter(e.target.value as Material)}>
      {goods.map((k) => (
        <option key={k} value={k}>
          {items[k]}
        </option>
      ))}
    </select>
  )
  return (
    <Panel
      title="府库"
      sub={'仓廪 Lv.' + p.built.store}
      head={
        <Btn tiny onClick={() => open('city')}>
          进城
        </Btn>
      }
    >
      <Tabs options={['物资', '贸易', '军令']} value={tab} onChange={select} />
      <div className="inset stack">
        {tab === '物资' ? (
          <>
            {goods.map((k) => (
              <div key={k} className="resourceRow">
                <Sprite k={k} size={46} />
                <div className="stretch">
                  <div className="line">
                    <b>{items[k]}</b>
                    <span>
                      {fmt(p.stock[k])} / {fmt(k === 'coin' ? 1000000 : limit)}
                    </span>
                    <small className="jade">+{fmt(inc[k])}/分</small>
                  </div>
                  <Progress v={p.stock[k]} max={k === 'coin' ? 1000000 : limit} />
                </div>
              </div>
            ))}
            <div className="line">
              {(['jade', 'book', 'badge', 'seal'] as const).map((k) => (
                <Amount key={k} k={k} n={p.stock[k]} show />
              ))}
            </div>
            <p className="hint">自然生产达到容量后暂停，奖励和交易所得可超出上限。升级仓廪可扩容。</p>
            <div className="line">
              <span>
                商税 <Amount k="coin" n={tax(p)} />
              </span>
              <Btn primary disabled={cool > 0} onClick={() => send({ type: 'tax' })}>
                {cool > 0 ? leftTime(cool) : '征税'}
              </Btn>
            </div>
          </>
        ) : tab === '贸易' ? (
          <>
            <Heading title="易市通商" aside={<Tag accent>比率 {Math.round(tradeRate(p) * 100)}%</Tag>} />
            <div className="exchange">
              <div>
                <Sprite k={from} size={60} />
                {picker(from, origin)}
                <small>库存 {fmt(max)}</small>
              </div>
              <IconBtn
                title="交换"
                onClick={() => {
                  origin(to)
                  target(from)
                }}
              >
                <ArrowRightLeft />
              </IconBtn>
              <div>
                <Sprite k={to} size={60} />
                {picker(to, target)}
                <small>库存 {fmt(p.stock[to])}</small>
              </div>
            </div>
            <Heading title="卖出数量" />
            <Stepper n={amount} max={max} onChange={change} />
            <div className="line">
              <span>
                获得 <Amount k={to} n={gain} show />
              </span>
              <Btn
                primary
                disabled={from === to || amount < 10}
                onClick={() => send({ type: 'trade', from, to, n: amount })}
              >
                成交
              </Btn>
            </div>
            <p className="hint">每 1 铜钱折合 1.6 资源，兑换按当前商市比率结算。每次至少交易 10 单位。</p>
          </>
        ) : (
          <>
            <Heading title={'军令 ' + p.orders + ' / ' + maxOrders} aside={<Sprite k="badge" size={50} />} />
            <Progress v={p.orders} max={maxOrders} />
            <p>普通出征、侦察、扫荡与驻防各消耗一枚，屯田消耗两枚。每 40 秒恢复一枚。</p>
            <div className="line">
              <span>
                {p.orders < maxOrders ? leftTime(p.ordersAt + orderSpan - now) + ' 后恢复一枚' : '军令充足'}
              </span>
              <Btn primary disabled={p.orders > maxOrders - 5} onClick={() => send({ type: 'buyOrders' })}>
                恢复 5 枚 <Amount k="jade" n={100} />
              </Btn>
            </div>
            <Heading title={'预备兵 ' + fmt(p.reserve) + ' / ' + fmt(reserveLimit(p))} />
            <Progress v={p.reserve} max={reserveLimit(p)} />
            <Btn onClick={() => open('team', { tab: '征兵' })}>前往征兵</Btn>
          </>
        )}
      </div>
    </Panel>
  )
}
