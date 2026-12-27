import { supplements } from './chronicles'
import { couture } from './wardrobe'
import { fieldArts } from './signatures'
/** 阵营表示本作剧本中的归属。人物取材含史传、古典文学与民间传说。 */
export const clans = ['蜀', '魏', '吴', '群', '汉', '晋'] as const
export const arms = ['枪', '骑', '弓', '盾'] as const
export type Clan = (typeof clans)[number]
export type Arm = (typeof arms)[number]
export type Rarity = 3 | 4 | 5
export const backs = [
  'leads',
  'crowns',
  'blades',
  'orchid',
  'star1',
  'star2',
  'star3',
  ...Array.from({ length: 10 }, (_, i) => 'moon' + (i + 1)),
  ...Array.from({ length: 9 }, (_, i) => 'river' + (i + 1)),
  ...supplements.map((_, i) => 'moon' + (i + 11)),
]

export const panelColumns = (key: string) =>
  key.startsWith('river') ? 5 : key.startsWith('moon') || key.startsWith('star') ? 4 : 3

// 姓名/兵种，所有卡共用稳定的数字编号，增补人物只在末尾追加。
export const books = [
  '蜀赵云枪 蜀关羽骑 蜀诸葛亮弓 吴孙尚香弓 魏曹操骑 吴周瑜弓',
  '群吕布骑 群貂蝉弓 蜀刘备盾 吴孙权盾 魏司马懿弓 蜀张飞枪',
  '蜀马超骑 魏张辽骑 吴陆逊弓 蜀黄忠弓 魏郭嘉弓 吴孙策枪',
  '魏甄宓弓 蜀黄月英盾 吴大乔弓 吴小乔弓 汉蔡琰弓 晋张春华盾',
  '魏典韦盾 魏许褚盾 魏夏侯惇骑 魏夏侯渊弓 魏徐晃枪 魏荀彧弓 魏曹仁盾 魏张郃枪 魏庞德骑 魏曹丕骑 魏荀攸弓 魏贾诩弓',
  '蜀姜维枪 蜀庞统弓 蜀法正弓 蜀魏延盾 吴太史慈弓 吴吕蒙盾 吴甘宁骑 吴周泰盾 吴孙坚骑 吴鲁肃弓 吴凌统枪 蜀关银屏枪',
  '群董卓盾 群袁绍骑 群公孙瓒骑 群张角弓 汉皇甫嵩枪 群华佗弓 群左慈弓 群马腾骑 晋司马师盾 晋司马昭骑 晋邓艾枪 晋钟会弓',
  '蜀关平盾 蜀关兴骑 蜀张苞枪 蜀马岱骑 蜀马良弓 蜀徐庶弓 蜀王平盾 蜀廖化枪 蜀严颜弓 蜀孟获盾 蜀祝融骑 蜀马云禄骑',
  '蜀糜夫人弓 蜀甘夫人弓 蜀夏侯氏盾 蜀张皇后枪 蜀鲍三娘骑 蜀刘禅盾 蜀马谡弓 蜀蒋琬弓 蜀费祎弓 蜀张嶷盾 蜀陈到枪 蜀李严盾',
  '魏乐进枪 魏于禁盾 魏曹洪骑 魏曹彰骑 魏曹真盾 魏曹休骑 魏李典盾 魏程昱弓 魏满宠盾 魏陈群弓 魏王异弓 魏郭女王弓',
  '魏曹植弓 魏曹冲弓 魏曹叡盾 魏辛氏弓 魏曹纯骑 魏曹爽骑 魏文聘盾 魏臧霸枪 魏郝昭盾 魏夏侯霸骑 魏徐质枪 魏东乡公主弓',
  '吴黄盖盾 吴程普枪 吴韩当骑 吴丁奉盾 吴徐盛枪 吴陆抗弓 吴诸葛恪弓 吴张昭弓 吴顾雍弓 吴步练师弓 吴孙鲁班盾 吴孙鲁育弓',
  '吴孙登弓 吴孙桓枪 吴孙亮盾 吴孙休骑 吴孙皓弓 吴朱桓枪 吴朱然弓 吴潘璋盾 吴蒋钦弓 吴陈武枪 吴祖茂骑 吴孙寒华弓',
  '群董白弓 群吕氏骑 群邹氏弓 群严夫人盾 汉何太后弓 汉伏寿弓 汉唐姬弓 晋王元姬弓 晋羊徽瑜盾 晋辛宪英弓 晋夏侯徽弓 晋贾南风盾',
  '群高顺盾 群陈宫弓 群张任弓 群张绣枪 群颜良骑 群文丑枪 群田丰弓 群沮授弓 群华雄骑 群张宝弓 群张梁枪 群于吉弓',
  '汉卢植盾 汉朱儁枪 汉刘协弓 汉刘宏盾 汉刘辩弓 汉何进盾 汉王允弓 汉丁原骑 群刘表弓 群袁术盾 群刘璋盾 群刘焉骑',
  '晋羊祜盾 晋杜预弓 晋王濬枪 晋卫瓘骑 晋贾充弓 晋文鸯枪 晋司马炎盾 晋司马孚弓 魏毌丘俭骑 魏诸葛诞枪 魏王基盾 晋陈泰弓',
  '蜀刘封枪 蜀刘琦弓 蜀刘永盾 蜀刘理弓 蜀刘谌枪 蜀关索骑 蜀关统盾 蜀关彝枪 蜀张遵枪 蜀赵统骑 蜀赵广枪 蜀诸葛瞻弓 蜀诸葛尚枪 蜀向宠盾 蜀张翼枪 蜀马忠弓 蜀吴懿骑 蜀吴班盾 蜀霍峻盾 蜀霍弋枪',
  '蜀孙乾弓 蜀简雍弓 蜀糜竺弓 蜀糜芳骑 蜀傅士仁盾 蜀陈震弓 蜀董允弓 蜀谯周弓 蜀秦宓弓 蜀邓芝弓 蜀杨仪弓 蜀伊籍弓 蜀黄权弓 蜀董和弓 蜀刘巴弓 蜀宗预骑 蜀高翔枪 蜀傅佥盾 蜀罗宪枪 蜀吴夫人盾',
  '魏曹昂骑 魏曹安民枪 魏曹髦枪 魏曹芳盾 魏曹奂弓 魏杜夫人弓 魏曹节弓 魏卞夫人弓 魏丁夫人盾 魏曹华弓 魏曹宪弓 魏夏侯尚骑 魏夏侯威枪 晋阮籍弓 晋王祥盾 晋王戎骑 魏曹肇枪 晋嵇康弓 魏曹宇盾 晋卫玠骑',
  '魏毛玠弓 魏董昭弓 魏戏志才弓 魏刘晔弓 魏华歆弓 魏王朗弓 魏蒋济弓 魏钟繇弓 魏刘放弓 魏杜畿盾 魏辛毗弓 群荀谌弓 魏陈矫弓 魏陈琳弓 魏王粲弓 汉杨修弓 魏司马朗盾 魏蒯越弓 魏蒯良弓 魏桓阶弓',
  '魏牛金骑 群曹性弓 魏吕虔弓 魏朱灵盾 魏路招枪 魏夏侯恩盾 魏夏侯杰枪 魏王双骑 魏郭淮盾 魏孙礼骑 魏秦朗骑 魏张虎枪 魏乐綝骑 魏田豫弓 魏牵招骑 魏陈登盾 魏张燕骑 魏阎柔骑 魏王昶盾 魏王凌枪',
  '吴孙静盾 吴孙瑜骑 吴孙贲枪 吴孙翊骑 吴孙匡盾 吴孙韶骑 吴孙峻盾 吴孙綝枪 吴孙和弓 吴孙霸骑 吴孙奋枪 吴孙秀骑 吴孙皎枪 吴吴国太弓 吴徐夫人弓 吴潘淑弓 吴全惠解弓 吴孙氏弓 吴吴景盾 吴孙河枪',
  '吴张纮弓 吴虞翻弓 吴阚泽弓 吴步骘盾 吴张温弓 吴诸葛瑾弓 吴吕范盾 吴吕据枪 吴吕岱盾 吴周鲂弓 吴留赞枪 吴董袭枪 吴贺齐骑 吴全琮骑 吴朱治弓 吴朱据盾 吴凌操枪 吴陈表盾 吴陆绩弓 吴陆凯枪',
  '群李傕骑 群郭汜骑 群樊稠枪 群张济骑 群徐荣盾 群牛辅枪 群李儒弓 群董旻盾 群胡轸枪 群段煨骑 群韩遂骑 群马铁枪 群马休骑 群阎行枪 群成公英弓 群杨秋骑 群侯选盾 群程银骑 群成宜枪 群李堪盾',
  '群袁谭盾 群袁尚骑 群袁熙弓 群高览枪 群淳于琼盾 群审配弓 群逢纪弓 群郭图弓 群许攸弓 群麴义弓 汉刘虞盾 群陶谦弓 汉孔融弓 群刘繇骑 群严白虎盾 群纪灵枪 群张鲁弓 蜀周仓盾 汉蔡邕弓 汉董承盾',
  ...supplements.map((book) => book.entries.map((entry) => entry[0]).join(' ')),
]
export const coreBooks = books.length - supplements.length

