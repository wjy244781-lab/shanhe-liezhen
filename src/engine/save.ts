import { silkWallet, validDress } from './solar'
import { treasures, maxRefine, inheritTreasures } from './treasures'
/** Import is a trust boundary. Validate events before running the offline clock.
 * A save is a plain, versioned snapshot. Derived map overlays are rebuilt. */
import {
  own,
  difficulties,
  rule,
  type World,
  type Player,
  type Force,
  type Cost,
  type Order,
  type Tally,
  type Battle,
} from './types'
import { sorties, maxRiverScore } from './river'
import {
  nowDay,
  maxLevel,
  maxSkill,
  maxOrders,
  buildingIds,
  moneyKeys,
  stageNames,
  dailies,
  quests,
} from './economy'
import { maxDrafts } from './drafts'
import { approaches } from './expansion'
import { shelfSize } from './albums'
import { plans } from './battle'
import { techniques, heroes } from './roster'
import { spawnOptions, tiles } from './map'
import { soloId, sync } from './world'
import { tasks, previewCommand } from './war'
import { directive, enact, firstPoints } from './directives'
import type { Dispatch } from './types'
import { mix } from './roster'

export const saveBytes = 8000000
const num = (n: number, max = Number.MAX_SAFE_INTEGER, min = 0) =>
  Number.isSafeInteger(n) && n >= min && n <= max
