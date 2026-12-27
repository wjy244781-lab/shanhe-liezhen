import { android } from '../android'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Download, Smartphone, RefreshCw, Trash2 } from 'lucide-react'
import { Btn, Drawer } from './shared'
import { version } from '../../package.json'

type Info = {
  version: string
  installed?: string
  latest: boolean
  complete: boolean
  busy: boolean
  files: number
  total: number
  bytes: number
  completed: number
  warn: string
}
type InstallEvent = Event & { prompt: () => Promise<unknown> }
let installEvent: InstallEvent | undefined
const inApp = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  !!(navigator as Navigator & { standalone?: boolean }).standalone
const available = () => !!installEvent && !inApp()
const mib = (value: number) => (value / 1048576).toFixed(1) + ' MiB'
const source = new URL('./offline.js', location.href).href
if (!android && location.protocol !== 'file:') {
  const manifest = document.createElement('link')
  manifest.rel = 'manifest'
  manifest.href = './manifest.webmanifest'
  document.head.append(manifest)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installEvent = e as InstallEvent
    window.dispatchEvent(new Event('slzinstall'))
  })
  window.addEventListener('appinstalled', () => {
    installEvent = undefined
    window.dispatchEvent(new Event('slzinstall'))
  })
}
async function connect() {
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !('caches' in window))
    throw Error('请使用 HTTPS 站点，或在开服电脑上打开 127.0.0.1。也可下载发行包，直接打开 web/index.html。')
  const sw = navigator.serviceWorker
  const prior = await sw.getRegistration('./')
  if (
    prior &&
    prior.scope === new URL('./', location.href).href &&
    prior.active?.scriptURL !== source &&
    prior.active
  )
    throw Error('此路径已有其他离线应用。请在单独站点运行游戏。')
  const reg =
    prior?.active?.scriptURL === source
      ? prior
      : await sw.register('./offline.js', { scope: './', updateViaCache: 'none' })
  if (reg.active) {
    if (prior && navigator.onLine && !prior.installing) void reg.update().catch(() => {})
    return reg.active
  }
  const ready = await sw.ready
  if (!ready.active || ready.active.scriptURL !== source) throw Error('暂时无法启动离线管理，请刷新后重试。')
  return ready.active
}

export function Offline({ close }: { close: () => void }) {
  const [canInstall, allow] = useState(available)
  const [done, installed] = useState(inApp)
  const [info, change] = useState<Info>()
  const [error, warn] = useState('')
  const [confirm, erase] = useState(false)
  const target = useRef<ServiceWorker | null>(null)
  function tell(action: string) {
    const worker = target.current
    if (!worker || worker.state === 'redundant') {
      warn('资源版本已更新，请重新打开面板。')
      return
    }
    worker.postMessage({ kind: 'slz-offline', action })
    erase(false)
  }
  useEffect(() => {
    let dead = false
    const sw = navigator.serviceWorker
    const refresh = () => {
      allow(available())
      installed(inApp())
    }
    const listen = (e: MessageEvent) => {
      if (e.data?.type !== 'slz-offline' || (e.source as ServiceWorker)?.scriptURL !== source) return
      change(e.data)
      warn('')
    }
    function check() {
      connect()
        .then((worker) => {
          if (dead) return
          target.current = worker
          tell('status')
        })
        .catch((e) => {
          if (!dead)
            warn(
              e.message?.startsWith('请使用') || e.message?.startsWith('此路径')
                ? e.message
                : '无法连接资源服务，请联网刷新后重试。',
            )
        })
    }
    sw?.addEventListener('message', listen)
    sw?.addEventListener('controllerchange', check)
    window.addEventListener('slzinstall', refresh)
    check()
    return () => {
      dead = true
      sw?.removeEventListener('message', listen)
      sw?.removeEventListener('controllerchange', check)
      window.removeEventListener('slzinstall', refresh)
    }
  }, [])
  const ready = info?.complete && info.latest
  const state = !info
    ? '离线单人征战'
    : info.busy
      ? '正在准备离线资源'
      : ready
        ? '可以离线征战'
        : !info.installed
          ? '下载单人资源'
          : !info.complete
            ? '资源需要修复'
            : '有新版可下载'
  const ratio = info?.busy ? info.completed / info.bytes : ready ? 1 : 0
  return (
    <Drawer title="离线资源" close={close}>
      <div className="offlinePack">
        <div className="packHead">
          <img alt="" src="./icons/tiger-192.png" width="71" height="71" />
          <div>
            <h3>{state}</h3>
            <p>
              山河列阵　v{info?.version ?? version}
              {info ? '　' + mib(info.bytes) : ''}
            </p>
          </div>
        </div>
        <div className="packBody">
          {info && (
            <>
              <div className="packStatus">
                <div>
                  <span>
                    {info.busy ? (
                      mib(info.completed) + ' / ' + mib(info.bytes)
                    ) : ready ? (
                      <>
                        <CheckCircle2 size={16} />
                        资源齐备
                      </>
                    ) : info.installed ? (
                      '本机 v' + info.installed
                    ) : (
                      '未下载'
                    )}
                  </span>
                  <span>
                    {info.busy ? info.files + ' / ' : ''}
                    {info.total} 个文件
                  </span>
                </div>
                <progress aria-label="下载进度" max="1" value={ratio} />
              </div>
              {info.busy ? (
                <Btn onClick={() => tell('cancel')}>取消下载</Btn>
              ) : confirm ? (
                <div className="packConfirm">
                  <p>只移除已下载的画面、音乐与程序。单人存档保留在此浏览器。</p>
                  <div className="row">
                    <Btn onClick={() => erase(false)}>取消</Btn>
                    <Btn danger onClick={() => tell('clear')}>
                      确认移除
                    </Btn>
                  </div>
                </div>
              ) : (
                <div className="packActions">
                  <Btn primary={!ready} onClick={() => tell('download')}>
                    {ready ? <RefreshCw size={17} /> : <Download size={17} />}
                    {ready
                      ? '校验与修复'
                      : !info.installed
                        ? '下载离线资源'
                        : !info.complete
                          ? '修复资源'
                          : '更新离线资源'}
                  </Btn>
                  {info.installed && (
                    <Btn onClick={() => erase(true)}>
                      <Trash2 size={16} />
                      移除
                    </Btn>
                  )}
                </div>
              )}
            </>
          )}
          {(error || info?.warn) && (
            <p role="alert" className="packWarning">
              {error || info?.warn}
            </p>
          )}
          <p>
            {info?.busy
              ? '可关闭面板继续游玩。请保留此网页，等下载完成再断网。'
              : '下载后可在此浏览器打开相同地址，断网继续单人进度。联机征战需要连接服务器。'}
          </p>
          <div className="packInstall">
            <h4>
              <Smartphone size={18} />
              {done ? '已在主屏模式运行' : '添加到主屏幕'}
            </h4>
            {!done &&
              (canInstall ? (
                <Btn
                  onClick={async () => {
                    const prompt = installEvent
                    if (!prompt) return
                    installEvent = undefined
                    allow(false)
                    await prompt.prompt().catch(() => {})
                  }}
                >
                  安装山河列阵
                </Btn>
              ) : (
                <p>在浏览器菜单选择「安装应用」或「添加到主屏幕」。苹果设备可在 Safari 分享菜单中添加。</p>
              ))}
            <p>切换浏览器、进入独立应用或清理站点前，请先从设置导出存档，避免进度丢失。</p>
          </div>
        </div>
      </div>
    </Drawer>
  )
}
