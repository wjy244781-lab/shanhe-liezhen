import { useState, useEffect } from 'react'
import { ChevronRight, HelpCircle, Heart, ShieldCheck, History, Plus } from 'lucide-react'
import { heroes, clans, type Clan } from '../engine/roster'
import { pools, packs, bannerInfo, jadePacks, storeGoods, drawCost, pityMax } from '../engine/recruit'
import { volumeStatus, volumes, volumeGifts } from '../engine/albums'
import { eventOf, prizes, riverGoals, riverScore } from '../engine/river'
import { missing, items, dailyGift, stageReward, stageNames } from '../engine/economy'
import { type ResultCard } from '../engine/types'
import { Entrance, warmStage } from './Entrance'
import {
  Btn,
  IconBtn,
  Panel,
  Empty,
  Avatar,
  Card,
  Portrait,
  Amount,
  CostLine,
  Stars,
  Drawer,
  Sprite,
  Tabs,
  Tag,
  leftTime,
  fmt,
  showClock,
  useGame,
} from './shared'
import { Gallery } from './Officers'
import { Embers } from './Lobby'
const poolsLead = [
  [0, 1, 2],
  [4, 6, 5],
  [60, 68, 62],
]
function CurrencyHead() {
  const { p, open } = useGame()
  return (
    <button className="row moneyHead" onClick={() => open('shop', { tab: '模拟充值' })}>
      <Amount k="seal" n={p.stock.seal} />
      <Amount k="jade" n={p.stock.jade} />
      <Plus size={16} />
    </button>
  )
}
type Reveal = { pulls: ResultCard[]; pool: number; clan: Clan }
function useDraw(pool: number, clan: Clan, again = false) {
  const { p, now, confirm, send, open } = useGame()
  const banner = packs[pool]
  const draw = async (n: number) => {
    const cost = drawCost(p, banner, n, now)
    const bad = missing(p, cost)
    if (bad.length) {
      confirm(
        '资源不足',
        '此次招募所需' + bad.map((k) => items[k]).join('、') + '不足。',
        () =>
          open(bad.includes('coin') ? 'stock' : 'shop', { tab: bad.includes('coin') ? '物资' : '模拟充值' }),
        '前往',
      )
      return
    }
    async function go() {
      const r = await send({ type: 'draw', n, banner, clan }, true)
      if (!r?.draw) return
      open('cards', { data: { pulls: r.draw, pool, clan } }, again)
    }
    if (cost.jade && n === 10)
      confirm(
        '招募十次',
        <>
          <p>将消耗以下物品。优先使用招贤令。</p>
          <CostLine cost={cost} labels />
        </>,
        go,
        '确认招募',
      )
    else await go()
  }
  return { draw, one: drawCost(p, banner, 1, now), ten: drawCost(p, banner, 10, now) }
}
export function Recruit() {
  useEffect(warmStage, [])
  const { p, now, page, send, open } = useGame()
  const [pool, select] = useState(page?.id ?? 0),
    [clan, change] = useState<Clan>('蜀'),
    [wishlist, setWish] = useState(false)
  const info = bannerInfo[pool],
    { draw, one, ten } = useDraw(pool, clan)
  const group =
    pool === 0
      ? [p.selected, ...[0, 2, 3, 4, 5].filter((n) => n !== p.selected).slice(0, 2)]
      : pool === 1
        ? heroes
            .filter((h) => h.clan === clan)
            .slice(0, 3)
            .map((h) => h.id)
        : poolsLead[2]
  return (
    <>
      <Panel title="招贤馆" sub="访求天下名士" className="recruit" wide head={<CurrencyHead />}>
        <div className="recruitScene" />
        <div className="bannerMenu">
          {bannerInfo.map((pack, i) => (
            <button key={pack.name} className={i === pool ? 'on' : ''} onClick={() => select(i)}>
              <span>{pack.tag}</span>
              <b>{pack.name}</b>
              {i === pool && <ChevronRight size={18} />}
            </button>
          ))}
        </div>
        <div className="drawBody">
          <div className="bannerTitle">
            <h2>{info.title}</h2>
            <div className="row">
              <IconBtn title="招募记录" onClick={() => open('drawlog')}>
                <History />
              </IconBtn>
              <IconBtn title="招募规则" onClick={() => open('drawinfo')}>
                <HelpCircle />
              </IconBtn>
            </div>
          </div>
          <div key={pool + clan + p.selected} className="bannerArts">
            {[1, 0, 2].map((slot) => {
              const id = group[slot],
                h = heroes[id]
              return (
                <button
                  key={id}
                  className={'bannerHero grade' + h.rarity}
                  onClick={() => open('hero', { id })}
                >
                  <Portrait id={id} dress={p.roster[id]?.dress} />
                  <div className="bannerName">
                    <b>{h.name}</b>
                    <Stars n={h.rarity} />
                  </div>
                </button>
              )
            })}
          </div>
          {pool === 0 ? (
            <button className="wish" onClick={() => setWish(true)}>
              <Heart size={15} fill="currentColor" />
              心愿 · {heroes[p.selected].name}
              <ChevronRight size={14} />
            </button>
          ) : pool === 1 ? (
            <div className="pickClan">
              {clans.map((c) => (
                <button key={c} className={c === clan ? 'on' : ''} onClick={() => change(c)}>
                  {c}
                </button>
              ))}
            </div>
          ) : (
            <div className="wish">
              <Amount k="coin" n={p.stock.coin} show />
            </div>
          )}
          {pool < 2 ? (
            <div className="pity">
              至多 <b>{pityMax - p.pity}</b> 次必得五星　·　<b>{10 - p.lucky}</b> 次内必得四星或以上
            </div>
          ) : (
            <div className="pity">消耗铜钱 · 获得三星或四星武将</div>
          )}
          <div className="drawBtns">
            <Btn onClick={() => draw(1)}>
              <span>招募一次</span>
              {!Object.keys(one).length ? <small className="goldText">免费</small> : <CostLine cost={one} />}
            </Btn>
            <Btn primary onClick={() => draw(10)}>
              <span>招募十次</span>
              <CostLine cost={ten} />
            </Btn>
          </div>
          <small className="bannerDesc">
            {pool === 0 && p.freeAt > now ? '下次免费 ' + leftTime(p.freeAt - now) + '　·　' : ''}
            {pool === 0 ? '五星中 35% 定向心愿，其余全池随机' : info.info}
          </small>
        </div>
      </Panel>
      {wishlist && (
        <div className="wishDrawer">
          <Drawer title="选择心愿武将" close={() => setWish(false)}>
            <p className="hint">常驻招募抽中五星时，35% 直接获得心愿武将，65% 从全部五星中等概率抽取。</p>
            <Gallery
              mode="wish"
              chosen={[p.selected]}
              list={heroes.filter((h) => h.rarity === 5)}
              onClick={async (id) => {
                if (await send({ type: 'wish', id })) setWish(false)
              }}
            />
          </Drawer>
        </div>
      )}
    </>
  )
}
export function Results() {
  const { page, p, open, back, settings } = useGame()
  const { pulls, pool, clan } = page!.data as Reveal
  const { draw, one, ten } = useDraw(pool, clan, true)
  const stars = pulls.filter((r) => heroes[r.id].rarity === 5)
  const [index, setIndex] = useState(0)
  const current = stars[index]
  const single = pulls.length === 1
  if (current && single) {
    return (
      <Entrance
        id={current.id}
        record={current}
        actions={
          <div className="legendButtons">
            <Btn onClick={back}>收下</Btn>
            <Btn onClick={() => open('hero', { id: current.id })}>详情</Btn>
            <Btn primary onClick={() => draw(1)}>
              再招一次
              <CostLine cost={one} />
            </Btn>
          </div>
        }
      />
    )
  }
  if (current) {
    return (
      <Entrance
        key={index}
        id={current.id}
        record={current}
        number={index + 1}
        count={stars.length}
        onNext={() => setIndex(index + 1)}
        onAll={() => setIndex(stars.length)}
      />
    )
  }
  return (
    <Panel title="招贤入府" sub={packs[pool]} head={<CurrencyHead />} wide className="results">
      <div className="recruitScene" />
      <Embers />
      <div
        className={
          'reveal ' + (single ? 'single ' : '') + (!settings.motion || stars.length ? 'instant' : '')
        }
      >
        <h2>{single ? heroes[pulls[0].id].name + ' · 入府' : '群英荟萃'}</h2>
        <div className="pullList">
          {pulls.map(({ id, fresh }, i) => (
            <Card
              key={i}
              id={id}
              officer={p.roster[id]}
              delay={i * 78}
              extra={<span className={'cardFlag ' + (fresh ? 'new' : '')}>{fresh ? '初遇' : '信物 +1'}</span>}
              onClick={() => open('hero', { id })}
            />
          ))}
        </div>
        <small>点击武将查看详情 · 重复武将转为同名信物与功勋</small>
        <div className="row center">
          {stars.length > 0 && <Btn onClick={() => setIndex(0)}>回看五星</Btn>}
          <Btn onClick={back}>收下</Btn>
          <Btn primary onClick={() => draw(pulls.length)}>
            再招{single ? '一次' : '十次'}
            <CostLine cost={single ? one : ten} />
          </Btn>
        </div>
      </div>
    </Panel>
  )
}
export function DrawHistory() {
  const { p, open } = useGame()
  return (
    <Panel title="招募记录" sub="最近 200 次">
      <div className="plainList">
        {p.draws.map((r, i) => (
          <button key={i} onClick={() => open(heroes[r.id].rarity === 5 ? 'summon' : 'hero', { id: r.id })}>
            <Avatar id={r.id} size={44} />
            <div>
              <b>{heroes[r.id].name}</b>
              <Stars n={heroes[r.id].rarity} />
            </div>
            <Tag accent={r.fresh}>{r.fresh ? '初遇' : '信物'}</Tag>
            <div className="stretch" />
            <small>{heroes[r.id].rarity === 5 ? '重温登场' : r.banner}</small>
            <small>{showClock(r.time)}</small>
          </button>
        ))}
        {!p.draws.length && <Empty>尚无招募记录</Empty>}
      </div>
    </Panel>
  )
}
export function DrawRules() {
  const { p, open } = useGame()
  return (
    <Panel
      title="招募规则"
      head={
        <Btn tiny onClick={() => open('heroes', { tab: '图鉴' })}>
          全武将图鉴
        </Btn>
      }
    >
      <div className="textBlock">
        <h3>概率公示</h3>
        <table>
          <thead>
            <tr>
              <th>卡池</th>
              <th>三星</th>
              <th>四星</th>
              <th>五星</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>群星入汉</td>
              <td>66%</td>
              <td>28%</td>
              <td>6%</td>
            </tr>
            <tr>
              <td>将门有约</td>
              <td>66%</td>
              <td>28%</td>
              <td>6%</td>
            </tr>
            <tr>
              <td>乡里访贤</td>
              <td>91%</td>
              <td>9%</td>
              <td>0%</td>
            </tr>
          </tbody>
        </table>
        <p>
          以上为单次基础概率。常驻和阵营卡池共用保底计数。连续 9 次未得四星及以上，第 10 次以 94%
          概率获得四星、6% 获得五星。连续 29 次未得五星，第 30
          次必得五星。获得对应或更高星级时计数清零。十连按顺序独立结算。
        </p>
        <h3>心愿与阵营</h3>
        <p>
          常驻招募每 6 小时免费一次。抽中五星时有 35% 机会获得当前心愿武将，另有 65% 在全部 {pools[2].length}{' '}
          位五星（含心愿）中均分。阵营招募仅在所选阵营中等概率选取对应星级，无心愿加成。其余同星武将等概率。铜钱池不计入保底。
        </p>
        <h3>花费与返还</h3>
        <p>
          优先消耗招贤令。常驻单次 160 玉璧，十连每次 144。阵营每次 200 玉璧。铜钱池单次 500，十连
          4500。重复获得转为 1 枚信物并按星级返还 1、2、3 功勋，可用于兑换武将。
        </p>
        <div className="line">
          <Tag>距五星保底 {pityMax - p.pity}</Tag>
          <Tag>距四星或以上 {10 - p.lucky}</Tag>
        </div>
      </div>
    </Panel>
  )
}
function JadePaths() {
  const { p, w, open } = useGame()
  const checked = p.day === p.checkin
  const today = checked ? p.login : p.checkin === p.day - 1 ? p.login + 1 : 1
  const current = stageNames[p.stage]
  const available = volumes.filter((v) => volumeStatus(p, v.index).next?.reached)
  const river = eventOf(w)
  const total = riverScore(river)
  const next = riverGoals(river).find((g) => total < g.goal)
  const routes = [
    {
      name: '查看军务',
      art: 'court',
      title: '每日签到',
      detail: (checked ? '今日已领 ' : '今日可领 ') + dailyGift(today).jade + ' 玉璧',
      go: () => open('quests', { tab: '每日' }),
    },
    {
      name: '挑战列传',
      art: 'war-gate',
      title: '群雄列传',
      detail: current
        ? current[0] + ' · 首通 ' + stageReward(p.stage).jade + ' 玉璧'
        : '本季已通关 · 可复盘补星',
      go: () => open('story'),
    },
    {
      name: '查看画册',
      art: 'archive',
      title: '群英绘卷',
      detail: available.length
        ? available.length + ' 卷有奖励可领'
        : '集齐一卷可领 ' + volumeGifts[2].jade + ' 玉璧',
      go: () => open('heroes', { tab: '画册', id: available[0]?.index }),
    },
    {
      name: '江上会战',
      art: 'river-raid',
      title: '江上会战',
      detail: next
        ? '距「' + next.name + '」还差 ' + fmt(next.goal - total) + ' 战果'
        : river.records[p.id]
          ? '三档共讨奖励已发放'
          : '参战可补领今日共讨奖励',
      go: () => open('river'),
    },
  ]
  return (
    <div className="fairShop">
      <div className="simulation">
        <ShieldCheck size={20} />
        {w.accord ? '好友约战关闭模拟充值，所有主公同时起兵。' : '玉璧可通过征战、签到和收集获得。'}
      </div>
      <div className="jadeRoutes">
        {routes.map((q) => (
          <button
            key={q.name}
            style={{
              backgroundImage:
                'linear-gradient(0deg,#041616ed 2%, #04161677 44%, transparent 90%), url(./art/' +
                q.art +
                '.webp)',
            }}
            aria-label={q.name}
            onClick={q.go}
          >
            <b>{q.title}</b>
            <span>{q.detail}</span>
            <ChevronRight size={21} />
          </button>
        ))}
      </div>
      <p>参与江上会战并达到「破阵」和「平江」，共可获得 {prizes[1].loot.jade + prizes[2].loot.jade} 玉璧。</p>
    </div>
  )
}

