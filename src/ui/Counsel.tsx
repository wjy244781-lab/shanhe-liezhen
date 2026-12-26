import { useMemo, useRef, useEffect, useState } from 'react'
import { Feather, ChevronRight, BookOpen, MapPin, Compass, Landmark, Swords, Hourglass } from 'lucide-react'
import { type Report, type Plan } from '../engine/types'
import {
  type Office,
  type Advice,
  type AdviceDestination,
  offices,
  teachers,
  recommendations,
  adviceBattle,
  debrief,
} from '../engine/counsel'
import { forecast, trials } from '../engine/forecast'
import { troopCount, formations } from '../engine/battle'
import { landLimit, teamLimit, bldLimit } from '../engine/economy'
import { heroes } from '../engine/roster'
import { Panel, Btn, Empty, Avatar, Tag, CostLine, fmt, useGame, leftTime, showClock } from './shared'

const icons = { road: Compass, hall: Landmark, war: Swords }
function Mentor({ office, quote }: { office: Office; quote?: string }) {
  const person = teachers[office]
  return (
    <aside className={'mentor ' + office} key={office}>
      <img draggable={false} src={'./art/mentor-' + office + '.webp'} alt={person.role + person.name} />
      <div>
        <small>{person.role}</small>
        <h2>{person.name}</h2>
        <p>{quote ?? person.quote}</p>
      </div>
    </aside>
  )
}
function Command({ advice, first }: { advice: Advice; first: boolean }) {
  const { p, w, focus, open, now } = useGame()
  const { title, topic, note, to, button, cost, until } = advice
  const matchup = adviceBattle(w, p, to)
  const key = JSON.stringify(matchup)
  const best = useMemo(
    () => matchup && forecast(matchup.mine, matchup.foe, matchup.weather, matchup.terrain)[0],
    [key],
  )
  const navigate = (target: AdviceDestination, plan?: Plan) => {
    const { name, ...args } = target
    if (target.name === 'tile') focus(target.id, true, target.slot)
    else if (target.name === 'march') open('march', { ...args, plan })
    else open(name, args)
  }
  return (
    <article className={'directive' + (first ? ' major' : '')} data-tip={advice.key}>
      <header>
        <span>{topic}</span>
        <h3>{title}</h3>
      </header>
      <p>{note}</p>
      {best && matchup && (
        <div className={'coachOdds' + (best.wins < trials * 0.75 ? ' risk' : '')}>
          <span>
            {matchup.weather} · {best.plan}阵
          </span>
          <b>
            {best.wins} / {trials} 胜
          </b>
          <span>平均损失 {fmt(best.loss)}</span>
          <small>
            {best.wins < trials * 0.75 ? '风险较高，可先整编。' : '按预计抵达天气试算，实际战果可能不同。'}
          </small>
        </div>
      )}
      <footer>
        {cost && <CostLine cost={cost} check />}
        {until !== undefined && (
          <span className="coachTime">
            <Hourglass size={14} />
            {leftTime(until - now)}
          </span>
        )}
        <div className="stretch" />
        {to.name === 'march' && (
          <Btn tiny onClick={() => focus(to.id, true, to.slot)}>
            <MapPin size={14} />
            定位
          </Btn>
        )}
        <Btn primary={first} tiny onClick={() => navigate(to, best?.plan)}>
          {button}
          <ChevronRight size={14} />
        </Btn>
      </footer>
    </article>
  )
}
export function Counsel() {
  const { w, p, l, expansion, open, page } = useGame()
  const [current, pick] = useState<Office>(() => offices.find((n) => n === page?.tab) ?? 'road')
  const stack = useRef<HTMLDivElement>(null)
  useEffect(() => {
    stack.current?.scrollTo(0, 0)
  }, [current])
  const notes = recommendations(current, w, p, expansion)
  const counters = {
    road: ['领地 ' + l.lands + ' / ' + landLimit(p), '城关 ' + l.cities, '军令 ' + p.orders],
    hall: [
      '太守府 ' + p.built.hall + ' 级',
      '工期 ' + p.works.length + ' / ' + bldLimit(p),
      '铜钱 ' + fmt(p.stock.coin),
    ],
    war: [
      '军队 ' + p.teams.filter((s) => s.ids.length > 0).length + ' / ' + teamLimit(p),
      '预备兵 ' + fmt(p.reserve),
      '军令 ' + p.orders,
    ],
  }
  return (
    <Panel
      title="军师问策"
      sub={'第 ' + w.season + ' 季'}
      className="councilRoom"
      wide
      head={
        <Btn tiny onClick={() => open('guide')}>
          <BookOpen size={16} />
          指南
        </Btn>
      }
    >
      <Mentor office={current} />
      <div className="adviserDesk">
        <nav aria-label="请教幕僚">
          {offices.map((k) => {
            const Icon = icons[k]
            return (
              <button key={k} aria-pressed={current === k} onClick={() => pick(k)}>
                <Icon size={19} />
                {teachers[k].subject}
              </button>
            )
          })}
        </nav>
        <div className="coachFacts">
          {counters[current].map((v) => (
            <span key={v.split(' ')[0]}>{v}</span>
          ))}
        </div>
        <div className="directives" ref={stack}>
          {notes.map((advice, i) => (
            <Command advice={advice} first={i === 0} key={current + advice.key} />
          ))}
          <p className="coachNote">
            <Feather size={14} />
            随战局更新。查看建议不会自动下令。
          </p>
        </div>
      </div>
    </Panel>
  )
}

