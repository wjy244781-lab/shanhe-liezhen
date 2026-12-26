import { fight, plans, troopCount } from './battle'
import { mix } from './roster'
import { seeded, type Force, type LandKind, type Plan, type Weather } from './types'

export const trials = 80
export type ForecastRow = {
  plan: Plan
  wins: number
  loss: number
  hits: number
  low: number
  high: number
}

// Every formation faces the same independent series of scenarios. No world seed,
// orders or campaign counters enter this simulation.
export function forecast(
  left: Force,
  right: Force,
  weather: Weather,
  terrain: LandKind,
  defending = false,
): ForecastRow[] {
  const count = troopCount(defending ? right : left),
    enemy = troopCount(defending ? left : right)
  if (!count || !enemy) return []
  return plans
    .map((plan) => {
      const army = { ...(defending ? right : left), plan }
      let wins = 0,
        damage = 0,
        loss = 0
      const samples: number[] = []
      for (let i = 0; i < trials; i++) {
        const r = fight(
          defending ? left : army,
          defending ? army : right,
          weather,
          terrain,
          seeded(mix(0x6cab13 + i * 3137)),
        )
        if (r.win !== defending) wins++
        const remaining = defending ? r.rightHp : r.leftHp
        samples.push(count - remaining)
        loss += count - remaining
        damage += enemy - (defending ? r.leftHp : r.rightHp)
      }
      samples.sort((a, b) => a - b)
      return {
        plan,
        wins,
        loss: Math.round(loss / trials),
        hits: Math.round(damage / trials),
        low: samples[8],
        high: samples[trials - 9],
      }
    })
    .sort((a, b) => b.wins - a.wins || a.loss - b.loss || b.hits - a.hits)
}
