/** Only read public realm data and the caller's own state, even in a single-player game.
 * A recommendation is never an action. The player chooses and confirms every order. */
import { type World, type Player, type Building, type Report, type Tile, type Cost } from './types'
import { heroes } from './roster'
import { tiles, neighbors, dist, throne, towns, ally, truce, weather } from './map'
import { type FrontierPlan } from './expansion'
import { forceOf, travel, marchIssue, garrison, stageForce, stageScene } from './war'
import {
  items,
  goods,
  holdings,
  landLimit,
  teamLimit,
  maxTroops,
  tax,
  storage,
  bldCost,
  bldTime,
  bldIssue,
  buildingIds,
  buildings,
  bldLimit,
  orderSpan,
  stageNames,
  trainCost,
  maxLevel,
  trainingBundle,
  progress,
  quests,
  missing,
  techCost,
  researches,
  income,
} from './economy'
import { treasures, equipped, affix, itemBusy } from './treasures'
import { troopCount } from './battle'
import { breakdown } from './replay'

export type Office = 'road' | 'hall' | 'war'
export type AdviceDestination =
  | { name: 'tile' | 'plan' | 'hero'; id: number; slot?: number }
  | { name: 'march'; id: number; slot: number; tab: '征战' | '侦察' }
  | { name: 'city'; building?: Building; tab?: '工期' | '太学' }
  | { name: 'stock'; tab?: '贸易' | '军令' }
  | { name: 'treasures'; id: number; slot?: number }
  | { name: 'quests'; tab?: '每日' }
  | { name: 'team'; slot: number; tab?: '征兵' }
  | { name: 'edit'; slot: number }
  | { name: 'story'; id: number; slot: number }
  | { name: 'analysis'; id: number }
  | { name: 'reports' | 'season' | 'guild' | 'draw' | 'rivals' | 'map' | 'guide' | 'heroes' }
export type Advice = {
  key: string
  topic: string
  title: string
  note: string
  button: string
  to: AdviceDestination
  until?: number
  cost?: Cost
}
export const teachers = {
  road: { name: '陆青萝', role: '舆图师', subject: '开拓', quote: '循水寻路，先取一地，再望一州。' },
  hall: { name: '孟衡', role: '将作官', subject: '内政', quote: '仓中有余粮，城外才有常胜兵。' },
  war: { name: '燕铮', role: '护军', subject: '军略', quote: '出阵前问胜算，收兵后问得失。' },
}
export const offices = Object.keys(teachers) as Office[]
const card = (
  key: string,
  topic: string,
  title: string,
  note: string,
  button: string,
  to: AdviceDestination,
  extra: Pick<Advice, 'until' | 'cost'> = {},
): Advice => ({ key, topic, title, note, button, to, ...extra })
const army = (i: number) => '第' + '一二三四'[i] + '军'
const at = (t: Tile) => t.name + '（' + (t.x + 1) + '，' + (t.y + 1) + '）'
const quantity = (n: number) => Math.floor(n).toLocaleString('en-US')
function divisions(p: Player) {
  return p.teams
    .slice(0, teamLimit(p))
    .map((s, i) => ({ s, i, cap: maxTroops(p, i) }))
    .sort((a, b) => b.s.troops - a.s.troops || a.i - b.i)
}
function fullLand(p: Player): Advice {
  const k: Building = p.built.hall < buildings.hall.max ? 'hall' : 'camp'
  if (p.built[k] >= buildings[k].max)
    return card(
      'limit',
      '领地',
      '领地已达上限',
      '腾出偏远、低产且没有守军的普通地块，或继续攻城。放弃地块前请确认不会切断前线。',
      '查看领地',
      { name: 'map' },
    )
  const building = p.works.find((x) => x.kind === k)
  return card(
    'limit',
    '领地',
    '先腾出领地名额',
    building
      ? buildings[k].name + '正在营建。完工后会增加可占地块数量。'
      : buildings[k].name +
          '每升一级增加 ' +
          (k === 'hall' ? 9 : 2) +
          ' 个领地名额。未腾出空位前仍可争夺城关。',
    building ? '查看工期' : '查看' + buildings[k].name,
    { name: 'city', building: k },
    { until: building?.ends },
  )
}
/** Shared with the main quest arrow. Avoid duplicate orders and give first-time rulers
 * a low-level neutral tile near their home before considering a distant frontier. */