export const arts = [
  { name: '穿云', text: '突袭后军，造成一次高额兵刃伤害。', kind: 'pierce' },
  { name: '断川', text: '斩击前两人，对残兵追加伤害。', kind: 'sweep' },
  { name: '伏笔', text: '奇谋袭击两人，使主目标下次行动失效。', kind: 'stun' },
  { name: '连珠', text: '连发三矢，逐段重新瞄准敌军。', kind: 'volley' },
  { name: '激扬', text: '号令全军本轮与次轮伤害提高，并攻击敌军前排。', kind: 'rally' },
  { name: '流焰', text: '火攻全军，附加两次灼烧，雨中威力下降。', kind: 'fire' },
  { name: '摧锋', text: '连击当前敌人，舍弃部分防护，全力爆发。', kind: 'duel' },
  { name: '惑心', text: '对敌军后排施计，并使其接下来两次行动的威力大幅下降。', kind: 'weaken' },
  { name: '春生', text: '为全军恢复兵力并清除灼烧。', kind: 'heal' },
  { name: '金汤', text: '为全队增添可吸收伤害的护盾，并回击敌军。', kind: 'guard' },
  { name: '筹谋', text: '智取敌军全体，越到后期威力越高。', kind: 'storm' },
  { name: '震阵', text: '重击先锋，眩晕一次并削弱防御。', kind: 'crush' },
  { name: '逐北', text: '追击兵力比例最低的敌人，击倒后再攻击一次。', kind: 'hunt' },
  { name: '掠阵', text: '对中后军发动骑袭，行动越快威力越高。', kind: 'raid' },
  { name: '攻心', text: '对前军施计，以造成的伤害救治伤势最重的友军。', kind: 'drain' },
  { name: '破甲', text: '破开前军护甲、重创其后方一人。', kind: 'break' },
  { name: '回澜', text: '治疗并保护最危急的友军，解除其控制。', kind: 'support' },
  { name: '反戈', text: '自身积累护盾，重击敌方兵力最多者。', kind: 'block' },
  { name: '夹击', text: '袭击前后两军，目标相同时追加一次合击。', kind: 'flank' },
  { name: '澄心', text: '解除全军眩晕、虚弱、灼烧与破甲。恢复全军，并护住最危急的友军。', kind: 'cleanse' },
  { name: '机弩', text: '连发三弩，每击锁定当前兵力最多者。最后一击使其破甲。', kind: 'ballista' },
  { name: '疑阵', text: '佯攻先锋，削弱其下一次攻击，同时以伏兵眩晕敌方后军。', kind: 'feint' },
  { name: '济世', text: '为兵力比例最低者恢复兵力并解除灼烧，再对当下最危急的一人施救。', kind: 'remedy' },
  { name: '涌潮', text: '涤去己方全军灼烧，水攻击敌全军。在雨天或渡口威力额外提升。', kind: 'flood' },
  { name: '擒将', text: '优先袭击中军，目标被眩晕、破甲或虚弱时追击一次。', kind: 'capture' },
  { name: '擂鼓', text: '使全军振奋并解除眩晕。为先锋施盾，挥军进击。', kind: 'drum' },
  { name: '逆刃', text: '斩击前军并给自己附加护盾。自身剩余兵力越少，斩击越强。', kind: 'fury' },
  { name: '观星', text: '预判兵力最多敌军的行动，消除其振奋并使其虚弱，救治最危急的友军。', kind: 'divine' },
  { name: '巡营', text: '保护先锋和后军，以盾击退敌军先锋。独守时只对自己施盾一次。', kind: 'patrol' },
  { name: '火矢', text: '火箭袭击后军并引燃。若目标已经着火，改为引爆残焰。雨中威力下降。', kind: 'brand' },
  { name: '横索', text: '用计困住行动最快的敌人，使其虚弱。雨中或渡口追加眩晕。', kind: 'snare' },
  {
    name: '碎壁',
    text: '重击护盾最多的敌人，目标有盾时伤害提高。命中后破甲，敌方无盾则砍向前军。',
    kind: 'shatter',
  },
  {
    name: '飞羽',
    text: '先射向行动最快的一人，再追射剩余兵力比例最低的一人。风中追加一次追射。',
    kind: 'falcon',
  },
  {
    name: '同袍',
    text: '为受损兵力最多的队友恢复兵力并解除虚弱。若其兵力原本不足一半，追加护盾。',
    kind: 'relief',
  },
  { name: '据险', text: '保护全军，随后撞击最前方的敌人。丘陵、要关和城池的护盾更强。', kind: 'rampart' },
  {
    name: '借势',
    text: '优先袭扰振奋中的敌人，解除其振奋，鼓舞己方兵力最多者。夺走振奋时威力大增。',
    kind: 'borrow',
  },
] as const
export type SkillKind = (typeof arts)[number]['kind']
const signatures = [
  '孤枪照夜 横槊断江 星落棋枰 朱弦竞渡 揽辔山河 赤潮千帆 裂天飞戟 月下离心 桃源春雨 江东铁壁 晦月藏锋 燕声动地',
  '银鞍逐雪 疾风临津 营火燎原 满月惊鸿 冰河遗计 虎踞横江 洛水微澜 木鸢流火 花信江南 笛语春深 胡笳远引 帷中暗局',
  '执戟危门 怒虎镇关 孤目烈志 穿林夜射 长驱直入 白檀生香 据垒千重 奇径绕山 白马踏浪 星汉长歌 隐机十二 寒鸦噬日',
  '陇上秋风 凤雏破阵 山阴设伏 子午尖锋 双弓竞烈 刃下藏书 锦帆夜渡 百创不折 江畔猛虎 榻上定策 临江护主 青鸾振羽',
  '酒池铁幕 北地盟誓 朔野飞霜 雷泽黄天 长风破垒 悬壶济世 山中幻术 西凉奔雷 歃血深盟 昭心踏雪 夜度阴平 蜀道落星',
]
  .join(' ')
  .split(' ')
