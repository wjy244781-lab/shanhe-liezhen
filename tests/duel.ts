import { createWorld } from '../src/engine/world'
import { fight, makeUnit } from '../src/engine/battle'
import { addReport } from '../src/engine/war'
import { seeded, type Force, type LandKind, type Weather } from '../src/engine/types'
import { heroes, byName } from '../src/engine/roster'
import { tiles } from '../src/engine/map'

/** Reproducible combat records for the visual and replay regression, via the live resolver. */
export function duels() {
  const w = createWorld('lord', '云麾', Date.now(), 721)
  const cases: [LandKind, Weather, number, string][] = [
    ['渡口', '雨', byName.王浑, 'flood'],
    ['林地', '晴', byName.马钧, 'ballista'],
    ['渡口', '雨', byName.蔡瑁, 'snare'],
    ['丘陵', '风', byName.荀灌, 'falcon'],
    ['沃野', '晴', 0, 'spear'],
    ['要关', '雾', 9, 'ward'],
    ['林地', '风', 3, 'arrow'],
    ['渡口', '晴', 5, 'fire'],
    ['丘陵', '雨', 2, 'thunder'],
    ['郡城', '晴', 8, 'heal'],
  ]
  const force = (name: string, ids: number[]): Force => ({
    name,
    units: ids.map((i) => makeUnit(i, 1650, 23, 4)),
    plan: '方圆',
    buff: 8,
    morale: 100,
  })
  const index = cases.map(([terrain, rain, id, key], j) => {
    const left = force('云麾', [1, id, 19]),
      right = force('北府军', [30, 4, 7])
    const f = fight(left, right, rain, terrain, seeded(j < 2 ? j + 206 : j + 28))
    const tile = tiles.find((t) => t.kind === terrain)!
    const title = heroes[id].skill
    const cursor = f.rounds.findIndex((r) => r.title === title) + 1
    const report = addReport(w, w.players.lord, {
      tile: tile.id,
      kind: '征战',
      won: f.win,
      text: '演练战报',
      fight: f,
    })
    return { key, report, cursor, title, terrain }
  })
  return { w, index: index.reverse() }
}
