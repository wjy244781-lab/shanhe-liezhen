import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChartNoAxesCombined, Check, Swords } from 'lucide-react'
import { type Force, type LandKind, type Plan, type Weather } from '../engine/types'
import { forecast, trials } from '../engine/forecast'
import { formations, troopCount } from '../engine/battle'
import { battleground } from '../engine/replay'
import { Drawer, Btn, fmt } from './shared'

type Props = {
  left: Force
  right: Force
  weather: Weather
  terrain: LandKind
  onChange: (plan: Plan) => void
  source: string
  siege?: (plan: Plan) => number
}
export function Forecast(props: Props) {
  const [show, open] = useState(false)
  const available = troopCount(props.left) >= 100 && troopCount(props.right) > 0
  return (
    <>
      <Btn
        className="forecastBtn"
        tiny
        onClick={() => open(true)}
        disabled={!available}
        aria-label="阵型推演"
      >
        <ChartNoAxesCombined size={16} />
        阵型推演
      </Btn>
      {show &&
        available &&
        createPortal(
          <Window {...props} close={() => open(false)} />,
          document.querySelector('.application')!,
        )}
    </>
  )
}
function Window({
  left,
  right,
  weather,
  terrain,
  source,
  siege,
  onChange,
  close,
}: Props & { close: () => void }) {
  const [selected, choose] = useState(left.plan)
  // The clock redraws orders every second. Run the resolver only when the armies or conditions change.
  const key = JSON.stringify([left, right, weather, terrain])
  const rows = useMemo(() => forecast(left, right, weather, terrain), [key])
  const row = rows.find((r) => r.plan === selected)!
  return (
    <Drawer title="阵型推演" close={close}>
      <div className="forecast">
        <div
          className="prediction"
          style={{
            backgroundImage:
              'linear-gradient(90deg,#0b3835f2,#192f2c8a,#4e241bed),url(./art/' +
              battleground(terrain) +
              '.webp)',
          }}
        >
          <div>
            <b>{left.name}</b>
            <span>
              {fmt(troopCount(left))} 兵 · 士气 {left.morale}
            </span>
          </div>
          <div>
            <Swords size={24} />
            <span>
              {terrain} · {weather}
            </span>
          </div>
          <div>
            <b>{right.name}</b>
            <span>
              {fmt(troopCount(right))} 兵 · {right.plan}
            </span>
          </div>
        </div>
        <div className="simContent">
          <div className="simHeading">
            每阵 {trials} 战<span>按获胜场次、平均战损排序</span>
          </div>
          <div className="simRow labels">
            <span>阵型</span>
            <span>获胜场次</span>
            <span>平均战损</span>
            <span>{siege ? '破城值' : '平均歼敌'}</span>
          </div>
          {rows.map((r) => (
            <button
              key={r.plan}
              className="simRow"
              aria-pressed={r.plan === selected}
              aria-label={'推演' + r.plan}
              onClick={() => choose(r.plan)}
            >
              <b>
                {r.plan === selected && <Check size={14} />}
                {r.plan}
              </b>
              <span>
                <i>
                  <em style={{ width: (r.wins / trials) * 100 + '%' }} />
                </i>
                {r.wins}
              </span>
              <span>{fmt(r.loss)}</span>
              <span>{fmt(siege ? siege(r.plan) : r.hits)}</span>
            </button>
          ))}
          <div className="simConclusion">
            <b>{selected}</b>
            <div>
              <span>{formations[selected]}</span>
              <p>
                中间八成对局损失 {row.low === row.high ? fmt(row.low) : fmt(row.low) + '–' + fmt(row.high)} 兵
                {siege ? '，平均歼敌 ' + fmt(row.hits) + ' 兵' : ''}
              </p>
            </div>
          </div>
          <p className="hint">{source} 推演使用独立随机样本，不消耗军令或兵力，实际战果可能不同。</p>
        </div>
      </div>
      <div className="forecastFoot">
        <span>当前阵型　{left.plan}</span>
        <Btn
          primary
          onClick={() => {
            onChange(selected)
            close()
          }}
        >
          采用{selected}
        </Btn>
      </div>
    </Drawer>
  )
}
