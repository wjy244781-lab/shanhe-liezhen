import { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Flag,
  Milestone,
  MoveRight,
  Route,
  ShieldAlert,
  X,
} from 'lucide-react'
import { frontier, approaches, type FrontierPlan, type Approach } from '../engine/expansion'
import { tiles, zones, homeOwner } from '../engine/map'
import { items } from '../engine/economy'
import { Mini } from '../world/Overview'
import { Btn, IconBtn, Panel, Sprite, coords, Tag, useGame } from './shared'

export function GoalChip({ plan }: { plan: FrontierPlan }) {
  const { w, open, focus, send } = useGame()
  const { target, status, path, next } = plan
  const name = homeOwner(w, target)?.name ?? tiles[target].name
  return (
    <div className={'goalChip ' + (status === '在手' ? 'reached' : '')}>
      <button aria-label="查看开拓目标" onClick={() => open('plan', { id: target })}>
        {status === '在手' ? <Check size={16} /> : <Flag size={16} />}
        <b>{name}</b>
        <span>{status === '在手' ? '已占领' : status === '阻断' ? '受阻' : path.length - 1 + ' 格'}</span>
      </button>
      {status === '在手' ? (
        <IconBtn title="移除目标" onClick={() => send({ type: 'plan', cancel: true })}>
          <X size={16} />
        </IconBtn>
      ) : (
        <IconBtn title={next === undefined ? '定位目标' : '前往下一格'} onClick={() => focus(next ?? target)}>
          <ArrowRight size={17} />
        </IconBtn>
      )}
    </div>
  )
}
export function Frontier() {
  const { w, l, p, page, focus, send, open } = useGame()
  const target = page!.id!,
    end = tiles[target]
  const [mode, select] = useState<Approach>(p.goal?.approach ?? '稳进')
  const pinned = target === p.goal?.tile
  const current = pinned && p.goal?.approach === mode
  const plans = approaches.map((approach) => frontier(w, p, { tile: target, approach }))
  const plan = plans.find((v) => v.approach === mode)!
  const { path, next, reason, status } = plan
  const title = homeOwner(w, target)?.name ?? end.name
  const danger = plan.need > plan.spare
  const destinations = path.slice(1)
  const jump = (id: number) => focus(id, true, page?.slot)
  async function commit() {
    if (current || (await send({ type: 'plan', tile: target, approach: mode }, true))) jump(next ?? target)
  }
  async function cancel() {
    if (await send({ type: 'plan', cancel: true })) focus(target, false)
  }
  return (
    <Panel
      className="frontier"
      title="开拓路线"
      sub={zones[end.zone] + ' · ' + title + ' ' + coords(end)}
      wide
      head={
        <Btn tiny onClick={() => jump(target)}>
          定位目标
        </Btn>
      }
      foot={
        <>
          {pinned && <Btn onClick={cancel}>取消目标</Btn>}
          <div className="stretch" />
          {status === '在手' ? (
            <Btn primary onClick={() => jump(target)}>
              前往领地
            </Btn>
          ) : (
            <Btn primary onClick={commit}>
              {current
                ? next !== undefined
                  ? '前往下一格'
                  : '查看目标地'
                : !next
                  ? '标记目标'
                  : p.goal
                    ? '更新并定位'
                    : '标记并定位首站'}
              <ArrowRight size={16} />
            </Btn>
          )}
        </>
      }
    >
      <section className="frontierMap">
        <Mini big path={path.length ? path : [target]} onPick={jump} />
        <div className="planLegend">
          <span>出发地</span>
          <span>待占地</span>
          <span>目标</span>
        </div>
      </section>
      <section className="frontierSheet">
        <header>
          <div className="line">
            <h2>{title}</h2>
            {current ? (
              <Tag accent>当前目标</Tag>
            ) : (
              <small>
                {zones[end.zone]} {coords(end)}
              </small>
            )}
          </div>
          <div className="planOptions">
            {plans.map((v) => (
              <button key={v.approach} aria-pressed={v.approach === mode} onClick={() => select(v.approach)}>
                <span>
                  {v.approach === '稳进' ? <Milestone size={17} /> : <Route size={17} />} {v.approach}{' '}
                  <b>{v.status === '推进' ? v.path.length - 1 + ' 格' : v.status}</b>
                </span>
                <small>{v.approach === '稳进' ? '绕开敌地和高阶守军' : '步数优先，可经敌地'}</small>
              </button>
            ))}
          </div>
          {status === '推进' && (
            <div className="planData">
              <span>
                最高地级<b>Lv.{plan.peak}</b>
              </span>
              <span>
                城关<b>{plan.gates}</b>
              </span>
              <span>
                敌地<b>{plan.opponents}</b>
              </span>
              <span title="待占普通领地与当前空位">
                需用 / 空位
                <b className={danger ? 'red' : ''}>
                  {plan.need} / {plan.spare}
                </b>
              </span>
            </div>
          )}
          {reason && (
            <p className="planWarning">
              <ShieldAlert size={16} />
              {reason}
            </p>
          )}
          {!reason && danger && (
            <p className="planWarning">
              <ShieldAlert size={16} />
              途中要扩建太守府、点将台或放弃闲置领地。
            </p>
          )}
          <p className="hint">
            金线指示逐格占地顺序。每格需手动下令，攻城可能要多次出兵。部队实际行军路线在出征时查看。
          </p>
        </header>
        {path.length > 1 && (
          <>
            <button className="planOrigin" onClick={() => jump(path[0])}>
              <Flag size={15} />
              {w.land[path[0]]?.by === l.id ? '己方' : '盟友'}跳板 {tiles[path[0]].name}{' '}
              {coords(tiles[path[0]])}
              <MoveRight size={17} />
              {title}
            </button>
            <div className="planSteps" key={mode}>
              {destinations.map((id, i) => {
                const t = tiles[id],
                  owner = w.lords[w.land[id]?.by],
                  home = homeOwner(w, id)
                return (
                  <button key={id} className={'waypoint ' + (!i ? 'first' : '')} onClick={() => jump(id)}>
                    <span>{String(i + 1).padStart(2, '0')}</span>
                    <Sprite k={t.town || home ? 'city' : t.produce} size={32} />
                    <span>
                      <b>
                        {home ? home.name + '府' : t.name} <small>Lv.{home?.hall ?? t.lv}</small>
                      </b>
                      <small>
                        {zones[t.zone]} {coords(t)}　{owner?.name ?? items[t.produce]}
                      </small>
                    </span>
                    <div className="stretch" />
                    {!i ? (
                      <Tag accent>下一格</Tag>
                    ) : id === target ? (
                      <Tag accent>目标</Tag>
                    ) : t.town ? (
                      <Tag>攻城</Tag>
                    ) : (
                      owner && <Tag>敌地</Tag>
                    )}
                    <ChevronRight size={16} />
                  </button>
                )
              })}
            </div>
          </>
        )}
        {status === '在手' && <Btn onClick={() => open('map', { tab: '城关' })}>查看其他城关</Btn>}
      </section>
    </Panel>
  )
}