export function Shop() {
  const { p, page, open, send, confirm, w } = useGame(),
    [tab, select] = useState(w.accord && page?.tab === '模拟充值' ? '玉璧来源' : page?.tab || '物资')
  return (
    <Panel
      title="万宝商行"
      className="shopPage"
      wide
      head={
        <div className="row">
          <Amount k="jade" n={p.stock.jade} />
          <Amount k="badge" n={p.stock.badge} />
        </div>
      }
    >
      <Tabs
        options={w.accord ? ['物资', '功勋换将', '玉璧来源'] : ['物资', '功勋换将', '模拟充值', '账簿']}
        value={tab}
        onChange={select}
      />
      {tab === '功勋换将' ? (
        <Gallery
          mode="redeem"
          list={heroes}
          onClick={(id) => {
            const h = heroes[id],
              price = [12, 45, 140][h.rarity - 3]
            confirm(
              '兑换 ' + h.name,
              <div className="stack">
                <p>{p.roster[id] ? '已拥有，兑换后获得同名信物与少量功勋。' : '兑换后武将加入麾下。'}</p>
                <CostLine cost={{ badge: price }} labels check />
              </div>,
              () => send({ type: 'redeem', id }),
              '兑换',
            )
          }}
        />
      ) : tab === '物资' ? (
        <div className="storeGrid">
          {storeGoods.map((v, i) => (
            <div className="storeItem" key={v.name}>
              <Sprite size={74} k={(['shop', 'book', 'coin', 'seal', 'jade'] as const)[i]} />
              <b>{v.name}</b>
              <p>{v.desc}</p>
              <Btn
                onClick={() =>
                  confirm(
                    '兑换 ' + v.name,
                    <CostLine cost={v.price} labels check />,
                    () => send({ type: 'buy', index: i }),
                    '兑换',
                  )
                }
              >
                兑换 <CostLine cost={v.price} />
              </Btn>
            </div>
          ))}
          <div className="storeItem">
            <Sprite k="heroes" size={74} />
            <b>武将衣装</b>
            <p>试穿典藏衣装与绘卷特效</p>
            <Btn onClick={() => open('heroes')}>查看武将</Btn>
          </div>
        </div>
      ) : w.accord || tab === '玉璧来源' ? (
        <JadePaths />
      ) : tab === '模拟充值' ? (
        <div className="inset stack">
          <div className="simulation">
            <ShieldCheck />
            本游戏仅提供模拟充值，不连接支付渠道，不扣款，无现金价值。
            <button className="link" onClick={() => select('玉璧来源')}>
              玉璧来源 ›
            </button>
          </div>
          <div className="storeGrid">
            {jadePacks.map((t, i) => (
              <div className="storeItem" key={i}>
                <Sprite k="jade" size={56} />
                <b>{fmt(t.jade)} 玉璧</b>
                <Btn
                  primary
                  onClick={() =>
                    confirm(
                      '确认模拟充值',
                      <>
                        <p>
                          模拟 {t.price} 元档，立即到账 {fmt(t.jade)} 玉璧。
                        </p>
                        <strong>不会产生真实扣款。</strong>
                      </>,
                      () => send({ type: 'charge', index: i, simulated: true }),
                      '确认模拟',
                    )
                  }
                >
                  模拟 ¥{t.price}
                </Btn>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="plainList">
          {p.transactions.map((o, i) => (
            <div key={i}>
              <span>{o.label}</span>
              <span className="jade">+{o.amount} 玉璧</span>
              <small>{new Date(o.time).toLocaleString('zh-CN')}</small>
            </div>
          ))}
          {!p.transactions.length && <Empty>暂无模拟充值记录</Empty>}
        </div>
      )}
    </Panel>
  )
}