export function nearby(w: World, p: Player) {
  const home = w.lords[p.id].home
  const sent = new Set(p.teams.flatMap((t) => (t.order?.kind === '征战' ? [t.order.to] : [])))
  const cells = [...new Set(holdings(w, p.id).flatMap((t) => neighbors[t.id]))]
    .filter((id) => !w.land[id] && !sent.has(id))
    .map((id) => tiles[id])
  const shortage = goods.slice(0, 4).sort((a, b) => p.stock[a] - p.stock[b])[0]
  const score = (t: Tile) =>
    t.lv * 30 +
    dist(t.id, home) * 2 +
    dist(t.id, throne) +
    Number(t.town) * 150 -
    (t.produce === shortage ? 2 : 0)
  return cells.sort((a, b) => score(a) - score(b) || a.id - b.id)
}

function supply(p: Player): Advice {
  const troops = divisions(p),
    vacant = troops.find((t) => !t.s.ids.length && !t.s.order)
  const idle = troops.find(
    (t) => !t.s.order && t.s.guard === undefined && t.s.ids.length && t.s.troops < t.cap,
  )
  if (idle) {
    const count = idle.cap - idle.s.troops
    return card(
      'refill',
      '军需',
      army(idle.i) + '可补 ' + quantity(count) + ' 兵',
      '营中预备兵 ' +
        quantity(p.reserve) +
        '。' +
        (p.reserve < count
          ? '可先补现有兵力，再征兵或等候恢复。'
          : '点击「补兵」即可补满。武将升级后记得再次补足。'),
      p.reserve >= 1 ? '前往补兵' : '前往征兵',
      { name: 'team', slot: idle.i, ...(p.reserve < 1 ? { tab: '征兵' as const } : {}) },
    )
  }
  if (vacant)
    return card(
      'vacant',
      '编队',
      army(vacant.i) + '尚无主将',
      '点将台已经解锁这支部队。可在阵容簿中选择一种作战目标，预览可上阵的武将。',
      '前往编队',
      { name: 'edit', slot: vacant.i },
    )
  const occupied = troops.find((t) => t.s.order || t.s.guard !== undefined)
  if (occupied) {
    const { s, i } = occupied
    return card(
      'away',
      '军情',
      army(i) + (s.order ? '正在' + s.order.kind : '驻守在外'),
      s.order
        ? '目标为' + at(tiles[s.order.to]) + '。在此期间可以营建或派其他部队行动。'
        : '正在' + at(tiles[s.guard!]) + '驻防。驻防军可从前线出发，召回归营后才能整编。',
      '查看部队',
      { name: 'team', slot: i },
      { until: s.order?.end },
    )
  }
  return card(
    'ready',
    '军需',
    '各军已补满',
    '还有 ' + quantity(p.reserve) + ' 预备兵。出征后按战损补兵，预备兵会随时间恢复。',
    '查看军营',
    { name: 'team', slot: 0 },
  )
}