const positive = (v: number) => Number.isFinite(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER
const str = (v: string, max = 512) => typeof v === 'string' && v.length <= max
const list = <T>(a: T[], max: number, min = 0) => Array.isArray(a) && a.length >= min && a.length <= max
const record = (o: unknown) => o !== null && typeof o === 'object' && !Array.isArray(o)
const keys = (o: object, max: number) => record(o) && Object.keys(o).length <= max
const hero = (i: number) => num(i, heroes.length - 1)
const tile = (i: number) => num(i, tiles.length - 1)
const passable = (i: number) => tile(i) && !tiles[i].blocked
const tileKey = (k: string) => String(Number(k)) === k && tile(Number(k))
const at = (t: number) => num(t, 8640000000000000)
const cost = (o: Cost) =>
  keys(o, moneyKeys.length) &&
  Object.entries(o).every(([k, n]) => moneyKeys.some((v) => v === k) && positive(n))
const indexList = (a: number[], size: number) =>
  list(a, size) && a.every((i) => num(i, size - 1)) && new Set(a).size === a.length
const timed = (n: { time: number; text: string }) => at(n.time) && str(n.text)
const tally = (t: Tally) =>
  num(t.season) && at(t.time) && str(t.victor) && str(t.alliance) && str(t.cause) && num(t.score)
const counter = (o: object) => keys(o, 64) && Object.values(o).every((n) => num(n))
const validIds = (v: number) => num(v, techniques.length - 1)
function checkOrder(o: Order, now: number) {
  return (
    [...tasks, '归营'].includes(o.kind) &&
    plans.includes(o.plan) &&
    passable(o.to) &&
    passable(o.from) &&
    list(o.path, tiles.length, 1) &&
    o.path.every(passable) &&
    o.path[0] === o.from &&
    o.path.at(-1) === o.to &&
    at(o.begin) &&
    at(o.end) &&
    o.begin <= now &&
    o.end > now &&
    o.end - o.begin < 86400000 &&
    positive(o.cost)
  )
}
function force(f: Force) {
  return (
    str(f.name) &&
    plans.includes(f.plan) &&
    list(f.units, 3, 1) &&
    positive(f.morale) &&
    positive(f.buff) &&
    f.units.every(
      (u) =>
        hero(u.id) &&
        (u.equipment === undefined ||
          (record(u.equipment) &&
            num(u.equipment.id, treasures.length - 1) &&
            num(u.equipment.lv, maxRefine, 1))) &&
        (u.dress === undefined || u.dress === '' || validDress(u.id, u.dress)) &&
        num(u.hp) &&
        num(u.lv, 60, 1) &&
        num(u.rank, 5) &&
        num(u.ability, 12, 1) &&
        validIds(u.manual),
    )
  )
}
function commandLog(orders: Dispatch[], b?: Battle) {
  if (!b || !list(orders, 10) || orders.length > (b.rounds.at(-1)?.round ?? 0)) return false
  let points = firstPoints
  for (const [i, order] of orders.entries()) {
    if (!record(order)) return false
    const move = directive(order.kind, order.target)
    const state = enact(move, points)
    points = state.points
    const turn = b.rounds.find((t) => t.round === i + 1)
    if (!turn) return false
    if (move.target === -1) {
      if (turn.title.startsWith('令·')) return false
      continue
    }
    if (turn.title !== '令·' + state.tactic.name || turn.hits[0]?.to !== move.target) return false
  }
  return !b.rounds.some((r) => r.round > orders.length && r.title.startsWith('令·'))
}
function battle(b: Battle) {
  if (b.pending !== undefined || !force(b.left) || !force(b.right)) return false
  const valid = (i: number) => num(i, 5) && !!(i < 3 ? b.left : b.right).units[i % 3]
  return (
    typeof b.win === 'boolean' &&
    num(b.leftHp) &&
    num(b.rightHp) &&
    str(b.reason) &&
    str(b.terrain) &&
    ['晴', '雾', '雨', '风'].includes(b.weather) &&
    list(b.rounds, 256) &&
    b.rounds.every(
      (r) =>
        num(r.round, 10) &&
        valid(r.actor) &&
        (r.source === undefined || valid(r.source)) &&
        str(r.title) &&
        list(r.hits, 24) &&
        r.hits.every(
          (h) =>
            valid(h.to) &&
            Number.isSafeInteger(h.amt) &&
            (h.absorbed === undefined || num(h.absorbed)) &&
            (h.shield === undefined || Number.isSafeInteger(h.shield)) &&
            (h.note === undefined || str(h.note)),
        ),
    )
  )
}
function checkPlayer(w: World, p: Player) {
  const l = w.lords[p.id]
  rule(
    l &&
      l.id === p.id &&
      l.bot === (p.id !== soloId) &&
      str(l.name, 10) &&
      str(l.bio, 50) &&
      hero(l.avatar) &&
      num(l.honor) &&
      at(l.peace) &&
      spawnOptions.includes(l.home) &&
      w.land[l.home]?.by === p.id,
    '主公资料有误',
  )
  rule(l.guild === '' || (str(l.guild) && own(w.leagues, l.guild)), '同盟关系有误')
  rule(
    cost(p.stock) &&
      moneyKeys.every((k) => positive(p.stock[k])) &&
      buildingIds.every((k) => num(p.built[k], 10, 1)) &&
      list(p.tech, 5, 5) &&
      p.tech.every((n) => num(n, 5)) &&
      positive(p.reserve) &&
      num(p.orders, maxOrders) &&
      at(p.ordersAt) &&
      p.ordersAt <= w.now,
    '府库资料有误',
  )
  rule(
    list(p.works, 3) &&
      new Set(p.works.map((b) => b.kind)).size === p.works.length &&
      p.works.every(
        (b) =>
          buildingIds.includes(b.kind) &&
          p.built[b.kind] < 10 &&
          at(b.start) &&
          at(b.ends) &&
          b.start <= w.now &&
          b.ends > w.now &&
          b.ends - b.start <= 86400000 &&
          cost(b.cost),
      ),
    '营建队列有误',
  )
  rule(
    keys(p.roster, heroes.length) &&
      p.roster[l.avatar] &&
      Object.entries(p.roster).every(
        ([id, h]) =>
          String(Number(id)) === id &&
          hero(Number(id)) &&
          num(h.lv, maxLevel, 1) &&
          num(h.rank, 5) &&
          num(h.xp) &&
          num(h.copies) &&
          num(h.ability, maxSkill, 1) &&
          validIds(h.manual) &&
          list(h.styles, 4) &&
          new Set(h.styles).size === h.styles.length &&
          h.styles.every((s) => validDress(Number(id), s)) &&
          (h.dress === '' || h.styles.includes(h.dress)),
      ),
    '将册资料有误',
  )
  rule(
    list(p.teams, 4, 4) &&
      p.teams.every(
        (t) =>
          list(t.ids, 3) &&
          t.ids.every((i) => hero(i) && p.roster[i]) &&
          plans.includes(t.plan) &&
          num(t.troops, 100000) &&
          (t.guard === undefined || (!t.order && passable(t.guard) && t.ids.length > 0)) &&
          (t.order === undefined || (t.ids.length > 0 && checkOrder(t.order, w.now))),
      ),
    '部队或行军时间有误',
  )
  const inventory = p.treasures,
    marks = p.merits
  if (inventory !== undefined || marks !== undefined) {
    rule(
      inventory !== undefined &&
        marks !== undefined &&
        list(inventory, treasures.length, p.stage) &&
        list(marks, inventory.length, inventory.length) &&
        marks.every((n) => num(n, 3, 1)) &&
        inventory.every(
          (t, i) =>
            record(t) &&
            t.id === i &&
            num(t.lv, maxRefine, 1) &&
            (t.holder === undefined || (hero(t.holder) && p.roster[t.holder])),
        ),
      '宝物或列传星级有误',
    )
    const holders = inventory.flatMap((t) => (t.holder === undefined ? [] : [t.holder]))
    rule(holders.length === new Set(holders).size, '同一武将重复佩戴')
  }
  rule(silkWallet(p).available >= 0, '节气衣装与列传星级不符')
  const drafts = p.drafts
  if (drafts !== undefined)
    rule(
      list(drafts, maxDrafts) &&
        drafts.every(
          (d) =>
            record(d) &&
            num(d.key, w.serial, 1) &&
            str(d.title, 10) &&
            d.title.trim().length &&
            plans.includes(d.plan) &&
            list(d.ids, 3, 1) &&
            d.ids.every((i) => hero(i) && p.roster[i]) &&
            d.ids.length === new Set(d.ids).size,
        ) &&
        new Set(drafts.map((d) => d.key)).size === drafts.length &&
        new Set(drafts.map((d) => d.title)).size === drafts.length,
      '阵容簿资料有误',
    )
  const assigned = p.teams.flatMap((t) => t.ids)
  rule(new Set(assigned).size === assigned.length, '武将重复上阵')
  rule(
    num(p.stage, stageNames.length) &&
      indexList(p.chapters, stageNames.length) &&
      num(p.seen) &&
      num(p.day) &&
      num(p.login) &&
      num(p.checkin, Number.MAX_SAFE_INTEGER, -1) &&
      indexList(p.claimed, quests.length) &&
      (p.goal === undefined || (p.goal && passable(p.goal.tile) && approaches.includes(p.goal.approach))) &&
      (p.albums === undefined || indexList(p.albums, shelfSize)) &&
      indexList(p.dailyTaken, dailies.length) &&
      [p.lastTax, p.joinedAt, p.drillAt, p.freeAt].every((t) => at(t)) &&
      counter(p.total) &&
      counter(p.daily) &&
      indexList(p.relics, tiles.length) &&
      keys(p.intel, tiles.length) &&
      Object.entries(p.intel).every(([k, t]) => tileKey(k) && at(t)),
    '军务记录有误',
  )
  if (p.command !== undefined) {
    const post = p.command
    rule(
      record(post) &&
        num(post.id, w.serial - 1, 1) &&
        num(post.slot, 3) &&
        num(post.stage, Math.min(stageNames.length - 1, p.stage)) &&
        num(post.stratagem, 2) &&
        post.seed === mix(post.id + 173 * post.stage + w.seed) &&
        force(post.squad) &&
        post.squad.buff <= 150 &&
        post.squad.morale === 100 &&
        post.squad.units.every((u) => !!p.roster[u.id] && num(u.hp, 100000, 1)) &&
        new Set(post.squad.units.map((u) => u.id)).size === post.squad.units.length &&
        list(post.orders, 9) &&
        post.orders.every((o) => record(o) && !!directive(o.kind, o.target)),
      '临阵指挥资料有误',
    )
    rule(previewCommand(post).battle.pending, '列传指挥中的战斗已经结算')
  }
  rule(
    num(p.pity, 29) &&
      num(p.lucky, 9) &&
      hero(p.selected) &&
      heroes[p.selected].rarity === 5 &&
      list(p.draws, 200) &&
      p.draws.every((d) => hero(d.id) && at(d.time) && str(d.banner) && typeof d.fresh === 'boolean'),
    '招募记录有误',
  )
  rule(
    list(p.notes, 60) &&
      p.notes.every(timed) &&
      list(p.medals, 20) &&
      p.medals.every((n) => str(n)) &&
      list(p.transactions, 60) &&
      p.transactions.every((t) => at(t.time) && str(t.label) && num(t.amount)),
    '账簿或军情有误',
  )
  rule(
    list(p.reports, 40) &&
      p.reports.every(
        (r) =>
          timed(r) &&
          num(r.id) &&
          tile(r.tile) &&
          str(r.kind) &&
          typeof r.won === 'boolean' &&
          (r.xp === undefined || num(r.xp)) &&
          (r.treasure === undefined || num(r.treasure, treasures.length - 1)) &&
          (r.merit === undefined || num(r.merit, 3)) &&
          (r.silk === undefined || num(r.silk, 2, 1)) &&
          (r.stratagem === undefined || num(r.stratagem, 2)) &&
          (r.loot === undefined || cost(r.loot)) &&
          (r.recon === undefined || force(r.recon)) &&
          (r.guardCount === undefined || num(r.guardCount, 64)) &&
          (r.fight === undefined || battle(r.fight)) &&
          (r.commands === undefined || commandLog(r.commands, r.fight)),
      ),
    '战报资料有误',
  )
}
function inspect(w: World) {
  rule(
    w?.version === 1 &&
      w.mode === 'solo' &&
      w.accord === undefined &&
      w.creator === soloId &&
      str(w.name) &&
      num(w.seed, 4294967295) &&
      num(w.season, 1000000, 1) &&
      num(w.serial, Number.MAX_SAFE_INTEGER - 10000, 1) &&
      at(w.now) &&
      at(w.start) &&
      w.start > 0 &&
      w.start <= w.now &&
      at(w.aiAt) &&
      (w.difficulty === undefined || difficulties.includes(w.difficulty)) &&
      (w.aiTurn === undefined || num(w.aiTurn, 100000)) &&
      at(w.holdAt),
    '请选择本游戏的单人存档',
  )
  rule(
    keys(w.players, 6) &&
      keys(w.lords, 6) &&
      keys(w.leagues, 6) &&
      keys(w.land, tiles.length) &&
      keys(w.damage, tiles.length),
    '战局资料缺失',
  )
  if (w.river !== undefined) {
    const e = w.river
    rule(
      record(e) && e.seats === 1 && e.day === nowDay(w.now) && keys(e.records, 1) && own(e.records, soloId),
      '会战资料有误',
    )
    const r = e.records[soloId]
    rule(
      record(r) &&
        num(r.attempts, sorties, 1) &&
        num(r.wins, r.attempts) &&
        num(r.points, maxRiverScore * r.attempts) &&
        num(r.best, Math.min(maxRiverScore, r.points)) &&
        r.points <= r.best * r.attempts,
      '会战战绩有误',
    )
  }
  const ids = Object.keys(w.players)
  const person = (s: string) => str(s) && own(w.players, s)
  const league = (s: string) => str(s) && own(w.leagues, s)
  rule(
    ids.length === 6 &&
      person(soloId) &&
      ids.every((k) => /^(lord|npc[0-4])$/.test(k) && w.players[k].id === k && own(w.lords, k)),
    '战局主公缺失',
  )
  rule(
    Object.entries(w.land).every(
      ([n, c]) =>
        tileKey(n) &&
        passable(Number(n)) &&
        person(c.by) &&
        num(c.fort, 3) &&
        num(c.develop, 3) &&
        at(c.since) &&
        at(c.until),
    ) &&
      Object.entries(w.damage).every(
        ([n, d]) =>
          tileKey(n) &&
          tiles[Number(n)].town &&
          num(d.hp, tiles[Number(n)].wall, 1) &&
          at(d.recover) &&
          (d.by === undefined || own(w.lords, d.by)),
      ),
    '地块状态有误',
  )
  for (const p of Object.values(w.players)) checkPlayer(w, p)
  for (const [id, g] of Object.entries(w.leagues)) {
    rule(
      /^g\d+$/.test(id) &&
        g.id === id &&
        person(g.owner) &&
        w.lords[g.owner].guild === id &&
        str(g.name) &&
        str(g.notice) &&
        num(g.funds) &&
        num(g.tech, 10) &&
        counter(g.record) &&
        typeof g.open === 'boolean' &&
        (g.target === undefined || tile(g.target)) &&
        at(g.targetAt) &&
        [g.friends, g.offers].every((a) => list(a, 16) && a.every(league)) &&
        [g.pending, g.deputies].every((a) => list(a, 16) && a.every(person)),
      '同盟资料有误',
    )
  }
  rule(
    list(w.messages, 350) &&
      w.messages.every(
        (m) => timed(m) && num(m.id) && person(m.from) && str(m.to) && (m.tile === undefined || tile(m.tile)),
      ) &&
      list(w.notices, 48) &&
      w.notices.every(timed),
    '消息记录有误',
  )
  rule(
    list(w.history, 20) &&
      w.history.every(tally) &&
      (w.finished === undefined || tally(w.finished)) &&
      list(w.votes, 16) &&
      w.votes.every(person) &&
      (w.claimant === undefined ? w.holdAt === 0 : person(w.claimant) && w.holdAt > 0),
    '赛季记录有误',
  )
  for (const p of Object.values(w.players)) inheritTreasures(p)
  sync(w)
  return w
}
export function validateSolo(data: unknown): World {
  try {
    return inspect(data as World)
  } catch (e) {
    if (e instanceof TypeError || e instanceof RangeError) throw new Error('存档内容不完整')
    throw e
  }
}
export async function readSaveFile(file: File) {
  rule(file.size > 0 && file.size <= saveBytes, '请选择 8 MB 以内的 JSON 存档')
  try {
    return validateSolo(JSON.parse(await file.text()))
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error('存档不是有效的 JSON 文件')
    throw e
  }
}
