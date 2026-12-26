import { Crosshair, ChevronRight } from 'lucide-react'
import { rivals, rivalInterval, rivalStage, rivalry } from '../engine/rivals'
import { throne, tiles, ally, truce, zones } from '../engine/map'
import { Avatar, Panel, Btn, Tag, leftTime, fmt, useGame } from './shared'
export function RivalBoard() {
  const { w, l, focus, open, now } = useGame()
  const turn = w.aiTurn ?? 0,
    level = w.difficulty ?? '逐鹿'
  const countdown = rivalry(w).throneTurn - turn
  const npc = Object.values(w.lords)
    .filter((o) => o.bot)
    .sort((a, b) => b.power - a.power || a.id.localeCompare(b.id))
  const stage = rivalStage(w)
  return (
    <Panel
      title="诸侯军情"
      sub={'第 ' + w.season + ' 季'}
      className="rivalBoard"
      head={
        <Btn tiny onClick={() => focus(throne)}>
          定位洛阳
        </Btn>
      }
    >
      <div className="rivalCover">
        <Tag accent>
          {level} · {turn ? '已行动 ' + turn + ' 次' : '整军中'}
        </Tag>
        <h2>{w.finished ? '山河已定' : stage}</h2>
        <p>
          {w.finished
            ? '胜方　' + w.finished.victor
            : level === '安民'
              ? '诸侯不主动进攻你的领土或洛阳。'
              : stage === '群雄争鼎'
                ? '帝都战事已开，守住洛阳与两座城关。'
                : '距诸侯主动进军洛阳还有 ' + countdown + ' 次行动。'}
        </p>
      </div>
      <div className="rivalTimes">
        <span>五路诸侯 · 按势力排列</span>
        {!w.finished && <b>下次行动　{leftTime(w.aiAt - now)}</b>}
      </div>
      <div className="rivalRows">
        {npc.map((o) => {
          const profile = rivals.find((r) => r.army[0] === o.avatar)
          const marching = w.marches.filter((a) => a.lord === o.id)
          const active = marching.find((a) => a.order.kind === '征战') ?? marching[0]
          const relation = ally(w, l.id, o.id)
            ? '同盟'
            : truce(w, l.id, o.id)
              ? '停战'
              : (w.leagues[o.guild]?.name ?? '未结盟')
          const target = active?.order.to ?? o.home
          return (
            <article key={o.id}>
              <button
                className="rivalName"
                aria-label={'名帖·' + o.name}
                onClick={() => open('lord', { other: o.id })}
              >
                <Avatar id={o.avatar} size={55} />
                <span>
                  <b>
                    {o.name}
                    <ChevronRight size={14} />
                  </b>
                  <small>
                    {zones[tiles[o.home].zone]} · {relation}
                  </small>
                </span>
              </button>
              <div className="rivalNumbers">
                <span>
                  势力<b>{fmt(o.power)}</b>
                </span>
                <span>
                  领地<b>{o.lands}</b>
                </span>
                <span>
                  城关<b>{o.cities}</b>
                </span>
              </div>
              <p>{profile?.bio ?? o.bio}</p>
              <Btn tiny aria-label={'定位·' + o.name} onClick={() => focus(target)}>
                <Crosshair size={15} />
                {active
                  ? active.order.kind + ' ' + (active.order.kind === '归营' ? '' : tiles[target].name)
                  : '主城'}
              </Btn>
            </article>
          )
        })}
      </div>
      <p className="rivalNote">
        每 {rivalInterval(w) / 1000} 秒决策一次。长时间离线时暂停推进行动次数，赛季照常计时。
        {level === '安民' ? '期满按势力结算。' : '洛阳已被占领或同盟发出集结时，诸侯可能提前参战。'}
      </p>
    </Panel>
  )
}