function Analysis({ report }: { report: Report }) {
  const { open } = useGame()
  const battle = report.fight!,
    defend = !!report.defense
  const rows = useMemo(
    () => forecast(battle.left, battle.right, battle.weather, battle.terrain, defend),
    [battle, defend],
  )
  const { us, them, ours, offense, pressure, support } = debrief(report)
  const best = rows[0],
    prior = rows.find((r) => r.plan === us.plan)
  const performers = [
    { label: '伤害最高', n: offense.damage, id: offense.hero },
    { label: '承伤最多', n: pressure.suffered, id: pressure.hero },
    { label: '恢复最多', n: support.healed, id: support.hero },
  ].filter((x) => x.n > 0)
  const outlook =
    best && prior
      ? best.wins === 0
        ? '各阵的样本均未取胜，建议先补兵或提升带兵上限。'
        : best.plan === us.plan
          ? '原阵在本组样本中排在首位。'
          : best.wins > prior.wins
            ? best.plan + '比' + us.plan + '多胜 ' + (best.wins - prior.wins) + ' 场。'
            : best.loss < prior.loss
              ? '胜场相同，' + best.plan + '平均少损 ' + fmt(prior.loss - best.loss) + ' 兵。'
              : '两阵胜场与平均兵损相同，可比较歼敌数与兵种搭配。'
      : ''
  return (
    <Panel
      title="战后推演"
      sub={report.kind}
      className="councilRoom tacticsReview"
      wide
      head={
        <Btn tiny onClick={() => open('battle', { data: report })}>
          重播
        </Btn>
      }
    >
      <Mentor office="war" quote="只换阵势，再看这一战。" />
      <div className="reviewPaper">
        <div className="reviewHead">
          <div>
            <small>
              {report.kind} · {showClock(report.time)}
            </small>
            <h3>
              {us.name}　对　{them.name}
            </h3>
          </div>
          <Tag accent>
            {defend ? '守方' : '攻方'} · {report.won ? '胜' : '负'}
          </Tag>
        </div>
        <div className="coachFacts">
          <span>
            {battle.terrain} · {battle.weather}
          </span>
          <span>原阵 {us.plan}</span>
          <span>
            余兵 {fmt(ours)} / {fmt(troopCount(us))}
          </span>
        </div>
        <div className="highlights">
          {performers.map((v) => (
            <div key={v.label}>
              <Avatar id={v.id} size={38} dress={us.units.find((u) => u.id === v.id)?.dress} />
              <div>
                <small>{v.label}</small>
                <b>{heroes[v.id].name}</b>
                <span>{fmt(v.n)}</span>
              </div>
            </div>
          ))}
        </div>
        {best && (
          <>
            <div className="studyRow top">
              <span>我方阵型</span>
              <span>胜 / {trials} 场</span>
              <span>平均兵损</span>
              <span>平均歼敌</span>
            </div>
            {rows.map((r) => (
              <div className={'studyRow' + (r === best ? ' best' : '')} key={r.plan}>
                <span>
                  {r.plan}
                  {r.plan === us.plan && <em>原</em>}
                </span>
                <span>{r.wins}</span>
                <span>{fmt(r.loss)}</span>
                <span>{fmt(r.hits)}</span>
              </div>
            ))}
            <div className="insight">
              <b>{outlook}</b>
              <p>
                {best.plan} · {formations[best.plan]}
              </p>
            </div>
          </>
        )}
        <p className="hint">
          按战报开战时的双方兵力、站位、装备、士气和战场环境，保留对方的{them.plan}
          阵。每阵以同一组独立样本试战 {trials} 场。
          {report.commands ? '各阵均由武将自行作战，未使用当时的手令。' : ''}
          样本只供比较，不改变战报或部队配置。
        </p>
      </div>
    </Panel>
  )
}
export function AfterAction() {
  const { page, p } = useGame()
  const [report] = useState(
    () => (page?.data as Report | undefined) ?? p.reports.find((r) => r.id === page?.id),
  )
  return report?.fight ? (
    <Analysis report={report} />
  ) : (
    <Panel title="战后推演">
      <Empty>未找到这场战斗的记录</Empty>
    </Panel>
  )
}
