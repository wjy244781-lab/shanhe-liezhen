import { warmMap } from './Arrival'
import { android } from '../android'
import { Offline } from './Offline'
import { hasSave, activeSlot } from '../archives'
import { Archives } from './Archives'
import { startZone, zones } from '../engine/map'
import { version } from '../../package.json'
import { useState, useEffect, type FormEvent } from 'react'
import { Download, Volume2, VolumeX, ChevronRight, LibraryBig, LogOut, BookOpen } from 'lucide-react'
import { client, request, errorMessage, type Session, type Account, filePlay } from '../client'
import { type Prefs } from '../sound'
import { Btn, IconBtn, Drawer, Tag } from './shared'

export function Embers() {
  return (
    <div className="embers" aria-hidden>
      {Array.from({ length: 48 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 73) % 99) + '%',
            bottom: ((i * 17) % 42) - 7 + '%',
            animationDuration: 4 + (i % 9) + 's',
            animationDelay: -((i * 13) % 10) + 's',
            scale: String(0.7 + (i % 6) / 5),
          }}
        />
      ))}
    </div>
  )
}
export function Lobby({
  prefs,
  set,
  toast,
}: {
  prefs: Prefs
  set: (s: Partial<Prefs>) => void
  toast: (s: string) => void
}) {
  const [invite] = useState(() =>
    !filePlay ? location.hash.match(/^#join=([a-f0-9]{8})$/i)?.[1]?.toUpperCase() : undefined,
  )
  const [online, show] = useState(!!invite)
  const [fair, setFair] = useState(false)
  function clearInvite() {
    if (invite && location.hash.toUpperCase() === '#JOIN=' + invite)
      history.replaceState(null, '', location.pathname + location.search)
  }
  const [help, guide] = useState(false)
  const [resources, cache] = useState(false)
  const [account, login] = useState<Account>({})
  const [reg, register] = useState(false),
    [user, setUser] = useState(''),
    [secret, setSecret] = useState('')
  const [title, setTitle] = useState('河洛风云'),
    [name, setName] = useState(''),
    [code, setCode] = useState(invite ?? '')
  const [pending, setPending] = useState(false),
    [error, err] = useState('')
  const [archives, manage] = useState(false)
  const [region, choose] = useState('')
  const save = hasSave()
  useEffect(warmMap, [])
  useEffect(() => {
    if (online && !filePlay)
      request<Account>('session')
        .then(login)
        .catch((e) => err(errorMessage(e)))
  }, [online])
  async function action(fn: () => Promise<unknown>) {
    if (pending) return
    setPending(true)
    err('')
    try {
      await fn()
    } catch (e) {
      err(errorMessage(e))
    } finally {
      setPending(false)
    }
  }
  function start() {
    try {
      client.startSolo()
    } catch (e) {
      toast(errorMessage(e))
      manage(true)
    }
  }
  function enter(path: 'join' | 'create', room?: string) {
    action(async () => {
      const s = await request<Session>(path, {
        asId: account.id,
        fair: path === 'create' ? fair : undefined,
        title,
        name: name || account.name?.slice(0, 10),
        code: room || code.trim(),
        zone: region === '' ? undefined : Number(region),
      })
      clearInvite()
      client.startOnline(s)
    })
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    action(async () => {
      login(await request<Account>(reg ? 'register' : 'login', { name: user, password: secret }))
      setSecret('')
    })
  }
  return (
    <main className="lobby">
      <div className="lobbyArt" />
      <div className="lobbyFade" />
      <Embers />
      <div className="lobbyTop">
        <span className="chapterMark">
          <i />
          汉末 · 群雄篇
        </span>
        <div className="row">
          {!filePlay && !android && (
            <IconBtn className="round" title="离线资源" onClick={() => cache(true)}>
              <Download size={21} />
            </IconBtn>
          )}
          <IconBtn className="round" title="游玩说明" onClick={() => guide(true)}>
            <BookOpen size={21} />
          </IconBtn>
          <IconBtn
            className="round"
            title={prefs.music ? '关闭音乐' : '开启音乐'}
            onClick={() => set({ music: !prefs.music })}
          >
            {prefs.music ? <Volume2 size={21} /> : <VolumeX size={21} />}
          </IconBtn>
        </div>
      </div>
      <div className="titleStack">
        <div className="brand">
          <img src="./art/logo.webp" alt="山河列阵" />
          <span className="seal">九州</span>
        </div>
        <div className="subtitle">
          <i />
          揽天下英杰　定万里山河
          <i />
        </div>
        <div className="entrances">
          <button className="entrance" onClick={start}>
            <span />
            <b>{save ? '继续征战' : '单人征战'}</b>
            <i />
          </button>
          <button
            className="entrance online"
            onClick={() => {
              err('')
              show(true)
            }}
          >
            <span />
            <b>联机征战</b>
            <i />
          </button>
        </div>
        <button className="saveHint" onClick={() => manage(true)} aria-label="征战存档">
          <LibraryBig size={16} />
          {save ? '卷' + ['', '一', '二', '三'][activeSlot()] + ' · 征战存档' : '自选起兵州 · 征战存档'}
          <ChevronRight size={14} />
        </button>
      </div>
      {resources && <Offline close={() => cache(false)} />}
      {archives && <Archives close={() => manage(false)} />}
      <footer className="lobbyFoot">
        <span>
          山河列阵　{android ? '安卓 ' : ''}V{version}
        </span>
        <span>虚拟充值 · 无真实支付</span>
      </footer>
      {help && (
        <Drawer title="游玩说明" close={() => guide(false)}>
          <div className="textBlock">
            <h3>单人征战</h3>
            {android && (
              <p>
                本安装包内置单人模式和全部美术、音乐。进度存放在本机，卸载或清空应用数据前请先导出。可在「征战存档」导入网页版的
                JSON 存档。
              </p>
            )}
            <p>
              默认从荆州起兵，也可在「征战存档」自选州郡。点击主城旁的田地，派第一军出征。占地获得持续产出，回城补兵后沿相邻领地推进。取得三座城关（含洛阳）并守住洛阳两分钟即可定鼎。
            </p>
            <h3>联机征战</h3>
            <p>
              在同一服务器注册账号。创建战局后将八位邀请码交给朋友，最多十一位玩家与五路电脑诸侯同局。单人与联机进度分别保存。
            </p>
            <h3>操作</h3>
            <p>
              拖动沙盘，双指或滚轮缩放。使用小地图查找地块。在主公设置中调整音画、导出本机存档或返回标题。
            </p>
            <Btn
              onClick={() => {
                guide(false)
                manage(true)
              }}
            >
              征战存档与导入
            </Btn>
          </div>
        </Drawer>
      )}
      {online && (
        <Drawer
          title="联机征战"
          close={() => {
            clearInvite()
            show(false)
          }}
        >
          {filePlay ? (
            <div className="textBlock">
              <h3>当前为离线版</h3>
              <p>
                从发行包根目录运行 <code>node server.mjs</code>，再通过浏览器访问 <b>http://127.0.0.1:4180</b>
                。其他设备可通过同一服务器地址加入战局。
              </p>
              <Btn onClick={() => show(false)}>返回标题</Btn>
            </div>
          ) : !account.id ? (
            <form className="formBlock" onSubmit={submit}>
              <h3>{reg ? '新建账号' : '登录账号'}</h3>
              {android && <span className="inviteSeed">山河列阵 · 河洛服 · 账号和战局与网页互通</span>}
              {invite && <span className="inviteSeed">好友邀请 · {invite}　登录后可加入</span>}
              <label>
                账号
                <input
                  required
                  autoFocus
                  autoComplete="username"
                  placeholder="2 至 18 个字符"
                  maxLength={18}
                  minLength={2}
                  value={user}
                  onChange={(e) => setUser(e.target.value)}
                />
              </label>
              <label>
                密码
                <input
                  required
                  type="password"
                  autoComplete={reg ? 'new-password' : 'current-password'}
                  minLength={8}
                  maxLength={100}
                  placeholder="至少 8 位"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                />
              </label>
              <Btn type="submit" primary disabled={pending}>
                {reg ? '注册并登录' : '登录'}
              </Btn>
              <button
                type="button"
                className="link"
                onClick={() => {
                  err('')
                  register(!reg)
                }}
              >
                {reg ? '已有账号，返回登录' : '初次征战，注册账号'}
              </button>
            </form>
          ) : (
            <div className="formBlock">
              <div className="line">
                <b>{account.name}</b>
                <Btn
                  tiny
                  disabled={pending}
                  onClick={() =>
                    action(async () => {
                      await request('logout', { asId: account.id })
                      login({})
                    })
                  }
                >
                  <LogOut size={15} />
                  退出账号
                </Btn>
              </div>
              {!!account.rooms?.length && (
                <div className="roomList">
                  <h3>我的战局</h3>
                  {account.rooms.map((o) => (
                    <button key={o.code} onClick={() => enter('join', o.code)}>
                      <span>
                        {o.name}
                        {o.kind && o.kind !== '随时加入' && <small className="fairMark">{o.kind}</small>}
                      </span>
                      <Tag>{o.code}</Tag>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
              )}
              <label>
                主公名号
                <input
                  placeholder={account.name?.slice(0, 10)}
                  value={name}
                  maxLength={10}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                起兵州郡
                <select aria-label="联机起兵州" value={region} onChange={(e) => choose(e.target.value)}>
                  <option value="">自动选择空位</option>
                  {startZone.map((z) => (
                    <option key={z} value={z}>
                      {zones[z]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="row">
                <input
                  placeholder="八位邀请码"
                  maxLength={8}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
                <Btn disabled={pending || code.length !== 8} onClick={() => enter('join')}>
                  加入战局
                </Btn>
              </div>
              <div className="divider">或</div>
              <div className="onlineType">
                <div role="group" aria-label="开局方式">
                  <button aria-pressed={!fair} onClick={() => setFair(false)}>
                    随时加入
                  </button>
                  <button aria-pressed={fair} onClick={() => setFair(true)}>
                    好友约战
                  </button>
                </div>
                <p>
                  {fair
                    ? '2 至 11 位主公全部就绪后同时起兵。关闭模拟充值，开战后锁定席位。'
                    : '立即开战，朋友可凭邀请码中途加入。可使用模拟充值。'}
                </p>
              </div>
              <div className="row">
                <input
                  placeholder="新战局名称"
                  value={title}
                  maxLength={16}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <Btn primary disabled={pending || !title} onClick={() => enter('create')}>
                  创建战局
                </Btn>
              </div>
            </div>
          )}
          {pending && <p className="center">军报传递中…</p>}
          {error && (
            <p role="alert" className="bad center">
              {error}
            </p>
          )}
        </Drawer>
      )}
    </main>
  )
}
