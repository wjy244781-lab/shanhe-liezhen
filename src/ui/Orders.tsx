import { useRef, useState } from 'react'
import { Check, ChevronsRight, Flag } from 'lucide-react'
import { type Battle, type Readiness, type Dispatch } from '../engine/types'
import { heroes } from '../engine/roster'
import { maxPoints, tactics, firstPoints, enact } from '../engine/directives'
import { deployment } from '../engine/replay'
import { Btn, useGame } from './shared'

export function CommandEmblem({ index }: { index: number }) {
  return (
    <i
      className="commandEmblem"
      aria-hidden
      style={{ backgroundPosition: (index % 3) * 50 + '% ' + (index >= 3 ? 100 : 0) + '%' }}
    />
  )
}

export function targetsFor(status: Readiness, index: number) {
  const { aim } = tactics[index]
  return status.positions.filter((u) => u.hp > 0 && aim !== 'free' && u.index < 3 === (aim === 'ally'))
}
export function DispatchList({
  orders,
  battle,
  round,
}: {
  orders: Dispatch[]
  battle: Battle
  round: number
}) {
  const units = deployment(battle)
  let points = firstPoints
  return (
    <div className="dispatchList" aria-label="指挥记录">
      {orders.slice(0, round).map((move, i) => {
        const { tactic, points: after } = enact(move, points)
        const unit = units[move.target]
        const before = points
        points = after
        return (
          <div key={i} title={tactic.detail}>
            <CommandEmblem index={tactics.indexOf(tactic)} />
            <b>
              第 {i + 1} 合 · {tactic.name}
            </b>
            <span>{unit ? heroes[unit.id].name : '全军'}</span>
            <small>
              军势 {before} → {after}
            </small>
          </div>
        )
      })}
      {orders.length < round && <div>第 {orders.length + 1} 合起由武将自行作战</div>}
    </div>
  )
}

function detailText(army: Battle, key: Dispatch['kind'], at: number) {
  const actor = deployment(army)[at]
  const status = army.pending!.positions.find((v) => v.index === at)
  const hero = actor && heroes[actor.id]
  if (!actor || !status || !hero)
    return (
      '下合军势 ' +
      Math.min(maxPoints, army.pending!.points + 2) +
      ' / ' +
      maxPoints +
      (army.pending!.points >= 4 ? ' · 将达上限' : ' · 每合恢复 1 点')
    )
  let text = ''
  switch (key) {
    case 'defend': {
      const shield = Math.min(Math.round(actor.hp * 0.24), Math.floor(actor.hp * 0.55) - status.guard)
      text = shield ? '护盾 +' + shield : '护盾已满'
      break
    }
    case 'mend': {
      const heal = Math.min(Math.round(actor.hp * 0.2), actor.hp - status.hp)
      text = '恢复 ' + heal + ' 兵'
      if (status.bad.some((v) => v !== '破绽')) text += ' · 解控'
      else if (!heal) text = '兵力已满，无需救急'
      break
    }
    case 'signal':
      text = '战法「' + hero.skill + '」'
      break
    case 'ignite': {
      const fire = army.weather === '雨' ? 8 : army.weather === '风' ? 16 : 13
      text = army.weather + '天 · 每次 ' + fire + '% 火伤'
      break
    }
    case 'focus':
      text = '防御 −20%'
      break
  }
  return hero.name + ' · ' + text
}
export function CommandDesk({
  battle,
  choice,
  choose,
  target,
  aim,
  rehearse,
}: {
  battle: Battle
  choice: number
  choose: (i: number) => void
  target: number
  aim: (i: number) => void
  rehearse?: (move?: Dispatch) => void
}) {
  const { p, send, open, confirm, w } = useGame()
  const post = p.command,
    status = battle.pending!,
    ended = !rehearse && !!w.finished
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const list = targetsFor(status, choice)
  const units = deployment(battle)
  const tactic = tactics[choice]
  const enough = status.points >= tactic.cost
  const details = detailText(battle, tactic.key, target)
  async function order(auto = false) {
    if (lock.current) return
    if (rehearse) {
      lock.current = true
      rehearse(auto ? undefined : { kind: tactic.key, target })
      return
    }
    if (!post || ended) return
    lock.current = true
    setBusy(true)
    try {
      const r = await send(
        {
          type: auto ? 'commandAuto' : 'commandStep',
          id: post.id,
          round: status.round,
          ...(!auto ? { kind: tactic.key, target } : {}),
        },
        true,
      )
      if (r?.report)
        open(
          'battle',
          { id: r.report, tab: 'campaign', slot: post.slot, fromTurn: battle.rounds.length },
          true,
        )
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <div className="commandDesk" aria-label="临阵指挥">
      <div className="commandTop">
        <div className="commandPower" aria-label={'军势 ' + status.points + ' / ' + maxPoints}>
          <b>军势</b>
          <span>
            {status.points}/{maxPoints}
          </span>
          <i>
            {Array.from({ length: maxPoints }, (_, i) => (
              <em key={i} className={i < status.points ? 'lit' : ''} />
            ))}
          </i>
        </div>
        <span className="commandTip">每合发令一次 · 下合恢复 1 点</span>
        <button
          className="commandAuto"
          disabled={busy || ended}
          onClick={() =>
            confirm(
              '交由武将指挥',
              rehearse
                ? '余下回合由青旗军自行作战，本次演武不会影响实际部队。'
                : '之后各合按当前阵型自动战斗，不再发出手令，也不会再次扣除军令。',
              () => order(true),
              '确认托管',
            )
          }
        >
          托管余下回合
          <ChevronsRight size={16} />
        </button>
      </div>
      <div className="commandKinds">
        {tactics.map((t, i) => (
          <button
            key={t.key}
            aria-label={t.name}
            aria-pressed={choice === i}
            className={t.cost > status.points ? 'poor' : ''}
            disabled={busy}
            onClick={() => {
              choose(i)
              aim(-1)
            }}
          >
            <CommandEmblem index={i} />
            <b>{t.name}</b>
            <small>{t.cost || '+1'}</small>
          </button>
        ))}
      </div>
      <div className="commandText">
        <p>{tactic.detail}</p>
        <b aria-live="polite">
          {enough ? details : '军势不足 · 还需 ' + (tactic.cost - status.points) + ' 点'}
        </b>
      </div>
      <div className="commandFooter">
        <div className="commandTargets">
          {list.length === 0 ? (
            <span>
              <Flag size={16} />
              全军
            </span>
          ) : (
            list.map((u) => {
              const who = heroes[units[u.index]!.id].name
              return (
                <button
                  key={u.index}
                  aria-label={'选择' + who}
                  aria-pressed={target === u.index}
                  disabled={busy}
                  onClick={() => aim(u.index)}
                >
                  <b>
                    {who}
                    {target === u.index && <Check size={13} />}
                  </b>
                  <small>{u.hp} 兵</small>
                </button>
              )
            })
          )}
        </div>
        <Btn primary className="commandConfirm" disabled={busy || !enough || ended} onClick={() => order()}>
          {ended ? '已结算' : busy ? '传令中' : enough ? '下令 · ' + tactic.name : '军势不足'}
        </Btn>
      </div>
    </div>
  )
}
