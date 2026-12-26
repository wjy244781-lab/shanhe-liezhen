import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  Gem,
  LockKeyhole,
  ChevronRight,
  Check,
  ArrowRight,
  Search,
  ScrollText,
  Star,
  UserRound,
} from 'lucide-react'
import { heroes } from '../engine/roster'
import { missing, stageNames, items } from '../engine/economy'
import { type Equipment, type Treasure } from '../engine/types'
import {
  affix,
  treasures,
  treasureAt,
  historyMark,
  statsOf,
  statLabels,
  refineCost,
  maxRefine,
  equipped,
  itemBusy,
} from '../engine/treasures'
import { episodes } from '../engine/episodes'
import { stageScene } from '../engine/war'
import { useGame, Panel, Btn, CostLine, Drawer, nums, Avatar, Empty, Tag } from './shared'

export function TreasureIcon({ id, size }: { id: number; size?: number }) {
  return (
    <i
      className="treasureIcon"
      aria-hidden
      style={{
        width: size,
        height: size,
        backgroundImage: 'url(./art/treasure' + (id < 12 ? 'A' : 'B') + '.webp)',
        backgroundPosition: ((id % 4) * 100) / 3 + '% ' + Math.floor((id % 12) / 4) * 50 + '%',
      }}
    />
  )
}
function StatPair({ gear }: { gear: Equipment }) {
  const info = treasures[gear.id],
    values = statsOf(gear)
  return (
    <div className="treasurePair">
      {[info.main, info.minor].map((key) => (
        <span key={key}>
          {statLabels[key]}
          <b>+{values[key]}</b>
        </span>
      ))}
    </div>
  )
}
function Step({ gear }: { gear: Equipment }) {
  const item = treasures[gear.id]
  return (
    <div className="relicStep">
      <div className="line">
        <b>精炼 {gear.lv} 级</b>
        <StatPair gear={gear} />
      </div>
      <p>
        {item.trait} · {affix(gear)}
      </p>
    </div>
  )
}

