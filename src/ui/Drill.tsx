import { useMemo, useState, useRef } from 'react'
import {
  ArrowLeftRight,
  BookOpen,
  ScrollText,
  Copy,
  Check,
  Dices,
  Plus,
  Shield,
  Swords,
  Flag,
  ChevronRight,
} from 'lucide-react'
import {
  type Detachment,
  type Drill,
  type Trainee,
  createDrill,
  company,
  companies,
  detachment,
  readManual,
  removeTrainee,
  replaceTrainee,
  drillForces,
  drillReport,
  standards,
  grounds,
  skies,
  writeDrill,
  readDrill,
} from '../engine/drill'
import { type Dispatch, type Force, type Plan } from '../engine/types'
import { heroes, bonds, arts, techniques, armEdge } from '../engine/roster'
import { forceValue, formations, plans } from '../engine/battle'
import { Btn, IconBtn, Drawer, Panel, Portrait, Avatar, Tag, fmt, posName, nums, useGame } from './shared'
import { Gallery } from './Officers'
import { Playback } from './Battles'
import { Forecast } from './Forecast'

type Wing = 'left' | 'right'
type Seat = { wing: Wing; index: number }
const camp = { left: '青旗', right: '赤旗' }
type Action = { drill: Drill; manual: boolean }
export function Spar() {
  const { page } = useGame()
  const { drill, manual } = page!.data as Action
  const [track, update] = useState<{ moves?: Dispatch[]; auto: boolean; from: number }>(() => ({
    moves: manual ? [] : undefined,
    auto: !manual,
    from: 0,
  }))
  const r = useMemo(() => drillReport(drill, track.moves, track.auto), [drill, track])
  function step(move?: Dispatch) {
    update({
      moves: move ? [...(track.moves ?? []), move] : track.moves,
      auto: !move,
      from: r.fight!.rounds.length,
    })
  }
  return <Playback key={track.from} report={r} from={track.from} rehearse={step} />
}

function DrillCode({ value, close, apply }: { value: Drill; close: () => void; apply: (d: Drill) => void }) {
  const [raw, type] = useState('')
  const [message, show] = useState('')
  const current = writeDrill(value)
  const field = useRef<HTMLInputElement>(null)
  const [copied, set] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(current)
      set(true)
      show('演武谱已复制')
    } catch {
      field.current?.focus()
      field.current?.select()
      show('已选中演武谱，请长按或使用键盘复制。')
    }
  }
  function load() {
    try {
      const d = readDrill(raw)
      apply(d)
      close()
    } catch (e) {
      show(e instanceof Error ? e.message : '演武谱有误')
    }
  }
  return (
    <Drawer title="演武谱" close={close}>
      <div className="drillCode">
        <h3>当前对阵 · 第 {value.sample} 局</h3>
        <input
          ref={field}
          readOnly
          aria-label="当前演武谱"
          value={current}
          onFocus={(e) => e.target.select()}
        />
        <Btn onClick={copy}>{copied ? <Check size={16} /> : <Copy size={16} />}复制演武谱</Btn>
        <p>
          同版本下用相同演武谱和相同手令，可复现同一场战斗。只记录对阵双方与开局条件，不含你的账号和存档。
        </p>
        <label htmlFor="drillImport">载入另一份演武谱</label>
        <input
          id="drillImport"
          value={raw}
          maxLength={64}
          placeholder="粘贴以 SH1 开头的演武谱"
          onChange={(e) => {
            type(e.target.value)
            show('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && raw.trim()) load()
          }}
        />
        <Btn primary onClick={load} disabled={!raw.trim()}>
          载入对阵
        </Btn>
        <span role="status">{message}</span>
      </div>
    </Drawer>
  )
}

