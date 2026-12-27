import { ChapterDecisions, EpicArt, TreasureIcon } from './Treasures'
import { treasures } from '../engine/treasures'
import { CommandEmblem, CommandDesk, DispatchList, targetsFor } from './Orders'
import { battlePlan } from '../engine/episodes'
import { fleets } from '../engine/river'
import { Forecast } from './Forecast'
import { BattleFX } from './BattleFX'
import { BattleStats } from './BattleStats'
import { breakdown, battleground } from '../engine/replay'
import { Fragment, useState, useEffect, useRef, useMemo, type CSSProperties } from 'react'
import {
  Check,
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Lock,
  Flag,
  MapPin,
  Anchor,
  ScrollText,
  Swords,
} from 'lucide-react'
import { arms, heroes, bonds } from '../engine/roster'
import { tiles } from '../engine/map'
import { stageNames, stageReward } from '../engine/economy'
import { forceOf, canOrder, stageForce, stageScene, previewCommand } from '../engine/war'
import { troopCount } from '../engine/battle'
import {
  type Report,
  type Turn,
  type Plan,
  type Hit,
  type CommandPost,
  type Dispatch,
  type Battle as Log,
} from '../engine/types'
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
                    {showClock(r.time)}　{fleets.some((b) => b.title === r.kind) ? '江上会战' : coords(t)}
                  </small>
                </div>
                {fleets.some((b) => b.title === r.kind) ? (
                  <IconBtn
                    title="前往会战"
                    onClick={() => open('river', { id: fleets.findIndex((b) => b.title === r.kind) })}
                  >
                    <Anchor size={17} />
                  </IconBtn>
                ) : (
                  <IconBtn title="战场定位" onClick={() => focus(r.tile)}>
                    <MapPin size={17} />
                  </IconBtn>
                )}
                {f && (
                  <Btn tiny primary onClick={() => open('battle', { id: r.id, data: r })}>
                    回放 <Play size={14} />
                  </Btn>
                )}
              </div>
              {f && (
                <div className="battleMini">
                  <Avatar id={f.left.units[0].id} dress={f.left.units[0].dress} size={35} />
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
                  <Avatar id={f.right.units[0].id} dress={f.right.units[0].dress} size={35} />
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
const desc = (h: Hit) =>
  [
    h.crit ? '暴击' : '',
    h.absorbed ? '挡 ' + h.absorbed : '',
    h.amt > 0 ? '-' + h.amt : h.amt < 0 ? '+' + -h.amt : h.shield ? '护盾 +' + h.shield : '',
    (!h.shield && h.note) || '',
  ]
    .filter(Boolean)
    .join(' ')
function armyLabel(force: Log['left']) {
  return [force.name, ...bonds(force.units.map((u) => u.id))].join(' · ')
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
export function Playback({
  report,
  from,
  rehearse,
}: {
  report: Report
  from?: number
  rehearse?: (move?: Dispatch) => void
}) {
  const { p, settings, back, open, page } = useGame()
  const f = report.fight!,
    list = f.rounds
  const first = from ?? page?.fromTurn ?? 0
  const animate = settings.autoplay && settings.motion && first < list.length
  const [cursor, seek] = useState(animate ? first : list.length)
  const [choice, choose] = useState(0)
  const [wanted, aim] = useState(-1)
  const [play, setPlay] = useState(animate),
    [speed, rate] = useState(2),
    [all, logs] = useState(false),
    [details, showStats] = useState(false),
    [settled, settle] = useState(!animate)
  const current = list[cursor - 1],
    ended = cursor >= list.length && settled,
    duration = !current ? 470 : current.title === '普攻' ? 655 : 980
  const issuing = f.pending && ended
  const available = f.pending ? targetsFor(f.pending, choice) : []
  const target = available.find((u) => u.index === wanted)?.index ?? available[0]?.index ?? -1
  const audit = breakdown(f, cursor),
    us = audit.units,
    hp = audit.stats.map((r) => r.hp)
  const incident = fleets.findIndex((b) => b.title === report.kind)
  const fieldStyle = {
    '--ground': 'url(./art/' + (fleets[incident]?.art ?? battleground(f.terrain)) + '.webp)',
    '--turn': duration / speed + 'ms',
    '--run': play ? 'running' : 'paused',
  } as CSSProperties

  const logRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!play || ended) return
    const interval = setTimeout(() => {
      if (cursor === list.length) {
        settle(true)
        return
      }
      seek(cursor + 1)
      sound.fx('turn')
    }, duration / speed)
    return () => clearTimeout(interval)
  }, [play, cursor, speed, duration, ended, list.length])
  useEffect(() => {
    if (ended && play) {
      setPlay(false)
      if (!f.pending) sound.fx(report.won ? 'win' : 'march')
    }
  }, [ended, play])
  useEffect(() => {
    if (all && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [all, cursor])
  const chapter = stageNames.findIndex((r) => r[0] === report.kind)
  const sparring = report.kind === '演武切磋'
  const isCampaign = chapter !== -1
  const returnRiver = incident !== -1 && page?.tab === 'river'
  const canAdvance =
    isCampaign &&
    report.won &&
    chapter + 1 < stageNames.length &&
    chapter < p.stage &&
    page?.tab === 'campaign'
  const restart = () => {
    seek(0)
    settle(false)
    setPlay(true)
    logs(false)
    showStats(false)
  }
  const toggleStats = () => {
    showStats(!details)
    logs(false)
  }

  const eventName = (t: Turn) =>
    t.title.startsWith('令·')
      ? '主公令 · ' + t.title.slice(2)
      : heroes[us[t.actor]!.id].name + ' · ' + t.title
  return (
    <Panel
      wide
      className={
        'battlePage' +
        (sparring ? ' drillBattle' : '') +
        (f.pending ? ' fieldOrders' : '') +
        (issuing ? ' waiting' : '')
      }
      title={
        <>
          {report.kind}
          <span className="warSuffix">{f.pending ? ' · 临阵指挥' : ' · 战况'}</span>
        </>
      }
      sub={f.terrain + '　' + f.weather}
      head={
        <>
          <Btn tiny onClick={toggleStats}>
            {details ? '回战场' : '战绩'}
          </Btn>
          <Btn
            tiny
            onClick={() => {
              logs(!all)
              showStats(false)
            }}
          >
            <ScrollText size={16} />
            {all ? '战场' : '战斗记录'}
          </Btn>
        </>
      }
    >
      <div className="warScene" style={fieldStyle}>
        <div className="warHead">
          {healthBar(f, hp, 0)}
          <span>第 {issuing ? f.pending!.round : (current?.round ?? 1)} 合</span>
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
            const attack =
                prior &&
                !ended &&
                !current?.title.startsWith('令·') &&
                !['灼烧', '济军', '受制'].includes(current?.title),
              took = hits.some((hit) => hit.amt > 0)
            const side = east ? 'right' : 'left'
            const style: CSSProperties = {
              [side]: [29, 13, 5][role] + '%',
              top: [47, 12, 63][role] + '%',
              zIndex: role === 2 ? 7 : role === 0 ? 5 : 3,
            }
            const showOutfit = report.defense ? east : !east
            const status = issuing ? f.pending!.positions.find((unit) => unit.index === i) : undefined
            const canPick = !!issuing && available.some((x) => x.index === i)
            const notes = status && status.hp ? [...status.bad, ...status.good] : []
            return (
              <Fragment key={i}>
                <div
                  style={style}
                  data-formation={i}
                  className={
                    'regiment ' +
                    (canPick ? (target === i ? 'marked ' : 'available ') : '') +
                    (east ? 'east ' : 'west ') +
                    (attack ? 'turn ' : '') +
                    (hp[i] ? '' : 'fallen ') +
                    (h.arm === '弓' ? 'archer ' : '')
                  }
                >
                  {canPick && (
                    <button
                      className="orderPick"
                      aria-pressed={i === target}
                      aria-label={'战场指定' + h.name}
                      onClick={() => aim(i)}
                    />
                  )}
                  <div className="warOfficer">
                    <Avatar
                      id={h.id}
                      dress={u.dress ?? (showOutfit ? p.roster[h.id]?.dress : '')}
                      size={38}
                    />
                    <div>
                      <b>{h.name}</b>
                      <small>
                        {h.arm} · {hp[i]}
                      </small>
                      <Progress v={hp[i]} max={u.hp} />
                    </div>
                  </div>
                  {!!notes.length && <div className="orderNotes">{notes.join(' · ')}</div>}
                  <div className="unitPiece" key={prior || hits.length ? cursor : 'same'}>
                    <div
                      className={'soldiers ' + (took ? 'contact' : '')}
                      style={{
                        backgroundPosition:
                          (arms.indexOf(h.arm) * 100) / 3 + '% ' + (east !== sparring ? 100 : 0) + '%',
                      }}
                    />
                  </div>
                </div>
                {!ended && hits.length > 0 && (
                  <div key={cursor} className="regiment impactLabel" style={{ ...style, zIndex: 10 }}>
                    <span className={'hit ' + (took ? 'wound' : 'aid') + (play ? '' : ' still')}>
                      {hits.slice(0, 3).map((h, j) => (
                        <span key={j}>
                          {h.crit && <small>暴击 </small>}
                          {h.amt > 0
                            ? '−' + h.amt
                            : h.amt < 0
                              ? '+' + -h.amt
                              : h.shield
                                ? '护盾 +' + h.shield
                                : h.absorbed
                                  ? '格挡 ' + h.absorbed
                                  : h.note}
                          {!!h.amt && h.note && <small> {h.note}</small>}
                        </span>
                      ))}
                    </span>
                  </div>
                )}
              </Fragment>
            )
          })}
          {settings.motion && !all && !details && !ended && (
            <BattleFX f={f} cursor={cursor} speed={speed} play={play} duration={duration} />
          )}
          {current && !ended && (
            <div key={cursor} className={'abilityCue ' + (current.title === '普攻' ? 'ordinary' : '')}>
              {eventName(current)}
            </div>
          )}
        </div>
        {details && (
          <BattleStats
            battle={f}
            cursor={cursor}
            defense={!!report.defense}
            review={() => open('analysis', { data: report })}
          />
        )}
        {ended && !f.pending && !all && !details && (
          <div className="finalVeil">
            <div className={'finalBanner ' + (report.won ? '' : 'defeat')}>
              <h2>{report.won ? '大捷' : '惜败'}</h2>
              <b>{f.reason === '全军溃退' ? (report.won ? '敌军已溃退' : '我军已溃退') : f.reason}</b>
              <p>{report.text}</p>
              {report.treasure !== undefined && (
                <button className="wonRelic" onClick={() => open('treasures', { id: report.treasure })}>
                  <TreasureIcon id={report.treasure} size={38} />
                  {treasures[report.treasure].name} · 去佩戴 ›
                </button>
              )}
              <div className="row center wrap">
                {report.silk && (
                  <button className="silkReward" onClick={() => open('solar')}>
                    绣笺 ×{report.silk} ›
                  </button>
                )}
                {!!report.xp && <Tag>经验 +{report.xp}</Tag>}
                {report.loot && <CostLine cost={report.loot} />}
              </div>
              <div className="row center wrap">
                <Btn onClick={restart}>
                  <RotateCcw size={16} />
                  重播
                </Btn>
                <Btn onClick={toggleStats}>查看战绩</Btn>
                {canAdvance ? (
                  <Btn primary onClick={() => open('story', { id: chapter + 1, slot: page?.slot }, true)}>
                    下一关
                  </Btn>
                ) : (
                  <Btn
                    primary
                    onClick={() =>
                      returnRiver
                        ? open('river', { id: incident, slot: page?.slot }, true)
                        : isCampaign && page?.tab === 'campaign'
                          ? open('story', { id: chapter, slot: page?.slot }, true)
                          : back()
                    }
                  >
                    {page?.name === 'spar'
                      ? '回演武场'
                      : returnRiver
                        ? '回到会战'
                        : isCampaign
                          ? '返回'
                          : '收兵'}
                  </Btn>
                )}
              </div>
            </div>
          </div>
        )}
        {all && (
          <div className="warLog" ref={logRef}>
            <div className="logIntro">
              {armyLabel(f.left)}　对阵　{armyLabel(f.right)}
            </div>
            {report.commands && (
              <DispatchList orders={report.commands} battle={f} round={current?.round ?? 0} />
            )}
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
      {issuing ? (
        all || details ? (
          <div className="returnToOrders">
            <Btn
              onClick={() => {
                logs(false)
                showStats(false)
              }}
            >
              返回指挥
            </Btn>
          </div>
        ) : (
          <CommandDesk
            battle={f}
            choice={choice}
            choose={choose}
            target={target}
            aim={aim}
            rehearse={rehearse}
          />
        )
      ) : (
        <div className="controls">
          <IconBtn
            title={ended ? '重播' : play ? '暂停' : '播放'}
            onClick={() => {
              if (ended) restart()
              else setPlay(!play)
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
              settle(+e.target.value === list.length)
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
              settle(true)
              logs(false)
              showStats(false)
            }}
          >
            <SkipForward />
          </IconBtn>
        </div>
      )}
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
function DirectBattle({ post }: { post: CommandPost }) {
  const initial = useRef(post.orders.length)
  const count = post.orders.length
  const report = useMemo<Report>(() => {
    const { battle } = previewCommand(post)
    return {
      id: post.id,
      time: 0,
      tile: 0,
      kind: stageNames[post.stage][0],
      text: '列传指挥中',
      won: false,
      fight: battle,
      commands: post.orders,
    }
  }, [post.id, count])
  const turns = report.fight!.rounds
  const from =
    count === initial.current
      ? turns.length
      : Math.max(
          0,
          turns.findIndex((t) => t.round === count),
        )
  return <Playback key={count} report={report} from={from} />
}
export function Campaign() {
  const { p, w } = useGame()
  return p.command && !w.finished ? <DirectBattle key={p.command.id} post={p.command} /> : <ChapterMenu />
}

function ChapterMenu() {
  const { w, p, send, open, page, confirm } = useGame()
  const [stage, select] = useState(page?.id ?? Math.min(p.stage, stageNames.length - 1)),
    [slot, choose] = useState(page?.slot ?? 0)
  const [stratagem, setStratagem] = useState(0)
  const [plan, setPlan] = useState<Plan>(p.teams[slot].plan)
  const [title, , text] = stageNames[stage],
    s = p.teams[slot],
    { mine, foe, scene, chosen } = battlePlan(
      stage,
      stratagem,
      forceOf(w, p, slot, 100, plan),
      stageForce(stage),
      stageScene(stage),
    )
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
      head={
        <>
          <span className="goldText campaignStock">军令 {p.orders}</span>
          <Btn tiny onClick={() => open('river', { slot })}>
            江上会战
          </Btn>
        </>
      }
    >
      <div className="chapterList">
        {stageNames.map(([n], i) => (
          <button
            ref={stage === i ? selected : undefined}
            key={n}
            disabled={i > p.stage}
            className={stage === i ? 'on' : ''}
            onClick={() => {
              if (i !== stage) {
                select(i)
                setStratagem(0)
              }
            }}
          >
            <em>{String(i + 1).padStart(2, '0')}</em>
            <b>{n}</b>
            {i < p.stage ? <Check size={18} /> : i === p.stage ? <Flag size={17} /> : <Lock size={13} />}
          </button>
        ))}
      </div>
      <div className="campaignDetail">
        <div className="chapterScene">
          <EpicArt stage={stage} />
          <div className="chapterName">
            <h2>{title}</h2>
            <p>
              {scene.terrain} · {scene.weather}　{text}
            </p>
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
          <ChapterDecisions stage={stage} value={stratagem} change={setStratagem} />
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
              right={foe}
              {...scene}
              onChange={setPlan}
              source={
                (chosen ? chosen.name + ' · ' + chosen.effect : '沿用本关地形与天气') + '。列传不扣实际兵力。'
              }
            />
          </Formation>
          <div className="line">
            <Odds a={mine} b={foe} />
            <Btn tiny onClick={() => open('team', { slot })}>
              整编
            </Btn>
            <Btn
              primary
              disabled={stage > p.stage || !canOrder(s) || s.guard !== undefined || s.troops < 100}
              onClick={async () => {
                const r = await send({ type: 'challenge', stage, slot, plan, stratagem }, true)
                if (r?.report) open('battle', { id: r.report, tab: 'campaign', slot }, true)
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
          <div className="leadLaunch">
            <button
              disabled={
                !!w.finished ||
                stage > p.stage ||
                !canOrder(s) ||
                s.guard !== undefined ||
                s.troops < 100 ||
                (stage === p.stage && !p.orders)
              }
              onClick={() =>
                confirm(
                  '亲自指挥 · ' + title,
                  <div className="stack">
                    <p>
                      每合选择一条手令，可集火、救急或让武将施展战法。军势开局 2 点，每合恢复 1 点，最多 5
                      点。
                    </p>
                    <p>
                      将按当前编队开战，{stage < p.stage ? '本次复盘免费' : '消耗 1 枚军令'}
                      ，不损实际兵力。离开后从「列传」续战，转季会清除未完成的战斗。
                    </p>
                  </div>,
                  () => send({ type: 'commandBegin', stage, slot, plan, stratagem }, true),
                  '领军出战',
                )
              }
            >
              <CommandEmblem index={4} />
              亲自指挥
            </button>
            <small>列传不损兵。复盘免费，可补领星级奖励。每季首通物资只发一次。</small>
          </div>
        </div>
      </div>
    </Panel>
  )
}
