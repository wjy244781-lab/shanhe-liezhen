import { supplements } from './chronicles'
import { backs, heroes, coreBooks } from './roster'
import { type Cost, type Player, type Reply, type Action, integer, rule } from './types'
import { grant } from './economy'

const original = [
  ['初见江山', '一柄银枪从晨雾中挑起军旗。回望江面，连营的灯火将水照得通红。'],
  ['逐鹿中原', '这卷画里坐着两个手握江山的人。剩下的几位，能叫他们彻夜难眠。'],
  ['烽火连天', '急报传到江边时，篝火还未熄。旌旗已向着今天的风向扬起。'],
  ['兰台月明', '有人把一场旧梦写进琴声，也有人伏案画出一只可以越岭的木鸢。'],
  ['北地虎贲', '长戟与重盾守住辕门，谋臣在里面铺开一张又一张行军图。'],
  ['蜀道江流', '隔着山川和烟波，四面八方的战鼓却好像有了同一副节拍。'],
  ['星野群雄', '有人在雪夜越过山梁，有人在帐中运筹，也有人背着药囊走进伤兵营。'],
  ['汉中关山', '从北地到南山，沿路接应大军的是一张张熟悉的面孔。'],
  ['蜀都旧梦', '宫门落锁前，最后一封来自剑阁的家书送到了成都。'],
  ['铜台夜话', '夜巡的将军从帐外走过，帐中众人争论的正是明日的进军路线。'],
  ['魏阙寒星', '两封奏疏落在案头，一封关系边关，一封关乎宫中未定的事。'],
  ['大江东去', '楼船穿过日暮的芦苇荡。船上有人知晓明日的风，也有人知晓后日的雨。'],
  ['赤帆吴地', '吴地将军的甲胄上，年年都有新的水锈和刀痕。'],
  ['深宫流年', '旧宫重开，拂去画轴上的浮尘，才看见这些曾改变朝局的面容。'],
  ['虎牢烽烟', '高处的旗帜换了颜色，关下人马各有去向。'],
  ['汉室斜阳', '洛阳宫门深处，最后一盏更灯将尽。城外的马蹄声却越来越近。'],
  ['三分归一', '渡江的楼船连成水上的城墙。天下又将换一面新的旗帜。'],
  ['蜀中薪火', '有人接过父辈留下的长剑，有人生平第一次在军前独掌一面大旗。'],
  ['锦官文武', '军粮从成都出发，途经数座仓廪。一路都有熟悉山川的人接应。'],
  ['邺下弦歌', '宫墙内外，一篇赋在深夜传抄，一首曲在竹林间奏起。'],
  ['北朝群议', '煮茶的水开了三次，一封盟书的措辞才终于定下。'],
  ['塞上旌旗', '马蹄踏出一串长长的雪印，领头的人在风里认出了关城的轮廓。'],
  ['东吴朱门', '吴地来信总带着江水的气息。来年的春潮会把谁送回故乡。'],
  ['江左群英', '船工收起跳板，文吏合上木简。一队战船趁夜解缆。'],
  ['凉州飞骑', '风卷过沙丘时，远方的铁骑已在霞光下列成一线。'],
  ['天下风云', '一座城的得失常常始于一场谈话。大势未定，人人都在等对方先开口。'],
]
export const volumes = backs.map((key, i) => {
  const extra = supplements[i - coreBooks]
  const members = heroes.filter((h) => h.panel === key)
  const [title, story] = extra ? [extra.name, extra.lead] : original[i]
  return {
    key,
    index: i,
    title,
    story,
    members,
    thresholds: [1, 2, 3].map((k) => Math.ceil((k * members.length) / 3)),
  }
})
export const volumeGifts: Cost[] = [{ jade: 80 }, { seal: 2 }, { jade: 1280 }]
export const shelfSize = volumes.length * volumeGifts.length
export function volumeStatus(p: Player, index: number) {
  const volume = volumes[index]
  const owned = volume.members.filter((h) => !!p.roster[h.id]).length
  const steps = volume.thresholds.map((threshold, step) => ({
    threshold,
    gift: volumeGifts[step],
    claimed: p.albums?.includes(index * volumeGifts.length + step) ?? false,
    reached: owned >= threshold,
    step,
  }))
  return { owned, steps, next: steps.find((row) => !row.claimed) }
}
export function claimVolume(p: Player, a: Action): Reply {
  const index = integer(a.index, volumes.length - 1)
  const step = integer(a.step, volumeGifts.length - 1)
  const { next } = volumeStatus(p, index)
  rule(next && next.step === step, '该阶段已领取或尚未开启')
  rule(next.reached, '收录人数不足')
  grant(p, next.gift)
  ;(p.albums ??= []).push(index * volumeGifts.length + step)
  return { text: '「' + volumes[index].title + '」收录奖励', rewards: next.gift }
}