function Manual({
  soldier,
  close,
  apply,
}: {
  soldier: Trainee
  close: () => void
  apply: (book: number) => void
}) {
  const hero = heroes[soldier.id]
  return (
    <Drawer title={hero.name + ' · 试配兵书'} close={close}>
      <div className="drillBooks">
        <div>
          <Avatar id={hero.id} size={64} />
          <section>
            <h3>{hero.skill}</h3>
            <p>{arts[hero.art].text}</p>
          </section>
        </div>
        {techniques.map((m, i) => (
          <button
            key={m.name}
            aria-pressed={i === soldier.manual}
            aria-label={'试配' + m.name}
            onClick={() => apply(i)}
          >
            <b>{m.name}</b>
            <span>{m.text}</span>
            {i === soldier.manual ? <Check size={15} /> : <ChevronRight size={15} />}
          </button>
        ))}
        <p>任意试配，退出演武场后不改变武将原有兵书。</p>
      </div>
    </Drawer>
  )
}
function SelectOfficer({
  team,
  seat,
  close,
  choose,
  remove,
}: {
  team: Detachment
  seat: Seat
  close: () => void
  choose: (id: number) => void
  remove: () => void
}) {
  const who = team.units[seat.index]
  const current = who && heroes[who.id]
  return (
    <Drawer title={camp[seat.wing] + ' · ' + posName[seat.index]} close={close}>
      <div className="drillPick">
        {current && (
          <header>
            <Avatar id={current.id} size={48} />
            <div>
              <b>
                {current.name} · {current.skill}
              </b>
              <small>
                {current.arm}兵 · 克制{armEdge[current.arm]}兵
              </small>
            </div>
            <Btn tiny disabled={team.units.length === 1} onClick={remove}>
              撤下
            </Btn>
          </header>
        )}
        <p>选择武将上阵，选择同军已上阵的武将可换位。</p>
        <Gallery mode="drill" list={heroes} chosen={team.units.map((u) => u.id)} onClick={choose} />
      </div>
    </Drawer>
  )
}
function WingBoard({
  wing,
  force,
  group,
  replace,
  edit,
  book,
}: {
  wing: Wing
  force: Force
  group: Detachment
  replace: (v: Detachment) => void
  edit: (s: Seat) => void
  book: (s: Seat) => void
}) {
  const { p } = useGame()
  const name = camp[wing],
    ids = group.units.map((u) => u.id),
    effects = bonds(ids)
  const preset = companies.find((c) => c.ids.join(',') === ids.join(','))
  const load = (s: string) => {
    if (s.startsWith('own')) {
      const t = p.teams[Number(s.slice(3))]
      const d = detachment(t.ids, t.plan)
      for (const u of d.units) u.manual = p.roster[u.id].manual
      replace(d)
    } else replace(company(Number(s)))
  }
  return (
    <article className={'drillWing ' + wing}>
      <header>
        <b>
          <Flag size={16} fill="currentColor" />
          {name}军
        </b>
        <span>战力 {fmt(forceValue(force))}</span>
        <select aria-label={name + '阵容'} value="" onChange={(e) => load(e.target.value)}>
          <option disabled value="">
            {preset?.name ?? '自选阵容'}
          </option>
          <optgroup label="调入我军阵容">
            {p.teams.map(
              (t, i) =>
                t.ids.length > 0 && (
                  <option key={'t' + i} value={'own' + i}>
                    第{nums[i]}军 · {heroes[t.ids[0]].name}
                  </option>
                ),
            )}
          </optgroup>
          <optgroup label="名将阵容">
            {companies.map((c, i) => (
              <option key={c.name} value={i}>
                {c.name}
              </option>
            ))}
          </optgroup>
        </select>
      </header>
      <div className="drillRows">
        {posName.map((label, i) => {
          const u = group.units[i]
          const hero = u && heroes[u.id]
          const slot = { wing, index: i }
          if (!u)
            return i === group.units.length ? (
              <button
                className="drillEmpty"
                key={label}
                aria-label={'添加' + name + label}
                onClick={() => edit(slot)}
              >
                <Plus size={28} />
                {label}
              </button>
            ) : null
          return (
            <section key={label}>
              <button
                className="drillPortrait"
                aria-label={name + label + ' · ' + hero.name}
                onClick={() => edit(slot)}
              >
                <Portrait id={hero.id} detail />
                <span>{label}</span>
                <div>
                  <h3>{hero.name}</h3>
                  <small>
                    {hero.arm} · {hero.skill}
                  </small>
                </div>
              </button>
              <button className="drillPageBook" aria-label={name + label + '兵书'} onClick={() => book(slot)}>
                <BookOpen size={14} />
                {u.manual ? techniques[u.manual].name : '兵书'}
              </button>
            </section>
          )
        })}
      </div>
      <div className="drillBonds">
        <span>{effects.length ? '羁绊 ' + effects.length : '暂无羁绊'}</span>
        {effects.join(' · ')}
      </div>
      <div className="drillPlan">
        <select
          aria-label={name + '阵型'}
          value={group.plan}
          onChange={(e) => replace({ ...group, plan: e.target.value as Plan })}
        >
          {plans.map((p) => (
            <option key={p} value={p}>
              {p}阵
            </option>
          ))}
        </select>
        <p>{formations[group.plan]}</p>
      </div>
    </article>
  )
}