function Bearers({
  gear,
  select,
  close,
}: {
  gear: Treasure
  select: (id: number) => void
  close: () => void
}) {
  const { p } = useGame(),
    [query, search] = useState('')
  const team = (n: number) => p.teams.findIndex((s) => s.ids.includes(n))
  const ids = Object.keys(p.roster)
    .map(Number)
    .filter((n) => heroes[n].name.includes(query.trim()))
  ids.sort(
    (a, b) =>
      Number(itemBusy(p, a)) - Number(itemBusy(p, b)) ||
      Number(team(b) >= 0) - Number(team(a) >= 0) ||
      team(a) - team(b) ||
      p.roster[b].lv - p.roster[a].lv ||
      heroes[b].rarity - heroes[a].rarity ||
      a - b,
  )
  return (
    <Drawer title={'佩戴 · ' + treasures[gear.id].name} close={close}>
      <div className="bearerQuery">
        <Search size={18} />
        <input
          type="search"
          value={query}
          maxLength={12}
          placeholder="查找已招募的武将"
          aria-label="查找武将"
          onChange={(e) => search(e.target.value)}
        />
        <small>{ids.length} 人</small>
      </div>
      <div className="bearerList">
        {ids.length === 0 && <Empty>未找到符合条件的武将</Empty>}
        {ids.map((n) => {
          const h = heroes[n],
            slot = team(n),
            busy = itemBusy(p, n),
            same = gear.holder === n,
            old = equipped(p, n)
          return (
            <button
              key={n}
              disabled={busy || same}
              aria-label={'选择' + h.name}
              onClick={() => {
                close()
                select(n)
              }}
            >
              <Avatar id={n} dress={p.roster[n].dress} size={47} />
              <div>
                <b>{h.name}</b>{' '}
                <small>
                  Lv.{p.roster[n].lv} · {slot < 0 ? '待命' : '第' + nums[slot] + '军'}
                </small>
                <p>{old ? treasures[old.id].name + ' · ' + old.lv + ' 级' : '暂未佩戴'}</p>
              </div>
              {old && <TreasureIcon id={old.id} size={35} />}
              <span>{busy ? '在外' : same ? '已佩戴' : old ? '替换' : '佩戴'}</span>
            </button>
          )
        })}
      </div>
    </Drawer>
  )
}
export function Treasures() {
  const { page, p, confirm, send, open } = useGame()
  const [id, choose] = useState(page?.id ?? 0),
    [show, pick] = useState(false)
  const active = useRef<HTMLButtonElement>(null),
    detail = useRef<HTMLDivElement>(null)
  const gear = treasureAt(p, id),
    item = treasures[id],
    preview = gear ?? { id, lv: 1 },
    who = gear?.holder
  const unit = page?.slot
  const stars = treasures.reduce((n, t) => n + historyMark(p, t.id), 0)
  const replay = treasures.find((t) => t.id < p.stage && historyMark(p, t.id) < 3)
  const next = replay?.id ?? p.stage
  const busy = who !== undefined && itemBusy(p, who),
    cost = refineCost(preview.lv),
    lack = missing(p, cost)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    detail.current?.scrollTo(0, 0)
  }, [id])
  const equip = (hero: number) => {
    const old = equipped(p, hero),
      to = heroes[hero].name
    confirm(
      '交付' + to,
      <div className="stack">
        <div className="line">
          <Avatar id={hero} dress={p.roster[hero].dress} size={54} />
          <ArrowRight size={20} />
          <b>
            {item.name} · {preview.lv} 级
          </b>
          <TreasureIcon id={id} size={58} />
        </div>
        {who !== undefined && (
          <p>
            {heroes[who].name} 将卸下{item.name}。
          </p>
        )}
        {old && (
          <div>
            原有的{treasures[old.id].name}将收入库中。
            <Step gear={old} />
          </div>
        )}
        <Step gear={preview} />
      </div>,
      () => send({ type: 'equip', id, hero, from: who ?? -1, replace: old?.id ?? -1 }),
      '确认佩戴',
    )
  }
  const refine = () =>
    confirm(
      '精炼 · ' + item.name,
      <div className="stack">
        <Step gear={preview} />
        <Step gear={{ id, lv: preview.lv + 1 }} />
        <CostLine cost={cost} labels check />
      </div>,
      () => send({ type: 'refine', id, lv: preview.lv }),
      '确认精炼',
    )

  return (
    <Panel
      title="宝物库"
      sub={'收集 ' + (p.treasures?.length ?? 0) + ' / ' + treasures.length}
      wide
      className="treasury"
      head={
        <Btn tiny onClick={() => open('story')}>
          群雄列传
        </Btn>
      }
    >
      <div className="treasuryList">
        <div className="treasuryHeading">
          <span>
            <Gem size={16} />
            山河秘藏
          </span>
          <small>每将一件 · 跨季保留</small>
        </div>
        <div className="treasureGrid">
          {treasures.map((t) => {
            const piece = treasureAt(p, t.id)
            return (
              <button
                key={t.id}
                ref={t.id === id ? active : null}
                className={piece ? 'owned' : ''}
                aria-pressed={id === t.id}
                aria-label={t.name}
                onClick={() => choose(t.id)}
              >
                <TreasureIcon id={t.id} />
                {piece ? <small>+{piece.lv}</small> : <LockKeyhole size={13} />}
                {piece?.holder !== undefined && <em>{heroes[piece.holder].name}</em>}
                <span>{t.name}</span>
              </button>
            )
          })}
        </div>
        <div className="meritIndex">
          <div>
            <b>
              <Star fill="currentColor" size={16} />
              历季星级　{stars} / {treasures.length * 3}
            </b>
            <small>
              {next >= treasures.length
                ? '全卷三星 · 功成名就'
                : (replay ? '尚可补星　' : '本季进度　') + stageNames[next][0]}
            </small>
          </div>
          {next < treasures.length && (
            <Btn tiny onClick={() => open('story', { id: next })}>
              {replay ? '复盘补星' : '继续挑战'}
            </Btn>
          )}
        </div>
      </div>
      <div ref={detail} className="treasureDetail">
        <div className="treasureHero" key={id}>
          <TreasureIcon id={id} />
          <div>
            <small>
              卷 {String(id + 1).padStart(2, '0')}　{gear ? '精炼 ' + gear.lv + ' 级' : '尚未收集'}
            </small>
            <h2>{item.name}</h2>
            <p>{item.flavor}</p>
          </div>
        </div>
        <div className="treasureBody">
          <div className="treasureAttributes">
            <StatPair gear={preview} />
            <p>
              <Tag accent>{item.trait}</Tag>
              {affix(preview)}
            </p>
          </div>
          <button className="treasureOrigin" onClick={() => open('story', { id: Math.min(p.stage, id) })}>
            <ScrollText size={17} />
            <span>列传 · {stageNames[id][0]}</span>
            <Marks n={historyMark(p, id)} />
            <ChevronRight size={16} />
          </button>
          {gear ? (
            <>
              <div className="onBearer">
                {who !== undefined ? (
                  <button className="bearerName" onClick={() => open('hero', { id: who })}>
                    <Avatar id={who} dress={p.roster[who].dress} size={41} />
                    {heroes[who].name}
                    <ChevronRight size={15} />
                  </button>
                ) : (
                  <span>
                    <UserRound size={18} />
                    暂未佩戴
                  </span>
                )}
                {who !== undefined && (
                  <Btn
                    tiny
                    disabled={busy}
                    onClick={() =>
                      confirm(
                        '卸下宝物',
                        heroes[who].name + ' 的' + item.name + '将收入库中，精炼等级保留。',
                        () => send({ type: 'unequip', id, from: who }),
                        '确认卸下',
                      )
                    }
                  >
                    卸下
                  </Btn>
                )}
                <Btn tiny={who !== undefined} disabled={busy} primary onClick={() => pick(true)}>
                  {who !== undefined ? '更换武将' : '选择武将'}
                </Btn>
              </div>
              {unit !== undefined && p.roster[unit] && unit !== who && (
                <Btn disabled={busy || itemBusy(p, unit)} onClick={() => equip(unit)}>
                  交给{heroes[unit].name}
                  {itemBusy(p, unit) ? ' · 在外' : ''}
                </Btn>
              )}
              {busy && <small>持有者正在行军或驻防，召回后可更换或精炼。</small>}
              {gear.lv < maxRefine ? (
                <div className="refineLine">
                  <div>
                    <CostLine cost={cost} check />
                    <small>
                      {lack.length
                        ? lack.map((k) => items[k]).join('、') + '不足'
                        : '精炼至 ' + (gear.lv + 1) + ' 级 · 上限 ' + maxRefine + ' 级'}
                    </small>
                  </div>
                  <Btn disabled={busy || !!lack.length} onClick={refine}>
                    精炼
                  </Btn>
                </div>
              ) : (
                <p className="jade">已精炼至满级</p>
              )}
            </>
          ) : (
            <>
              <p className="hint">
                首次通过第 {id + 1} 关可得此物。
                {p.stage < id ? '请从第 ' + (p.stage + 1) + ' 关继续挑战。' : '现可前往挑战。'}
              </p>
              <Btn primary onClick={() => open('story', { id: Math.min(p.stage, id) })}>
                前往列传
              </Btn>
            </>
          )}
        </div>
      </div>
      {show &&
        gear &&
        createPortal(
          <Bearers gear={gear} select={equip} close={() => pick(false)} />,
          document.querySelector('.application')!,
        )}
    </Panel>
  )
}

