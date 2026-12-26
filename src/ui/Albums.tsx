import { useState, useRef, useEffect } from 'react'
import { BookOpen, ChevronLeft, ChevronRight, Check, Gift, Shirt } from 'lucide-react'
import { volumes, volumeStatus } from '../engine/albums'
import { costumeNames } from '../engine/roster'
import { Btn, CostLine, IconBtn, Portrait, useGame } from './shared'

const pad = (i: number) => String(i + 1).padStart(2, '0')

export function Albums({ start = 0 }: { start?: number }) {
  const { p, send, open } = useGame()
  const [index, select] = useState(start)
  const [paint, change] = useState(true)
  const scroll = useRef<HTMLDivElement>(null)
  const shelf = useRef<HTMLDivElement>(null)
  const all = volumes.map((v) => volumeStatus(p, v.index))
  const { steps, owned, next } = all[index],
    volume = volumes[index]
  const pairs = volume.members.length === 6
  function shift(delta: number) {
    select((index + volumes.length + delta) % volumes.length)
  }
  useEffect(() => {
    if (scroll.current) {
      scroll.current.scrollTop = 0
      if (scroll.current.parentElement) scroll.current.parentElement.scrollTop = 0
    }
    const menu = shelf.current,
      button = menu?.querySelector<HTMLElement>('[aria-current=true]')
    if (menu && button && menu.offsetHeight) {
      const y = button.offsetTop
      if (y < menu.scrollTop || y + button.clientHeight > menu.scrollTop + menu.clientHeight)
        menu.scrollTop = Math.max(0, y - menu.clientHeight / 3)
    }
  }, [index])
  return (
    <div className="albumView">
      <aside className="volumeShelf">
        <header>
          <BookOpen size={18} />
          群英绘卷 <small>{volumes.length} 卷</small>
        </header>
        <div ref={shelf} className="volumeList">
          {volumes.map((v, i) => (
            <button key={v.key} aria-current={i === index} onClick={() => select(i)}>
              <small>{pad(i)}</small>
              <b>{v.title}</b>
              {all[i].next?.reached ? (
                <Gift aria-label="奖励可领" size={15} />
              ) : (
                <small>
                  {all[i].owned}/{v.members.length}
                </small>
              )}
            </button>
          ))}
        </div>
      </aside>
      <section className="albumBody">
        <div className="albumSelect">
          <IconBtn title="上一卷" onClick={() => shift(-1)}>
            <ChevronLeft size={20} />
          </IconBtn>
          <select value={index} aria-label="选择画卷" onChange={(e) => select(+e.target.value)}>
            {volumes.map((v, i) => (
              <option key={v.key} value={i}>
                {pad(i)}　{v.title} {all[i].next?.reached ? '　可领' : ''}
              </option>
            ))}
          </select>
          <IconBtn title="下一卷" onClick={() => shift(1)}>
            <ChevronRight size={20} />
          </IconBtn>

          <Btn tiny aria-pressed={paint} onClick={() => change(!paint)}>
            <Shirt size={15} />
            {paint ? '看本相' : '看典藏'}
          </Btn>
        </div>
        <div className="albumScroll" ref={scroll}>
          <header className="albumIntro">
            <div className="albumHeading">
              <span>卷 {pad(index)}</span>
              <h2>{volume.title}</h2>
            </div>
            <p>{volume.story}</p>
            <small>
              {paint ? '典藏衣装' : '武将本相'}
              {pairs && <span className="pairHead"> 与{paint ? '本相' : '典藏'}对照</span>} · 收录 {owned} /{' '}
              {volume.members.length} 人
            </small>
            <Btn tiny aria-pressed={paint} onClick={() => change(!paint)}>
              <Shirt size={16} />
              {paint ? '看本相' : '看典藏'}
            </Btn>
          </header>
          <div className={'folio ' + (volume.members.length === 20 ? 'long' : '')}>
            {(pairs ? [paint, !paint] : [paint]).flatMap((draw, row) =>
              volume.members.map((h) => (
                <button
                  key={h.id + '-' + row}
                  className={(p.roster[h.id] ? 'collected' : '') + (row ? ' secondLook' : '')}
                  aria-label={h.name + ' · ' + (draw ? costumeNames[h.id] : '本相')}
                  onClick={() =>
                    open(draw ? 'outfit' : 'hero', { id: h.id, tab: draw ? 'paint' : undefined })
                  }
                >
                  <Portrait id={h.id} dress={draw ? 'paint' : ''} />
                  {p.roster[h.id] && <span>已录</span>}
                  <div>
                    <b>{h.name}</b>
                    {draw ? (
                      <small>{costumeNames[h.id]}</small>
                    ) : (
                      pairs && <small className="pairHead">本相</small>
                    )}
                  </div>
                </button>
              )),
            )}
          </div>
        </div>
        <footer className="albumRewards">
          {steps.map((s) => (
            <div key={s.step} className={s.claimed ? 'done' : s.reached ? 'eligible' : ''}>
              <small>
                {s.claimed ? (
                  <>
                    <Check size={12} />
                    已领
                  </>
                ) : (
                  s.threshold + ' 人'
                )}
              </small>
              <CostLine cost={s.gift} />
            </div>
          ))}
          <Btn
            primary={!!next?.reached}
            disabled={!next?.reached}
            onClick={() => next && send({ type: 'album', index, step: next.step })}
          >
            {next ? (next.reached ? '领取奖励' : '还差 ' + (next.threshold - owned) + ' 人') : '本卷集齐'}
          </Btn>
        </footer>
      </section>
    </div>
  )
}