export function DrillYard() {
  const { page, open, toast } = useGame()
  const [d, set] = useState<Drill>(() => createDrill(page?.id))
  const [edit, pick] = useState<Seat>()
  const [book, chooseBook] = useState<Seat>()
  const [sharing, share] = useState(false)
  const [help, guide] = useState(false)
  const forces = drillForces(d)
  const stage = standards[d.standard]
  const update = (patch: Partial<Drill>) => set({ ...d, ...patch })
  const replace = (wing: Wing, v: Detachment) => update({ [wing]: v })
  const exchange = () => update({ left: d.right, right: d.left })
  const launch = (manual: boolean) => open('spar', { data: { drill: d, manual } satisfies Action })
  const army = (wing: Wing) => (
    <WingBoard
      wing={wing}
      force={forces[wing]}
      group={d[wing]}
      replace={(v) => replace(wing, v)}
      edit={pick}
      book={chooseBook}
    />
  )
  const active = page?.id
  const first = active !== undefined && d.left.units[1]?.id === active && d.left.units[1]?.manual === 4
  return (
    <>
      <Panel
        title="演武场"
        sub="自选两军 · 自由切磋"
        wide
        className="drillYard"
        head={
          <>
            <Btn tiny onClick={() => share(true)}>
              <ScrollText size={15} />
              演武谱
            </Btn>
            <Btn tiny onClick={() => guide(true)}>
              规则
            </Btn>
          </>
        }
        foot={
          <div className="drillFoot">
            <div>
              <Shield size={17} />
              不耗军令、兵力或资源
            </div>
            <Forecast
              {...forces}
              weather={d.weather}
              terrain={d.terrain}
              onChange={(plan) => replace('left', { ...d.left, plan })}
              source="青旗军试阵。"
            />
            <Btn onClick={() => launch(false)}>自动交战</Btn>
            <Btn primary onClick={() => launch(true)}>
              <Swords size={17} />
              亲自指挥
            </Btn>
          </div>
        }
      >
        <div className="drillScape">
          <div className="drillChoices">
            <label>
              地势
              <select
                aria-label="演武地势"
                value={d.terrain}
                onChange={(e) => update({ terrain: e.target.value as Drill['terrain'] })}
              >
                {grounds.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label>
              天气
              <select
                aria-label="演武天气"
                value={d.weather}
                onChange={(e) => update({ weather: e.target.value as Drill['weather'] })}
              >
                {skies.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label>
              兵力
              <select
                aria-label="演武规格"
                value={d.standard}
                onChange={(e) => update({ standard: +e.target.value })}
              >
                {standards.map((g, i) => (
                  <option value={i} key={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              aria-label="换一局"
              title="更换随机开局"
              onClick={() => update({ sample: (d.sample % 999) + 1 })}
            >
              <Dices size={17} />第 {d.sample} 局
            </button>
          </div>
          <div className="drillGround">
            {army('left')}
            <div className="drillSwitch">
              <b>战</b>
              <IconBtn title="交换两军" onClick={exchange}>
                <ArrowLeftRight size={21} />
              </IconBtn>
            </div>
            {army('right')}
          </div>
          <div className="drillEqual">
            <span>
              每将 {fmt(stage.hp)} 兵 · {stage.lv} 级 · 战法 {stage.ability} 级
            </span>
            <p>
              {first
                ? heroes[active!].name + '携先登，首合行动必放战法。'
                : '点画像换将，点兵书试配。你指挥青旗军。'}
            </p>
          </div>
        </div>
      </Panel>
      {edit && (
        <SelectOfficer
          seat={edit}
          team={d[edit.wing]}
          close={() => pick(undefined)}
          choose={(id) => {
            replace(edit.wing, replaceTrainee(d[edit.wing], edit.index, id))
            pick(undefined)
          }}
          remove={() => {
            replace(edit.wing, removeTrainee(d[edit.wing], edit.index))
            pick(undefined)
          }}
        />
      )}
      {book && (
        <Manual
          soldier={d[book.wing].units[book.index]}
          close={() => chooseBook(undefined)}
          apply={(id) => {
            replace(book.wing, readManual(d[book.wing], book.index, id))
            chooseBook(undefined)
          }}
        />
      )}
      {sharing && (
        <DrillCode
          value={d}
          apply={(scenario) => {
            set(scenario)
            toast('已载入演武谱')
          }}
          close={() => share(false)}
        />
      )}
      {help && (
        <Drawer title="切磋规则" close={() => guide(false)}>
          <div className="drillGuide">
            <h3>自由布阵</h3>
            <p>
              两军各一至三将，未招募也可以加入。点阵容名调入我军或挑选名将组合，点画像换将。选择同军已有武将可互换站位。选兵书可查看这位武将的战法。
            </p>
            <h3>双方同级</h3>
            <p>
              每将按所选规格分配兵力、等级、战法等级。零进阶，士气
              100，不带宝物或城建加成。调入我军只取武将、阵型和兵书。阵容、羁绊、兵书、天气、地势按实战生效。
            </p>
            {standards.map((s) => (
              <div key={s.name}>
                <Tag>{s.name}</Tag>
                {s.lv} 级 · 战法 {s.ability} 级 · {fmt(s.hp)} 兵
              </div>
            ))}
            <h3>再比一局</h3>
            <p>
              你指挥青旗军。开局条件、局号与手令相同时可以重现战果。点骰子换下一局，或用演武谱分享设置。阵型推演另取独立样本比较阵型。
            </p>
            <p>不扣物资，也不发奖。演武记录仅供本场查看，退出后不保留。离开演武场前可复制演武谱。</p>
          </div>
        </Drawer>
      )}
    </>
  )
}
