import { useState, useEffect, useRef, type CSSProperties } from 'react'
import {
  Check,
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Lock,
  Flag,
  MapPin,
  ScrollText,
  Swords,
} from 'lucide-react'
import { arms, heroes, bonds } from '../engine/roster'
import { tiles } from '../engine/map'
import { stageNames, stageReward } from '../engine/economy'
import { forceOf, canOrder, stageForce } from '../engine/war'
import { troopCount } from '../engine/battle'
import { type Report, type Turn, type Plan, type Hit, type Unit, type Battle as Log } from '../engine/types'
import { sound } from '../sound'
import {
  useGame,
  Panel,
  Empty,
  Avatar,
  IconBtn,
  Btn,
  CostLine,
  Tag,
  Progress,
  Tabs,
  fmt,
  showClock,
  coords,
} from './shared'
import { TroopChoice, Formation, ForceStrip, Odds } from './Territory'
export function Reports() {
  const { p, send, open, focus, w } = useGame()
  const [tab, select] = useState('全部')
  useEffect(() => {
    if (p.reports[0]?.id > p.seen) void send({ type: 'seen' }, true)
  }, [])
  const list = p.reports.filter(
    (r) =>
      tab === '全部' ||
      (tab === '防守'
        ? r.defense
        : tab === '列传'
          ? stageNames.some((s) => s[0] === r.kind)
          : tab === '作战'
            ? !!r.fight
            : !r.fight),
  )
  return (
    <Panel title="战报" sub="保留最近 40 封" className="reports">
      <Tabs options={['全部', '作战', '防守', '列传', '军务']} value={tab} onChange={select} />
      <div className="reportList">
        {list.map((r) => {
          const f = r.fight,
            t = tiles[r.tile]
          return (
            <article key={r.id}>
              <div className="line">
                <span className={'verdict ' + (!r.won ? 'loss' : '')}>
                  {f ? (r.won ? '胜' : '败') : r.won ? '成' : '退'}
                </span>
                <div className="stretch">
                  <b>
                    {r.kind}　{r.tile === w.lords[p.id].home && !r.defense ? '' : t.name}
                  </b>
                  <small>
                    {showClock(r.time)}　{coords(t)}
                  </small>
                </div>
                <IconBtn title="战场定位" onClick={() => focus(r.tile)}>
                  <MapPin size={17} />
                </IconBtn>
                {f && (
                  <Btn tiny primary onClick={() => open('battle', { id: r.id, data: r })}>
                    回放 <Play size={14} />
                  </Btn>
                )}
              </div>
              {f && (
                <div className="battleMini">
                  <Avatar id={f.left.units[0].id} size={35} />
                  <div>
                    <b>{f.left.name}</b>
                    <small>
                      {fmt(troopCount(f.left))} → {fmt(f.leftHp)}
                    </small>
                  </div>
                  <Swords size={19} />
                  <div>
                    <b>{f.right.name}</b>
                    <small>
                      {fmt(troopCount(f.right))} → {fmt(f.rightHp)}
                    </small>
                  </div>
                  <Avatar id={f.right.units[0].id} size={35} />
                </div>
              )}
              <p>{r.text}</p>
              <div className="row wrap">
                {!!r.xp && <Tag accent>经验 +{r.xp}</Tag>}
                {r.loot && <CostLine cost={r.loot} />}
              </div>
            </article>
          )
        })}
        {!list.length && (
          <Empty go={() => open('story')} label="前往列传">
            暂无战报
          </Empty>
        )}
      </div>
    </Panel>
  )
}
function units(f: Log) {
  return [...f.left.units, ...Array(3 - f.left.units.length).fill(null), ...f.right.units] as (Unit | null)[]
}
const desc = (h: Hit) =>
  [
    h.crit ? '暴击' : '',
    h.amt > 0 ? '-' + h.amt : h.amt < 0 ? '+' + -h.amt : h.shield ? '护盾 +' + h.shield : '',
    (!h.shield && h.note) || '',
  ]
    .filter(Boolean)
    .join(' ')
