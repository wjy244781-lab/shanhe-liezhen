import { heroes, backs } from '../src/engine/roster.ts'
// This art direction list documents the subjects on each master sheet.
const ladies =
  '孙尚香 貂蝉 甄宓 黄月英 大乔 小乔 蔡琰 张春华 关银屏 祝融 马云禄 糜夫人 甘夫人 夏侯氏 星彩 鲍三娘 王异 郭女王 辛氏 东乡公主 步练师 孙鲁班 孙鲁育 孙寒华 董白 吕玲绮 邹氏 严夫人 何太后 伏寿 唐姬 王元姬 羊徽瑜 辛宪英 夏侯徽 贾南风 吴夫人 杜夫人 曹节 卞夫人 丁夫人 曹华 曹宪 吴国太 徐夫人 潘淑 全惠解 孙氏 樊氏 蔡夫人 董贵人 蔡贞姬 夏侯令女 清河公主 毛皇后 郭太后 滕芳兰 杨艳 杨芷 左棻'.split(
    ' ',
  )
const robes = {
  蜀: 'malachite green',
  魏: 'deep sapphire blue',
  吴: 'vermilion',
  群: 'smoky violet',
  晋: 'midnight teal',
  汉: 'imperial crimson',
}
const personal: Record<string, string> = {
  典韦: 'powerful bareheaded bald warrior with twin halberds',
  许褚: 'burly fierce broad faced bearded giant in tiger pelt',
  夏侯惇: 'stern bearded general with a black eyepatch',
  夏侯渊: 'sharp-eyed older archer general, magnificent heavy bow',
  徐晃: 'silver axe and white cloth turban, black beard',
  荀彧: 'elegant strategist holding a jade tablet, tall gauze cap',
  曹仁: 'defensive heavy dark steel helmet and high collar',
  张郃: 'handsome dashing gold-plumed helmet and red scarf',
  庞德: 'fearsome long moustache, white scarf, saber',
  曹丕: 'young cold haughty emperor, jade bead crown',
  荀攸: 'gentle scholar at night with a candle',
  贾诩: 'cunning elderly schemer with sharp nose and black hood',
  姜维: 'young elite general with bronze circlet, spear',
  庞统: 'wild clever scholar, messy short beard, straw hat',
  法正: 'fine-bearded sharp-eyed counsellor, dark red scarf',
  魏延: 'broad faced middle aged general in horned bronze helm',
  太史慈: 'robust handsome bowman pulling bowstring',
  吕蒙: 'military scholar, white headcloth, bamboo scroll',
  甘宁: 'bold laughing young pirate with bells and bandana',
  周泰: 'scarred face veteran with a heavy shield',
  孙坚: 'strong black beard, gold tiger helmet, red cloak',
  鲁肃: 'kind and refined minister in brocades under a pavilion',
  凌统: 'young athletic warrior with swept-back black hair',
  关银屏: 'beautiful determined adult female general in jade armor with a red tasselled halberd',
  董卓: 'huge fat tyrant with bushy whiskers and black crown',
  袁绍: 'haughty gold-armored aristocratic lord with refined beard',
  公孙瓒: 'white armored cavalry commander with silver cloak',
  张角: 'leader in yellow Taoist turban, long greying beard and lightning',
  皇甫嵩: 'old bronze armored marshal with vermilion plumes',
  华佗: 'kind elderly doctor carrying medicinal herbs',
  左慈: 'mystic white haired taoist with crane-feather whisk',
  马腾: 'broad warrior with fur-lined helmet, desert',
  司马师: 'stern noble with imperial hat and high purple collar',
  司马昭: 'ambitious young court commander with small trimmed pointed beard',
  邓艾: 'veteran in bronze helmet climbing snowy passes',
  钟会: 'clever young aristocratic general, handsome and ambitious',
  孟获: 'broad chested king in ornate tribal costume',
  祝融: 'valiant adult female leader with feather hairpins in copper armor',
  张角之弟: 'taoist',
  张宝: 'mystic in yellow turban, talisman',
  张梁: 'warrior with yellow bandana',
  于吉: 'white haired Daoist immortal',
  刘协: 'young adult emperor in beaded crown',
  刘宏: 'decadent emperor in beaded crown',
  刘辩: 'sad young adult in vermilion court robes',
  司马炎: 'bearded emperor in beaded crown',
  刘禅: 'round faced adult emperor, golden robes',
  黄盖: 'old bald warrior with white beard, flame',
  吕玲绮: 'adult woman warrior in black red armor with two long plumes',
  吴国太: 'dignified elderly matriarch in formal silk',
  何太后: 'majestic middle aged empress, golden phoenix headdress',
  董白: 'young adult noblewoman with black and purple hair ribbons',
}
const places =
  'snowy pines,amber sunset,temple,blazing embers,jade mountains,night moon,reed marsh,glowing lanterns,falling leaves,green bamboo,dawn fog,red flags'.split(
    ',',
  )
const officer =
  'bearded veteran in bronze helm,handsome young officer in silver scale armor,stern mustached commander with red plume,strong jawed warrior with swept hair,elderly captain with long white beard,clean-shaven general with cloth headband,heavy dark helmet and bushy beard,fierce unshaven soldier with fur collar'.split(
    ',',
  )
const scholar =
  'young court official with jade pin,scheming middle-aged scholar with scroll,old advisor in tall Han hat,elegant man with hand fan,civil official with beard and silk hat,handsome clean shaven nobleman in brocade robes,white haired minister in dark hat,thin mustached scribe'.split(
    ',',
  )
export const sets = Object.fromEntries(
  backs.map((n, i) => [
    n,
    heroes
      .filter((h) => h.panel === n)
      .map((h, j) => {
        const lady = ladies.includes(h.name)
        const role =
          personal[h.name] ??
          (lady
            ? h.arm === '骑' || h.arm === '枪'
              ? 'adult woman warrior in ornate armor'
              : 'adult court lady with ' +
                ['pearl', 'gold', 'jade', 'red blossom'][j % 4] +
                ' hairpin in ' +
                ['rose', 'gold brocade', 'violet', 'turquoise', 'white'][j % 5] +
                ' silk'
            : (h.arm === '弓' ? scholar : officer)[(j + i * 3) % 8])
        return (
          h.name +
          ' ' +
          role +
          (lady ? '' : ', ' + robes[h.clan] + ' accents') +
          ', ' +
          places[(j * 5 + i) % 12]
        )
      }),
  ]),
)
if (process.argv[1]?.endsWith('atlas.ts')) console.log(JSON.stringify(sets))
