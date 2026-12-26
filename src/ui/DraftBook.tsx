import { useState, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { BookMarked, Trash2, LockKeyhole, LockKeyholeOpen } from 'lucide-react'
import { type Lineup, type Draft } from '../engine/types'
import { heroes } from '../engine/roster'
import { maxDrafts, suggest, previewDraft, roles } from '../engine/drafts'
import { Drawer, Btn, IconBtn, Tabs, Avatar, Empty, useGame, fmt } from './shared'

type Props = { slot: number; lineup: Lineup; apply: (s: Lineup) => void }
export function DraftBook(props: Props) {
  const [show, visible] = useState(false)
  return (
    <>
      <Btn tiny className="draftOpen" onClick={() => visible(true)}>
        <BookMarked size={15} />
        阵容簿
      </Btn>
      {show &&
        createPortal(
          <Drafts {...props} close={() => visible(false)} />,
          document.querySelector('.application')!,
        )}
    </>
  )
}
function Drafts({ slot, lineup, apply, close }: Props & { close: () => void }) {
  const { w, p, send } = useGame()
  const [tab, change] = useState('推荐阵容')
  const [lock, pin] = useState(false)
  const [title, rename] = useState('')
  const [del, remove] = useState<number>()
  const saved = p.drafts ?? []
  const anchor = lock ? lineup.ids[0] : undefined
  const key = JSON.stringify([p.roster, p.treasures, p.teams.map((t) => t.ids), p.built.barracks])
  const recommended = useMemo(() => suggest(p, slot, anchor), [key, slot, anchor])
  const source = tab === '推荐阵容' ? recommended : saved
  async function store() {
    if (!title.trim() || !lineup.ids.length) return
    if (await send({ type: 'draftSave', title, ...lineup }, true)) {
      rename('')
      remove(undefined)
      change('我的预设')
    }
  }
  return (
    <Drawer title="阵容簿" close={close}>
      <div className="draftBook">
        <div className="draftSave">
          <div>
            <b>当前草稿</b>
            <span>
              {lineup.ids.map((i) => heroes[i].name).join(' · ') || '尚未上阵'}　{lineup.plan}阵
            </span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void store()
            }}
          >
            <input
              aria-label="阵容名称"
              value={title}
              maxLength={10}
              onChange={(e) => rename(e.target.value)}
              placeholder="输入阵容名，最多十字"
            />
            <Btn tiny disabled={!lineup.ids.length || !title.trim() || saved.length >= maxDrafts}>
              存入阵容簿
            </Btn>
          </form>
        </div>
        <Tabs
          options={['推荐阵容', '我的预设']}
          value={tab}
          onChange={(s) => {
            change(s)
            remove(undefined)
          }}
        />
        <div className="draftFilter">
          {tab === '推荐阵容' ? (
            <>
              <span>按培养、阵位、兵种与羁绊推荐</span>
              <Btn tiny disabled={!lineup.ids.length} aria-pressed={lock} onClick={() => pin(!lock)}>
                {lock ? <LockKeyhole size={13} /> : <LockKeyholeOpen size={13} />}
                {lock ? '已锁 ' + heroes[anchor!].name : '锁定先锋'}
              </Btn>
            </>
          ) : (
            <>
              <span>保留阵位与阵型，可跨季使用。</span>
              <b>
                {saved.length} / {maxDrafts}
              </b>
            </>
          )}
        </div>
        <div className="draftList" key={tab}>
          {source.length === 0 && (
            <Empty>{tab === '推荐阵容' ? '暂无可用武将' : '在上方输入名称，保存当前草稿。'}</Empty>
          )}
          {source.map((d) => {
            const preset = 'key' in d ? (d as Draft) : undefined
            const label = preset?.title ?? roles[d.plan]
            const info = previewDraft(w, p, slot, d)
            return (
              <article className="draftRow" key={preset?.key ?? d.plan}>
                <div className="draftDetails">
                  <header>
                    <b>{label}</b>
                    <em>{d.plan}阵</em>
                    <small>{info.blocked || '战力 ' + fmt(info.score) + ' · 攻城 ' + fmt(info.siege)}</small>
                  </header>
                  <div className="draftTrio">
                    {d.ids.map((id, i) => (
                      <span key={id}>
                        <Avatar id={id} dress={p.roster[id].dress} size={41} />
                        <span>
                          <b>{heroes[id].name}</b>
                          <small>
                            {['前', '中', '后'][i]} · Lv.{p.roster[id].lv}
                          </small>
                        </span>
                      </span>
                    ))}
                  </div>
                  <p>
                    {info.blocked
                      ? '调离其他部队后可用'
                      : fmt(info.troops) + ' 兵　' + (info.links.join(' · ') || '暂无羁绊')}
                  </p>
                </div>
                <div className="draftControls">
                  <Btn
                    tiny
                    aria-label={'套用' + label}
                    disabled={!!info.blocked}
                    onClick={() => {
                      apply({ ids: [...d.ids], plan: d.plan })
                      close()
                    }}
                  >
                    套用
                  </Btn>
                  {preset &&
                    (del === preset.key ? (
                      <Btn
                        tiny
                        danger
                        onClick={async () => {
                          if (await send({ type: 'draftDelete', key: preset.key }, true)) remove(undefined)
                        }}
                      >
                        确认移除
                      </Btn>
                    ) : (
                      <IconBtn title={'移除' + label} onClick={() => remove(preset.key)}>
                        <Trash2 size={16} />
                      </IconBtn>
                    ))}
                </div>
              </article>
            )
          })}
        </div>
      </div>
      <p className="draftEnd">按当前可补兵力估算。套用后可调整，点「保存编队」才生效。</p>
    </Drawer>
  )
}