const primary = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 5, 3, 2, 6, 16, 5, 8, 14, 16, 7, 17, 6, 11, 0, 15, 16, 9, 13,
  1, 4, 2, 14, 13, 5, 7, 6, 3, 2, 12, 17, 11, 16, 9, 1, 17, 4, 13, 10, 15, 8, 7, 12, 4, 10, 0, 2,
]
const schools: Record<Arm, number[]> = {
  骑: [6, 0, 12, 13, 1, 4],
  枪: [15, 11, 1, 3, 0, 6],
  盾: [9, 17, 11, 4, 15, 16],
  弓: [3, 2, 5, 7, 8, 10, 14, 16],
}
// Search and playback of reports written through v2.5 need the previous titles.
const colors = [
  '霜',
  '烈',
  '飞',
  '千',
  '凌',
  '苍',
  '残',
  '夜',
  '明',
  '惊',
  '照',
  '长',
  '晓',
  '破',
  '青',
  '逐',
  '玄',
  '云',
  '孤',
  '朔',
]
const nouns = [
  '箭',
  '河',
  '芒',
  '星',
  '霞',
  '沙',
  '涛',
  '雷',
  '钟',
  '刃',
  '岭',
  '风',
  '羽',
  '城',
  '雁',
  '影',
  '火',
  '山',
]
export const costumeNames = couture.flat()
export const costumeSeries: string[] = []
const wardrobeSeries =
  '龙吟 星阙 寒岚飞雪 丹枫烬火 灯映金阙 碧波晓渡 紫藤星夜 烟火上元 霜林如焰 桃雨春庭 关山月明 上元金樽 秋火王旗 露华春庭 雪关远行 金台夜宴 赤焰枫林 云山鹤影 翠竹幽焰 金狮赤霄 霜夜燃灯 紫夜星舟 金秋围猎 碧水晴川 赤月征尘 飞雪凤鸣'.split(
    ' ',
  )