function targetAdvice(w: World, p: Player, route?: FrontierPlan): Advice {
  const l = w.lords[p.id]
  if (p.orders === 0)
    return card(
      'orders',
      '军令',
      '稍候再出兵',
      '每 40 秒恢复一枚军令。等待时可免费复盘已经通关的列传。',
      '查看军令',
      { name: 'stock', tab: '军令' },
      { until: p.ordersAt + orderSpan },
    )
  const unit = divisions(p).find(({ s }) => s.troops >= 100 && s.ids.length && !s.order)
  if (!unit) return supply(p)
  const { s, i } = unit
  if (route?.status === '阻断')
    return card('detour', '开拓', '重新规划路线', route.reason + '。可选择新的开拓目标。', '查看路线', {
      name: 'plan',
      id: route.target,
    })
  const goal = route?.next
  if (goal !== undefined) {
    if (p.teams.some((t) => t.order?.to === goal && t.order.kind === '征战'))
      return card(
        'enroute',
        '开拓',
        '前锋已经出发',
        '已有部队向' + at(tiles[goal]) + '进发。先确认战果，再决定下一步。',
        '查看行军',
        { name: 'tile', id: goal, slot: i },
      )
    if (route?.reason)
      return card('obstacle', '开拓', '前线受阻', route.reason + '。可在路线图改选规划方式。', '查看路线', {
        name: 'plan',
        id: route.target,
      })
  }
  const id = goal ?? nearby(w, p)[0]?.id
  if (l.lands >= landLimit(p) && (id === undefined || !tiles[id].town)) return fullLand(p)
  if (id === undefined)
    return card(
      'surrounded',
      '开拓',
      '邻地已有归属',
      '查看城关和各方领地分布。入盟可以从盟友的地块旁继续开辟新路。',
      '打开天下图',
      { name: 'map' },
    )
  const land = tiles[id],
    path = travel(w, p, i, id, '征战'),
    issue = marchIssue(w, p, i, id, '征战', path)
  if (issue || !path) {
    if (path && p.stock.grain < path.rations)
      return card(
        'rations',
        '粮道',
        '先补足军粮',
        '前往' +
          at(land) +
          '需要 ' +
          path.rations +
          ' 粮草，尚缺 ' +
          Math.ceil(path.rations - p.stock.grain) +
          '。可通过贸易或生产补足。',
        '查看贸易',
        { name: 'stock', tab: '贸易' },
      )
    return card(
      'blocked',
      '开拓',
      '先查看目标情形',
      at(land) + '。' + (issue || '暂无可行的进军路线') + '。',
      '定位目标',
      { name: 'tile', id, slot: i },
    )
  }
  if (w.land[id]) {
    const scout = travel(w, p, i, id, '侦察')
    const allowed = !marchIssue(w, p, i, id, '侦察', scout)
    return card(
      'scout',
      '军情',
      '先查敌方驻军',
      at(land) + '由' + w.lords[w.land[id].by].name + '占据。侦察可获得首队兵力与阵型，情报保留三分钟。',
      allowed ? '准备侦察' : '定位目标',
      allowed ? { name: 'march', id, slot: i, tab: '侦察' } : { name: 'tile', id, slot: i },
    )
  }
  const g = troopCount(garrison(w, land)),
    margin = s.troops / g
  const title = goal !== undefined ? '下一站 · ' + land.name : '选取 ' + land.lv + ' 级' + land.kind
  return card(
    'ground',
    goal !== undefined ? '路标' : '开拓',
    title,
    at(land) +
      '有 ' +
      quantity(g) +
      ' 守军。' +
      army(i) +
      '现有 ' +
      quantity(s.troops) +
      ' 兵，预计 ' +
      path.duration / 1000 +
      ' 秒抵达，士气 ' +
      path.morale +
      '。' +
      (margin < 1.3 ? '兵力优势不大，先推演。' : '可先推演阵型再下令。'),
    '查看出征',
    { name: 'march', id, slot: i, tab: '征战' },
    { cost: { grain: path.rations } },
  )
}

