import { type Force, type LandKind, type Weather, type Battle, type Cost, type Player } from './types'
import { treasureAt, historyMark, treasures } from './treasures'

type Conditions = { weather: Weather; terrain: LandKind }
const effects = {
  rally: '我方全队伤害系数增加 6 个百分点',
  ambush: '我军士气降至 96，敌军士气降至 89',
  bow: '诱敌进入林地，天气转风',
  watch: '移师丘陵，改在雾中交战',
  bridge: '引敌至渡口，雨中接战',
  open: '转战沃野，晴天交锋',
  storm: '天气转雨，压制火攻，利于水战',
  lure: '诱敌冒进，敌军改用锋矢阵',
  flank: '令敌转入方圆阵，我方士气提高至 109',
  torch: '天气转风，我方士气提高至 103',
  hush: '天气转雾，双方弓兵伤害降低',
  siege: '借守军出城之机，敌军改用冲车阵',
} as const
type Move = keyof typeof effects
const option = (name: string, key: Move) => ({ name, key, effect: effects[key] })
const entry = (prose: string, a: string, x: Move, b: string, y: Move) => ({
  prose,
  proposals: [option(a, x), option(b, y)],
})

// Each decision changes only this encounter, including its battle forecast.
export const episodes = [
  entry(
    '酒碗一字排开，三柄兵器倚在桃树下。门外等着乡勇的家人，没人问这一仗何时能赢。他们只问，出发前能不能让大伙先吃一顿饱饭。',
    '分粮壮行',
    'rally',
    '林间试弓',
    'bow',
  ),
  entry(
    '雾里十几面黄旗在动，斥候却只数到两列脚印。山口处的鼓声每隔一炷香便重来一次，连末尾错的那一拍都一样。',
    '佯退探营',
    'ambush',
    '借雨登山',
    'storm',
  ),
  entry(
    '关门半掩，吊桥下的浊水没过了桥桩。守卒卸下盾牌忙着排水，城头还有一列弩手，伏了很久也没动。',
    '截流引渡',
    'bridge',
    '激将出关',
    'siege',
  ),
  entry(
    '夕阳把关前那一骑的影子拉得很长。他每向前走一步，我军前列便有人向后退半步。传令兵摸了摸腰间最后一支响箭。',
    '击鼓稳军',
    'rally',
    '引骑入隘',
    'lure',
  ),
  entry(
    '长安西去的车道上，碎瓦和车辙压在一起。城中有一处仓房还没烧着，守军在等北门的信号，我们只赶得及选一条路。',
    '诱兵离城',
    'siege',
    '护送车队',
    'flank',
  ),
  entry(
    '那队白马连夜换过一次鞍。迎面来的马背上空无一人，真正的骑兵已经沿着草甸转向东侧，留下一串浅浅的蹄印。',
    '放骑逐风',
    'open',
    '退守雾丘',
    'watch',
  ),
  entry(
    '官渡两军隔水相望，粮船夜里不敢点灯。一匹驮马在营口站了半晌，背上的空袋子还带着新谷的香气。',
    '绝其粮道',
    'ambush',
    '列阵河岸',
    'bridge',
  ),
  entry(
    '乌巢的更夫刚敲过木梆。风把谷壳卷到木栅上，火种埋在灰里。巡夜的人正往这边走，靴底踏得碎石咯咯作响。',
    '乘风纵火',
    'torch',
    '埋伏粮车',
    'ambush',
  ),
  entry(
    '关外的桥很窄，只容一骑。来人收了刀，把过所平放在石栏上。身后的马车停了，隔着帘子传出一声轻咳。',
    '绕行平野',
    'open',
    '临渡邀战',
    'bridge',
  ),
  entry(
    '江心船上挂着两面旗，一面迎风，一面垂着。老舟子说水下有回流，若要让追兵也尝尝滋味，只须把第一根缆绳松开。',
    '张帆抢风',
    'torch',
    '退潮设伏',
    'ambush',
  ),
  entry(
    '人潮涌过长坂时，一辆牛车陷进深沟。银甲骑兵逆着人流折返，大路上的尘土太厚，只看得见他枪头那点寒光。',
    '整骑开路',
    'rally',
    '林边掩护',
    'bow',
  ),
  entry(
    '江面上几排铁索在月下发亮。舱里堆满浇过油的芦苇，船头那个人却把火把压得很低。他在等第一片帆转向。',
    '顺风发舟',
    'torch',
    '烟幕疑兵',
    'hush',
  ),
  entry(
    '逍遥津的桥板断了两截。急流把战鼓冲上浅滩，北岸突然传来马蹄声，后队连忙调转长枪朝外。',
    '沙洲借风',
    'torch',
    '虚留退路',
    'lure',
  ),
  entry(
    '日头刚过山尖，敌营门口悬起了白布。老弓手从袖中抽出一根羽毛，向空中一抛，低声说再往西挪十步。',
    '松间伏弩',
    'bow',
    '据高待雾',
    'watch',
  ),
  entry(
    '一船白衣人撑过巡哨，船舱上盖着刚收的鱼网。岸边小卒弯腰去接一篓鲜鱼时，看见了网下露出的一截铜环。',
    '顺流策应',
    'flank',
    '夜袭烽台',
    'ambush',
  ),
  entry(
    '火从一处废弃的草棚烧起。夜风一吹，沿山势搭起的营栅便一个接一个亮了。营中只剩一面铜锣还能传令。',
    '雨中撤营',
    'storm',
    '借风反攻',
    'torch',
  ),
  entry(
    '藤桥那头的象群停在水边。向导从叶片上抹下一道泥痕，说上游昨夜有人筑过坝。水位还在涨。',
    '转入林间',
    'bow',
    '诱敌涉水',
    'bridge',
  ),
  entry(
    '山道上最后一桶水到了营门。送水的人把桶翻过来，桶底压着一张写满记号的布。敌军的营火已经连成半圈。',
    '下山就水',
    'ambush',
    '背坡扎营',
    'watch',
  ),
  entry(
    '星子正落在渭水上。大帐里的灯灭了一盏，值夜的人默默换上新灯芯。案头那封军令，封泥还没来得及按下去。',
    '秘而不宣',
    'hush',
    '重整军心',
    'rally',
  ),
  entry(
    '宫门前的石阶洗得很干净，只有辙印里积着雨水。两名使者从不同方向赶来，递出的符节上竟有同一道裂纹。',
    '开门诱敌',
    'siege',
    '分军驰援',
    'flank',
  ),
  entry(
    '剑门关上落下一块碎石，过了许久才听见回声。崖边的栈板新换过，钉子却只敲进半寸。',
    '诱其出栈',
    'siege',
    '切断栈道',
    'ambush',
  ),
  entry(
    '绳子放完了，脚底仍踩不到地。先下去的人把盔甲包在毡里扔下山崖，过了片刻，谷底响了三下短哨。',
    '迂回山后',
    'ambush',
    '奔袭平川',
    'open',
  ),
  entry(
    '西陵城上换了旗色，江面上的楼船却还在迎头驶来。鼓手把双槌递给副手，自己侧耳听下游传来的号声。',
    '夹江列舟',
    'flank',
    '疾风劲弩',
    'bow',
  ),
  entry(
    '江上最后一艘兵船收起了战旗。渡口有人拿竹竿量水深，想把搁了多年的客船放回江面。城门上方，守将正在等最后一封回书。',
    '传檄诸军',
    'rally',
    '缓围开门',
    'lure',
  ),
]
export function battlePlan(stage: number, choice: number, left: Force, right: Force, scene: Conditions) {
  const own = { ...left },
    foe = { ...right },
    field = { ...scene }
  const chosen = episodes[stage].proposals[choice - 1]
  switch (chosen?.key) {
    case 'rally':
      own.buff += 6
      break
    case 'ambush':
      own.morale = 96
      foe.morale = 89
      break
    case 'bow':
      field.terrain = '林地'
      field.weather = '风'
      break
    case 'watch':
      field.terrain = '丘陵'
      field.weather = '雾'
      break
    case 'bridge':
      field.terrain = '渡口'
      field.weather = '雨'
      break
    case 'open':
      field.terrain = '沃野'
      field.weather = '晴'
      break
    case 'storm':
      field.weather = '雨'
      break
    case 'lure':
      foe.plan = '锋矢'
      break
    case 'flank':
      foe.plan = '方圆'
      own.morale = 109
      break
    case 'torch':
      field.weather = '风'
      own.morale = 103
      break
    case 'hush':
      field.weather = '雾'
      break
    case 'siege':
      foe.plan = '冲车'
      break
  }
  return { mine: own, foe, scene: field, chosen }
}

export function grade(r: Battle) {
  if (!r.win) return 0
  const hp = r.left.units.reduce((sum, u) => sum + u.hp, 0)
  return 1 + Number(r.leftHp * 5 >= hp * 3) + Number((r.rounds.at(-1)?.round ?? 10) <= 5)
}
export function spoils(p: Player, stage: number, stars: number, loot: Cost) {
  const old = historyMark(p, stage)
  const first = !treasureAt(p, stage)
  if (first) (p.treasures ??= []).push({ id: stage, lv: 1 })
  const marks = (p.merits ??= [])
  marks[stage] = Math.max(old, stars)
  if (stars >= 2 && old < 2) loot.jade = (loot.jade ?? 0) + 80
  if (stars === 3 && old < 3) loot.badge = (loot.badge ?? 0) + 8
  return first ? treasures[stage] : undefined
}