function playback(f: Log, cursor: number) {
  const us = units(f),
    hp = us.map((u) => u?.hp || 0)
  for (let i = 0; i < cursor; i++) for (const h of f.rounds[i].hits) hp[h.to] -= h.amt
  return hp
}
function healthBar(f: Log, hp: number[], side: number) {
  const a = side ? f.right : f.left
  const current = hp.slice(side * 3, side * 3 + 3).reduce((s, n) => s + n, 0)
  return (
    <div className={'warHealth ' + (side ? 'east' : 'west')}>
      <div className="line">
        <b>{a.name}</b>
        <span>{fmt(current)} 兵</span>
      </div>
      <Progress v={current} max={troopCount(a)} />
      <small>
        {a.plan}阵 · 士气 {a.morale}
      </small>
    </div>
  )
}
function Playback({ report }: { report: Report }) {
  const { p, settings, back } = useGame()
  const f = report.fight!,
    list = f.rounds
  const us = units(f)
  const [cursor, seek] = useState(settings.autoplay && settings.motion ? 0 : list.length)
  const [play, setPlay] = useState(settings.autoplay && settings.motion),
    [speed, rate] = useState(2),
    [all, logs] = useState(false)
  const current = list[cursor - 1],
    ended = cursor >= list.length,
    hp = playback(f, cursor)
  const logRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!play || ended) return
    const interval = setTimeout(
      () => {
        seek((i) => i + 1)
        sound.fx('turn')
      },
      (current?.title === '普攻' ? 680 : 920) / speed,
    )
    return () => clearTimeout(interval)
  }, [play, cursor, speed, ended])
  useEffect(() => {
    if (ended && play) {
      setPlay(false)
      sound.fx(report.won ? 'win' : 'march')
    }
  }, [ended, play])
  useEffect(() => {
    if (all && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [all, cursor])
  const isCampaign = stageNames.some((r) => r[0] === report.kind)
  const eventName = (t: Turn) => heroes[us[t.actor]!.id].name + ' · ' + t.title
  return (
    <Panel
      wide
      className="battlePage"
      title={report.kind + ' · 战况'}
      sub={f.terrain + '　' + f.weather}
      head={
        <Btn tiny onClick={() => logs(!all)}>
          <ScrollText size={16} />
          {all ? '战场' : '战斗记录'}
        </Btn>
      }
    >
      <div className="warScene">
        <div className="warHead">
          {healthBar(f, hp, 0)}
          <span>第 {current?.round ?? 1} 合</span>
          {healthBar(f, hp, 1)}
        </div>
        <div className="formationField">
          {us.map((u, i) => {
            if (!u) return null
            const h = heroes[u.id],
              east = i >= 3,
              role = i % 3
            const hits = current?.hits.filter((a) => a.to === i) ?? []
            const prior = current?.actor === i
            const attack = prior && !ended,
              took = hits.some((hit) => hit.amt > 0)
            const side = east ? 'right' : 'left'
            const style: CSSProperties = {
              [side]: [29, 13, 5][role] + '%',
              top: [47, 12, 63][role] + '%',
              zIndex: role === 2 ? 7 : role === 0 ? 5 : 3,
            }
            const showOutfit = report.defense ? east : !east
            return (
              <div
                style={style}
                key={i}
                className={
                  'regiment ' +
                  (east ? 'east ' : 'west ') +
                  (attack ? 'turn ' : '') +
                  (hp[i] ? '' : 'fallen ')
                }
              >
                <div className="warOfficer">
                  <Avatar id={h.id} dress={showOutfit ? p.roster[h.id]?.dress : ''} size={38} />
                  <div>
                    <b>{h.name}</b>
                    <small>
                      {h.arm} · {hp[i]}
                    </small>
                    <Progress v={hp[i]} max={u.hp} />
                  </div>
                </div>
                <div className="unitPiece" key={prior || hits.length ? cursor : 'same'}>
                  <div
                    className={'soldiers ' + (took ? 'contact' : '')}
                    style={{
                      backgroundPosition: (arms.indexOf(h.arm) * 100) / 3 + '% ' + (east ? 100 : 0) + '%',
                    }}
                  />
                  {hits.length > 0 && (
                    <span className={'hit ' + (took ? 'wound' : 'aid')}>
                      {hits.slice(0, 3).map((h, i) => (
                        <span key={i}>{desc(h)}</span>
                      ))}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
          {current && !ended && (
            <div key={cursor} className={'abilityCue ' + (current.title === '普攻' ? 'ordinary' : '')}>
              {eventName(current)}
            </div>
          )}
        </div>
        {ended && !all && (
          <div className="finalVeil">
            <div className={'finalBanner ' + (report.won ? '' : 'defeat')}>
              <h2>{report.won ? '大捷' : '惜败'}</h2>
              <b>{f.reason}</b>
              <p>{report.text}</p>
              <div className="row center wrap">
                {!!report.xp && <Tag>经验 +{report.xp}</Tag>}
                {report.loot && <CostLine cost={report.loot} />}
              </div>
              <div className="row center">
                <Btn
                  onClick={() => {
                    seek(0)
                    setPlay(true)
                  }}
                >
                  <RotateCcw size={16} />
                  重播
                </Btn>
                <Btn primary onClick={back}>
                  {isCampaign ? '返回' : '收兵'}
                </Btn>
              </div>
            </div>
          </div>
        )}
        {all && (
          <div className="warLog" ref={logRef}>
            <div className="logIntro">
              {f.left.name}　{bonds(f.left.units.map((u) => u.id)).join(' · ')}　对阵　{f.right.name}　
              {bonds(f.right.units.map((u) => u.id)).join(' · ')}
            </div>
            {list.slice(0, cursor).map((t, i) => (
              <div className="logLine" key={i}>
                <span>{t.round} 合</span>
                <b className={t.actor >= 3 ? 'jade' : 'red'}>{eventName(t)}</b>
                <p>
                  {t.hits.map((v, j) => (
                    <span key={j}>
                      {heroes[us[v.to]!.id].name} {desc(v)}　
                    </span>
                  ))}
                </p>
              </div>
            ))}
            {!cursor && <Empty>尚未开始</Empty>}
          </div>
        )}
      </div>
      <div className="controls">
        <IconBtn
          title={ended ? '重播' : play ? '暂停' : '播放'}
          onClick={() => {
            if (ended) seek(0)
            setPlay(ended || !play)
          }}
        >
          {ended ? <RotateCcw /> : play ? <Pause /> : <Play />}
        </IconBtn>
        <input
          type="range"
          min={0}
          max={list.length}
          value={cursor}
          aria-label="回放进度"
          onChange={(e) => {
            setPlay(false)
            seek(+e.target.value)
          }}
        />
        <small>
          {cursor}/{list.length}
        </small>
        <Btn tiny onClick={() => rate(speed === 4 ? 1 : speed * 2)}>
          {speed}×
        </Btn>
        <IconBtn
          title="跳过"
          onClick={() => {
            seek(list.length)
            logs(false)
          }}
        >
          <SkipForward />
        </IconBtn>
      </div>
    </Panel>
  )
}
export function Battle() {
  const { page, p } = useGame()
  const [report] = useState<Report | undefined>(
    () => (page?.data as Report) || p.reports.find((r) => r.id === page?.id),
  )
  return report?.fight ? (
    <Playback report={report} />
  ) : (
    <Panel title="战报">
      <Empty>该次行动未触发战斗</Empty>
    </Panel>
  )
}
export function Campaign() {
  const { w, p, send, open } = useGame()
  const [stage, select] = useState(Math.min(p.stage, stageNames.length - 1)),
    [slot, choose] = useState(0)
  const [plan, setPlan] = useState<Plan>(p.teams[0].plan)
  const [title, , text] = stageNames[stage],
    s = p.teams[slot],
    mine = forceOf(w, p, slot, 100, plan),
    foe = stageForce(stage)
  const selected = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [stage])
  return (
    <Panel
      title="群雄列传"
      sub={'破阵 ' + p.stage + ' / ' + stageNames.length}
      wide
      className="campaign"
      head={<span className="goldText">军令 {p.orders}</span>}
    >
      <div className="chapterList">
        {stageNames.map(([n], i) => (
          <button
            ref={stage === i ? selected : undefined}
            key={n}
            disabled={i > p.stage}
            className={stage === i ? 'on' : ''}
            onClick={() => select(i)}
          >
            <em>{String(i + 1).padStart(2, '0')}</em>
            <b>{n}</b>
            {i < p.stage ? <Check size={18} /> : i === p.stage ? <Flag size={17} /> : <Lock size={13} />}
          </button>
        ))}
      </div>
      <div className="campaignDetail">
        <div className="chapterScene">
          <div className="chapterName">
            <h2>{title}</h2>
            <p>{text}</p>
          </div>
          <div className="versus">
            <ForceStrip f={mine} />
            <span className="vs">战</span>
            <ForceStrip f={foe} left={false} />
          </div>
        </div>
        <div className="inset stack">
          <div className="line">
            <span>{stage < p.stage ? '已首通' : '首通奖励'}</span>
            <CostLine cost={stageReward(stage)} />
          </div>
          <TroopChoice
            slot={slot}
            change={(i) => {
              choose(i)
              setPlan(p.teams[i].plan)
            }}
          />
          <Formation value={plan} onChange={setPlan} />
          <div className="line">
            <Odds a={mine} b={foe} />
            <Btn tiny onClick={() => open('team', { slot })}>
              整编
            </Btn>
            <Btn
              primary
              disabled={stage > p.stage || !canOrder(s) || s.guard !== undefined || s.troops < 100}
              onClick={async () => {
                const r = await send({ type: 'challenge', stage, slot, plan }, true)
                if (r?.report) open('battle', { id: r.report })
              }}
            >
              {s.order
                ? '行军中'
                : s.guard !== undefined
                  ? '正在驻防'
                  : s.troops < 100
                    ? '兵力不足'
                    : stage < p.stage
                      ? '免费复盘'
                      : '挑战 · 1 军令'}
            </Btn>
          </div>
          <small>列传为演武，不产生实际兵损。已通关的战役可免费复盘，不再获得奖励。</small>
        </div>
      </div>
    </Panel>
  )
}