function territory(w: World, p: Player, route?: FrontierPlan): Advice[] {
  const lord = w.lords[p.id],
    tips = [targetAdvice(w, p, route)]
  const index = quests.findIndex((q, i) => !p.claimed.includes(i) && progress(w, p, q.key) >= q.goal)
  const q = quests.find((_, i) => !p.claimed.includes(i))
  if (index >= 0)
    tips.push(
      card(
        'reward',
        '军务',
        quests[index].title + '已完成',
        '主线奖励可以领取。领到的资源可直接用于营建或武将培养。',
        '领取军务',
        { name: 'quests' },
      ),
    )
  else if (q)
    tips.push(
      card(
        'quest',
        '主线',
        q.title,
        q.desc +
          '。当前进度 ' +
          progress(w, p, q.key) +
          ' / ' +
          q.goal +
          '，在军务里点击「前往」查看该目标。',
        '查看军务',
        { name: 'quests' },
      ),
    )
  const guild = w.leagues[lord.guild]
  if (guild?.target !== undefined) {
    tips.push(
      card(
        'rally',
        '盟令',
        '同盟集结 · ' + tiles[guild.target].name,
        '盟友已将目标标记在' + at(tiles[guild.target]) + '。结合约定时间和行军距离安排出兵。',
        '查看集结',
        { name: 'guild' },
        { until: guild.targetAt > w.now ? guild.targetAt : undefined },
      ),
    )
  } else if (!lord.guild && lord.lands >= 3) {
    tips.push(
      card(
        'guild',
        '会盟',
        '让前线相连',
        '加入同盟后，可以从盟友领地旁出兵。同盟合计占有三座城关并守住洛阳两分钟，可共同获胜。',
        '查看同盟',
        { name: 'guild' },
      ),
    )
  } else {
    const t = towns
      .filter((k) => !ally(w, p.id, w.land[k.id]?.by) && !truce(w, p.id, w.land[k.id]?.by))
      .sort((a, b) => dist(a.id, lord.home) - dist(b.id, lord.home) || a.lv - b.lv)[0]
    if (t)
      tips.push(
        card(
          'route',
          '远图',
          '先看通往' + t.name + '的路',
          '这座城关在主城 ' +
            dist(lord.home, t.id) +
            ' 格外。规划线路不耗军令，先看沿途地级和还需要多少块领地。',
          '规划路线',
          { name: 'plan', id: t.id },
        ),
      )
  }
  if (tips.length < 3)
    tips.push(
      card(
        'situation',
        '局势',
        '留意诸侯的动向',
        '查看五路诸侯的行军目标与所占城关。敌军占领洛阳后，仍有机会在定鼎前夺回。',
        '查看军情',
        { name: 'rivals' },
      ),
    )
  return tips
}
function buildingAdvice(w: World, p: Player): Advice {
  const jobs = [...p.works].sort((a, b) => a.ends - b.ends)
  if (jobs.length >= bldLimit(p))
    return card(
      'busy',
      '营建',
      '营建队列已满',
      buildings[jobs[0].kind].name + '将最先完工。可在工期页查看队列和各项开销。',
      '查看工期',
      { name: 'city', tab: '工期' },
      { until: jobs[0].ends },
    )
  const tooMuch = goods.slice(0, 4).filter((k) => p.stock[k] >= storage(p) * 0.94)
  const preferred: Building[] = []
  if (w.lords[p.id].lands >= landLimit(p) - 2 || p.built.hall < 2) preferred.push('hall')
  if (tooMuch.length) preferred.push('store')
  if (p.built.camp < 2) preferred.push('camp')
  if (p.built.barracks <= p.built.hall) preferred.push('barracks')
  if (p.built.hall < 5) preferred.push('hall')
  preferred.push(
    'college',
    'inn',
    'market',
    'wall',
    'farm',
    'lumber',
    'quarry',
    'forge',
    'store',
    'camp',
    'hall',
  )
  const choice = [...new Set([...preferred, ...buildingIds])].find((k) => !bldIssue(p, k))
  if (choice) {
    const b = buildings[choice]
    const upcoming = p.built[choice] + 1
    return card(
      'building',
      '营建',
      b.name + ' · 升至 ' + upcoming + ' 级',
      b.desc +
        '预计工期 ' +
        bldTime(p, choice) / 1000 +
        ' 秒。' +
        (choice === 'camp' && upcoming === 2 ? '完工后可编成第二军。' : ''),
      '查看' + b.name,
      { name: 'city', building: choice },
      { cost: bldCost(p, choice) },
    )
  }
  if (jobs.length)
    return card(
      'wait',
      '工期',
      '等候营建完工',
      buildings[jobs[0].kind].name + '正在营建。等队列更新后可再查看适合扩建的设施。',
      '查看工期',
      { name: 'city', tab: '工期' },
      { until: jobs[0].ends },
    )
  const wanted = buildingIds.find(
    (k) => p.built[k] < buildings[k].max && (k === 'hall' || p.built[k] <= p.built.hall),
  )
  if (wanted) {
    const price: Cost = bldCost(p, wanted),
      absent = missing(p, price),
      rates = income(w, p)
    const deficits = absent
      .map((key) => {
        const need = Math.ceil(price[key]! - p.stock[key])
        const gain = rates[key as keyof typeof rates]
        return { key, need, wait: Math.ceil((60 * need) / gain) }
      })
      .sort((a, b) => b.wait - a.wait)
    const lack = deficits[0],
      cap = lack.key === 'coin' ? 1000000 : storage(p)
    return card(
      'trade',
      '物资',
      buildings[wanted].name + '缺少' + items[lack.key],
      '还需 ' +
        quantity(lack.need) +
        ' ' +
        items[lack.key] +
        '。' +
        (cap < price[lack.key]!
          ? '自然生产容量不足，可通过贸易或奖励补齐。'
          : '按当前产量约需 ' + lack.wait + ' 秒补齐这一项，也可通过贸易调入。'),
      '查看贸易',
      { name: 'stock', tab: '贸易' },
    )
  }
  return card(
    'built',
    '城建',
    '城中设施已全数建成',
    '各项建筑均达到上限。可在府库查看城中产量、贸易和军令。',
    '查看府库',
    { name: 'stock' },
  )
}
function hall(w: World, p: Player): Advice[] {
  const tips = [buildingAdvice(w, p)]
  if (p.day !== p.checkin)
    tips.push(
      card(
        'checkin',
        '今日',
        '领一份出征补给',
        '今日尚未签到。每日领取玉璧、兵书和招贤令，连续七日可领加赠。',
        '前往签到',
        { name: 'quests', tab: '每日' },
      ),
    )
  else if (w.now >= p.freeAt)
    tips.push(
      card(
        'free',
        '访贤',
        '常驻池可免费招募一次',
        '进入群星入汉，先看当前心愿。免费机会用于单抽，使用后六小时再开放。',
        '前往招募',
        { name: 'draw' },
      ),
    )
  else if (p.stock.seal >= 10)
    tips.push(
      card(
        'pull',
        '访贤',
        '已有十次招募所需的招贤令',
        '当前持有 ' + p.stock.seal + ' 枚。常驻池和阵营池都可用令，十连时先核对所选卡池。',
        '查看招募',
        { name: 'draw' },
      ),
    )
  else
    tips.push(
      card(
        'daily',
        '今日',
        '今日军务',
        '已领 ' + p.dailyTaken.length + ' 份每日军务奖励。每天零点更新，出兵前可以顺路完成屯田或取胜。',
        '查看每日',
        { name: 'quests', tab: '每日' },
      ),
    )
  const taxAt = p.lastTax + 300000
  if (!p.lastTax || w.now >= taxAt)
    tips.push(
      card(
        'tax',
        '府库',
        '可征收 ' + quantity(tax(p)) + ' 铜钱',
        '在府库领取税赋。征收后等五分钟可再次领取，升级商市提高收益。',
        '前往府库',
        { name: 'stock' },
      ),
    )
  else {
    const ix = [1, 0, 2, 4, 3].find(
      (i) => p.tech[i] < 5 && p.built.college > p.tech[i] && !missing(p, techCost(p.tech[i])).length,
    )
    if (ix !== undefined)
      tips.push(
        card(
          'study',
          '太学',
          '研习' + researches[ix].name,
          researches[ix].desc + '。当前库存足够升至 ' + (p.tech[ix] + 1) + ' 级。',
          '查看太学',
          { name: 'city', tab: '太学' },
          { cost: techCost(p.tech[ix]) },
        ),
      )
    else
      tips.push(
        card(
          'taxTime',
          '府库',
          '查看生产和税赋',
          '税赋冷却结束后可领取 ' + quantity(tax(p)) + ' 铜钱。暂时短缺的物资可在贸易页换取。',
          '查看府库',
          { name: 'stock' },
          { until: taxAt },
        ),
      )
  }
  return tips
}