export interface Hero {
  id: number
  name: string
  clan: Clan
  arm: Arm
  rarity: Rarity
  panel: string
  cell: number
  skill: string
  art: number
  atk: number
  def: number
  wit: number
  spd: number
  cost: number
  role: string
}
export const heroes: Hero[] = []
export const pastSkillNames: (string | undefined)[] = []
export const mix = (n: number) => {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return (n ^ (n >>> 16)) >>> 0
}
books.forEach((r, i) =>
  r.split(' ').forEach((entry, cell) => {
    const id = heroes.length,
      name = entry.slice(1, -1),
      clan = entry[0] as Clan,
      arm = entry.at(-1) as Arm
    const supplement = supplements[i - coreBooks]
    const variant = supplement?.entries[cell]
    costumeSeries[id] = supplement?.title ?? wardrobeSeries[i]
    const rarity: Rarity = variant?.[1] ?? (id < 60 ? 5 : id < 180 ? 4 : 3)
    const v = mix(id + 123),
      a = schools[arm],
      art = variant?.[3] ?? primary[id] ?? a[v % a.length]
    const physical = [0, 1, 3, 6, 11, 12, 13, 15, 17, 18, 20, 24, 26, 28, 31, 32, 34].includes(art),
      support = [8, 16, 9, 4, 19, 22, 25, 27, 33, 35].includes(art)
    const base = 22 + rarity * 8,
      spread = (n: number) => (v >>> n) % 15
    const atk = base + spread(0) + (physical ? 23 : 0) + (arm === '骑' ? 6 : 0)
    const def = base + spread(4) + (arm === '盾' ? 24 : arm === '枪' ? 15 : 5)
    const wit = base + spread(8) + (physical ? 0 : 26)
    const spd = base + spread(12) + (arm === '骑' ? 20 : arm === '弓' ? 14 : arm === '枪' ? 9 : 1)
    const skill = variant?.[2] ?? signatures[id] ?? fieldArts[name]
    if (id >= 60 && id < 360)
      pastSkillNames[id] = colors[id % 20] + nouns[Math.floor(id / 20)] + arts[art].name
    heroes.push({
      id,
      name,
      clan,
      arm,
      rarity,
      panel: backs[i],
      cell,
      skill,
      art,
      atk,
      def,
      wit,
      spd,
      cost: rarity - 1,
      role: support ? '辅佐' : arm === '盾' || art === 11 ? '坚守' : physical ? '骁勇' : '谋略',
    })
  }),
)
export const byName = Object.fromEntries(heroes.map((h) => [h.name, h.id])) as Record<string, number>
export const pools = [3, 4, 5].map((r) => heroes.filter((h) => h.rarity === r).map((h) => h.id))
export const links = [
  ['桃园故交', '刘备 关羽 张飞'],
  ['五虎扬威', '关羽 张飞 赵云 马超 黄忠'],
  ['卧龙凤雏', '诸葛亮 庞统 徐庶'],
  ['锦书相知', '诸葛亮 黄月英'],
  ['江东双璧', '周瑜 孙策 大乔 小乔'],
  ['虎父雄风', '孙坚 孙策 孙权 孙尚香'],
  ['五子骁将', '张辽 张郃 徐晃 乐进 于禁'],
  ['帐前双卫', '曹操 许褚 典韦'],
  ['邺下文心', '曹植 曹丕 甄宓 曹操'],
  ['夜话连环', '吕布 貂蝉 王允'],
  ['西凉铁骑', '马超 马腾 庞德 马岱'],
  ['高平陵影', '司马懿 司马昭 司马师 张春华'],
  ['黄天之誓', '张角 张宝 张梁'],
  ['共守长江', '周瑜 鲁肃 吕蒙 陆逊'],
  ['汉末清流', '卢植 朱儁 皇甫嵩'],
  ['定蜀之役', '姜维 钟会 邓艾'],
  ['凤鸣山河', '关银屏 张皇后 鲍三娘 马云禄'],
  ['襄阳知己', '司马徽 庞德公 黄承彦 诸葛亮 庞统'],
  ['济世苍生', '张仲景 华佗 皇甫谧'],
  ['百工巧思', '马钧 黄月英 诸葛亮'],
  ['青史丹书', '陈寿 韦昭 谯周'],
  ['白马连营', '公孙瓒 赵云 田豫'],
  ['旌出塞北', '轲比能 蹋顿 阎柔 牵招'],
  ['南山藤甲', '兀突骨 木鹿大王 朵思大王 孟获 祝融'],
  ['南中三洞', '金环三结 董荼那 阿会喃'],
  ['鸾书寄远', '蔡琰 蔡贞姬 蔡邕'],
  ['白绢藏诏', '董承 董贵人 刘协 伏寿'],
  ['荆襄继业', '蔡夫人 刘表 刘琦'],
  ['折节西来', '刘璋 张松 法正'],
  ['蜀汉后贤', '董厥 樊建 姜维 诸葛瞻'],
  ['南境孤臣', '吕凯 李恢'],
  ['夷陵并进', '冯习 张南 沙摩柯 刘备'],
  ['西川遗志', '黄崇 诸葛尚 诸葛瞻 张遵'],
  ['北伐节钺', '魏延 姜维 王平 廖化 张翼'],
  ['曹门虎骑', '曹纯 曹休 曹真 曹洪'],
  ['正始清谈', '王弼 何晏 夏侯玄'],
  ['襄樊坚壁', '曹仁 满宠 庞德 于禁'],
  ['淮南余烈', '文钦 文鸯 毌丘俭 诸葛诞'],
  ['勇冠江表', '太史慈 太史享 孙策'],
  ['白衣渡江', '吕蒙 陆逊 蒋钦 潘璋'],
  ['江表虎臣', '程普 韩当 黄盖 周泰 甘宁'],
  ['江东父子', '周处 周鲂'],
  ['江东诸陆', '陆逊 陆抗 陆景 陆晏 陆机'],
  ['东吴文枢', '张昭 张纮 顾雍 严畯 步骘'],
  ['公瑾遗风', '周瑜 周循 周胤 小乔'],
  ['琅琊诸葛', '诸葛亮 诸葛瑾 诸葛诞 诸葛恪'],
  ['关东义旗', '张邈 鲍信 桥瑁 王匡 袁绍'],
  ['乱世徐州', '陶谦 陈珪 陈登 糜竺'],
  ['洛阳飞骑', '吕布 高顺 张辽 曹性 陈宫'],
  ['云台旧梦', '管亥 张曼成 波才 程远志 邓茂'],
  ['卧牛故垒', '裴元绍 周仓 关羽'],
  ['竹林清韵', '嵇康 阮籍 山涛 向秀 刘伶 阮咸 王戎'],
  ['楼船渡江', '王濬 王浑 司马伷 杜预'],
  ['洛阳文采', '陆机 潘岳 左棻'],
  ['襄阳水师', '蔡瑁 张允 刘琮'],
  ['江夏旧交', '黄祖 黄射 苏飞 甘宁'],
  ['荆南四郡', '韩玄 赵范 金旋 刘度'],
  ['零陵上将', '刘度 刘贤 邢道荣'],
  ['淮南争衡', '袁术 张勋 桥蕤 纪灵'],
  ['潜山聚众', '雷薄 陈兰 梅成'],
  ['易京白马', '公孙瓒 公孙越 公孙范 严纲'],
  ['辽东公孙', '公孙度 公孙康 公孙渊 公孙恭'],
  ['西川四将', '张任 冷苞 邓贤 刘璝'],
  ['上庸疑云', '孟达 申耽 申仪 刘封'],
  ['衣带密谋', '王子服 董承 吉平'],
  ['江左兰蕙', '陆郁生 谢夫人 袁夫人 何姬'],
].map(([name, names]) => ({ name, members: names.split(' ').map((n) => byName[n]) }))
export function bonds(ids: number[]) {
  const team = ids.map((i) => heroes[i])
  const result = links.filter((l) => l.members.filter((i) => ids.includes(i)).length >= 2).map((l) => l.name)
  if (team.length === 3) {
    if (new Set(team.map((h) => h.clan)).size === 1) result.push(team[0].clan + '·同袍')
    if (new Set(team.map((h) => h.arm)).size === 3) result.push('诸兵协力')
    if (new Set(team.map((h) => h.arm)).size === 1) result.push('专阵精练')
  }
  return result
}
export const armEdge: Record<Arm, Arm> = { 枪: '骑', 骑: '弓', 弓: '盾', 盾: '枪' }
export const techniques = [
  { name: '无', text: '未携带兵书' },
  { name: '锋矢', text: '兵刃伤害提高 16%' },
  { name: '帷幄', text: '谋略与治疗效果提高 16%' },
  { name: '铁衣', text: '受到伤害降低 14%' },
  { name: '先登', text: '速度提高 22，首轮必定发动战法' },
  { name: '济军', text: '每轮开始恢复自身初始兵力的 4%' },
  { name: '火油', text: '全队攻城破坏增加 20 点，火攻无视降雨' },
  { name: '奇袭', text: '普攻优先攻击后军，暴击率额外提高 10%' },
  { name: '不屈', text: '每战首次受到致命打击时保留 15% 兵力' },
]
