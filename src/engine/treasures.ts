import { type Cost, type Player, type Equipment, type Action, type Reply, rule, integer } from './types'
import { heroes } from './roster'
import { pay } from './economy'

type Property = 'atk' | 'def' | 'wit' | 'spd'
export const statLabels = { atk: '武力', def: '统御', wit: '智谋', spd: '速度' }
export const traits = ['破军', '坚壁', '先机', '妙算', '济世', '摧城'] as const
export type Trait = (typeof traits)[number]
type Item = { id: number; name: string; main: Property; minor: Property; trait: Trait; flavor: string }
const piece = (name: string, main: Property, minor: Property, trait: Trait, flavor: string) => ({
  name,
  main,
  minor,
  trait,
  flavor,
})
export const treasures: Item[] = [
  piece('桃园双结', 'def', 'wit', '济世', '两股红丝绕过玉环，结扣处还夹着一片桃花。'),
  piece('太平遗卷', 'wit', 'spd', '妙算', '竹简上画着井田与渠堰，末行只剩半个春字。'),
  piece('霜锋枪', 'atk', 'spd', '破军', '长缨浸过汜水的雨，挥枪时带起一线霜色。'),
  piece('虎牢玄铠', 'def', 'atk', '坚壁', '甲叶上留下三道戟痕，内衬的丝绦却分毫未断。'),
  piece('长安鹤灯', 'wit', 'def', '济世', '宫灯随车辙辗转百里。再燃时，它照着一排伤床。'),
  piece('白马银鞍', 'spd', 'atk', '先机', '皮鞍下藏着一张小图，记了漠南十七处水源。'),
  piece('北辰重盾', 'def', 'wit', '坚壁', '盾面的铜星总朝着营门。夜里迷路的兵认得它。'),
  piece('乌巢火瓮', 'wit', 'atk', '摧城', '陶壁里外各有一层麻绳，能把火种藏到三更。'),
  piece('孤月刀', 'atk', 'def', '破军', '五座关楼先后映在刀面，月亮却只移了半寸。'),
  piece('江东帆契', 'spd', 'wit', '先机', '小舟拆作两半。信使与船主各执一半，合拢才开帆。'),
  piece('银龙护心', 'def', 'spd', '坚壁', '乱军中一支箭擦过铜镜，怀里的孩子没有醒。'),
  piece('赤羽扇', 'wit', 'spd', '妙算', '扇骨上刻着十二道潮痕。最浅的一道指向东南。'),
  piece('逍遥铁戟', 'atk', 'spd', '先机', '戟刃曾勾住断桥边的一段缰绳，硬生生救回一骑。'),
  piece('定军雕弓', 'atk', 'wit', '破军', '山风转向时，弓手听见弦上那根雕羽轻轻擦响。'),
  piece('听潮螺', 'spd', 'def', '妙算', '不用吹响。贴耳听水声，便知岸后是否有船。'),
  piece('连营火鼎', 'wit', 'atk', '摧城', '把鼎提上城台，山下十营便依次亮起火光。'),
  piece('南中藤甲', 'def', 'spd', '坚壁', '藤条浸过桐油，能浮于水。火星落上去便要当心。'),
  piece('街亭司南', 'wit', 'def', '济世', '铜勺在盘上转了几圈，军医循着所指找到一口井。'),
  piece('五丈星仪', 'wit', 'spd', '妙算', '七道铜环各有磨痕，有一人曾夜夜在帐外转动它。'),
  piece('苍狼印', 'atk', 'wit', '先机', '印底一角有磕损。雒水桥头，守卒正是凭此辨真伪。'),
  piece('剑阁青锋', 'atk', 'def', '破军', '剑鞘有几道深深的勒痕，曾被当作横栓守过一扇门。'),
  piece('阴平飞钩', 'spd', 'atk', '摧城', '绳索放到尽头，才听见下方传上来两下叩石声。'),
  piece('西陵战鼓', 'def', 'atk', '摧城', '隔江听鼓，缓两声是收帆，急三声是冲阵。'),
  piece('万里江山图', 'wit', 'def', '济世', '绘图的人用细笔添上村舍，又把旧日的营垒一一涂去。'),
].map((t, id) => ({ ...t, id }))
export const maxRefine = 5
export function potency(gear: Equipment | undefined, trait: Trait) {
  if (!gear || treasures[gear.id].trait !== trait) return 0
  switch (trait) {
    case '破军':
      return 0.03 + gear.lv * 0.01
    case '坚壁':
      return 0.02 + gear.lv * 0.01
    case '先机':
      return 4 + gear.lv * 2
    case '妙算':
      return 0.015 + gear.lv * 0.005
    case '济世':
      return 0.06 + gear.lv * 0.02
    case '摧城':
      return 4 + gear.lv * 4
  }
}
export const affix = (gear: Equipment) => {
  const trait = treasures[gear.id].trait
  const val = potency(gear, trait),
    pct = +(100 * val).toFixed(1)
  return {
    破军: '前两合直接伤害 +' + pct + '%',
    坚壁: '所受伤害 −' + pct + '%',
    先机: '前两合行动速度 +' + val,
    妙算: '战法率增加 ' + pct + ' 个百分点',
    济世: '施放战法时，治疗和护盾 +' + pct + '%',
    摧城: '本队攻城破坏 +' + val,
  }[trait]
}
export const statsOf = (gear?: Equipment) => {
  const additions = { atk: 0, def: 0, wit: 0, spd: 0 }
  if (gear) {
    const def = treasures[gear.id]
    additions[def.main] = 3 + gear.lv * 2
    additions[def.minor] = 1 + gear.lv
  }
  return additions
}
export const refineCost = (lv: number): Cost => ({ iron: 560 * lv, coin: 360 * lv, book: lv * 2 })
export function equipped(p: Player, hero: number): Equipment | undefined {
  const item = p.treasures?.find((t) => t.holder === hero)
  return item ? { id: item.id, lv: item.lv } : undefined
}
export const treasureAt = (p: Player, id: number) => p.treasures?.find((t) => t.id === id)
export const historyMark = (p: Player, id: number) => p.merits?.[id] ?? (id < p.stage ? 1 : 0)
// Stage rewards have a fixed ordering. Existing editions only knew p.stage.
// Convert once, both for local saves and for older server rooms.
export function inheritTreasures(p: Player) {
  if (!p.stage) return
  p.treasures ??= []
  p.merits ??= []
  for (let i = 0; i < p.stage; i++) {
    if (!treasureAt(p, i)) p.treasures.push({ id: i, lv: 1 })
    if (!p.merits[i]) p.merits[i] = 1
  }
}
export function itemBusy(p: Player, id: number) {
  return p.teams.some((s) => s.ids.includes(id) && (s.order || s.guard !== undefined))
}
export function useTreasure(p: Player, a: Action): Reply {
  const id = integer(a.id, treasures.length - 1)
  const gear = treasureAt(p, id)
  rule(gear, '请先通关对应列传')
  const item = treasures[id]
  if (gear.holder !== undefined) rule(!itemBusy(p, gear.holder), '持有者在外，请先召回')
  if (a.type === 'refine') {
    rule(gear.lv === a.lv, '精炼等级已更新，请重新确认')
    rule(gear.lv < maxRefine, '已精炼至满级')
    pay(p, refineCost(gear.lv))
    gear.lv++
    return { text: item.name + ' · 精炼至 ' + gear.lv + ' 级' }
  }
  rule(a.from === (gear.holder ?? -1), '佩戴者已变化，请重新确认')
  if (a.type === 'unequip') {
    rule(gear.holder !== undefined, '宝物已在库中')
    delete gear.holder
    return { text: item.name + ' 已收入宝物库' }
  }
  const to = integer(a.hero, heroes.length - 1)
  rule(p.roster[to], '尚未招募此将')
  rule(!itemBusy(p, to), '武将在外，请先召回')
  rule(gear.holder !== to, '已佩戴此宝物')
  const old = p.treasures?.find((t) => t.holder === to)
  rule((old?.id ?? -1) === a.replace, '此将的宝物已变化，请重新确认')
  if (old) delete old.holder
  gear.holder = to
  return { text: heroes[to].name + ' 佩戴了' + item.name }
}