export function Marks({ n }: { n: number }) {
  return (
    <span className="epicMarks" role="img" aria-label={n + ' 星'}>
      {[1, 2, 3].map((k) => (
        <Star key={k} size={14} fill={n >= k ? 'currentColor' : 'none'} opacity={n >= k ? 1 : 0.5} />
      ))}
    </span>
  )
}
export function EpicArt({ stage }: { stage: number }) {
  return (
    <div className="epicArt" aria-hidden>
      <i
        style={{
          backgroundImage: 'url(./art/epic' + (Math.floor(stage / 3) + 1) + '.webp)',
          backgroundPosition: 'center ' + (stage % 3) * 50 + '%',
        }}
      />
    </div>
  )
}

function Council({
  stage,
  value,
  commit,
  close,
}: {
  stage: number
  value: number
  commit: (v: number) => void
  close: () => void
}) {
  const { p } = useGame(),
    [current, pick] = useState(value)
  const orig = stageScene(stage),
    info = episodes[stage],
    best = historyMark(p, stage)
  const options = [
    { name: '依原局', effect: orig.terrain + ' · ' + orig.weather + '，保持原有兵势' },
    ...info.proposals,
  ]
  return (
    <Drawer title="战前军议" close={close}>
      <div className="council">
        <div className="councilView">
          <EpicArt stage={stage} />
          <div>
            第 {stage + 1} 关<h2>{stageNames[stage][0]}</h2>
          </div>
        </div>
        <p className="councilStory">{info.prose}</p>
        <div className="councilOptions">
          {options.map(({ name, effect }, i) => (
            <button key={name} aria-label={name} aria-pressed={current === i} onClick={() => pick(i)}>
              <b>{name}</b>
              <span>{effect}</span>
              {i === current && <Check size={19} />}
            </button>
          ))}
        </div>
        <div className="gradeRules">
          <b>
            历季最高　
            <Marks n={best} />
          </b>
          <p>获胜得一星，余兵至少六成、五合内获胜各加一星。</p>
          <p>首次达二星得 80 玉璧，三星再得 8 功勋。复盘可补领。</p>
        </div>
      </div>
      <div className="councilFooter">
        <small>仅影响本场推演与出战</small>
        <Btn
          primary
          onClick={() => {
            commit(current)
            close()
          }}
        >
          采纳军议
        </Btn>
      </div>
    </Drawer>
  )
}
export function ChapterDecisions({
  stage,
  value,
  change,
}: {
  stage: number
  value: number
  change: (v: number) => void
}) {
  const { p, open } = useGame(),
    [shown, show] = useState(false)
  const move = episodes[stage].proposals[value - 1],
    grade = historyMark(p, stage)
  return (
    <div className="chapterActions">
      <button
        className="chapterTreasure"
        onClick={() => open('treasures', { id: stage })}
        aria-label={'查看' + treasures[stage].name}
      >
        <TreasureIcon id={stage} size={44} />
        <div>
          <small>
            {grade ? '历季最佳' : '首通宝物'} {grade > 0 && <Marks n={grade} />}
          </small>
          <b>{treasures[stage].name}</b>
        </div>
        <ChevronRight size={14} />
      </button>
      <button className="chapterCouncil" onClick={() => show(true)} aria-label="战前军议">
        <ScrollText size={21} />
        <div>
          <small>战前军议</small>
          <b>{move?.name ?? '依原局'}</b>
        </div>
        <ChevronRight size={15} />
      </button>
      {shown &&
        createPortal(
          <Council stage={stage} value={value} commit={change} close={() => show(false)} />,
          document.querySelector('.application')!,
        )}
    </div>
  )
}
