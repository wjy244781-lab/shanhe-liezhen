import type { Player } from './types'
import { treasures, historyMark } from './treasures'

export const seasons = ['春', '夏', '秋', '冬'] as const
export type Atmosphere = 'rain' | 'gold' | 'snow' | 'stars' | 'firefly' | 'spray' | 'willow' | 'petal'
export type Raiment = { id: number; term: string; title: string; line: string; air: Atmosphere }
// Solar order is distinct from the stable numeric IDs in the player's roster.
export const calendar: Raiment[] = [
  { id: 8, term: '立春', title: '一川新柳', line: '柳条初绿，田畴上又有了炊烟。', air: 'willow' },
  { id: 21, term: '雨水', title: '听雨梨花', line: '阶前檐雨如弦，一曲琵琶动梨花。', air: 'rain' },
  { id: 0, term: '惊蛰', title: '青雷破晓', line: '一夜春雷，银枪挑开重云。', air: 'rain' },
  { id: 20, term: '春分', title: '双燕穿帘', line: '昼夜平分，双燕剪开半幅春光。', air: 'willow' },
  { id: 16, term: '清明', title: '疏雨过山', line: '春雨沾衣，回望山道尚有青烟。', air: 'rain' },
  { id: 7, term: '谷雨', title: '牡丹春信', line: '檐雨渐密，宫墙深处牡丹初绽。', air: 'rain' },
  { id: 3, term: '立夏', title: '流萤照弦', line: '荷风才起，满塘萤火照亮弓弦。', air: 'firefly' },
  { id: 19, term: '小满', title: '青轮引水', line: '水车缓转，新苗才灌满一半。', air: 'spray' },
  { id: 14, term: '芒种', title: '青简麦浪', line: '一卷军书摊开，麦浪已到山腰。', air: 'gold' },
  { id: 17, term: '夏至', title: '长日扬旌', line: '长日照大江，旌旗直到天边。', air: 'gold' },
  { id: 13, term: '小暑', title: '风过津梁', line: '急雨卷过断桥，铁骑踏水而来。', air: 'rain' },
  { id: 5, term: '大暑', title: '朱夏听潮', line: '七月潮高，长笛送楼船入海。', air: 'spray' },
  { id: 9, term: '立秋', title: '潮生金甲', line: '长风吹起芦花，铜虎一合便可扬帆。', air: 'gold' },
  { id: 18, term: '处暑', title: '晚荷映水', line: '夏意渐退，新荷映出一湖晚霞。', air: 'petal' },
  { id: 12, term: '白露', title: '银鞍凝露', line: '露珠缀满长草，白马昂首向东。', air: 'spray' },
  { id: 1, term: '秋分', title: '丹桂照关', line: '关上月圆，桂香沾了征衣。', air: 'gold' },
  { id: 22, term: '寒露', title: '胡笳雁声', line: '秋露渐寒，塞外归雁应胡笳。', air: 'gold' },
  { id: 6, term: '霜降', title: '玄霜啸戟', line: '戟刃映霜，白羽破开晨雾。', air: 'snow' },
  { id: 23, term: '立冬', title: '夜烛新霜', line: '烛下卷帙未收，窗外寒枝初白。', air: 'snow' },
  { id: 15, term: '小雪', title: '落羽穿云', line: '枫叶沾了薄雪，老将持弓待雁。', air: 'snow' },
  { id: 11, term: '大雪', title: '踏雪虎啸', line: '万山飞雪，一声断喝震长桥。', air: 'snow' },
  { id: 2, term: '冬至', title: '雪霁观辰', line: '长夜正深，星轨落在一柄羽扇上。', air: 'stars' },
  { id: 10, term: '小寒', title: '孤鹤封江', line: '孤鹤飞越冰河，棋子迟迟未落。', air: 'snow' },
  { id: 4, term: '大寒', title: '寒鸦裁雪', line: '寒鸦掠过霜雪，北地铁骑无声。', air: 'snow' },
]
export const raiment = (id: number) => calendar.find((x) => x.id === id)
const starCount = (p: Player) => treasures.reduce((sum, t) => sum + historyMark(p, t.id), 0)
const silkFromStars = (stars: number) => Math.min(calendar.length, Math.floor(stars / 2))
export const silkEarned = (p: Player) => silkFromStars(starCount(p))
export function silkWallet(p: Player) {
  const stars = starCount(p)
  const earned = silkFromStars(stars)
  const spent = calendar.reduce((n, look) => n + Number(!!p.roster[look.id]?.styles.includes('solar')), 0)
  return {
    earned,
    spent,
    available: earned - spent,
    stars,
    next: earned === calendar.length ? 0 : 2 - (stars % 2),
  }
}
export function validDress(id: number, style: string) {
  return style === 'paint' || style === 'ink' || style === 'foil' || (style === 'solar' && !!raiment(id))
}
