import { useMemo, useState } from 'react'
import { Download, FileUp, History, MapPin } from 'lucide-react'
import { client, errorMessage } from '../client'
import { activeSlot, inspectSlot, downloadSave, slots, type Slot } from '../archives'
import { readSaveFile } from '../engine/save'
import { zones, tiles, towns, starts, dist, throne } from '../engine/map'
import { difficulties, type Difficulty, type World } from '../engine/types'
import { challengeDetails } from '../engine/rivals'
import { Avatar, Btn, Drawer, Tag, fmt } from './shared'

const zoneArt = (z: number) => 'url(./art/' + (z === 7 ? 'valley' : 'province' + z) + '.webp)'
const numeral = ['', '一', '二', '三']
const dateTime = (t: number) =>
  new Date(t).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
function Overview({ w }: { w: World }) {
  const l = w.lords.lord,
    p = w.players.lord
  return (
    <article className="savedInfo" style={{ backgroundImage: zoneArt(tiles[l.home].zone) }}>
      <Avatar id={l.avatar} dress={p.roster[l.avatar].dress} size={62} />
      <div>
        <h3>
          {l.name}
          <Tag>{zones[tiles[l.home].zone]}</Tag>
        </h3>
        <p>
          {w.difficulty ?? '逐鹿'} · 第 {w.season} 季　{w.finished ? '已结算' : l.lands + ' 块领地'}　势力{' '}
          {fmt(l.power)}
        </p>
        <small>
          {Object.keys(p.roster).length} 位武将　{dateTime(w.now)}
        </small>
      </div>
    </article>
  )
}
type Confirm = { message: string; difficulty?: Difficulty; world?: World; home?: number; name?: string }
export function Archives({ close }: { close: () => void }) {
  const [slot, pickSlot] = useState<Slot>(activeSlot)
  const [home, pickHome] = useState(starts[0])
  const [difficulty, setDifficulty] = useState<Difficulty>('逐鹿')
  const [name, rename] = useState('云麾')
  const [creating, start] = useState(false)
  const [error, warn] = useState('')
  const [ask, check] = useState<Confirm>()
  const info = useMemo(() => slots.map((i) => inspectSlot(i)), [])
  const { world, backup, broken, pending } = info[slot - 1]
  const newGame = creating || (!world && !broken)
  const origin = tiles[home]
  const province = towns.filter((t) => t.zone === origin.zone)
  const nearest = province.slice().sort((a, b) => dist(a.id, home) - dist(b.id, home))[0]
  const proceed = (target: Confirm) => {
    try {
      client.startSolo(target.name, true, target.world, target.home, slot, target.difficulty)
    } catch (e) {
      check(undefined)
      warn(errorMessage(e))
    }
  }
  const use = (target: Confirm) => {
    warn('')
    if (world || broken) check(target)
    else proceed(target)
  }
  async function upload(file?: File) {
    if (!file) return
    try {
      const data = await readSaveFile(file)
      use({
        world: data,
        message: '导入「' + data.lords.lord.name + '」的第 ' + data.season + ' 季存档，替换当前卷。',
      })
    } catch (e) {
      warn(errorMessage(e))
    }
  }
  return (
    <Drawer title="征战存档" close={ask ? () => check(undefined) : close}>
      <div className="archiveBody">
        <nav className="scrollTabs">
          {slots.map((i) => (
            <button
              key={i}
              aria-label={'卷' + numeral[i]}
              aria-pressed={i === slot}
              onClick={() => {
                pickSlot(i)
                warn('')
                start(false)
                check(undefined)
              }}
            >
              <b>卷{numeral[i]}</b>
              <small>
                {info[i - 1].broken ? '存档异常' : (info[i - 1].world?.lords.lord.name ?? '空卷')}
              </small>
            </button>
          ))}
        </nav>
        {ask ? (
          <div className="stack">
            {ask.world && <Overview w={ask.world} />}
            <h3>确认替换卷{numeral[slot]}？</h3>
            <p>{ask.message} 其他两卷不受影响。重要进度请先下载备份。</p>
            <div className="row wrap">
              <Btn onClick={() => check(undefined)}>取消</Btn>
              <Btn danger onClick={() => proceed(ask)}>
                确认替换
              </Btn>
            </div>
          </div>
        ) : (
          <>
            {world && !newGame && (
              <>
                <Overview w={world} />
                {pending && <p className="bad">浏览器可用空间不足。当前进度仅保留在本页，请立即导出。</p>}
                <div className="row wrap">
                  <Btn
                    primary
                    onClick={() => {
                      try {
                        client.startSolo(undefined, false, undefined, undefined, slot)
                      } catch (e) {
                        warn(errorMessage(e))
                      }
                    }}
                  >
                    进入此卷
                  </Btn>
                  <Btn onClick={() => downloadSave(world)}>
                    <Download size={15} />
                    导出
                  </Btn>
                  <Btn onClick={() => start(true)}>另起新局</Btn>
                </div>
              </>
            )}
            {broken && !newGame && (
              <>
                <p className="bad">此卷无法读取。可恢复上次备份，或从本机导入一个有效存档。</p>
                <Btn onClick={() => start(true)}>另起新局</Btn>
              </>
            )}
            {newGame && (
              <>
                <div className="provinceArt" style={{ backgroundImage: zoneArt(origin.zone) }}>
                  <h3>
                    <MapPin size={18} />
                    {zones[origin.zone]}
                    <small>距洛阳 {dist(home, throne)} 格</small>
                  </h3>
                  <p>
                    州府 {province[0].name}　邻城 {nearest.name} · {dist(home, nearest.id)} 格
                  </p>
                </div>
                <div className="zonePick">
                  {starts.map((i) => (
                    <button key={i} aria-pressed={home === i} onClick={() => pickHome(i)}>
                      {zones[tiles[i].zone]}
                    </button>
                  ))}
                </div>
                <div className="difficulty">
                  <div className="zonePick" role="group" aria-label="战局难度">
                    {difficulties.map((v) => (
                      <button key={v} aria-pressed={difficulty === v} onClick={() => setDifficulty(v)}>
                        {v}
                      </button>
                    ))}
                  </div>
                  <p>{challengeDetails[difficulty].tip}</p>
                </div>
                <div className="row">
                  <input
                    value={name}
                    maxLength={10}
                    onChange={(e) => rename(e.target.value)}
                    placeholder="主公名号"
                    aria-label="主公名号"
                  />
                  <Btn
                    primary
                    disabled={!name.trim()}
                    onClick={() =>
                      use({
                        name: name.trim(),
                        home,
                        difficulty,
                        message:
                          '将以「' +
                          name.trim() +
                          '」之名从' +
                          zones[origin.zone] +
                          '重新起兵，难度「' +
                          difficulty +
                          '」，替换本卷武将、衣装和进度。',
                      })
                    }
                  >
                    在此起兵
                  </Btn>
                  {(world || broken) && <Btn onClick={() => start(false)}>取消</Btn>}
                </div>
              </>
            )}
            <div className="archiveFoot">
              <label className="btn">
                <FileUp size={16} />
                导入此卷
                <input
                  type="file"
                  hidden
                  accept=".json"
                  onChange={(e) => {
                    void upload(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              {backup && (
                <Btn
                  onClick={() =>
                    use({
                      world: backup,
                      message: '恢复 ' + dateTime(backup.now) + ' 的备份，之后的操作将失效。',
                    })
                  }
                >
                  <History size={16} />
                  恢复备份
                </Btn>
              )}
            </div>
            <p className="hint">
              三卷进度独立。标题页会继续上次游玩的卷。清除浏览器数据、移动目录或更换设备前，请导出存档。
            </p>
          </>
        )}
        {error && (
          <p className="bad" role="alert">
            {error}
          </p>
        )}
      </div>
    </Drawer>
  )
}