export function debrief(report: Report) {
  const f = report.fight!
  const us = report.defense ? f.right : f.left,
    them = report.defense ? f.left : f.right
  const ours = report.defense ? f.rightHp : f.leftHp
  const { stats } = breakdown(f)
  const rows = us.units.map((u, i) => ({ hero: u.id, ...stats[(report.defense ? 3 : 0) + i] }))
  const high = (field: 'damage' | 'suffered' | 'healed') => [...rows].sort((a, b) => b[field] - a[field])[0]
  const offense = high('damage'),
    pressure = high('suffered'),
    support = high('healed')
  const note =
    pressure.suffered > 0
      ? heroes[pressure.hero].name + '承伤最多，共 ' + quantity(pressure.suffered) + '。'
      : '我方无实际承伤。'
  return { us, them, ours, offense, pressure, support, note }
}
function tactical(w: World, p: Player): Advice[] {
  const tips: Advice[] = [],
    troops = divisions(p),
    camp = troops.find((x) => x.s.ids.length && x.s.guard === undefined && !x.s.order)
  const threat = w.marches
    .filter((m) => m.order.kind === '征战' && !ally(w, p.id, m.lord) && w.land[m.order.to]?.by === p.id)
    .sort((a, b) => a.order.end - b.order.end)[0]
  if (threat)
    tips.push(
      card(
        'danger',
        '敌情',
        at(tiles[threat.order.to]) + '遇袭',
        w.lords[threat.lord].name + '正在向该地进军。前往查看驻军和行军路线，留意抵达时间。',
        '前往战场',
        { name: 'tile', id: threat.order.to },
        { until: threat.order.end },
      ),
    )
  if (p.command) {
    const c = p.command
    tips.push(
      card(
        'command',
        '续战',
        stageNames[c.stage][0] + ' · 第 ' + (c.orders.length + 1) + ' 合',
        '将士仍按开战时的' + c.squad.plan + '阵候令。回到战场继续指挥或托管余下回合，不再消耗军令。',
        '继续指挥',
        { name: 'story', id: c.stage, slot: c.slot },
      ),
    )
  }
  const force = supply(p)
  if (!camp || force.key === 'refill' || force.key === 'vacant') tips.push(force)
  if (camp) {
    const { s, i } = camp
    const newGear = p.treasures?.find((t) => t.holder === undefined)
    const bearers = s.ids.filter((id) => !equipped(p, id) && !itemBusy(p, id))
    if (newGear && bearers.length) {
      const key = treasures[newGear.id].main
      bearers.sort((a, b) => heroes[b][key] - heroes[a][key])
      tips.push(
        card(
          'relic',
          '宝物',
          treasures[newGear.id].name + '可以交给' + heroes[bearers[0]].name,
          '这位武将还未佩戴宝物。' + treasures[newGear.id].trait + ' · ' + affix(newGear) + '。',
          '查看宝物',
          { name: 'treasures', id: newGear.id, slot: bearers[0] },
        ),
      )
    } else {
      const upgrade = [...s.ids]
        .filter((id) => p.roster[id].lv < maxLevel && !missing(p, trainCost(p.roster[id])).length)
        .sort((a, b) => p.roster[a].lv - p.roster[b].lv)[0]
      if (upgrade !== undefined) {
        const o = p.roster[upgrade],
          n = trainingBundle(p, o).n
        tips.push(
          card(
            'train',
            '培养',
            heroes[upgrade].name + '可升至 ' + (o.lv + n) + ' 级',
            army(i) +
              '的' +
              heroes[upgrade].name +
              '现在 ' +
              o.lv +
              ' 级。研习 ' +
              n +
              ' 级可增加 ' +
              n * 34 +
              ' 带兵上限，升级后记得回营补兵。',
            '查看武将',
            { name: 'hero', id: upgrade },
            { cost: trainingBundle(p, o).cost },
          ),
        )
      }
    }
    if (!p.command && p.stage < stageNames.length && s.troops >= 100 && p.orders) {
      const target = stageForce(p.stage),
        env = stageScene(p.stage)
      tips.push(
        card(
          'story',
          '演武',
          '试阵 · ' + stageNames[p.stage][0],
          env.terrain +
            ' · ' +
            env.weather +
            '，守军 ' +
            quantity(troopCount(target)) +
            '。军议可改变本场战况，挑战消耗一枚军令，不损实际兵力。',
          '前往列传',
          { name: 'story', id: p.stage, slot: i },
        ),
      )
    }
  }
  const last = p.reports.find((r) => r.fight)
  if (last) {
    const { us, ours, note } = debrief(last)
    tips.push(
      card(
        'review',
        '复盘',
        last.kind + ' · ' + (last.won ? '胜' : '负'),
        note + '我军余兵 ' + quantity(ours) + ' / ' + quantity(troopCount(us)) + '，可在战绩中查看逐将数据。',
        '战后推演',
        { name: 'analysis', id: last.id },
      ),
    )
  }
  if (tips.length < 3)
    tips.push(
      card(
        'lineup',
        '战法',
        '围绕主将搭配阵容',
        '编队时可在阵容簿锁定先锋，让其他两位武将按兵种和羁绊配合。先查看建议阵容，确认后才调兵。',
        '查看军营',
        { name: 'team', slot: camp?.i ?? 0 },
      ),
    )
  if (tips.length < 3)
    tips.push(
      card('rivals', '边报', '掌握对手动向', '查看电脑诸侯的军情，留意攻城与集结时间。', '观察诸侯', {
        name: 'rivals',
      }),
    )
  return tips
}
export function recommendations(office: Office, w: World, p: Player, route?: FrontierPlan): Advice[] {
  if (w.finished)
    return [
      card(
        'end',
        '终局',
        '本季已结算',
        w.finished.victor + ' · ' + w.finished.cause + '。可在赛季页查看本季记录和下一季开启条件。',
        '查看赛季',
        { name: 'season' },
      ),
      card('reports', '史册', '回看本季战报', '换季时历史战报清空。可在转季前回看重要战斗。', '查看战报', {
        name: 'reports',
      }),
    ]
  return office === 'road' ? territory(w, p, route) : office === 'hall' ? hall(w, p) : tactical(w, p)
}
export function adviceBattle(w: World, p: Player, link: AdviceDestination) {
  if (link.name !== 'march' || link.tab !== '征战' || w.land[link.id]) return
  const path = travel(w, p, link.slot, link.id, link.tab)
  if (!path || marchIssue(w, p, link.slot, link.id, link.tab, path)) return
  const field = tiles[link.id]
  return {
    mine: forceOf(w, p, link.slot, path.morale),
    foe: garrison(w, field),
    terrain: field.kind,
    weather: weather(w, w.now + path.duration),
  }
}
