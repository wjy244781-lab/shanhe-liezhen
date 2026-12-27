import { rivalStage } from '../engine/rivals'
import { RiverLink } from './River'
import { version } from '../../package.json'
import { useState } from 'react'
import {
  ChevronRight,
  Scroll,
  Crown,
  House,
  BookOpen,
  Feather,
  HandCoins,
  ScrollText,
  Medal,
  Users,
  Settings as Cog,
  Mail as Letter,
  ChartNoAxesColumn,
  MessageCircle,
  Map as AtlasIcon,
  DoorOpen,
  Copy,
  Check,
  Download,
  FileUp,
  Expand,
  BookMarked,
  Gem,
  Swords,
} from 'lucide-react'
import { heroes } from '../engine/roster'
import { tiles, throne, zones, seasonNames, ally } from '../engine/map'
import { seasonLength, onlineLimit } from '../engine/world'
import { guildMembers, guildPower } from '../engine/guild'
import { quests, dailies, progress, dailyGift, availableQuests } from '../engine/economy'
import { client } from '../client'
import { downloadSave as exportSave } from '../archives'
import { readSaveFile } from '../engine/save'
import { goTask } from './tasks'
import {
  Btn,
  Heading,
  Panel,
  Avatar,
  Tag,
  Tabs,
  CostLine,
  Empty,
  useGame,
  showClock,
  fmt,
  coords,
  leftTime,
  type Page,
} from './shared'
export function Quests() {
  const g = useGame(),
    { w, p, send, page } = g
  const [tab, select] = useState(page?.tab ?? '主线'),
    day = tab === '每日'
  const checked = p.day === p.checkin
  const today = checked ? p.login : p.checkin === p.day - 1 ? p.login + 1 : 1
  const list = day ? dailies : quests,
    taken = day ? p.dailyTaken : p.claimed
  const sorted = list
    .map((q, i) => ({ q, i, v: progress(w, p, q.key, day) }))
    .sort(
      (a, b) =>
        Number(taken.includes(a.i)) - Number(taken.includes(b.i)) ||
        Number(b.v >= b.q.goal) - Number(a.v >= a.q.goal) ||
        a.i - b.i,
    )
  return (
    <Panel
      title="军务"
      sub={taken.length + ' / ' + list.length}
      head={availableQuests(w, p).length > 0 && <Tag accent>可领取 {availableQuests(w, p).length}</Tag>}
    >
      <Tabs options={['主线', '每日']} value={tab} onChange={select} />
      {day && (
        <div className="loginGift">
          <div className="line">
            <h3>连续签到 · 第 {today} 天</h3>
            <Btn primary disabled={checked} onClick={() => send({ type: 'login' })}>
              {checked ? '已签到' : '签到领奖'}
            </Btn>
          </div>
          <CostLine cost={dailyGift(today)} />
          <p>每七天领取加赠礼。每日 00:00（北京时间）刷新。</p>
        </div>
      )}
      {day && <RiverLink />}
      <div className="taskList">
        {sorted.map(({ q, i, v }) => {
          const done = taken.includes(i),
            ready = v >= q.goal
          return (
            <div key={i} className={done ? 'taken' : ''}>
              <div className={'taskSeal ' + (ready && !done ? 'lit' : '')}>
                {done ? <Check size={20} /> : String(i + 1).padStart(2, '0')}
              </div>
              <div className="stretch">
                <h3>{q.title}</h3>
                <p>
                  {q.desc}　
                  <span className={ready ? 'jade' : ''}>
                    {Math.min(v, q.goal)}/{q.goal}
                  </span>
                </p>
                <CostLine cost={q.gift} />
              </div>
              <Btn
                tiny
                primary={ready && !done}
                disabled={done}
                onClick={() => (ready ? send({ type: 'quest', index: i, daily: day }) : goTask(g, q.goto))}
              >
                {done ? '已领取' : ready ? '领取' : '前往'}
              </Btn>
            </div>
          )
        })}
      </div>
    </Panel>
  )
}
export function Season() {
  const { w, p, l, now, open, send, focus, confirm, code } = useGame()
  const end = w.finished,
    owner = w.lords[w.land[throne]?.by],
    holder = w.lords[w.claimant ?? '']
  const cities = Object.values(w.lords)
    .filter((m) => ally(w, l.id, m.id))
    .reduce((n, m) => n + m.cities, 0)
  return (
    <Panel
      title={'赛季 · ' + seasonNames[(w.season - 1) % 3]}
      sub={'第 ' + w.season + ' 季'}
      head={
        <Btn tiny onClick={() => open('leaderboard')}>
          排行榜
        </Btn>
      }
    >
      <div className="seasonHead">
        <Tag>
          第 {w.season} 季 · {w.difficulty ?? '逐鹿'}
        </Tag>
        <h2>{end ? '山河已定' : holder ? holder.name + ' 即将定鼎' : '问鼎洛阳'}</h2>
        <p>
          {end
            ? end.victor + ' ' + end.cause
            : holder
              ? '还需坚守 ' + leftTime(w.holdAt - now)
              : '本季剩余 ' + leftTime(w.start + seasonLength - now)}
        </p>
      </div>
      <div className="inset stack">
        {code && <RoomCode />}
        <button className="checkRivals" aria-label="诸侯军情" onClick={() => open('rivals')}>
          <b>诸侯军情</b>
          <span>{end ? '已结算' : rivalStage(w)}</span>
          <ChevronRight size={17} />
        </button>
        {end ? (
          <>
            <Heading title="论功行赏" aside={<Tag>{p.medals[0]}</Tag>} />
            <p>
              本季胜者 {end.victor}　{end.alliance ? '同盟 ' + end.alliance : ''}　势力 {fmt(end.score)}
            </p>
            <p>{p.notes.find((n) => n.time === end.time)?.text}</p>
            <Btn
              primary
              disabled={w.votes.includes(l.id) && now - end.time < 86400000}
              onClick={() =>
                confirm(
                  '转入新赛季',
                  '保留武将、进阶、衣装、战法、兵书、宝物与星级、玉璧、功勋、招贤令、招募保底及同盟成员。武将等级、领地、普通资源、建筑、军队与进度重置。',
                  () => send({ type: 'nextSeason' }),
                  '确认转季',
                )
              }
            >
              {code ? '转季表决 ' + w.votes.length + ' / ' + onlineLimit(w) : '开启新赛季'}
            </Btn>
            {code && <small>真人主公过半同意后转季。结算 24 小时后任一主公可开启下一季。</small>}
          </>
        ) : (
          <>
            <Heading
              title="本季胜利条件"
              aside={<Tag accent>{['风起河洛', '铁矿增产 35%', '守军加强 8%'][(w.season - 1) % 3]}</Tag>}
            />
            <p>
              与盟友合计占有至少三座城关（含洛阳），并同时保持两分钟。若无人达成，则在七天后按个人势力结算。
            </p>
            <div className="detailList">
              <div>
                <span>己方与盟友城关</span>
                <b>{cities} / 3</b>
              </div>
              <div>
                <span>洛阳归属</span>
                <b>{owner?.name || '中立'}</b>
              </div>
              <div>
                <span>计时</span>
                <b>{holder ? leftTime(w.holdAt - now) : '尚未开始'}</b>
              </div>
            </div>
            <div className="line">
              <Btn onClick={() => open('map', { tab: '城关' })}>城关一览</Btn>
              <Btn primary onClick={() => focus(throne)}>
                定位洛阳
              </Btn>
            </div>
            <p className="hint">
              胜方全盟获得 3200 玉璧、20 招贤令与 160 功勋。其余主公获得 1200 玉璧、8 招贤令与 50 功勋。
            </p>
          </>
        )}
        {w.history.length > 0 && (
          <>
            <Heading title="历季志" />
            {w.history.map((h) => (
              <div key={h.season} className="line">
                <span>第 {h.season} 季</span>
                <span>
                  {h.victor} · {h.cause}
                </span>
                <span>{fmt(h.score)}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </Panel>
  )
}
export function RoomCode() {
  const { w, code, toast } = useGame()
  if (w.accord?.launched !== undefined)
    return (
      <div className="roomCode accordSeal">
        <span>{w.name}</span>
        <b>好友约战</b>
        <small>已封席 · 无充值</small>
      </div>
    )
  return (
    <button
      className="roomCode"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code!)
          toast('邀请码已复制')
        } catch {
          toast('邀请码 ' + code)
        }
      }}
    >
      <span>{w.name} · 邀请码</span>
      <b>{code}</b>
      <Copy size={15} />
    </button>
  )
}
export function Profile() {
  const { p, l, w, page, open, send, focus, now, confirm, code } = useGame()
  const lord = w.lords[page?.other ?? l.id] ?? l,
    isMe = lord.id === l.id
  const [name, rename] = useState(lord.name),
    [bio, describe] = useState(lord.bio),
    [avatar, face] = useState(lord.avatar),
    [edit, change] = useState(false)
  return (
    <Panel title={isMe ? '主公名帖' : '诸侯名帖'} className="profile">
      <div className="profileHeader">
        <Avatar id={avatar} dress={isMe ? p.roster[avatar].dress : ''} size={90} />
        <div className="stretch">
          <h2>{lord.name}</h2>
          <div className="row wrap">
            <Tag>{zones[tiles[lord.home].zone]}</Tag>
            <Tag>{w.leagues[lord.guild]?.name || '未结盟'}</Tag>
            {lord.bot && <Tag>电脑</Tag>}
          </div>
        </div>
        {isMe ? (
          <Btn tiny onClick={() => change(!edit)}>
            {edit ? '取消' : '编辑'}
          </Btn>
        ) : (
          <Btn tiny onClick={() => focus(lord.home)}>
            定位
          </Btn>
        )}
      </div>
      <div className="inset stack">
        {edit ? (
          <>
            <input
              maxLength={10}
              value={name}
              onChange={(e) => rename(e.target.value)}
              placeholder="主公名号"
            />
            <input
              maxLength={50}
              value={bio}
              placeholder="个人简介"
              onChange={(e) => describe(e.target.value)}
            />
            <Heading title="选择头像" />
            <div className="facePicker">
              {Object.keys(p.roster)
                .map(Number)
                .map((id) => (
                  <button
                    key={id}
                    aria-label={heroes[id].name}
                    className={id === avatar ? 'on' : ''}
                    onClick={() => face(id)}
                  >
                    <Avatar id={id} dress={p.roster[id].dress} />
                  </button>
                ))}
            </div>
            <Btn
              primary
              onClick={async () => {
                if (await send({ type: 'profile', name, avatar, bio })) change(false)
              }}
            >
              保存名帖
            </Btn>
          </>
        ) : (
          <>
            {lord.bio && <p>{lord.bio}</p>}
            {isMe && code && <RoomCode />}
            <div className="metrics">
              {['势力', '领地', '城关', '战功'].map((n, i) => (
                <div key={n}>
                  <small>{n}</small>
                  <b>{fmt([lord.power, lord.lands, lord.cities, lord.honor][i])}</b>
                </div>
              ))}
            </div>
            <div className="detailList">
              <div>
                <span>主城位置</span>
                <b>{coords(tiles[lord.home])}</b>
              </div>
              <div>
                <span>太守府</span>
                <b>Lv.{lord.hall}</b>
              </div>
              <div>
                <span>列传通关</span>
                <b>{lord.stage}</b>
              </div>
              <div>
                <span>保护期</span>
                <b>{lord.peace > now ? leftTime(lord.peace - now) : '已结束'}</b>
              </div>
            </div>
            {isMe && l.peace > now && (
              <Btn
                danger
                onClick={() =>
                  confirm(
                    '提前解除保护',
                    '解除后你可以攻击敌对领地，敌军也可以攻击你。',
                    () => send({ type: 'unprotect' }),
                    '解除保护',
                  )
                }
              >
                解除保护
              </Btn>
            )}
            {isMe && (
              <div className="line">
                <Btn onClick={() => open('leaderboard')}>势力排行</Btn>
                <Btn onClick={() => open('settings')}>游戏设置</Btn>
              </div>
            )}
            {isMe && p.medals.length > 0 && (
              <div className="row wrap">
                {p.medals.map((m) => (
                  <Tag key={m}>{m}</Tag>
                ))}
              </div>
            )}
            {!isMe && !lord.bot && <Btn onClick={() => open('chat', { other: lord.id })}>私信</Btn>}
          </>
        )}
      </div>
    </Panel>
  )
}
const more: [Page, string, typeof House][] = [
  ['quests', '军务', ScrollText],
  ['map', '天下图', AtlasIcon],
  ['reports', '战报', BookMarked],
  ['stock', '府库', HandCoins],
  ['treasures', '宝物库', Gem],
  ['drill', '演武场', Swords],
  ['guild', '同盟', Users],
  ['mail', '信笺', Letter],
  ['season', '赛季', Crown],
  ['leaderboard', '排行', ChartNoAxesColumn],
  ['profile', '名帖', Medal],
  ['advice', '问策', Feather],
  ['guide', '指南', BookOpen],
  ['settings', '设置', Cog],
]
export function More() {
  const { open, code, w, quit, confirm } = useGame()
  return (
    <Panel title="行军帐" sub={code ? '联机 · ' + w.name : '单人战局'}>
      <div className="inset stack">
        {code && <RoomCode />}
        <RiverLink />
        <div className="moreGrid">
          {more.map(([page, title, I]) => (
            <button key={page} onClick={() => open(page)}>
              <I />
              {title}
            </button>
          ))}
          {code ? (
            <button onClick={() => open('chat')}>
              <MessageCircle />
              传讯
            </button>
          ) : (
            <button onClick={() => confirm('返回标题', '单人进度自动保存，可随时继续。', quit, '返回')}>
              <DoorOpen />
              返回标题
            </button>
          )}
        </div>
      </div>
    </Panel>
  )
}
export function Settings() {
  const { settings, set, w, code, confirm, quit, toast, close } = useGame()
  const [name, rename] = useState('云麾')
  const options = [
    ['music', '背景音乐'],
    ['sfx', '界面与战斗音效'],
    ['motion', '地图与界面动画'],
    ['autoplay', '自动播放战斗回放'],
    ['grid', '地块边界'],
    ['markers', '地块等级标记'],
  ] as const
  async function importFile(file?: File) {
    if (!file) return
    try {
      const data = await readSaveFile(file)
      confirm(
        '导入存档',
        '以「' + data.lords.lord.name + '」的单人战局覆盖当前存档。建议先导出备份。',
        () => {
          client.startSolo('', true, data)
          close()
          toast('已导入单人存档')
        },
        '确认覆盖',
      )
    } catch {
      toast('存档损坏或格式不符，当前存档未变更')
    }
  }
  return (
    <Panel title="设置" sub={'山河列阵 · ' + version} className="settingPane">
      <div className="inset stack">
        {code && <RoomCode />}
        <div className="line">
          <b>音量</b>
          <input
            aria-label="音量"
            type="range"
            min={0}
            max={100}
            value={settings.volume}
            onChange={(e) => set({ volume: +e.target.value })}
          />
          <span>{settings.volume}%</span>
        </div>
        <div className="switchList">
          {options.map(([k, n]) => (
            <button
              key={k}
              role="switch"
              aria-checked={settings[k]}
              onClick={() => set({ [k]: !settings[k] })}
            >
              <span>{n}</span>
              <i />
            </button>
          ))}
        </div>
        <div className="row wrap">
          {document.fullscreenEnabled && (
            <Btn
              onClick={async () => {
                try {
                  if (document.fullscreenElement) await document.exitFullscreen()
                  else await document.documentElement.requestFullscreen()
                } catch {
                  toast('当前浏览器不允许全屏')
                }
              }}
            >
              <Expand size={17} />
              切换全屏
            </Btn>
          )}
          <Btn primary onClick={quit}>
            保存并返回标题
          </Btn>
        </div>
        {!code ? (
          <>
            <Heading title={'单人存档 · 卷' + client.slot} />
            <p className="hint">
              当前卷自动保存。返回标题打开「征战存档」可另选州郡开局，或切换其他卷。迁移前请下载备份。
            </p>
            <div className="row wrap">
              <Btn onClick={() => exportSave(w)}>
                <Download size={16} />
                导出存档
              </Btn>
              <label className="btn">
                <FileUp size={16} />
                导入存档
                <input
                  type="file"
                  hidden
                  accept=".json"
                  onChange={(e) => {
                    void importFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
            <Heading title="另开新局" />
            <div className="row">
              <input
                maxLength={10}
                value={name}
                onChange={(e) => rename(e.target.value)}
                placeholder="主公名号"
              />
              <Btn
                danger
                disabled={!name.trim()}
                onClick={() =>
                  confirm(
                    '重新起兵',
                    '将覆盖本机单人存档，包括武将和已拥有的衣装。请先导出备份。',
                    () => {
                      client.startSolo(name, true)
                      close()
                    },
                    '覆盖并重新开局',
                  )
                }
              >
                重开单人战局
              </Btn>
            </div>
          </>
        ) : (
          <p className="hint">本局进度由服务器保存。好友可通过同一服务器注册账号并填写邀请码进入。</p>
        )}
      </div>
    </Panel>
  )
}
export function Mail() {
  const { w, p, open } = useGame(),
    [tab, select] = useState('军情')
  const notes = tab === '军情' ? w.notices : p.notes
  return (
    <Panel
      title="信笺"
      head={
        w.mode === 'online' && (
          <Btn tiny onClick={() => open('chat')}>
            传讯
          </Btn>
        )
      }
    >
      <Tabs value={tab} onChange={select} options={['军情', '私笺']} />
      <div className="plainList">
        {notes.map((m, i) => (
          <div key={i}>
            <Scroll size={18} />
            <p className="stretch">{m.text}</p>
            <small>{showClock(m.time)}</small>
          </div>
        ))}
        {!notes.length && <Empty>暂无消息</Empty>}
      </div>
    </Panel>
  )
}
export function Ranking() {
  const { w, l, open } = useGame(),
    [tab, select] = useState('势力')
  const all = Object.values(w.lords).sort((a, b) =>
    tab === '势力' ? b.power - a.power : tab === '城关' ? b.cities - a.cities : b.honor - a.honor,
  )
  return (
    <Panel title="九州风云榜">
      <Tabs options={['势力', '城关', '战功', '同盟']} value={tab} onChange={select} />
      <div className="plainList">
        {tab === '同盟'
          ? Object.values(w.leagues)
              .sort((a, b) => guildPower(w, b.id) - guildPower(w, a.id))
              .map((g, i) => (
                <div key={g.id}>
                  <Tag accent={i < 3}>{i + 1}</Tag>
                  <b>{g.name}</b>
                  <span className="stretch" />
                  <span>{guildMembers(w, g.id).length} 人</span>
                  <span>{fmt(guildPower(w, g.id))}</span>
                </div>
              ))
          : all.map((o, i) => (
              <button key={o.id} onClick={() => open('lord', { other: o.id })}>
                <Tag accent={i < 3}>{i + 1}</Tag>
                <Avatar id={o.avatar} size={42} />
                <div className="stretch">
                  <b className={o.id === l.id ? 'jade' : ''}>{o.name}</b>
                  <small>{w.leagues[o.guild]?.name || '未结盟'}</small>
                </div>
                <small>{o.bot ? '电脑' : '主公'}</small>
                <strong>{fmt(tab === '势力' ? o.power : tab === '城关' ? o.cities : o.honor)}</strong>
                <ChevronRight size={16} />
              </button>
            ))}
      </div>
    </Panel>
  )
}
export const guide = [
  [
    '起兵',
    '点主城旁的农田或林地，选择出征，确认军令。初始第一军已满编，先攻一至二级地，再到「部队」补兵。地图左上主线会指引下一步，点右侧箭头可直接定位。',
  ],
  [
    '地图与补给',
    '拖动移动，滚轮或双指缩放。点小地图查看九州全图、前线和领地。领地必须相邻，盟友能借地。山脊与河道不可直接穿越，遇水改走渡口。占领城关和要塞可作为前线出发点。远征削减士气，驿站可缓解。',
  ],
  [
    '军师问策',
    '点「军师」请三位幕僚查看当前局势。开拓给出邻地和预估战损，内政查看队列与物资缺口，军略关注军情、培养和复盘。建议不会自动执行。战报播完后，点「查看战绩 → 战后推演」替换我方阵型，对比当时的五种选择。',
  ],
  [
    '编队与战斗',
    '每军最多三位武将。先锋防御 +9%，中军战法发动率 +4.5%，后军通常受到保护。枪克骑、骑克弓、弓克盾、盾克枪。克制时伤害提高 22%，被克制时降低 15%。十轮内未分胜负时以剩余兵力比例裁决，平手守方胜。',
  ],
  [
    '天气与地势',
    '每四分钟天气变化。雨天降低火攻威力并增加产粮，风天弓兵受益，雾天弓兵受限。在沃野作战的骑兵、林地的弓兵、渡口的枪兵和丘陵或城关的盾兵可获得地形优势。',
  ],
  [
    '养成路线',
    '在武将页消耗兵书和铜钱研习、提升战法，装配兵书。信物可以进阶或转为兵书。重复获得武将也有功勋，在商行直接兑换指定武将。衣装只改变造型。人物来自史传、古典小说和民间传说，人物关系、属性、战法及州郡位置均为本作演绎。',
  ],
  [
    '好友约战',
    '联机征战中选择好友约战后创建战局，分享邀请码或约战链接。到场后可先聊天、换起兵地。人员或席位有变化时全员需要重新就绪。至少两位主公就绪且无人待定，房主可鸣鼓开战。候场不计时，开战后关闭加入和模拟充值。返回标题保留席位，主动离席释放位置。',
  ],
  [
    '四时衣冠',
    '在武将页打开四时衣冠，按春夏秋冬翻看二十四件节气衣装。全幅鉴赏可左右滑动，电脑也可按方向键翻页。每关历季最高星级合计每满两星得一张绣笺，共可获得二十四张。每张任选一件已招募武将的节气衣装，无战斗加成。已领、已花与剩余张数跨赛季保留。',
  ],
  [
    '演武场',
    '从「更多」进入演武场，或在武将详情点「试用」。选择双方各一至三名武将，搭配兵书、阵型、地势和天气。青旗军由你掌控。可分享演武谱，在同版本下以相同开局重复切磋。演武不花费军令或资源，不获得武将、经验或奖励，也不影响列传续战。',
  ],
  [
    '临阵指挥',
    '「列传」可直接挑战，或点「亲自指挥」。每合开始选择手令，再点战场上的目标或下方将名，确认后交战。军势从 2 点开始，每合补 1 点，上限 5 点。蓄势额外加 1 点，坚守和集火各用 1 点，救急和督战各用 2 点，火矢用 3 点。离开后可从列传续战，也可托管余下回合。转季不保留未完战斗。',
  ],
  [
    '列传与宝物',
    '每关都有两条军议可选，推演会随军议改变。获胜得一星，余兵至少六成和五合内获胜各加一星。首次达二星得 80 玉璧，三星再得 8 功勋。复盘免费，可补领星奖。首通获得宝物，每将可佩戴一件，精炼最高五级。召回后可重新分配。宝物与历季最高星级保留。',
  ],
  [
    '征兵与领地',
    '练兵场提高带兵量和预备兵恢复。征兵后需点补兵。驻防会使部队留在目标地，召回后方可整编。屯田直接采集物资，扫荡获得经验。升太守府增加领地上限。开发可使该地产出增加。',
  ],
  [
    '攻城与结算',
    '先打守军，再削减城防。五分钟内再次进攻可延续破坏进度，冲车阵和盾兵有优势。和盟友合计获得三座城关并持有洛阳两分钟，或赛季结束时势力第一即可胜出。列传战役可反复演练。',
  ],
  [
    '同盟与联机',
    '单机可以招揽电脑诸侯或加入他们的同盟。联机使用本作服务器账号，邀请码只提供给同局玩家，玩家之间可以传讯、集结、驻防、订立盟约和争夺领土。新主公有十五分钟保护期。主城被攻破将被掠走部分资源，并获得十分钟保护。',
  ],
  [
    '存档与操作',
    '单人进度保存在本机，联机进度保存在服务器。设置里可导出单人存档。按 Esc 逐层返回，空格回城，M 查地图，H 问策，R 看战报。所有充值为模拟，无实际扣款。',
  ],
]
export function Guide() {
  const g = useGame()
  return (
    <Panel
      title="行军指南"
      head={
        <Btn tiny primary onClick={() => goTask(g, 'target')}>
          指引开荒
        </Btn>
      }
    >
      <div className="textBlock guide">
        {guide.map(([q, a], i) => (
          <details key={q} open={i === 0}>
            <summary>
              <span>{String(i + 1).padStart(2, '0')}</span>
              {q}
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </Panel>
  )
}
