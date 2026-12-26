import { Forecast } from './Forecast'
import { RouteMap } from '../world/RouteMap'
import { useState, useMemo } from 'react'
import { ArrowRight, Flag, X, Eye, ChevronRight, Send, Route } from 'lucide-react'
import {
  weather,
  tiles,
  throne,
  dist,
  tileID,
  W,
  H,
  ally,
  neighbors,
  connection,
  homeOwner,
  zones,
  towns,
} from '../engine/map'
import { heroes } from '../engine/roster'
import { items, harvest, holdings, maxTroops, teamLimit, landLimit } from '../engine/economy'
import { forceValue, troopCount, plans, formations } from '../engine/battle'
import { forceOf, garrison, assault, marchIssue, travel, recentIntel } from '../engine/war'
import { fieldCost, forgeCost } from '../engine/game'
import { isOfficer } from '../engine/guild'
import type { Task, Plan, Force } from '../engine/types'
import { Mini } from './Hud'
import {
  useGame,
  Btn,
  Panel,
  Avatar,
  Sprite,
  Progress,
  IconBtn,
  Tabs,
  CostLine,
  Amount,
  Tag,
  Empty,
  nums,
  fmt,
  leftTime,
  coords,
} from './shared'
import { smartTarget } from './tasks'
import { sound } from '../sound'
export function TilePanel() {
  const g = useGame(),
    { w, p, l, page, now, send, open, confirm, close } = g
  const n = page!.id!,
    t = tiles[n],
    c = w.land[n],
    owner = w.lords[c?.by],
    me = c?.by === l.id,
    friendly = ally(w, p.id, c?.by),
    home = homeOwner(w, n)
  const intel = recentIntel(p, n, now),
    building = t.town || home,
    near = connection(w, p.id, n)
  const d = w.damage[n],
    defender = intel?.recon ?? garrison(w, t),
    league = w.leagues[l.guild]
  const attacks = w.marches.filter((m) => m.order.to === n && m.order.kind !== '归营')
  function march(kind: Task) {
    open('march', { id: n, tab: kind, slot: page?.slot })
  }
  const fort = c?.fort ?? 0
  const power = troopCount(defender)
  const hp = t.wall && d?.recover > now ? d.hp : t.wall
  const sprite = home
    ? me
      ? 1
      : 2
    : t.kind === '要关'
      ? 5
      : t.kind === '州府' || t.id === throne
        ? 0
        : t.town
          ? 3
          : fort
            ? 4
            : 0
  return (
    <aside className="tilePanel" role="dialog" aria-label="地块详情">
      <header className="tileHead">
        <span>
          {zones[t.zone]}
          <i /> {coords(t)}
        </span>
        <div className="stretch" />
        {league && isOfficer(league, l.id) && !t.blocked && (
          <IconBtn
            title="同盟集结"
            onClick={() => {
              let minutes = 1
              confirm(
                '发起集结',
                <div className="stack">
                  <b>
                    {zones[t.zone]} · {home ? owner.name + '府' : t.name}　{coords(t)}
                  </b>
                  <label className="line">
                    集结时间
                    <select
                      aria-label="集结时间"
                      defaultValue={1}
                      onChange={(e) => {
                        minutes = +e.target.value
                      }}
                    >
                      {[0, 1, 3, 5, 10, 15, 30, 60, 120].map((m) => (
                        <option key={m} value={m}>
                          {m ? m + ' 分钟后' : '立即集结'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="hint">同盟成员可查看军令和倒计时，仍需自行调兵。</p>
                </div>,
                () => send({ type: 'mark', tile: n, minutes }),
                '发布军令',
              )
            }}
          >
            <Flag size={18} />
          </IconBtn>
        )}
        {!!w.lords[p.id] && w.mode === 'online' && (
          <IconBtn title="分享坐标" onClick={() => open('chat', { id: n })}>
            <Send size={17} />
          </IconBtn>
        )}
        <IconBtn title="关闭" onClick={close}>
          <X size={20} />
        </IconBtn>
      </header>
      <div className="tileScroll">
        <div className="tileName">
          {building || fort ? (
            <div
              className="bImage"
              style={{ backgroundPosition: (sprite % 3) * 50 + '% ' + Math.floor(sprite / 3) * 100 + '%' }}
            />
          ) : (
            !t.blocked && <Sprite k={t.produce} size={56} />
          )}
          <div>
            <h2>
              {home ? owner.name + '府' : fort ? '要塞' : t.name}
              {!t.blocked && <small>Lv.{home ? home.hall : fort || t.lv}</small>}
            </h2>
            <p>
              {owner ? (
                <button className="link" onClick={() => open('lord', { other: owner.id })}>
                  {me ? '我方' : friendly ? '盟友' : '领主'} · {owner.name} ›
                </button>
              ) : t.blocked ? (
                '险地 · 不可通行'
              ) : t.town ? (
                t.kind + ' · 中立'
              ) : (
                '尚未占领'
              )}
            </p>
          </div>
        </div>
        {t.blocked ? (
          <p className="hint">
            {t.kind === '河流' ? '水势湍急，请经标有“渡”的渡口绕行。' : '山高路险，行军会自动绕道。'}
          </p>
        ) : (
          <>
            <div className="detailList">
              {!home && (
                <div>
                  <span>{t.kind === '古迹' ? '首占有额外奖励' : '每分钟产出'}</span>
                  <b className="jade">
                    {items[t.produce]} +{harvest(t, c?.develop)}
                  </b>
                </div>
              )}
              {!me && (
                <div>
                  <span>{intel?.recon ? '侦察时首队兵力' : owner ? '城防估算' : '守军兵力'}</span>
                  <b>
                    {owner && !intel?.recon ? '约 ' : ''}
                    {fmt(power)}
                  </b>
                </div>
              )}
              {me && !home && (
                <div>
                  <span>开发等级</span>
                  <b>{c.develop}/3</b>
                </div>
              )}
              {t.town && (
                <>
                  <div>
                    <span>城防耐久</span>
                    <b>
                      {hp} / {t.wall}
                    </b>
                  </div>
                  <Progress v={hp} max={t.wall} />
                  {hp < t.wall && <small>{leftTime(d.recover - now)} 后修复</small>}
                </>
              )}
              {owner && owner.peace > now && (
                <div>
                  <span>势力保护</span>
                  <b>{leftTime(owner.peace - now)}</b>
                </div>
              )}
              {!me && c?.until > now && (
                <div>
                  <span>地块休战</span>
                  <b>{leftTime(c.until - now)}</b>
                </div>
              )}
            </div>
            {intel && (
              <p className="intel">
                已侦察 · {leftTime(p.intel[n] - now)} 内有效
                <br />
                {intel.text}
              </p>
            )}
            {attacks.map((m) => (
              <div className="travelRow" key={m.lord + m.slot}>
                {w.lords[m.lord].name} · {m.order.kind}
                <span>{leftTime(m.order.end - now)}</span>
              </div>
            ))}
            {((!friendly && near) || p.goal?.tile === n) && (
              <button
                className="tilePlan"
                onClick={() =>
                  open('plan', { id: g.expansion?.next === n ? g.expansion.target : n, slot: page?.slot })
                }
              >
                <Route size={16} />
                {p.goal?.tile === n
                  ? '查看开拓目标'
                  : g.expansion?.next === n
                    ? '开拓下一格 · ' + tiles[g.expansion.target].name
                    : '规划开拓路线'}
                <ChevronRight size={14} />
              </button>
            )}
            {!friendly && !near && <p className="hint">需先占领相邻地块，盟友领地也可作为跳板。</p>}
            {t.town && !friendly && <p className="hint">击败守军后削减城防。冲车阵和盾兵善于攻城。</p>}
            <div className="tileActions">
              {home?.id === l.id ? (
                <>
                  <Btn primary onClick={() => open('city')}>
                    入城
                  </Btn>
                  <Btn onClick={() => open('team')}>调遣</Btn>
                </>
              ) : friendly ? (
                <>
                  {me && !t.town && (
                    <Btn primary onClick={() => march('屯田')}>
                      屯田
                    </Btn>
                  )}
                  {me && <Btn onClick={() => march('扫荡')}>扫荡</Btn>}
                  <Btn onClick={() => march('驻防')}>驻防</Btn>
                </>
              ) : (
                <>
                  <Btn onClick={() => march('侦察')}>
                    <Eye size={16} />
                    侦察
                  </Btn>
                  {near ? (
                    <Btn primary onClick={() => march('征战')}>
                      {building ? '攻城' : '出征'}
                    </Btn>
                  ) : (
                    <Btn primary onClick={() => open('plan', { id: n, slot: page?.slot })}>
                      <Route size={16} />
                      开拓路线
                    </Btn>
                  )}
                </>
              )}
            </div>
            {me && !home && !t.town && (
              <div className="develop">
                <button
                  disabled={c.fort >= 3}
                  onClick={() =>
                    confirm(
                      c.fort ? '加固要塞' : '建造要塞',
                      <>
                        <p>成为前线发兵点，提高地块守军等级。</p>
                        <CostLine cost={forgeCost(c.fort)} check />
                      </>,
                      () => send({ type: 'fort', tile: n }),
                    )
                  }
                >
                  要塞 {c.fort}/3<span>营建</span>
                </button>
                <button
                  disabled={c.develop >= 3}
                  onClick={() =>
                    confirm(
                      '开发土地',
                      <>
                        <p>使每分钟基础产出额外增加 40%。</p>
                        <CostLine cost={fieldCost(c.develop)} check />
                      </>,
                      () => send({ type: 'develop', tile: n }),
                    )
                  }
                >
                  开发 {c.develop}/3<span>增产</span>
                </button>
                <button
                  className="muted"
                  onClick={() =>
                    confirm(
                      '放弃领地',
                      '将失去该地的要塞和开发进度。',
                      async () => {
                        if (await send({ type: 'release', tile: n })) close()
                      },
                      '放弃',
                    )
                  }
                >
                  放弃领地
                </button>
              </div>
            )}
            {me && t.town && hp < t.wall && (
              <Btn onClick={() => send({ type: 'repair', tile: n })}>
                修补城墙 <Amount k="stone" n={(t.wall - hp) * 20} />
              </Btn>
            )}
          </>
        )}
        <button className="tileMore" onClick={() => open('map')}>
          查看天下形势 <ChevronRight size={15} />
        </button>
      </div>
    </aside>
  )
}
export function Formation({
  value,
  onChange,
  children,
}: {
  value: Plan
  onChange: (v: Plan) => void
  children?: React.ReactNode
}) {
  return (
    <div className="formOptions">
      <nav>
        {plans.map((n) => (
          <button key={n} className={n === value ? 'on' : ''} onClick={() => onChange(n)}>
            {n}
          </button>
        ))}
      </nav>
      <div className="formHint">
        <p>{formations[value]}</p>
        {children}
      </div>
    </div>
  )
}
export function ForceStrip({ f, left = true }: { f: Force; left?: boolean }) {
  const { p } = useGame()
  return (
    <div className={'forceStrip ' + (left ? '' : 'foe')}>
      <b>{f.name}</b>
      <b>{fmt(troopCount(f))} 兵</b>
      <div className="forceFaces">
        {f.units.map((u, i) => (
          <div key={i}>
            <Avatar id={u.id} dress={u.dress ?? (left ? p.roster[u.id]?.dress : '')} size={52} />
            <small>{heroes[u.id].name}</small>
          </div>
        ))}
      </div>
      <small>
        {f.plan}阵 · 士气 {f.morale}
      </small>
    </div>
  )
}
export function TroopChoice({ slot, change }: { slot: number; change: (n: number) => void }) {
  const { p } = useGame()
  return (
    <div className="troopChoice">
      {p.teams.slice(0, teamLimit(p)).map((s, i) => (
        <button key={i} className={i === slot ? 'active' : ''} onClick={() => change(i)}>
          <strong>第{nums[i]}军</strong>
          <span>
            {!s.ids.length
              ? '未编成'
              : s.order
                ? s.order.kind
                : s.guard !== undefined
                  ? '驻防'
                  : fmt(s.troops) + ' 兵'}
          </span>
        </button>
      ))}
    </div>
  )
}
export function Odds({ a, b }: { a: Force; b: Force }) {
  const ratio = forceValue(a) / Math.max(1, forceValue(b))
  return (
    <div className={'odds ' + (ratio > 1.23 ? 'jade' : ratio < 0.77 ? 'bad' : 'goldText')}>
      {ratio > 1.5
        ? '胜算较高'
        : ratio > 1.13
          ? '略占上风'
          : ratio > 0.88
            ? '势均力敌'
            : ratio > 0.63
              ? '敌众我寡'
              : '强敌当前'}
    </div>
  )
}
export function March() {
  const { w, p, l, open, page, send, focus, now } = useGame(),
    id = page!.id!,
    kind = page!.tab as Task,
    t = tiles[id]
  const [preview, showRoute] = useState(false)
  const [slot, choose] = useState(
    page?.slot ??
      Math.max(
        0,
        p.teams.slice(0, teamLimit(p)).findIndex((s) => s.ids.length && !s.order && s.troops >= 100),
      ),
  )
  const s = p.teams[slot]
  const [plan, setPlan] = useState<Plan>(page?.plan ?? (t.town && kind === '征战' ? '冲车' : s.plan))
  const tr = useMemo(
    () => travel(w, p, slot, id, kind),
    [w.serial, slot, id, w.marches.length, l.lands, kind, s.guard, s.troops, p.built.inn],
  )
  const issue = marchIssue(w, p, slot, id, kind, tr)
  const scout = kind === '征战' ? recentIntel(p, id, now) : undefined
  const f = forceOf(w, p, slot, tr?.morale, plan),
    opp = scout?.recon ?? garrison(w, t, kind === '扫荡'),
    fight = kind === '征战' || kind === '扫荡'
  async function dispatch() {
    if (await send({ type: 'march', tile: id, slot, plan, kind })) {
      sound.fx('march')
      focus(id, false)
    }
  }
  return (
    <>
      <Panel
        title={kind + ' · ' + t.name}
        sub={zones[t.zone] + '　' + coords(t)}
        className="march"
        foot={
          <>
            <Btn onClick={() => open('team', { slot })}>整编</Btn>
            {tr && <Btn onClick={() => showRoute(true)}>路线</Btn>}
            <div className="stretch" />
            {!s.order && s.guard === undefined && s.troops < maxTroops(p, slot) && (
              <Btn onClick={() => send({ type: 'fill', slot })}>补兵</Btn>
            )}
            <Btn primary disabled={!!issue} onClick={dispatch}>
              确认{kind}
              <ArrowRight size={16} />
            </Btn>
          </>
        }
      >
        <div className="inset stack">
          <TroopChoice
            slot={slot}
            change={(v) => {
              choose(v)
              setPlan(t.town && kind === '征战' ? '冲车' : p.teams[v].plan)
            }}
          />
          <div className="versus">
            <ForceStrip f={f} />
            {fight ? (
              <>
                <span className="vs">战</span>
                <ForceStrip f={opp} left={false} />
              </>
            ) : (
              <div className="placeSummary">
                <Sprite k={kind === '屯田' ? t.produce : 'map'} size={60} />
                <h3>
                  {t.name} · {kind}
                </h3>
                <p>
                  {kind === '屯田'
                    ? '可收获 ' + harvest(t, w.land[t.id]?.develop) * 16 + ' ' + items[t.produce]
                    : kind === '驻防'
                      ? '到达后留守此地，主动迎战来犯部队。'
                      : '返回守军情报，三分钟内可供参考。'}
                </p>
              </div>
            )}
          </div>
          {fight && (
            <>
              <div className="line">
                <b>选择阵型</b>
                <Odds a={f} b={opp} />
              </div>
              <Formation value={plan} onChange={setPlan}>
                {tr && (
                  <Forecast
                    left={f}
                    right={opp}
                    terrain={t.kind}
                    weather={weather(w, now + tr.duration)}
                    onChange={setPlan}
                    siege={t.town && kind === '征战' ? (v) => assault(p, s, v) : undefined}
                    source={
                      (scout?.recon
                        ? '按侦察快照和预计抵达天气推演，仅计算首队。守军可能变化。'
                        : kind === '征战' && w.land[id]
                          ? '按地块守军和预计抵达天气推演，不含未侦察的驻军。'
                          : '按地块守军和预计抵达天气推演。') +
                      (t.town && kind === '征战' ? '清除驻军后，胜利方可破城。' : '')
                    }
                  />
                )}
              </Formation>
            </>
          )}
          <div className="orderInfo">
            <span>
              耗时 <b>{leftTime(tr?.duration ?? 0)}</b>
            </span>
            <span>
              粮草 <b>{tr?.rations ?? 0}</b>
            </span>
            <span>
              军令{' '}
              <b>
                {tr?.orders} / {p.orders}
              </b>
            </span>
            {t.town ? (
              <span>
                攻城 <b>{assault(p, s, plan)}</b>
              </span>
            ) : (
              <span>
                行程 <b>{Math.max(0, (tr?.path.length ?? 1) - 1)} 格</b>
              </span>
            )}
          </div>
          <p className={'center ' + (issue ? 'bad' : 'hint')}>
            {issue ||
              (fight
                ? scout?.recon
                  ? '侦察快照 · 驻军 ' +
                    scout.guardCount +
                    ' 队 · ' +
                    leftTime(p.intel[id] - now) +
                    ' 内有效。抵达时守军可能变化。'
                  : w.land[id] && kind === '征战'
                    ? '仅估算城防。实际交战将优先迎击驻军。'
                    : '胜算依据当前阵容估计，战法触发、兵种和天气会改变战局。'
                : '军令一经发出即扣除消耗，撤回不退。')}
          </p>
        </div>
      </Panel>
      {preview && tr && <RouteMap travel={tr} kind={kind} close={() => showRoute(false)} />}
    </>
  )
}
export function Atlas() {
  const g = useGame(),
    { w, p, l, focus, page, toast } = g
  const [tab, change] = useState(page?.tab ?? '九州'),
    [term, setTerm] = useState(''),
    [zone, changeZone] = useState('全部')
  const [x, setX] = useState(''),
    [y, setY] = useState('')
  const own = holdings(w, l.id),
    front = [...new Set(own.flatMap((t) => neighbors[t.id]))].filter((n) => !w.land[n]).map((n) => tiles[n])
  const list = (tab === '城关' ? towns : tab === '前线' ? front : own)
    .filter(
      (t) =>
        (zone === '全部' || zones[t.zone] === zone) &&
        (!term ||
          [
            t.name,
            t.kind,
            zones[t.zone],
            items[t.produce],
            String(t.lv),
            w.lords[w.land[t.id]?.by]?.name,
          ].some((s) => s?.includes(term))),
    )
    .sort((a, b) => dist(l.home, a.id) - dist(l.home, b.id))
  const goto = () => {
    if (Number.isInteger(+x) && Number.isInteger(+y) && +x >= 1 && +x <= W && +y >= 1 && +y <= H)
      focus(tileID(+x - 1, +y - 1))
    else toast('请输入有效坐标')
  }
  return (
    <Panel
      title="天下图"
      sub={l.lands + ' / ' + landLimit(p) + ' 领地'}
      head={
        <Btn tiny onClick={() => focus(l.home, false)}>
          回城
        </Btn>
      }
    >
      <Tabs
        options={['九州', '城关', '前线', '领地']}
        value={tab}
        onChange={(v) => {
          change(v)
          setTerm('')
          changeZone('全部')
        }}
      />
      {tab === '九州' ? (
        <div className="inset stack">
          <Mini big onPick={(n) => focus(n)} />
          <div className="legend">
            <span>本军</span>
            <span>盟友</span>
            <span>诸侯</span>
            <span>城关</span>
            <span>洛阳</span>
          </div>
          <div className="coordinates">
            <input
              type="number"
              min={1}
              max={W}
              placeholder={'横 1–' + W}
              value={x}
              onChange={(e) => setX(e.target.value)}
            />
            <input
              type="number"
              min={1}
              max={H}
              placeholder={'纵 1–' + H}
              value={y}
              onChange={(e) => setY(e.target.value)}
            />
            <Btn onClick={goto}>定位</Btn>
          </div>
          <div className="row center wrap">
            <Btn onClick={() => focus(smartTarget(g))}>
              {g.expansion?.next !== undefined ? '前往下一格' : '推荐领地'}
            </Btn>
            <Btn onClick={() => g.open('plan', { id: p.goal?.tile ?? throne })}>
              <Route size={16} />
              {p.goal ? '开拓目标' : '规划去洛阳'}
            </Btn>
            <Btn primary onClick={() => focus(throne)}>
              帝都洛阳
            </Btn>
          </div>
        </div>
      ) : (
        <>
          <div className="filterBar">
            <input
              placeholder="搜索地名、资源、等级"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
            <select value={zone} onChange={(e) => changeZone(e.target.value)}>
              {['全部', ...zones].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
          <div className="plainList">
            {list.map((t) => (
              <button key={t.id} onClick={() => focus(t.id)}>
                <Sprite k={t.town ? 'city' : t.produce} />
                <div>
                  <b>
                    {t.id === l.home ? '主城' : t.name} Lv.{t.lv}
                  </b>
                  <small>
                    {zones[t.zone]} · {coords(t)}
                  </small>
                </div>
                <span className="stretch" />
                <span>{w.lords[w.land[t.id]?.by]?.name || '无主'}</span>
                <Tag accent={connection(w, p.id, t.id)}>距 {dist(l.home, t.id)} 格</Tag>
                <ChevronRight size={16} />
              </button>
            ))}
            {!list.length && <Empty>暂无符合条件的地块</Empty>}
          </div>
        </>
      )}
    </Panel>
  )
}
