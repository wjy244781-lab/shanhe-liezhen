import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronLeft,
  Copy,
  Crown,
  DoorOpen,
  Drum,
  Link2,
  Map as MapIcon,
  MessageCircle,
  Send,
  ShieldCheck,
  UserMinus,
  Users,
} from 'lucide-react'
import { canLaunch, commanders } from '../engine/accord'
import { tiles, zones, dist, throne } from '../engine/map'
import { availableBases, maxHumans } from '../engine/world'
import { client, errorMessage } from '../client'
import { Btn, Drawer, IconBtn, coords, useGame } from './shared'

function loc(id: number) {
  const tile = tiles[id]
  return zones[tile.zone] + ' · ' + coords(tile)
}

function SeatsMap({
  selected,
  choose,
  free,
}: {
  selected: number
  choose: (s: string) => void
  free: number[]
}) {
  const { l } = useGame()
  const tile = tiles[selected]
  return (
    <section className="seatPick" aria-label="起兵州郡余席">
      <div>
        <b>
          {selected === l.home ? '驻地' : '预选'} · {loc(selected)}
        </b>
        <span>距洛阳 {dist(selected, throne)} 格</span>
      </div>
      <div className="seatsGrid">
        {zones.map((zone, z) => {
          const candidates = free.filter((n) => tiles[n].zone === z)
          const art = z === 7 ? 'valley' : 'province' + z
          const status = z === 4 ? '洛阳' : candidates.length ? candidates.length + ' 空席' : '已满'
          return (
            <button
              key={zone}
              style={{
                backgroundImage: 'linear-gradient(0deg,#08191de8, #10232277 85%),url(./art/' + art + '.webp)',
              }}
              aria-pressed={tile.zone === z}
              aria-label={zone + ' · ' + status}
              disabled={!candidates.length}
              onClick={() =>
                choose(String(candidates[(candidates.indexOf(selected) + 1) % candidates.length]))
              }
            >
              {zone}
              <small>{status}</small>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Invitation() {
  const { code, toast } = useGame()
  const [copyable, show] = useState('')
  const input = useRef<HTMLInputElement>(null)
  async function copy(link: boolean) {
    const url = new URL(location.href)
    url.search = ''
    url.hash = 'join=' + code
    const value = link ? url.href : code!
    try {
      await navigator.clipboard.writeText(value)
      show('')
      toast(link ? '已复制约战链接' : '已复制邀请码')
    } catch {
      show(value)
      requestAnimationFrame(() => input.current?.select())
    }
  }
  return (
    <div className="invitation">
      <button type="button" onClick={() => copy(false)} aria-label="复制邀请码">
        <span>邀请码</span>
        <b>{code}</b>
        <Copy size={15} />
      </button>
      <button type="button" onClick={() => copy(true)} aria-label="复制约战链接">
        <Link2 size={17} />
        分享链接
      </button>
      {copyable && (
        <input
          ref={input}
          aria-label="手动复制邀请"
          readOnly
          value={copyable}
          onClick={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  )
}

function CouncilChat() {
  const { w, l, send } = useGame()
  const [draft, write] = useState('')
  const [pending, set] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const last = w.messages.at(-1)?.id
  useEffect(() => {
    const box = log.current
    if (box) box.scrollTop = box.scrollHeight
  }, [last])
  return (
    <div className="accordChat">
      <div ref={log} className="accordLog" role="log" aria-label="帐中消息">
        {!last && <p>约好起兵州郡，也可以在这里告诉同伴何时开战。</p>}
        {w.messages.map((m) => (
          <div key={m.id} className={m.from === l.id ? 'mine' : ''}>
            <small>
              {w.lords[m.from]?.name ?? '已离席'}{' '}
              <time>
                {new Date(m.time).toLocaleTimeString('zh-CN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                })}
              </time>
            </small>
            <p>{m.text}</p>
          </div>
        ))}
      </div>
      <form
        className="accordDraft"
        onSubmit={async (e) => {
          e.preventDefault()
          const text = draft.trim()
          if (!text || pending) return
          set(true)
          const done = await send({ type: 'chat', to: 'world', text })
          if (done) write('')
          set(false)
        }}
      >
        <input
          aria-label="帐中发言"
          maxLength={140}
          placeholder="与本局主公商议…"
          value={draft}
          disabled={pending}
          onChange={(e) => write(e.target.value)}
        />
        <IconBtn title="发送消息" type="submit" disabled={!draft.trim() || pending}>
          <Send size={19} />
        </IconBtn>
      </form>
    </div>
  )
}

export function Pavilion() {
  const { w, l, send, confirm, quit, toast } = useGame()
  const roster = commanders(w),
    c = w.accord!,
    revision = c.revision
  const ready = c.ready.includes(l.id),
    host = l.id === w.creator,
    all = canLaunch(w)
  const [chat, read] = useState(false)
  const [seen, mark] = useState(0)
  const last = w.messages.at(-1)?.id ?? 0
  const [base, choose] = useState('')
  const [map, unfold] = useState(false)
  const free = availableBases(w)
  const [pending, set] = useState(false)
  useEffect(() => {
    if (chat) mark(last)
  }, [last, chat])
  useEffect(() => {
    choose('')
    unfold(false)
  }, [revision])
  async function release(id: string) {
    if (pending) return
    set(true)
    try {
      await client.releaseSeat(id, revision)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      set(false)
    }
  }
  const invite =
    roster.length < 2
      ? '邀请至少一位好友到场'
      : all
        ? host
          ? '诸军已齐，可以开战'
          : '诸军已齐，等候房主鸣鼓'
        : c.ready.length + ' / ' + roster.length + ' 已就绪 · 席位变更需重新就绪'
  return (
    <div className="pavilion">
      {map && (
        <Drawer title="九州起兵图" close={() => unfold(false)}>
          <div className="seatModal">
            <SeatsMap selected={base ? Number(base) : l.home} choose={choose} free={free} />
            <p>点州郡预选驻地，有两处空席可再点切换。确认换地后全员需重新就绪。</p>
            <Btn
              primary
              disabled={!base || pending}
              onClick={() => {
                unfold(false)
                void send({ type: 'chooseBase', revision, tile: +base }, true)
              }}
            >
              确认换地
            </Btn>
          </div>
        </Drawer>
      )}
      <header className="pavilionHead">
        <button onClick={quit}>
          <ChevronLeft size={19} />
          返回标题
        </button>
        <span>返回标题保留席位</span>
        <button
          onClick={() =>
            confirm(
              '确认离席',
              roster.length === 1
                ? '你是最后一位主公，离席后将解散此约战。'
                : host
                  ? '离席后将转交房主，其他人需重新就绪。'
                  : '离席将释放你的起兵地，开战前可凭邀请码重新加入。',
              () => release(l.id),
              '确认离席',
            )
          }
          disabled={pending}
        >
          <DoorOpen size={18} />
          离席
        </button>
      </header>
      <div className="pavilionScene">
        <section className="callToArms">
          <div className="callTitle">
            <span>好友约战</span>
            <h1>诸侯会盟</h1>
            <h2>{w.name}</h2>
          </div>
          <div className="accordRules">
            <p>
              <ShieldCheck size={16} />
              同起一季 · 关闭模拟充值 · 开局后封席
            </p>
            <Invitation />
          </div>
        </section>
        <section className="musterCard" aria-label="约战候场">
          <div className="musterTabs" role="group" aria-label="候场">
            <button aria-pressed={!chat} onClick={() => read(false)}>
              <Users size={19} />
              参战席位{' '}
              <small>
                {roster.length}/{maxHumans}
              </small>
            </button>
            <button aria-pressed={chat} aria-label="帐中议事" onClick={() => read(true)}>
              <MessageCircle size={18} />
              帐中议事{!chat && last > seen && <i aria-label="新消息" />}
            </button>
          </div>
          {chat ? (
            <CouncilChat />
          ) : (
            <div className="musterSeats">
              <div className="musterList" aria-label="已到场主公">
                {roster.map((person) => {
                  const owner = person.id === w.creator,
                    self = person.id === l.id,
                    done = c.ready.includes(person.id)
                  return (
                    <div key={person.id} className={'musterPerson' + (self ? ' myself' : '')}>
                      <b aria-hidden="true" className={'crestSeal region' + tiles[person.home].zone}>
                        {Array.from(person.name)[0]}
                      </b>
                      <div>
                        <b>
                          {person.name}
                          {self && <em>我</em>}
                          {owner && <Crown size={16} aria-label="房主" />}
                        </b>
                        <small>{loc(person.home)}</small>
                      </div>
                      <span className={done ? 'ready' : ''}>
                        {done && <Check size={16} />}
                        {done ? '已就绪' : '待就绪'}
                      </span>
                      {host && !self && (
                        <IconBtn
                          title={'请离' + person.name}
                          disabled={pending}
                          onClick={() =>
                            confirm(
                              '请离主公',
                              '将「' +
                                person.name +
                                '」请离候场，释放其席位。对方在开战前仍可凭邀请码重新加入。',
                              () => release(person.id),
                              '确认请离',
                            )
                          }
                        >
                          <UserMinus size={16} />
                        </IconBtn>
                      )}
                    </div>
                  )
                })}
                <SeatsMap selected={base ? Number(base) : l.home} choose={choose} free={free} />
              </div>
              <div className="moveBase">
                <IconBtn title="九州起兵图" onClick={() => unfold(true)}>
                  <MapIcon size={17} />
                </IconBtn>
                <select
                  aria-label="更换起兵地"
                  value={base}
                  disabled={!free.length}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">{free.length ? '另选起兵地' : '席位已满'}</option>
                  {free.map((id) => (
                    <option key={id} value={id}>
                      {loc(id)}
                    </option>
                  ))}
                </select>
                <Btn
                  tiny
                  disabled={!base || pending}
                  onClick={() =>
                    confirm(
                      '调整起兵地',
                      '移至「' + loc(+base) + '」后，全员需要重新就绪。',
                      () => send({ type: 'chooseBase', revision, tile: +base }, true),
                      '确认换地',
                    )
                  }
                >
                  换地
                </Btn>
              </div>
            </div>
          )}
          <div className="musterEnd">
            <p aria-live="polite">{invite}</p>
            <div>
              <Btn
                primary={!host || !ready}
                disabled={pending}
                onClick={() => send({ type: 'ready', value: !ready, revision }, true)}
              >
                {ready ? '取消就绪' : '我已就绪'}
              </Btn>
              {host && (
                <Btn
                  primary
                  disabled={!all || pending}
                  onClick={() =>
                    confirm(
                      '鸣鼓开战',
                      '本局 ' + roster.length + ' 位主公将同时起兵。开战后不能再加入、离席或模拟充值。',
                      () => send({ type: 'launch', revision }),
                      '确认开战',
                    )
                  }
                >
                  <Drum size={18} />
                  鸣鼓开战
                </Btn>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
