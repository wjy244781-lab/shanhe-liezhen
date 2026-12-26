import { useRef, useState } from 'react'
import { Anchor, Check, ChevronRight, Ship, Waves, Trophy } from 'lucide-react'
import {
  troopsReady,
  eventOf,
  fleet,
  fleets,
  newRecord,
  resetAt,
  riverGoals,
  riverScore,
  sorties,
} from '../engine/river'
import { forceOf } from '../engine/war'
import { teamLimit } from '../engine/economy'
import { type Plan } from '../engine/types'
import { Formation, ForceStrip, TroopChoice } from './Territory'
import { Forecast } from './Forecast'
import { Btn, CostLine, Drawer, Panel, Progress, useGame, fmt, leftTime, Avatar } from './shared'

export function RiverLink() {
  const { w, p, open } = useGame()
  const record = eventOf(w).records[p.id]
  return (
    <button className="riverLink" onClick={() => open('river')} aria-label="江上会战">
      <Ship size={26} />
      <span>
        <b>江上会战</b>
        <small>
          三路水师 · 参战 {record?.attempts ?? 0}/{sorties}
        </small>
      </span>
      <ChevronRight />
    </button>
  )
}

export function River() {
  const { w, p, page, open, send, now } = useGame()
  const [n, select] = useState(page?.id ?? 0)
  const [slot, choose] = useState(
    page?.slot ??
      Math.max(
        0,
        p.teams.slice(0, teamLimit(p)).findIndex((t) => troopsReady(t)),
      ),
  )
  const [plan, setPlan] = useState<Plan>(p.teams[slot].plan)
  const [rules, explain] = useState(false)
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const f = fleets[n],
    ev = eventOf(w)
  const { force, weather } = fleet(n, ev.day)
  const mine = forceOf(w, p, slot, 100, plan)
  const rec = ev.records[p.id] ?? newRecord(),
    team = p.teams[slot]
  const ranking = Object.entries(ev.records).sort(
    (a, b) => b[1].points - a[1].points || b[1].best - a[1].best,
  )
  const milestones = riverGoals(ev)
  const progress = riverScore(ev),
    goal = milestones.at(-1)!.goal
  const reason = w.finished
    ? '本季已结算'
    : rec.attempts >= sorties
      ? '今日已战满'
      : !troopsReady(team)
        ? '请先整编归营'
        : p.orders < 1
          ? '军令不足'
          : ''
  async function launch() {
    if (lock.current || reason) return
    lock.current = true
    wait(true)
    try {
      const result = await send({ type: 'river', slot, fleet: n, plan, day: ev.day }, true)
      if (result?.report) open('battle', { id: result.report, tab: 'river', slot }, true)
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return (
    <>
      <Panel
        title="江上会战"
        sub={'水师换防 · ' + leftTime(resetAt(ev) - now)}
        wide
        className="riverPage"
        head={
          <Btn tiny onClick={() => explain(true)}>
            会战规则
          </Btn>
        }
        foot={
          <>
            <span className="sorties">
              今日出战 <b>{rec.attempts}</b> / {sorties}
            </span>
            <span className="riverStock">军令 {p.orders}　·　演武无兵损</span>
            <div className="stretch" />
            <Btn onClick={() => open('team', { slot })}>整编</Btn>
            <Btn primary disabled={busy || !!reason} onClick={launch}>
              {reason || '出战 · 1 军令'}
            </Btn>
          </>
        }
      >
        <div className="riverPrep">
          <div
            className="fleetCover"
            style={{
              backgroundImage:
                'linear-gradient(90deg,#071a1eee 0%,#10262b91 37%,transparent 69%),linear-gradient(0deg,#071a2191,transparent 34%),url(./art/' +
                f.art +
                '.webp)',
            }}
          >
            <div className="riverChapter">
              <Waves size={19} /> 第 {['一', '二', '三'][n]} 阵　{weather} · 渡口
            </div>
            <h2>{f.title}</h2>
            <p>{f.desc}</p>
          </div>
          <div className="shipOptions">
            {fleets.map((boat, i) => (
              <button
                key={boat.title}
                onClick={() => select(i)}
                aria-pressed={i === n}
                aria-label={boat.title}
              >
                <b>{boat.ship}</b>
                <small>{fmt(boat.hp)} 兵</small>
              </button>
            ))}
          </div>
          <div className="riverOrders">
            <div className="versus">
              <ForceStrip f={mine} />
              <span className="vs">战</span>
              <ForceStrip f={force} left={false} />
            </div>
            <TroopChoice
              slot={slot}
              change={(i) => {
                choose(i)
                setPlan(p.teams[i].plan)
              }}
            />
            <Formation value={plan} onChange={setPlan}>
              <Forecast
                left={mine}
                right={force}
                terrain="渡口"
                weather={weather}
                onChange={setPlan}
                source="按今日船队推演。战胜对方可多得 25% 贡献。"
              />
            </Formation>
          </div>
        </div>
        <aside className="riverRewards">
          <div className="riverCurrent">
            <div className="line">
              <h3>
                <Anchor size={19} />
                共讨水师
              </h3>
              <small>{Object.keys(ev.records).length} 人参战</small>
            </div>
            <div className="riverTotal">
              <b>{fmt(progress)}</b> / {fmt(goal)} 贡献
            </div>
            <Progress v={progress} max={goal} />
            <p>歼敌 1 兵得 1 贡献，胜利额外加成 25%。</p>
          </div>
          {milestones.map((m) => (
            <div key={m.goal} className={'riverGoal ' + (progress >= m.goal ? 'reached' : '')}>
              <span>{progress >= m.goal ? <Check size={19} /> : <Anchor size={17} />}</span>
              <div>
                <b>{m.name}</b>
                <small>{fmt(m.goal)}</small>
              </div>
              <div className="stretch" />
              <CostLine cost={m.loot} />
            </div>
          ))}
          <p className="rewardNote">达标后自动发给所有参战主公，晚到者首战补发。</p>
          <div className="riverRanking">
            <div className="line">
              <h3>
                <Trophy size={18} />
                战功榜
              </h3>
              <small>我的贡献 {fmt(rec.points)}</small>
            </div>
            {ranking.length === 0 ? (
              <p>尚无战绩，等候先锋。</p>
            ) : (
              ranking.map(([id, r], i) => (
                <button
                  key={id}
                  onClick={() => open('profile', { other: id })}
                  className={id === p.id ? 'me' : ''}
                >
                  <em>{i + 1}</em>
                  <Avatar id={w.lords[id].avatar} size={30} />
                  <b>{w.lords[id].name}</b>
                  <small>
                    {r.wins} 胜 / {r.attempts} 战
                  </small>
                  <span>{fmt(r.points)}</span>
                </button>
              ))
            )}
          </div>
        </aside>
      </Panel>
      {rules && (
        <Drawer title="会战规则" close={() => explain(false)}>
          <div className="textBlock stack">
            <h3>每日五战</h3>
            <p>
              北京时间零点重置次数、战功和奖励，船队换将并轮换天气。三路船队可以重复挑战。每次消耗一枚军令，不扣兵力，也不消耗粮食。每战得铜钱，胜得兵书
              2 册，败得 1 册。
            </p>
            <h3>合力破阵</h3>
            <p>
              每场重新布阵。按战斗结束时敌方减少的兵力记贡献，胜利再加四分之一，取整。全战局累计，单人也能完成。首位参战时按战局真人数确定门槛，每多一人增加基础值的
              50%。
            </p>
            <h3>战果入库</h3>
            <p>
              三档奖励分别发放，每档每天只得一次。请从战报和信笺查看。排名按总贡献、最高单场贡献依次排序，不另发奖。更换赛季保留当天进度。
            </p>
          </div>
        </Drawer>
      )}
    </>
  )
}
