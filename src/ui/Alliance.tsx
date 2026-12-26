import { useState, useEffect, useRef } from 'react'
import { MessageCircle, Flag, MapPin, Send, X } from 'lucide-react'
import { guildMembers, guildPower, guildCost, isOfficer } from '../engine/guild'
import { tiles, mapLabel, zones, ally } from '../engine/map'
import { RoomCode } from './Realm'
import {
  useGame,
  Btn,
  Heading,
  Panel,
  Empty,
  Progress,
  Avatar,
  Tag,
  Sprite,
  Tabs,
  Amount,
  Drawer,
  fmt,
  showClock,
  leftTime,
} from './shared'
export function Alliance() {
  const { w, l, p, now, confirm, open, focus, send, code } = useGame()
  const g = w.leagues[l.guild]
  const [name, rename] = useState(''),
    [tab, select] = useState('同盟')
  const [notice, write] = useState(g?.notice || ''),
    [allow, toggle] = useState(g?.open ?? true)
  const [target, manage] = useState('')
  const m = w.lords[target]
  const members = guildMembers(w, l.guild),
    available = Object.values(w.lords).filter((o) => o.bot && !o.guild)
  const officer = g && isOfficer(g, l.id)
  const owner = g?.owner === l.id
  const ligas = Object.values(w.leagues).filter((o) => o.id !== l.guild)
  function action(type: string, v: Record<string, unknown> = {}) {
    return send({ type, target, ...v }).then((r) => {
      if (r) manage('')
      return r
    })
  }
  return (
    <Panel
      title={g ? g.name : '同盟'}
      sub={g ? 'Lv.' + g.tech + '　' + members.length + ' / 8' : ''}
      head={
        g && code ? (
          <Btn tiny onClick={() => open('chat', { tab: '同盟' })}>
            <MessageCircle size={14} />
            盟聊
          </Btn>
        ) : null
      }
    >
      {!g ? (
        <div className="inset stack">
          <div className="leagueHero">
            <Sprite k="guild" size={92} />
            <div>
              <h2>与君同袍</h2>
              <p>借道行军，共守城池，协同取胜。</p>
            </div>
          </div>
          <div className="row">
            <input
              value={name}
              maxLength={8}
              placeholder="同盟名称，2 至 8 字"
              onChange={(e) => rename(e.target.value)}
            />
            <Btn primary disabled={name.trim().length < 2} onClick={() => send({ type: 'found', name })}>
              创立 <Amount k="coin" n={800} />
            </Btn>
          </div>
          <Heading title="可加入的同盟" />
          {ligas.map((n) => (
            <div className="guildCard" key={n.id}>
              <div className="line">
                <h3>{n.name}</h3>
                <Tag>{guildMembers(w, n.id).length} / 8 人</Tag>
              </div>
              <p>{n.notice}</p>
              <div className="line">
                <small>
                  盟主 {w.lords[n.owner].name}　势力 {fmt(guildPower(w, n.id))}
                </small>
                <Btn
                  tiny
                  disabled={n.pending.includes(l.id)}
                  onClick={() => send({ type: 'join', target: n.id })}
                >
                  {n.open ? '加入' : n.pending.includes(l.id) ? '已申请' : '申请加入'}
                </Btn>
              </div>
            </div>
          ))}
          {!ligas.length && <Empty>目前暂无同盟，可自行创立</Empty>}
          <small>加入由电脑诸侯主持的同盟后，你将接任盟主。联机同局玩家可以申请入盟。</small>
        </div>
      ) : (
        <>
          <Tabs
            options={['同盟', '成员', '外交', ...(officer ? ['盟务'] : [])]}
            value={tab}
            onChange={select}
          />
          <div className="inset stack">
            {tab === '同盟' ? (
              <>
                {code && <RoomCode />}
                <div className="leagueHero">
                  <Sprite k="guild" size={82} />
                  <div>
                    <h2>{g.name}</h2>
                    <p>{g.notice || '盟主尚未发布公告'}</p>
                    <small>
                      盟主 {w.lords[g.owner].name} · 势力 {fmt(guildPower(w, l.guild))}
                    </small>
                  </div>
                </div>
                {g.target !== undefined && (
                  <div className="line">
                    <button className="link" onClick={() => focus(g.target!)}>
                      <Flag size={14} />
                      集结　{mapLabel(tiles[g.target])} ·{' '}
                      {g.targetAt > now ? leftTime(g.targetAt - now) : '已到时'}
                    </button>
                    {!ally(w, p.id, w.land[g.target]?.by) && (
                      <Btn tiny onClick={() => open('plan', { id: g.target })}>
                        规划
                      </Btn>
                    )}
                    {officer && (
                      <Btn tiny onClick={() => send({ type: 'mark' })}>
                        撤令
                      </Btn>
                    )}
                  </div>
                )}
                <Heading
                  title={'同盟科技 · ' + g.tech + ' 级'}
                  aside={
                    <Tag accent>
                      物资产出 +{g.tech * 4}%　伤害 +{g.tech * 2}%
                    </Tag>
                  }
                />
                <Progress v={g.funds} max={guildCost(g)} />
                <div className="line">
                  <span>
                    资金 {fmt(g.funds)} / {fmt(guildCost(g))}
                  </span>
                  {officer && (
                    <Btn
                      tiny
                      primary
                      disabled={g.funds < guildCost(g) || g.tech >= 10}
                      onClick={() => send({ type: 'guildTech' })}
                    >
                      发展科技
                    </Btn>
                  )}
                </div>
                <Heading title="捐献铜钱" aside={<Amount k="coin" n={p.stock.coin} />} />
                <div className="row wrap">
                  {[200, 1000, 2000].map((n) => (
                    <Btn tiny key={n} onClick={() => send({ type: 'donate', n })}>
                      <Amount k="coin" n={n} />
                    </Btn>
                  ))}
                </div>
                <p className="hint">
                  每捐献 200 铜钱获得 1
                  功勋。盟主与副盟主可在地块详情中点旗帜发布集结令。电脑盟友会优先向目标推进。
                </p>
                <div className="line">
                  <Btn
                    tiny
                    danger
                    onClick={() =>
                      confirm(
                        '离开同盟',
                        '退出后不再享受盟友领地和科技加成。仅剩一人时将解散同盟。',
                        async () => {
                          if (await send({ type: 'leave' })) select('同盟')
                        },
                        '退出同盟',
                      )
                    }
                  >
                    退出同盟
                  </Btn>
                  <Btn tiny onClick={() => open('leaderboard')}>
                    查看排行
                  </Btn>
                </div>
              </>
            ) : tab === '成员' ? (
              <>
                {members.map((o) => (
                  <div key={o.id} className="member">
                    <button onClick={() => open('lord', { other: o.id })}>
                      <Avatar id={o.avatar} />
                      <div>
                        <b>{o.name}</b>
                        <small>
                          {g.owner === o.id ? '盟主' : isOfficer(g, o.id) ? '副盟主' : '成员'} · 贡献{' '}
                          {g.record[o.id] ?? 0}
                        </small>
                      </div>
                    </button>
                    <div className="stretch" />
                    <span>势力 {fmt(o.power)}</span>
                    {owner && o.id !== l.id && (
                      <Btn tiny onClick={() => manage(o.id)}>
                        管理
                      </Btn>
                    )}
                  </div>
                ))}
                {owner && available.length > 0 && (
                  <>
                    <Heading title="在野诸侯" />
                    {available.map((o) => (
                      <div className="line" key={o.id}>
                        <span>
                          {o.name}　{zones[tiles[o.home].zone]}
                        </span>
                        <Btn tiny onClick={() => send({ type: 'enlist', target: o.id })}>
                          招揽 <Amount k="coin" n={1200} />
                        </Btn>
                      </div>
                    ))}
                  </>
                )}
              </>
            ) : tab === '外交' ? (
              <>
                <p className="hint">缔结盟约期间互不侵犯，不共享领地和胜利。对方接受后生效，任一方可解除。</p>
                {ligas.map((n) => {
                  const friends = g.friends.includes(n.id),
                    sent = n.offers.includes(g.id),
                    received = g.offers.includes(n.id)
                  return (
                    <div key={n.id} className="guildCard">
                      <div className="line">
                        <b>{n.name}</b>
                        <Tag accent={friends}>
                          {friends ? '互不侵犯' : sent ? '等待回信' : received ? '有来信' : '中立'}
                        </Tag>
                      </div>
                      <p>
                        盟主 {w.lords[n.owner].name} · 势力 {fmt(guildPower(w, n.id))}
                      </p>
                      {officer && (
                        <div className="row">
                          {!sent && (
                            <Btn
                              tiny
                              primary={!friends}
                              onClick={() =>
                                friends
                                  ? confirm(
                                      '解除盟约',
                                      '双方恢复中立，可相互进攻。',
                                      () => send({ type: 'treaty', target: n.id }),
                                      '解除',
                                    )
                                  : send({ type: 'treaty', target: n.id })
                              }
                            >
                              {friends ? '解除盟约' : received ? '接受盟约' : '递交盟书'}
                            </Btn>
                          )}
                          {(sent || received) && (
                            <Btn tiny onClick={() => send({ type: 'decline', target: n.id })}>
                              {sent ? '撤回' : '婉拒'}
                            </Btn>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
                {!ligas.length && <Empty>尚无其他同盟</Empty>}
              </>
            ) : (
              officer && (
                <>
                  <Heading title="同盟公告" />
                  <textarea maxLength={100} value={notice} onChange={(e) => write(e.target.value)} />
                  <label className="row">
                    <input type="checkbox" checked={allow} onChange={(e) => toggle(e.target.checked)} />{' '}
                    允许自由加入
                  </label>
                  <Btn primary onClick={() => send({ type: 'guildPolicy', notice, open: allow })}>
                    更新盟务
                  </Btn>
                  <Heading title="入盟申请" />
                  {!g.pending.length && <p className="hint">暂无申请。</p>}
                  {g.pending.map((id) => (
                    <div className="line" key={id}>
                      <b>{w.lords[id].name}</b>
                      <Btn tiny onClick={() => send({ type: 'review', target: id, allow: true })}>
                        接纳
                      </Btn>
                      <Btn tiny onClick={() => send({ type: 'review', target: id, allow: false })}>
                        谢绝
                      </Btn>
                    </div>
                  ))}
                </>
              )
            )}
          </div>
          {m && (
            <Drawer title={'管理 ' + m.name} close={() => manage('')}>
              <div className="stack">
                {!m.bot && (
                  <>
                    <Btn onClick={() => action('promote')}>
                      {g.deputies.includes(target) ? '卸任副盟主' : '任命副盟主'}
                    </Btn>
                    <Btn
                      onClick={() =>
                        confirm('移交盟主', '移交后你将失去盟主权限。', () => action('transfer'), '移交')
                      }
                    >
                      移交盟主
                    </Btn>
                  </>
                )}
                <Btn
                  danger
                  onClick={() =>
                    confirm('移出同盟', '确定将 ' + m.name + ' 移出同盟？', () => action('dismiss'), '移出')
                  }
                >
                  移出同盟
                </Btn>
              </div>
            </Drawer>
          )}
        </>
      )}
    </Panel>
  )
}
export function Chat() {
  const { l, w, page, focus, open, send } = useGame()
  const [tab, select] = useState(page?.other ? '私信' : page?.tab || '世界')
  const players = Object.values(w.lords).filter((o) => !o.bot && o.id !== l.id)
  const [target, choose] = useState(page?.other || players[0]?.id || ''),
    [text, write] = useState('')
  const [tile, mark] = useState(page?.id)
  const to = tab === '同盟' ? l.guild : tab === '私信' ? target : 'world'
  const rows = w.messages.filter((m) =>
    tab === '私信'
      ? (m.to === l.id && m.from === target) || (m.to === target && m.from === l.id)
      : m.to === to,
  )
  const area = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (area.current) area.current.scrollTop = area.current.scrollHeight
  }, [to, rows.length])
  useEffect(() => {
    if (!target && players.length) choose(players[0].id)
  }, [players.length])
  return (
    <Panel title="传讯" className="chatPanel" sub={w.name}>
      <Tabs value={tab} onChange={select} options={['世界', '同盟', '私信']} />
      {tab === '私信' && players.length > 0 && (
        <select className="choosePlayer" value={target} onChange={(e) => choose(e.target.value)}>
          {players.map((o) => (
            <option value={o.id} key={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      )}
      {!to ? (
        <Empty go={tab === '同盟' ? () => open('guild') : undefined} label="查看同盟">
          {tab === '同盟' ? '尚未加入同盟' : '暂无其他玩家，分享战局邀请码后再来。'}
        </Empty>
      ) : (
        <>
          <div className="messages" ref={area}>
            {!rows.length && <Empty>暂无传讯</Empty>}
            {rows.map((m) => (
              <div className={m.from === l.id ? 'self' : ''} key={m.id}>
                <button onClick={() => open('lord', { other: m.from })}>
                  <Avatar id={w.lords[m.from].avatar} size={40} />
                </button>
                <div>
                  <small>
                    {w.lords[m.from].name}　{showClock(m.time)}
                  </small>
                  <p>
                    {m.text}
                    {m.tile !== undefined && (
                      <button className="link" onClick={() => focus(m.tile!)}>
                        <MapPin size={14} />
                        {mapLabel(tiles[m.tile])}
                      </button>
                    )}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <form
            className="chatCompose"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!text.trim() && tile === undefined) return
              if (await send({ type: 'chat', to, text: text.trim() || '请看此处', tile })) {
                write('')
                mark(undefined)
              }
            }}
          >
            <div className="row">
              <input
                placeholder="输入消息…"
                maxLength={140}
                value={text}
                onChange={(e) => write(e.target.value)}
              />
              <Btn type="submit" primary>
                <Send size={16} />
                发送
              </Btn>
            </div>
            {tile !== undefined && (
              <button type="button" className="link" onClick={() => mark(undefined)}>
                {mapLabel(tiles[tile])} <X size={13} />
              </button>
            )}
          </form>
        </>
      )}
    </Panel>
  )
}
