import type { Battle } from '../engine/types'
import { heroes } from '../engine/roster'
import { breakdown } from '../engine/replay'
import { Avatar, fmt, Tag, useGame, Btn } from './shared'
export function BattleStats({
  battle: f,
  cursor,
  defense,
  review,
}: {
  battle: Battle
  cursor: number
  defense: boolean
  review: () => void
}) {
  const { p } = useGame()
  const { units, stats, unattributed } = breakdown(f, cursor)
  const max = Math.max(1, ...stats.map((r) => r.damage))
  return (
    <div className="battleStats" role="region" aria-label="武将战绩">
      {[f.left, f.right].map((side, i) => {
        const own = (i === 1) === defense
        const sum = stats.slice(i * 3, i * 3 + 3)
        return (
          <article key={i} className={own ? 'mine' : 'rival'}>
            <header>
              <b>{side.name}</b>
              <Tag accent={own}>{own ? '我方' : '对手'}</Tag>
              <small>
                歼敌 {fmt(sum.reduce((s, n) => s + n.damage, 0))} · 恢复{' '}
                {fmt(sum.reduce((s, n) => s + n.healed, 0))}
              </small>
            </header>
            <div className="statsGrid top">
              <span>武将</span>
              <span>伤害</span>
              <span>承伤</span>
              <span>恢复</span>
              <span>吸收</span>
              <span>战法</span>
            </div>
            {side.units.map((u, j) => {
              const index = i * 3 + j,
                v = stats[index]
              return (
                <div className="statsGrid" key={index}>
                  <div className="statName">
                    <Avatar id={u.id} size={35} dress={u.dress ?? (own ? p.roster[u.id]?.dress : '')} />
                    <div>
                      <b>{heroes[units[index]!.id].name}</b>
                      <small>余 {fmt(v.hp)}</small>
                    </div>
                  </div>
                  <span className="statAmount">
                    {fmt(v.damage)}
                    <em style={{ width: (v.damage / max) * 100 + '%' }} />
                  </span>
                  <span>{fmt(v.suffered)}</span>
                  <span>{fmt(v.healed)}</span>
                  <span>{fmt(v.absorbed)}</span>
                  <span>{v.casts} 次</span>
                </div>
              )
            })}
            <footer>
              击溃 {sum.reduce((n, r) => n + r.defeats, 0)} 队　暴击 {sum.reduce((n, r) => n + r.critical, 0)}{' '}
              次　施盾 {fmt(sum.reduce((n, r) => n + r.shield, 0))}　眩晕{' '}
              {sum.reduce((n, r) => n + r.controls, 0)} 次
            </footer>
          </article>
        )
      })}
      {!f.pending && cursor === f.rounds.length && (
        <Btn onClick={review} className="reviewButton">
          战后推演
        </Btn>
      )}
      <p className="hint">
        随回放进度统计。伤害与承伤只计算实际兵损，吸收为护盾抵消的伤害。
        {unattributed ? '旧战报中有 ' + unattributed + ' 点灼烧伤害未记录施放者。' : ''}
      </p>
    </div>
  )
}
