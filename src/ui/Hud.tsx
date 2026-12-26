import { GoalChip } from './Frontier'
import React from 'react'
import {
  ScrollText,
  ChevronRight,
  Mail,
  Settings,
  MapPin,
  Volume2,
  VolumeX,
  Flag,
  Plus,
  Minus,
  LocateFixed,
  MessageCircleMore,
  Feather,
  Gift,
  Crown,
  Menu,
  Timer,
  Layers,
  Wifi,
} from 'lucide-react'
import { tiles, seasonNames, zones, weather } from '../engine/map'
import {
  maxTroops,
  items,
  goods,
  quests,
  progress,
  availableQuests,
  landLimit,
  maxOrders,
  teamLimit,
  buildings,
} from '../engine/economy'
import { client } from '../client'
import { canRead } from '../engine/guild'
import { type BoardHandle } from '../world/Board'
import { goTask } from './tasks'
import {
  useGame,
  Sprite,
  Avatar,
  IconBtn,
  Progress,
  weatherIcons,
  weatherInfo,
  leftTime,
  fmt,
  compact,
  nums,
  coords,
  type Page,
  type icons,
} from './shared'
import { Mini } from '../world/Overview'
export type Viewpoint = { id: number; x: number; y: number; z: number }
export { Mini }
const menu: [Page, string, keyof typeof icons][] = [
  ['city', '主城', 'city'],
  ['heroes', '武将', 'heroes'],
  ['team', '部队', 'team'],
  ['draw', '招募', 'seal'],
  ['story', '列传', 'story'],
  ['guild', '同盟', 'guild'],
  ['shop', '商行', 'shop'],
]
export function Hud({ view, board }: { view: Viewpoint; board: React.RefObject<BoardHandle | null> }) {
  const g = useGame(),
    { w, p, l, now, open, settings, set, focus, code, toast } = g
  const t = tiles[view.id],
    wt = weather(w),
    Weather = weatherIcons[wt],
    unread = p.reports.filter((r) => r.id > p.seen).length
  const q = quests.find((_, i) => !p.claimed.includes(i))
  const done = q ? Math.min(q.goal, progress(w, p, q.key)) : 0
  const alerts = availableQuests(w, p).length
  const order = p.teams.find((o) => o.order)?.order
  const last = w.messages.filter((m) => canRead(w, l.id, m)).at(-1)
  const guild = w.leagues[l.guild]
  const text = last ? w.lords[last.from].name + '　' + last.text : w.notices[0]?.text
  return (
    <div className="hud">
      <div className="hudVeil" />
      <header className="upperHud">
        <button className="playerBadge" onClick={() => open('profile')}>
          <Avatar size={64} id={l.avatar} dress={p.roster[l.avatar]?.dress} />
          <span>
            <b>{l.name}</b>
            <small>
              势力 {fmt(l.power)} <i /> 领地 {l.lands}/{landLimit(p)}
            </small>
          </span>
          <em>{l.hall}</em>
        </button>
        <div className="resLine">
          {([...goods, 'jade'] as const).map((k) => (
            <button
              title={items[k]}
              aria-label={items[k]}
              className="resBtn"
              key={k}
              onClick={() => (k === 'jade' ? open('shop', { tab: '模拟充值' }) : open('stock'))}
            >
              <Sprite k={k} size={32} />
              <b>{compact(p.stock[k])}</b>
              {k === 'jade' && <Plus size={14} />}
            </button>
          ))}
        </div>
        <div className="tools">
          <IconBtn title="声音" onClick={() => set({ music: !settings.music })}>
            {settings.music ? <Volume2 /> : <VolumeX />}
          </IconBtn>
          <IconBtn title="设置" onClick={() => open('settings')}>
            <Settings />
          </IconBtn>
        </div>
      </header>
      <div className="missionStack">
        <button className="seasonLink" onClick={() => open('season')}>
          <Crown size={18} />S{w.season}
          <i />
          {seasonNames[(w.season - 1) % 3]}
          <ChevronRight size={14} />
        </button>
        {q ? (
          <div className="objective">
            <button className="objectiveText" onClick={() => open('quests')}>
              <span>
                <i>主线</i>
                <b>{q.title}</b>
                <em>
                  {done}/{q.goal}
                </em>
              </span>
              <small>{q.desc}</small>
              <Progress v={done} max={q.goal} />
            </button>
            <button
              className={'goQuest ' + (q.goal <= done ? 'ready' : '')}
              aria-label={q.goal <= done ? '领取主线奖励' : '前往主线'}
              onClick={() => (q.goal <= done ? open('quests') : goTask(g, q.goto))}
            >
              {q.goal <= done ? <Gift size={23} /> : <ChevronRight size={23} />}
            </button>
          </div>
        ) : (
          <button className="objective" onClick={() => open('quests')}>
            主线完结 · 每日军务
          </button>
        )}
        <button className="missionShort" onClick={() => open('quests')}>
          <ScrollText size={18} />
          军务 {alerts > 0 ? <b>{alerts}</b> : null}
        </button>
        {g.expansion && <GoalChip plan={g.expansion} />}
        {!!p.works.length && (
          <button className="workLine" onClick={() => open('city')}>
            <Timer size={14} />
            {buildings[p.works[0].kind].name}　{leftTime(p.works[0].ends - now)}
          </button>
        )}
        {order && (
          <button className="mobileOrder" onClick={() => focus(order.to, false)}>
            {order.kind} {leftTime(order.end - now)}
          </button>
        )}
        <div className="armyRail">
          {p.teams.slice(0, teamLimit(p)).map(
            (s, i) =>
              s.ids.length > 0 && (
                <button
                  key={i}
                  onClick={() =>
                    s.order
                      ? focus(s.order.to, false)
                      : s.guard !== undefined
                        ? focus(s.guard)
                        : open('team', { slot: i })
                  }
                >
                  <Avatar size={43} id={s.ids[0]} dress={p.roster[s.ids[0]].dress} />
                  <div>
                    <b>
                      第{nums[i]}军{' '}
                      <small>{s.order ? s.order.kind : s.guard !== undefined ? '驻防' : '待命'}</small>
                    </b>
                    <span>
                      {s.order ? leftTime(s.order.end - now) : fmt(s.troops) + ' / ' + fmt(maxTroops(p, i))}
                    </span>
                    <Progress
                      v={s.order ? now - s.order.begin : s.troops}
                      max={s.order ? s.order.end - s.order.begin : maxTroops(p, i)}
                    />
                  </div>
                </button>
              ),
          )}
        </div>
      </div>
      <div className="mapTools">
        <button className="miniFrame" aria-label="天下地图" onClick={() => open('map')} title="天下地图">
          <Mini view={view} />
          <span>
            <MapPin size={13} />
            {zones[t.zone]}　{coords(t)}
          </span>
        </button>
        <button className="weather" title={weatherInfo[wt]} onClick={() => toast(weatherInfo[wt])}>
          <Weather size={16} />
          {wt}
          <i />
          {code ? (
            <>
              <Wifi size={14} />
              {client.connected ? '联机' : '重连'}
            </>
          ) : (
            '单人'
          )}
        </button>
        <div className="zooms">
          <IconBtn title="放大" onClick={() => board.current?.zoom(1.2)}>
            <Plus />
          </IconBtn>
          <IconBtn title="缩小" onClick={() => board.current?.zoom(1 / 1.2)}>
            <Minus />
          </IconBtn>
          <IconBtn title="回到主城" onClick={() => board.current?.reset()}>
            <LocateFixed />
          </IconBtn>
          <IconBtn title="地块标记" onClick={() => set({ markers: !settings.markers })}>
            <Layers />
          </IconBtn>
        </div>
      </div>
      <div className="hudActions">
        <button onClick={() => open('quests', { tab: '每日' })} title="签到">
          <Gift />
          {p.checkin !== p.day && <i />}
          <small>签到</small>
        </button>
        <button onClick={() => open('reports')} title="战报">
          <ScrollText />
          {unread > 0 && <i />}
          <small>战报</small>
        </button>
        <button onClick={() => open('mail')} title="信笺">
          <Mail />
          <small>信笺</small>
        </button>
        <button onClick={() => open('advice')} aria-label="军师" title="军师">
          <Feather />
          <small>军师</small>
        </button>
      </div>
      <div className="messageBar">
        <button className="message" onClick={() => open(code ? 'chat' : 'mail')}>
          <MessageCircleMore size={17} />
          <b>{last ? '传讯' : '军情'}</b>
          <span>{text}</span>
        </button>
        <button className="energy" onClick={() => open('stock')}>
          <Sprite k="badge" size={23} />
          军令 <strong>{p.orders}</strong>/{maxOrders}
          <Plus size={15} />
        </button>
      </div>
      {w.claimant && (
        <button className="capitalNews" onClick={() => open('season')}>
          {w.lords[w.claimant].name} 即将定鼎 · {leftTime(w.holdAt - now)}
        </button>
      )}
      {guild?.target !== undefined && (
        <button className="rallyNews" onClick={() => focus(guild.target!)}>
          <Flag size={14} />
          盟军集结 · {guild.targetAt > now ? leftTime(guild.targetAt - now) : '已到时'}
        </button>
      )}
      <nav className="dock" aria-label="主菜单">
        {menu.map(([n, text, k]) => (
          <button key={n} className={'dockBtn ' + n} onClick={() => open(n)}>
            <Sprite k={k} size={57} />
            <b>{text}</b>
            {((n === 'draw' && (now >= p.freeAt || p.stock.seal >= 10)) ||
              (n === 'guild' && !!guild?.pending.length)) && <i />}
          </button>
        ))}
        <button className="dockBtn more" onClick={() => open('more')}>
          <span>
            <Menu />
          </span>
          <b>更多</b>
          {unread || alerts ? <i /> : null}
        </button>
      </nav>
    </div>
  )
}
