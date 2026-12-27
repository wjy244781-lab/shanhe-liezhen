import { raiment } from '../engine/solar'
import { Sky, SilkAction } from './Solar'
import { TreasureIcon } from './Treasures'
import { equipped, potency, treasures, affix } from '../engine/treasures'
import { DraftBook } from './DraftBook'
import { useState, useLayoutEffect, useMemo, useRef } from 'react'
import { Albums } from './Albums'
import { Diptych } from './Diptych'
import { backs, costumeNames, costumeSeries, pastSkillNames } from '../engine/roster'
import { ArrowDown, ArrowUp, Check, GalleryHorizontal, Play, Plus, Search, Shirt, X } from 'lucide-react'
import { heroes, arts, armEdge, arms, clans, bonds, links, techniques, type Hero } from '../engine/roster'
import {
  newOfficer,
  manualCost,
  teamLimit,
  maxTroops,
  officerLimit,
  reserveLimit,
  troopCost,
  nextLevel,
  maxLevel,
  maxSkill,
  rankNeed,
  trainCost,
  trainingBundle,
  tuition,
} from '../engine/economy'
import { forceValue, rating, formations } from '../engine/battle'
import { tiles } from '../engine/map'
import { forceOf, assault } from '../engine/war'
import { assigned, busy, manualGate } from '../engine/game'
import { stylePrice, stylesFor } from '../engine/recruit'
import {
  Btn,
  IconBtn,
  Panel,
  Empty,
  Avatar,
  Portrait,
  Heading,
  Stars,
  Progress,
  Sprite,
  Amount,
  CostLine,
  Stepper,
  Tag,
  Card,
  Tabs,
  useGame,
  fmt,
  leftTime,
  nums,
  posName,
} from './shared'
import { Formation, TroopChoice } from './Territory'
import { smartTarget } from './tasks'
export function Gallery({
  list,
  onClick,
  chosen,
  mode = 'normal',
}: {
  list: Hero[]
  onClick: (id: number) => void
  chosen?: number[]
  mode?: 'normal' | 'team' | 'wish' | 'redeem' | 'drill'
}) {
  const { p } = useGame()
  const [text, search] = useState(''),
    [clan, group] = useState('全部'),
    [arm, setArm] = useState('兵种'),
    [rank, stars] = useState('星级')
  const [order, sort] = useState('默认')
  const filtered = list.filter(
    (h) =>
      (!text ||
        [
          h.name,
          h.skill,
          pastSkillNames[h.id] ?? '',
          h.role,
          h.arm,
          h.clan,
          arts[h.art].name,
          costumeNames[h.id],
          costumeSeries[h.id],
          raiment(h.id)?.title ?? '',
          raiment(h.id)?.term ?? '',
        ].some((v) => v.includes(text))) &&
      (clan === '全部' || h.clan === clan) &&
      (arm === '兵种' || h.arm === arm[0]) &&
      (rank === '星级' || h.rarity === Number(rank[0])),
  )
  if (order === '未得') filtered.sort((a, b) => Number(!!p.roster[a.id]) - Number(!!p.roster[b.id]))
  if (order === '星级') filtered.sort((a, b) => b.rarity - a.rarity)
  if (order === '最新') filtered.reverse()
  if (order === '等级') filtered.sort((a, b) => (p.roster[b.id]?.lv ?? 0) - (p.roster[a.id]?.lv ?? 0))
  if (order === '进阶') filtered.sort((a, b) => (p.roster[b.id]?.rank ?? 0) - (p.roster[a.id]?.rank ?? 0))
  if (order === '信物') filtered.sort((a, b) => (p.roster[b.id]?.copies ?? 0) - (p.roster[a.id]?.copies ?? 0))
  if (order === '已得') filtered.sort((a, b) => Number(!!p.roster[b.id]) - Number(!!p.roster[a.id]))
  // The world clock updates twice per second. Keep card subtrees between ticks for unchanged lineups.
  const pick = useRef(onClick)
  useLayoutEffect(() => {
    pick.current = onClick
  }, [onClick])
  const signature =
    filtered
      .map(({ id }) => {
        const o = p.roster[id]
        return o ? [id, o.lv, o.rank, o.copies, o.dress, assigned(p, id)].join('/') : String(id)
      })
      .join(',') +
    '|' +
    chosen?.join(',')
  const cards = useMemo(
    () =>
      filtered.map((h) => {
        const o = p.roster[h.id],
          slot = assigned(p, h.id)
        return (
          <Card
            key={h.id}
            id={h.id}
            officer={mode === 'drill' ? undefined : o}
            missing={!o && mode === 'normal'}
            active={chosen?.includes(h.id)}
            extra={
              mode === 'drill' ? null : mode === 'redeem' ? (
                <span className="cardFlag">勋 {[12, 45, 140][h.rarity - 3]}</span>
              ) : slot >= 0 && mode === 'normal' ? (
                <span className="cardFlag">第{nums[slot]}军</span>
              ) : o?.copies ? (
                <span className="cardFlag">信物 {o.copies}</span>
              ) : null
            }
            onClick={() => pick.current(h.id)}
          />
        )
      }),
    [mode, signature],
  )
  return (
    <>
      <div className="filterBar">
        <div className="searchBox">
          <Search size={15} />
          <input
            aria-label="搜索武将"
            placeholder="武将 / 战法 / 衣装"
            value={text}
            onChange={(e) => search(e.target.value.trim())}
          />
        </div>
        <select value={clan} aria-label="阵营" onChange={(e) => group(e.target.value)}>
          {['全部', ...clans].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select value={arm} aria-label="兵种" onChange={(e) => setArm(e.target.value)}>
          {['兵种', ...arms.map((a) => a + '兵')].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {mode !== 'wish' && (
          <select value={rank} aria-label="星级" onChange={(e) => stars(e.target.value)}>
            {['星级', '5星', '4星', '3星'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        {mode !== 'wish' && mode !== 'drill' && (
          <select value={order} aria-label="排序" onChange={(e) => sort(e.target.value)}>
            {['默认', '等级', '进阶', '信物', '已得', '未得', '星级', '最新'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
      </div>
      <div className="galleryList">{cards}</div>
      {!filtered.length && <Empty>没有符合条件的武将</Empty>}
    </>
  )
}
export function Heroes() {
  const { p, page, open } = useGame()
  const [tab, change] = useState(page?.tab ?? '麾下')
  const roster = heroes.filter((h) => !!p.roster[h.id])
  return (
    <Panel
      title="武将"
      sub={roster.length + ' / ' + heroes.length}
      wide
      className="bookPage"
      head={
        <>
          <Btn tiny className="silkEntry" onClick={() => open('solar')}>
            四时衣冠
          </Btn>
          <Btn tiny primary onClick={() => open('draw')}>
            招募
          </Btn>
        </>
      }
    >
      <Tabs options={['麾下', '图鉴', '画册', '羁绊']} value={tab} onChange={change} />
      {tab === '画册' ? (
        <Albums start={page?.id} />
      ) : tab !== '羁绊' ? (
        <Gallery list={tab === '麾下' ? roster : heroes} onClick={(id) => open('hero', { id })} />
      ) : (
        <div className="inset">
          <p className="hint">
            同一羁绊中至少两人同军上阵，全队伤害提高 5.5%。同阵营、相同兵种或三种不同兵种也会激活额外加成。
          </p>
          <div className="bondList">
            {links.map((v) => (
              <div className="research" key={v.name}>
                <Heading
                  title={v.name}
                  aside={
                    <Tag>
                      {v.members.filter((n) => !!p.roster[n]).length} / {v.members.length}
                    </Tag>
                  }
                />
                <div className="row faces">
                  {v.members.map((n) => (
                    <button
                      key={n}
                      className={p.roster[n] ? '' : 'grey'}
                      onClick={() => open('hero', { id: n })}
                    >
                      <Avatar id={n} dress={p.roster[n]?.dress} />
                      <small>{heroes[n].name}</small>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Panel>
  )
}
export function HeroInfo() {
  const { p, page, open, send, confirm } = useGame()
  const [tab, change] = useState('武将'),
    [manual, choose] = useState(1)
  const id = page!.id!,
    h = heroes[id],
    o = p.roster[id] ?? newOfficer(),
    owned = !!p.roster[id]
  const gear = equipped(p, id),
    vals = rating({ ...o, hp: 0, id, equipment: gear }),
    skill = arts[h.art],
    slot = assigned(p, id)
  const cost = [12, 45, 140][h.rarity - 3]
  const max = o.lv === maxLevel
  const bundle = trainingBundle(p, o)
  const learnable = manualGate(manual) <= p.built.hall
  return (
    <Panel
      title={owned ? '武将详情' : '武将图鉴'}
      sub={owned && slot >= 0 ? '第' + nums[slot] + '军' : ''}
      wide
      className="heroInfo"
      head={
        <div className="row">
          <Amount k="book" n={p.stock.book} />
          <Amount k="coin" n={p.stock.coin} />
        </div>
      }
    >
      <div className="bigPortrait">
        <Portrait detail id={h.id} dress={o.dress} />
        {o.dress === 'solar' && <Sky air={raiment(id)?.air} />}
        <div className="artName">
          <h2>{h.name}</h2>
          <Stars n={h.rarity} />
        </div>
        {h.rarity === 5 && (
          <Btn className="legendEntry" onClick={() => open('summon', { id })}>
            <Play size={16} fill="currentColor" />
            登场
          </Btn>
        )}
        <Btn onClick={() => open('outfit', { id })}>
          <Shirt size={17} />
          衣装
        </Btn>
      </div>
      <div className="heroPane">
        <div className="hTitle">
          <div className={'clan c' + clans.indexOf(h.clan)}>{h.clan}</div>
          <h2>{h.name}</h2>
          <Tag accent>{h.arm}兵</Tag>
          <Tag>{h.role}</Tag>
          <Btn tiny onClick={() => open('drill', { id })}>
            试用
          </Btn>
        </div>
        <Tabs value={tab} options={['武将', '战法', '兵书', '进阶']} onChange={change} />
        <div className="hDetail stack">
          {tab === '武将' ? (
            <>
              <div className="line">
                <b>
                  等级 {o.lv} / {maxLevel}
                </b>
                <span>{max ? '已满级' : o.xp + ' / ' + nextLevel(o.lv)}</span>
              </div>
              <Progress v={max ? 1 : o.xp} max={max ? 1 : nextLevel(o.lv)} />
              <div className="metrics">
                {['武力', '统御', '智谋', '速度'].map((label, i) => (
                  <div key={label}>
                    <span>{label}</span>
                    <b>{Object.values(vals)[i]}</b>
                    <Progress v={Object.values(vals)[i]} max={225} />
                  </div>
                ))}
              </div>
              <div className="line">
                <span>克制 {armEdge[h.arm]}兵</span>
                <span>带兵 {owned ? fmt(officerLimit(p, id)) : '未入阵'}</span>
              </div>
              {owned && (
                <button
                  className="heroGear"
                  onClick={() => open('treasures', { id: gear?.id ?? 0, slot: id })}
                  aria-label="宝物库"
                >
                  {gear && <TreasureIcon id={gear.id} size={37} />}
                  <div>
                    <b>{gear ? treasures[gear.id].name + ' · ' + gear.lv + ' 级' : '佩戴宝物'}</b>
                    <small>{gear ? affix(gear) : '通关列传收集宝物'}</small>
                  </div>
                  <span>宝物库 ›</span>
                </button>
              )}
              <div className="signature">
                <div className="row">
                  <Sprite k="book" size={36} />
                  <b>
                    {h.skill} · Lv.{o.ability}
                  </b>
                </div>
                <p>{skill.text}</p>
              </div>
              {owned ? (
                max ? null : (
                  <div className="trainingLine">
                    <CostLine cost={trainCost(o)} check />
                    <div className="row">
                      {bundle.n > 1 && (
                        <Btn
                          onClick={() =>
                            confirm(
                              '连续研习',
                              <div className="stack">
                                <p>
                                  {h.name} 将从 {o.lv} 级升至 {o.lv + bundle.n} 级。
                                </p>
                                <CostLine cost={bundle.cost} check />
                              </div>,
                              () => send({ type: 'train', id, n: bundle.n }),
                              '确认升级',
                            )
                          }
                        >
                          连升 {bundle.n} 级
                        </Btn>
                      )}
                      <Btn primary onClick={() => send({ type: 'train', id })}>
                        研习升级
                      </Btn>
                    </div>
                  </div>
                )
              ) : (
                <div className="line">
                  <span>功勋 {p.stock.badge}</span>
                  <Btn
                    primary
                    onClick={() =>
                      confirm('兑换 ' + h.name, <Amount k="badge" n={cost} show />, () =>
                        send({ type: 'redeem', id }),
                      )
                    }
                  >
                    兑换 <Amount k="badge" n={cost} />
                  </Btn>
                </div>
              )}
              <div className="row wrap">
                {h.rarity === 5 && (
                  <Btn tiny disabled={p.selected === h.id} onClick={() => send({ type: 'wish', id: h.id })}>
                    {p.selected === h.id ? '当前心愿' : '设为心愿'}
                  </Btn>
                )}
                <Btn tiny onClick={() => open('heroes', { tab: '画册', id: backs.indexOf(h.panel) })}>
                  所在画卷
                </Btn>
                {links
                  .filter((v) => v.members.includes(id))
                  .map((v) => (
                    <Tag key={v.name}>{v.name}</Tag>
                  ))}
              </div>
            </>
          ) : tab === '战法' ? (
            <>
              <Heading
                title={h.skill}
                aside={
                  <Tag accent>
                    {skill.name} · Lv.{o.ability}
                  </Tag>
                }
              />
              <p>{skill.text}</p>
              <Btn onClick={() => open('drill', { id })}>演武场试用战法</Btn>
              <div className="detailList">
                <div>
                  <span>{potency(gear, '妙算') ? '发动率（含宝物）' : '基础发动率'}</span>
                  <b>{(35 + 2.5 * o.ability + 100 * potency(gear, '妙算')).toFixed(1)}%</b>
                </div>
                <div>
                  <span>威力修正</span>
                  <b>+{(o.ability - 1) * 6}%</b>
                </div>
                <div>
                  <span>中军加成</span>
                  <b>额外 4.5% 发动率</b>
                </div>
              </div>
              <p className="hint">
                每次行动时独立判定。未发动战法时，武将会自动普攻。可通过兵书、阵型和同军羁绊提升战力。
              </p>
              {owned && o.ability < maxSkill && (
                <div className="line">
                  <CostLine cost={tuition(o)} check />
                  <Btn primary onClick={() => send({ type: 'skill', id })}>
                    研修战法
                  </Btn>
                </div>
              )}
            </>
          ) : tab === '兵书' ? (
            <>
              <Heading title="当前兵书" aside={<Tag accent>{techniques[o.manual].name}</Tag>} />
              <div className="manualGrid">
                {techniques.map((m, i) => (
                  <button key={m.name} className={manual === i ? 'on' : ''} onClick={() => choose(i)}>
                    {m.name}
                    {o.manual === i && <Check size={13} />}
                  </button>
                ))}
              </div>
              <p>{techniques[manual].text}</p>
              <p className="hint">每位武将可装配一部兵书。更换需重新研读，已消耗的兵书不返还。</p>
              {owned && (
                <Btn
                  primary
                  disabled={!learnable || o.manual === manual}
                  onClick={() => send({ type: 'learn', id, manual })}
                >
                  {!learnable
                    ? '需要太守府 ' + manualGate(manual) + ' 级'
                    : o.manual === manual
                      ? '已装配'
                      : manual
                        ? '研读并装配'
                        : '卸下兵书'}
                  {!!manual && <Amount k="book" n={manualCost(p, manual)} />}
                </Btn>
              )}
            </>
          ) : (
            <>
              <Heading title={'进阶　+' + o.rank} aside={<Tag>同名信物 {o.copies}</Tag>} />
              <div className="rankSteps">
                {[1, 2, 3, 4, 5].map((n) => (
                  <span className={o.rank >= n ? 'lit' : ''} key={n}>
                    ◆
                  </span>
                ))}
              </div>
              <p>
                重复获得武将后，自动转为同名信物。每次进阶提升基础武力、统御与智谋各 6.5%，速度
                3.25%，带兵上限增加 42。
              </p>
              {owned && o.rank < 5 && (
                <Btn primary disabled={rankNeed(o) > o.copies} onClick={() => send({ type: 'rank', id })}>
                  消耗 {rankNeed(o)} 枚信物进阶
                </Btn>
              )}
              {owned && (
                <Btn
                  disabled={!o.copies}
                  onClick={() =>
                    confirm(
                      '转化信物',
                      '消耗 1 枚同名信物，获得 ' + (h.rarity - 2) * 4 + ' 本兵书。',
                      () => send({ type: 'exchange', id, n: 1 }),
                      '转化',
                    )
                  }
                >
                  转化为兵书
                </Btn>
              )}
            </>
          )}
          {!owned && <p className="hint">尚未招募 · 可在招贤馆招募，或通过功勋兑换。</p>}
        </div>
      </div>
    </Panel>
  )
}
export function Outfit() {
  const { p, page, send, confirm, open } = useGame(),
    id = page!.id!,
    h = heroes[id],
    o = p.roster[id]
  const [compare, show] = useState(false)
  const styles = stylesFor(id)
  const [look, setLook] = useState(page?.tab ?? (o?.dress || 'paint'))
  const chosen = styles.find((s) => s.id === look) ?? styles[0]
  const bought = !chosen.id || o?.styles.includes(chosen.id),
    equipped = o?.dress === chosen.id
  const cost = stylePrice(id, chosen.id)
  function wear() {
    if (bought) send({ type: 'style', id, style: chosen.id }, true)
    else
      confirm(
        '解锁「' + chosen.label + '」',
        <>
          <CostLine cost={cost} check labels />
          <p>本次解锁后立即穿戴，无战斗加成。</p>
        </>,
        () => send({ type: 'style', id, style: chosen.id, buy: true }, true),
        '解锁并穿戴',
      )
  }
  return (
    <Panel
      title="衣装"
      sub={h.name}
      className="wardrobe"
      head={
        <div className="row">
          <Amount k="badge" n={p.stock.badge} />
          <Amount k="jade" n={p.stock.jade} />
        </div>
      }
    >
      <div className="bigPortrait">
        <Portrait detail key={look} id={id} dress={chosen.id} />
        {chosen.id === 'solar' && <Sky air={raiment(id)?.air} />}
        {h.rarity === 5 && (
          <button className="compareLink dressScene" onClick={() => open('summon', { id, tab: chosen.id })}>
            <Play size={15} fill="currentColor" />
            立体试穿
          </button>
        )}
        <button className="compareLink" onClick={() => show(true)}>
          <GalleryHorizontal size={17} />
          并排鉴赏
        </button>
        {compare && (
          <Diptych
            start={id}
            dress={chosen.id}
            close={() => show(false)}
            preview={(next, tab) => {
              show(false)
              if (next === id) setLook(tab)
              else open('outfit', { id: next, tab }, true)
            }}
          />
        )}
      </div>
      <div className="lookPane">
        <h2>{chosen.label}</h2>
        <p>{chosen.desc}</p>
        <div className="lookGrid">
          {styles.map((s) => (
            <button
              key={s.id}
              aria-pressed={chosen.id === s.id}
              aria-label={s.label}
              onClick={() => setLook(s.id)}
              className={chosen.id === s.id ? 'active' : ''}
            >
              <Portrait id={id} dress={s.id} />
              <small>{s.label}</small>
              {o?.dress === s.id && <Check size={15} />}
            </button>
          ))}
        </div>
        {chosen.id === 'solar' ? (
          <SilkAction id={id} wardrobe />
        ) : o ? (
          <Btn primary disabled={equipped} aria-live="polite" onClick={wear}>
            {equipped ? '正在穿戴' : bought ? '穿戴' : '解锁并穿戴'}
            {!bought && <CostLine cost={cost} />}
          </Btn>
        ) : (
          <Btn onClick={() => open('hero', { id })}>武将详情</Btn>
        )}
        <div className="row center wrap">
          {raiment(id) && (
            <button className="link goAlbum" onClick={() => open('solar', { id })}>
              四时衣冠 ›
            </button>
          )}
          <button
            className="link goAlbum"
            onClick={() => open('heroes', { tab: '画册', id: backs.indexOf(h.panel) })}
          >
            同卷画册 ›
          </button>
        </div>
      </div>
    </Panel>
  )
}
export function Team() {
  const g = useGame(),
    { p, w, open, page, send, focus, now, confirm } = g
  const [tab, change] = useState(page?.tab || '部队'),
    [slot, choose] = useState(page?.slot ?? 0),
    [n, adjust] = useState(1000)
  const s = p.teams[slot],
    cap = maxTroops(p, slot),
    f = forceOf(w, p, slot)
  const max = reserveLimit(p) - Math.floor(p.reserve),
    amount = Math.min(n, max)
  const synergies = bonds(s.ids)
  const o = s.order
  return (
    <Panel
      title="军营"
      sub={'预备兵 ' + fmt(p.reserve)}
      wide
      className="armyBook"
      head={<Amount k="grain" n={p.stock.grain} />}
    >
      <Tabs value={tab} options={['部队', '征兵']} onChange={change} />
      {tab === '部队' ? (
        <div className="inset stack">
          <TroopChoice slot={slot} change={choose} />
          <div className="armyShow">
            <div className="squadCards">
              {posName.map((name, i) => (
                <div key={i} className="positionCard">
                  <div className="pos">{name}</div>
                  {s.ids[i] !== undefined ? (
                    <Card
                      id={s.ids[i]}
                      officer={p.roster[s.ids[i]]}
                      onClick={() => open('hero', { id: s.ids[i] })}
                    />
                  ) : (
                    <button className="emptySlot" disabled={busy(s)} onClick={() => open('edit', { slot })}>
                      <Plus />
                      上阵
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="armyStats stack">
              <Heading
                title={'第' + nums[slot] + '军'}
                aside={<Tag accent>{o?.kind ?? (s.guard !== undefined ? '驻防' : '待命')}</Tag>}
              />
              <div className="line">
                <span>兵力</span>
                <b>
                  {fmt(s.troops)} / {fmt(cap)}
                </b>
              </div>
              <Progress v={s.troops} max={cap} />
              <div className="line">
                <span>战力 {fmt(forceValue(f))}</span>
                <span>攻城 {s.ids.length ? assault(p, s, s.plan) : 0}</span>
                <span>{s.plan}阵</span>
              </div>
              <div className="row wrap">
                {synergies.map((b) => (
                  <Tag key={b} accent>
                    {b}
                  </Tag>
                ))}
                {!synergies.length && <small>暂无羁绊</small>}
              </div>
              <small>{formations[s.plan]}</small>
              {o && (
                <div className="line">
                  <span>
                    {tiles[o.to].name}　{leftTime(o.end - now)}
                  </span>
                  <Btn tiny onClick={() => focus(o.to)}>
                    定位
                  </Btn>
                </div>
              )}
              <div className="row wrap">
                {busy(s) ? (
                  <>
                    <Btn
                      disabled={o?.kind === '归营'}
                      onClick={() =>
                        confirm(
                          '调回部队',
                          '已消耗的粮草和军令不退，部队将在归营后接受新命令。',
                          () => send({ type: 'withdraw', slot }),
                          '召回',
                        )
                      }
                    >
                      召回
                    </Btn>
                    {s.guard !== undefined && <Btn onClick={() => focus(s.guard!)}>查看驻防</Btn>}
                  </>
                ) : (
                  <>
                    <Btn onClick={() => open('edit', { slot })}>编队</Btn>
                    <Btn disabled={s.troops >= cap} onClick={() => send({ type: 'fill', slot })}>
                      补兵
                    </Btn>
                    <Btn primary disabled={!s.ids.length} onClick={() => focus(smartTarget(g), true, slot)}>
                      前往出征
                    </Btn>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="line">
            <small>
              点将台 Lv.{p.built.camp} · {teamLimit(p)} 支部队
              {teamLimit(p) < 4 ? '，下次扩编需 ' + teamLimit(p) * 2 + ' 级' : ''}
            </small>
            <Btn tiny onClick={() => open('city')}>
              升级设施
            </Btn>
          </div>
        </div>
      ) : (
        <div className="inset stack draft">
          <div className="draftTop">
            <Sprite k="team" size={86} />
            <div className="stretch stack">
              <Heading
                title="预备兵"
                aside={
                  <span>
                    {fmt(p.reserve)} / {fmt(reserveLimit(p))}
                  </span>
                }
              />
              <Progress v={p.reserve} max={reserveLimit(p)} />
              <small>自然恢复 +{135 + 55 * p.built.barracks} / 分</small>
            </div>
          </div>
          <Heading title="征兵数量" />
          <Stepper max={max} n={amount} onChange={adjust} />
          <div className="line">
            <CostLine cost={troopCost(amount)} check />
            <Btn primary disabled={!amount} onClick={() => send({ type: 'enlistSoldiers', n: amount })}>
              征兵
            </Btn>
          </div>
          <Heading title="调入部队" />
          {p.teams.slice(0, teamLimit(p)).map((u, i) => (
            <div className="line" key={i}>
              <span>
                第{nums[i]}军　{fmt(u.troops)} / {fmt(maxTroops(p, i))}
              </span>
              <Btn
                tiny
                disabled={busy(u) || u.troops === maxTroops(p, i)}
                onClick={() => send({ type: 'fill', slot: i })}
              >
                补兵
              </Btn>
            </div>
          ))}
        </div>
      )}
    </Panel>
  )
}
export function EditTeam() {
  const { p, page, send, back, confirm } = useGame(),
    slot = page!.slot!,
    s = p.teams[slot]
  const [ids, pick] = useState([...s.ids]),
    [plan, setPlan] = useState(s.plan),
    [pos, setPos] = useState(s.ids.length % 3)
  const allowed = heroes.filter((h) => p.roster[h.id] && [-1, slot].includes(assigned(p, h.id)))
  function select(id: number) {
    const i = ids.indexOf(id)
    if (i >= 0) {
      pick(ids.filter((n) => n !== id))
      setPos(i)
      return
    }
    const arr = ids.slice()
    arr[Math.min(arr.length, pos)] = id
    pick(arr)
    setPos((pos + 1) % 3)
  }
  function move(i: number, by: number) {
    if (i + by < 0 || i + by >= ids.length) return
    const a = ids.slice()
    ;[a[i], a[i + by]] = [a[i + by], a[i]]
    pick(a)
    setPos(i + by)
  }
  const cap = ids.reduce((n, id) => n + officerLimit(p, id), 0)
  const keys = bonds(ids)
  const overflow = Math.max(0, Math.floor(p.reserve) + s.troops - cap - reserveLimit(p))
  async function apply(disband = false) {
    if (await send({ type: 'lineup', slot, ids, plan, disband })) back()
  }
  return (
    <Panel
      title={'编队 · 第' + nums[slot] + '军'}
      wide
      className="editTeam"
      head={
        <Btn
          primary
          onClick={() => {
            if (overflow)
              confirm(
                '遣散多余兵员',
                '预备兵营已满。本次整编将遣散约 ' +
                  overflow +
                  ' 名多余兵员，不能撤回。也可先扩建仓廪或将兵员调入其他部队。',
                () => apply(true),
                '遣散并保存',
              )
            else void apply()
          }}
        >
          保存编队
        </Btn>
      }
    >
      <div className="arrange inset stack">
        <div className="line">
          <span>带兵上限 {cap}</span>
          <div className="stretch" />
          <DraftBook
            slot={slot}
            lineup={{ ids, plan }}
            apply={(d) => {
              pick(d.ids)
              setPlan(d.plan)
              setPos(d.ids.length % 3)
            }}
          />
          <Btn
            tiny
            onClick={() => {
              pick([])
              setPos(0)
            }}
          >
            清空
          </Btn>
        </div>
        {posName.map((label, i) => {
          const h = heroes[ids[i]]
          return (
            <div key={i} className={'slotRow ' + (pos === i ? 'on' : '')}>
              <button onClick={() => setPos(i)}>
                <small>{label}</small>
                {h ? (
                  <>
                    <Avatar id={h.id} dress={p.roster[h.id].dress} />
                    <div>
                      <b>{h.name}</b>
                      <small>
                        {h.arm}兵 · {h.role}
                      </small>
                    </div>
                  </>
                ) : (
                  <span>＋ 待上阵</span>
                )}
              </button>
              {h && (
                <>
                  <IconBtn title="上移" disabled={!i} onClick={() => move(i, -1)}>
                    <ArrowUp size={16} />
                  </IconBtn>
                  <IconBtn title="下移" disabled={i === ids.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown size={16} />
                  </IconBtn>
                  <IconBtn title="移除" onClick={() => select(h.id)}>
                    <X size={16} />
                  </IconBtn>
                </>
              )}
            </div>
          )
        })}
        <div className="row wrap">
          {keys.map((k) => (
            <Tag accent key={k}>
              {k}
            </Tag>
          ))}
        </div>
        <Formation value={plan} onChange={setPlan} />
        <p className="hint">
          选中位置后点选武将替换。先锋防御额外提高 9%，中军战法发动率额外提高
          4.5%，后军通常更安全。每组羁绊全军伤害 +5.5%。保存后自动从预备兵中补足兵力。
        </p>
      </div>
      <div className="teamRoster">
        <Gallery list={allowed} mode="team" chosen={ids} onClick={select} />
      </div>
    </Panel>
  )
}
