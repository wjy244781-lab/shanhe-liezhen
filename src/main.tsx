import { Counsel, AfterAction } from './ui/Counsel'
import React, { useEffect, useState, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/ma-shan-zheng/400.css'
import '@fontsource/noto-serif-sc/600.css'
import './style.css'
import './interface.css'
import './styles/territory.css'
import './styles/officers.css'
import './styles/draw.css'
import './styles/battles.css'
import './styles/realm.css'
import './responsive.css'
import './styles/archives.css'
import './styles/albums.css'
import './styles/frontier.css'
import './styles/forecast.css'
import './styles/river.css'
import './styles/drafts.css'
import './styles/offline.css'
import './styles/rivals.css'
import './styles/treasures.css'
import './styles/counsel.css'
import './styles/solar.css'
import './styles/accord.css'
import './styles/diptych.css'
import './styles/orders.css'
import './styles/drill.css'
import './styles/summon.css'
import './styles/studio.css'
import { Exhibition } from './ui/Entrance'
import { DrillYard, Spar } from './ui/Drill'
import { mustering } from './engine/accord'
import { Pavilion } from './ui/Pavilion'
import { SolarGallery } from './ui/Solar'
import { Treasures } from './ui/Treasures'
import { RivalBoard } from './ui/RivalBoard'
import { River } from './ui/River'
import { Frontier } from './ui/Frontier'
import { frontier } from './engine/expansion'
import { Arrival } from './ui/Arrival'
import { android } from './android'
import { client, errorMessage, type Session } from './client'
import { sound, preferences, type Prefs } from './sound'
import { Lobby } from './ui/Lobby'
import { Hud, type Viewpoint } from './ui/Hud'
import { Board, type BoardHandle } from './world/Board'
import { TilePanel, Atlas, March } from './ui/Territory'
import { AppContext, type Context, type Open, type Screen, Btn, CostLine } from './ui/shared'
import { center, tiles } from './engine/map'
import type { Action, Reply } from './engine/types'
import { City, Stock } from './ui/City'
import { Heroes, HeroInfo, Outfit, Team, EditTeam } from './ui/Officers'
import { Recruit, Results, DrawHistory, DrawRules, Shop } from './ui/Recruit'
import { Reports, Battle, Campaign } from './ui/Battles'
import { Quests, Season, Profile, More, Settings, Mail, Guide, Ranking } from './ui/Realm'
import { Alliance, Chat } from './ui/Alliance'

function ScreenView({ page }: { page: Screen }) {
  switch (page.name) {
    case 'tile':
      return <TilePanel />
    case 'plan':
      return <Frontier />
    case 'march':
      return <March />
    case 'map':
      return <Atlas />
    case 'city':
      return <City />
    case 'stock':
      return <Stock />
    case 'heroes':
      return <Heroes />
    case 'hero':
      return <HeroInfo />
    case 'outfit':
      return <Outfit />
    case 'team':
      return <Team />
    case 'edit':
      return <EditTeam />
    case 'draw':
      return <Recruit />
    case 'drawinfo':
      return <DrawRules />
    case 'drawlog':
      return <DrawHistory />
    case 'summon':
      return <Exhibition />
    case 'cards':
      return <Results />
    case 'shop':
      return <Shop />
    case 'reports':
      return <Reports />
    case 'battle':
      return <Battle />
    case 'drill':
      return <DrillYard />
    case 'spar':
      return <Spar />
    case 'advice':
      return <Counsel />
    case 'analysis':
      return <AfterAction />
    case 'solar':
      return <SolarGallery />
    case 'treasures':
      return <Treasures />
    case 'river':
      return <River />
    case 'story':
      return <Campaign />
    case 'quests':
      return <Quests />
    case 'rivals':
      return <RivalBoard />
    case 'season':
      return <Season />
    case 'profile':
    case 'lord':
      return <Profile />
    case 'more':
      return <More />
    case 'settings':
      return <Settings />
    case 'mail':
      return <Mail />
    case 'guide':
      return <Guide />
    case 'guild':
      return <Alliance />
    case 'chat':
      return <Chat />
    case 'leaderboard':
      return <Ranking />
  }
}
type Ask = { title: string; body: ReactNode; run: () => unknown; ok: string }
function App() {
  const [session, change] = useState<Session | null>(null)
  const [settings, adjust] = useState(preferences)
  const [stack, nav] = useState<Screen[]>([])
  const [message, say] = useState<ReactNode>()
  const [prompt, ask] = useState<Ask>()
  const [clock, tick] = useState(Date.now())
  const [view, viewport] = useState<Viewpoint>({ id: 0, x: 0, y: 0, z: 1 })
  const board = useRef<BoardHandle>(null)
  const expire = useRef(0)
  const seq = useRef(0)
  const waiting = useRef(false)
  const last = useRef({ id: 0, season: 0, works: '', arrived: 0, gameEnd: false })
  const page = stack.at(-1)
  useEffect(
    () =>
      sound.setScene(
        page?.name === 'battle' || page?.name === 'story' || page?.name === 'river' || page?.name === 'spar',
      ),
    [page?.name],
  )
  const toast = (s: ReactNode) => {
    if (!s) return
    say(s)
    clearTimeout(expire.current)
    expire.current = window.setTimeout(() => say(undefined), 2900)
  }
  const set = (v: Partial<Prefs>) => adjust(sound.change(v))
  function close() {
    nav([])
    ask(undefined)
  }
  function back() {
    if (prompt) ask(undefined)
    else nav((prev) => prev.slice(0, -1))
  }
  const open: Open = (name, details = {}, replace = false) => {
    sound.fx(name === 'cards' ? 'scroll' : 'tap')
    const screen = { name, ...details, key: ++seq.current }
    nav((prev) => [...(replace ? prev.slice(0, -1) : prev).slice(-6), screen])
  }
  const focus = (id: number, select = true, slot?: number) => {
    if (!tiles[id]) return
    ask(undefined)
    nav(select ? [{ name: 'tile', id, slot }] : [])
    board.current?.center(id, select)
  }
  async function send(a: Action, silent = false): Promise<Reply | undefined> {
    try {
      const r = await client.send(a)
      if (!silent && r.text)
        toast(
          <>
            {r.text}
            {r.rewards && !['charge'].includes(a.type) && <CostLine cost={r.rewards} />}
          </>,
        )
      return r
    } catch (e) {
      toast(errorMessage(e))
    }
  }
  const quit = () => {
    client.stop()
    close()
    say(undefined)
    last.current = { id: 0, season: 0, works: '', arrived: 0, gameEnd: false }
  }
  useEffect(() => {
    client.onChange = (s) => {
      if (s) {
        const p = s.world.players[s.id],
          latest = p.reports[0],
          before = last.current
        const works = p.works.map((v) => v.kind).join(',')
        const nowWaiting = mustering(s.world)
        if (waiting.current && !nowWaiting) ask(undefined)
        if (!before.season || s.world.season !== before.season || waiting.current !== nowWaiting) {
          const home = s.world.lords[s.id].home,
            [x, y] = center(home)
          viewport({ id: home, x, y, z: 1 })
          nav([])
        } else {
          if (latest && latest.id > before.id && latest.tile !== s.world.lords[s.id].home) {
            if (latest.won) sound.fx('win')
            toast(
              <button onClick={() => open(latest.fight ? 'battle' : 'reports', { id: latest.id })}>
                {latest.won ? '捷报' : '军报'} · {tiles[latest.tile].name}　{latest.kind}
                {latest.won ? '成功' : '未果'}　查看 ›
              </button>,
            )
          }
          if (before.works && before.works.length > works.length) toast('城中营建已完成')
        }
        waiting.current = nowWaiting
        if (s.world.finished && !before.gameEnd) nav([{ name: 'season' }])
        last.current = {
          id: latest?.id || 0,
          season: s.world.season,
          works,
          arrived: Date.now(),
          gameEnd: !!s.world.finished,
        }
      }
      if (!s) {
        waiting.current = false
        close()
        last.current = { id: 0, season: 0, works: '', arrived: 0, gameEnd: false }
      }
      change(s)
      tick(Date.now())
    }
    client.onError = toast
    function unlock(e: Event) {
      if (!(e.target as Element).closest?.('.toast')) say(undefined)
      if (!sound.started) sound.resume()
      if ((e.target as Element).closest?.('button, .btn')) sound.fx('tap')
    }
    document.addEventListener('pointerdown', unlock)
    const timer = setInterval(() => {
      if (client.session?.code) tick(Date.now())
    }, 400)
    return () => {
      clearInterval(timer)
      document.removeEventListener('pointerdown', unlock)
    }
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      if (e.key === 'Tab') {
        const scope = Array.from(document.querySelectorAll<HTMLElement>('[role=dialog],[role=alertdialog]'))
          .filter((v) => v.getClientRects().length)
          .at(-1)
        if (scope) {
          const els = Array.from(
            scope.querySelectorAll<HTMLElement>(
              'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]',
            ),
          ).filter((v) => v.getClientRects().length)
          if (
            els.length &&
            (!scope.contains(document.activeElement) ||
              document.activeElement === els[e.shiftKey ? 0 : els.length - 1])
          ) {
            e.preventDefault()
            els[e.shiftKey ? els.length - 1 : 0].focus()
          }
        }
      }
      if (e.key === 'Escape' && !prompt) {
        const studio = document.querySelector<HTMLButtonElement>('.photoStudio button[aria-label="退出留影"]')
        if (studio) {
          e.preventDefault()
          studio.click()
          return
        }
        const skip = Array.from(document.querySelectorAll<HTMLButtonElement>('.legendSkipAll')).find(
          (b) => b.getClientRects().length,
        )
        if (skip) {
          e.preventDefault()
          skip.click()
          return
        }
      }
      if (e.key === 'Escape') {
        const overlay = Array.from(document.querySelectorAll<HTMLButtonElement>('.drawer > header button'))
          .filter((v) => v.getClientRects().length)
          .at(-1)
        if (overlay && !prompt) {
          e.preventDefault()
          overlay.click()
          return
        }
        back()
        return
      }
      if (
        !session ||
        mustering(session.world) ||
        prompt ||
        stack.length ||
        (e.target as Element)?.matches?.('input,textarea,select')
      )
        return
      if (e.key === 'Home' || e.key === ' ') board.current?.reset()
      if (e.key === '+' || e.key === '=') board.current?.zoom(1.2)
      if (e.key === '-') board.current?.zoom(0.8)
      if (e.key === 'm') open('map')
      if (e.key === 'r') open('reports')
      if (e.key === 'h') open('advice')
    }
    const nativeBack = (event: Event) => {
      const hasOverlay = Array.from(
        document.querySelectorAll<HTMLButtonElement>('.drawer > header button'),
      ).some((el) => el.getClientRects().length)
      if (event.defaultPrevented || (!session && !hasOverlay && !prompt)) return
      event.preventDefault()
      if (prompt || hasOverlay || stack.length) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
        return
      }
      ask({
        title: '返回标题',
        body: session?.code
          ? '联机战局将继续推进，可从我的战局再次进入。'
          : '单人进度已保存在本机，可从标题继续征战。',
        run: quit,
        ok: '返回标题',
      })
    }
    window.addEventListener('keydown', key)
    if (android) window.addEventListener('shanhe:back', nativeBack)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('shanhe:back', nativeBack)
    }
  })
  function display() {
    if (!session) return <Lobby prefs={settings} set={set} toast={toast} />
    const { world: w, id, code } = session,
      l = w.lords[id],
      p = w.players[id]
    const expansion = p.goal ? frontier(w, p, p.goal) : undefined
    const ctx: Context = {
      expansion,
      w,
      l,
      p,
      code,
      page,
      depth: stack.length,
      now: w.now + (code ? Math.max(0, clock - last.current.arrived) : 0),
      settings,
      set,
      open,
      close,
      back,
      focus,
      send,
      toast,
      quit,
      confirm(title, body, run, ok = '确认') {
        ask({ title, body, run, ok })
      },
    }
    const active = page?.name === 'tile' || page?.name === 'march' ? page.id : undefined
    return (
      <AppContext.Provider value={ctx}>
        <main className={'game ' + (page?.name === 'tile' ? 'selecting' : '')}>
          {mustering(w) ? (
            <Pavilion />
          ) : (
            <>
              <Board
                key={id + ':' + w.start + ':' + w.seed + ':' + l.home}
                ref={board}
                selected={active}
                path={expansion?.path}
                paused={!!page && page.name !== 'tile'}
                onPick={(id) => {
                  sound.fx('tap')
                  focus(id)
                }}
                onViewport={(id, x, y, z) => viewport({ id, x, y, z })}
              />
              <Hud view={view} board={board} />
              {android && <Arrival key={l.home} home={l.home} />}
            </>
          )}
          {code && (!client.connected || client.reconciling) && (
            <button className="syncIssue" aria-label="重新同步" onClick={() => void client.refresh()}>
              <i /> {client.reconciling ? '核对上次军令中' : '联机暂时中断'}　<b>重试</b>
            </button>
          )}
          {stack.map((s, i) => (
            <AppContext.Provider
              value={{ ...ctx, page: s, depth: i + 1 }}
              key={(s as Screen & { key?: number }).key ?? s.name + '-' + s.id + '-' + i}
            >
              <div className="pageSlot" hidden={i !== stack.length - 1}>
                <ScreenView page={s} />
              </div>
            </AppContext.Provider>
          ))}
          {prompt && (
            <div
              className="askWrap"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) ask(undefined)
              }}
            >
              <section role="alertdialog" className="askBox">
                <h2>{prompt.title}</h2>
                <div className="askText">{prompt.body}</div>
                <div className="row center">
                  <Btn onClick={() => ask(undefined)}>取消</Btn>
                  <Btn
                    primary
                    onClick={() => {
                      ask(undefined)
                      void prompt.run()
                    }}
                  >
                    {prompt.ok}
                  </Btn>
                </div>
              </section>
            </div>
          )}
        </main>
        {message && (
          <div role="status" className="toast">
            {message}
          </div>
        )}
      </AppContext.Provider>
    )
  }
  return (
    <div className={'application ' + (settings.motion ? '' : 'calm')}>
      {display()}
      {message && !session && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </div>
  )
}
class Boundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <div className="recovery">
        <h2>未能展开画卷</h2>
        <p>请重新加载游戏。已有进度将从最近的存档恢复。</p>
        <Btn onClick={() => location.reload()}>重新载入</Btn>
      </div>
    ) : (
      this.props.children
    )
  }
}
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <App />
  </Boundary>,
)
