import { hairpin } from './regalia'
import type { Costume } from './cast'
import {
  type Part,
  type V,
  type Paint,
  type Cut,
  PI,
  tau,
  sin,
  cos,
  unit,
  mix,
  gilt,
  silk,
  gem,
  tint,
  sides,
} from './loom'

const bell = (x: number) => Math.exp(-x * x)
const profile: Cut[] = [
  [0, 0.014, 0.023, 0.047],
  [0.008, 0.032, 0.048, 0.031],
  [0.03, 0.056, 0.069, 0.01],
  [0.064, 0.073, 0.082, 0.003],
  [0.102, 0.083, 0.093, -0.004],
  [0.139, 0.085, 0.097, -0.008],
  [0.176, 0.084, 0.094, -0.009],
  [0.203, 0.08, 0.086, -0.009],
  [0.23, 0.063, 0.067, -0.008],
  [0.249, 0.04, 0.041, -0.008],
  [0.256, 0.001, 0.002, -0.008],
]
function headShape(p: Part, d: Costume) {
  const girth = (d.heavy ? 1.065 : d.woman ? 0.929 : 1) * (1 + 0.021 * sin(d.id * 3))
  const jaw = d.woman ? -0.08 : d.heavy ? 0.11 : d.type === 3 ? 0.06 : 0
  const skin = d.type === 1 ? 0xb77451 : d.old ? 0xbc886a : d.woman ? 0xefa889 : 0xd7916b
  const eye = d.woman ? 0.122 : 0.121
  p.grid(
    p.low ? 54 : 84,
    p.low ? 39 : 61,
    { color: d.id === 1 ? 0xffcdbe : 0xffffff, tile: -2, gloss: 0.07 },
    (u, v) => {
      const a = (2 * u - 1) * PI,
        y = 0.256 * v
      let k = 1
      while (k < profile.length - 1 && profile[k][0] < y) k++
      const lo = profile[k - 1],
        hi = profile[k]
      const f = (y - lo[0]) / (hi[0] - lo[0])
      const radius = mix(lo[1], hi[1], f) * girth * (1 + jaw * bell((y - 0.044) / 0.032))
      const x = sin(a) * radius
      const e = cos(a)
      const ax = Math.abs(x) / girth
      const at = (a: number, b: number, w: number, h: number) => bell((ax - a) / w) * bell((y - b) / h)
      // Eye sockets, lids, brow ridge, cheekbones, the wings and tip of the
      // nose and the two lips all contribute to the silhouette in profile.
      const sculpt =
        -0.0062 * at(0.036, eye, 0.024, 0.012) +
        0.003 * at(0.037, eye, 0.012, 0.006) +
        0.0058 * at(0.036, eye + 0.016, 0.033, 0.01) +
        0.0051 * at(0.047, 0.094, 0.034, 0.017) +
        0.004 * at(0.007, 0.109, 0.015, 0.038) +
        0.01 * at(0, 0.103, 0.01, 0.029) +
        (d.woman ? 0.018 : 0.023) * at(0, 0.078, 0.011, 0.011) +
        0.007 * at(0.013, 0.077, 0.006, 0.007) -
        0.0026 * at(0.011, 0.071, 0.005, 0.003) +
        0.004 * at(0, 0.051, 0.031, 0.017) +
        0.0032 * at(0.005, 0.047, 0.017, 0.004) +
        0.0043 * at(0, 0.039, 0.017, 0.004) +
        0.004 * at(0, 0.017, 0.017, 0.008)
      const front = mix(lo[2], hi[2], f) * Math.sign(e) * Math.abs(e) ** (e > 0 ? 0.69 : 1)
      const z = front + mix(lo[3]!, hi[3]!, f) + sculpt * unit(e * 2.5)
      const t = unit(0.998 - y * (d.woman ? 5.89 : 5.75))
      return [x, y, z, 0.72 + 0.28 * unit(y * 31), 0.5 + x / (0.18 * girth), Math.max(0.025, t)]
    },
  )
  p.ball([0, 0.055, -0.011], [0.067 * girth, 0.057, 0.067], tint(skin, 0.688), 18)
  const hair = gilt(d.hair, -3, 0.2),
    edge = gilt(tint(d.hair, 1.75), -3, 0.26)
  for (const s of sides) {
    const x = 0.083 * s * girth
    p.ball([x, 0.097, -0.009], [0.013, 0.027, 0.016], skin)
    p.strand(
      [
        [x, 0.079, 0.002],
        [x * 1.09, 0.097, 0.004],
        [x * 1.09, 0.114, -0.001],
        [x, 0.121, -0.009],
      ],
      0.0038,
      tint(skin, 1.1),
    )
    if (d.woman || [375, 372, 42].includes(d.id)) {
      p.ball([x, 0.076, 0.006], [0.0048, 0.005, 0.005], gilt(d.accent), 8)
      p.bar([x, 0.076, 0.006], [x * 1.05, 0.038, 0.008], 0.00145, gilt(d.accent), 4)
      p.ball([x * 1.05, 0.033, 0.008], [0.0045, 0.011, 0.005], gem(d.flame), 8)
    }
  }
  if (d.hat === '髡') return
  // A fitted scalp sweeps the hairline down around both temples to the nape.
  function scalp(a: number, t: number, depth: number): V {
    const start = 0.009 + 0.19 * Math.max(0, cos(a * 0.753)) ** 1.27 - 0.008 * bell(a / 0.178)
    const y = mix(start, 0.274, t)
    const r = Math.sqrt(Math.max(0.0003, 1 - ((y - 0.145) / 0.13) ** 2)) + depth
    return [0.098 * r * sin(a) * girth, y, -0.014 + 0.116 * r * cos(a)]
  }
  p.grid(56, 17, hair, (u, v) =>
    scalp(
      (u - 0.5) * tau,
      v,
      ['巾', '相', '纶', '裘', '翎', '盔', '角', '帻'].includes(d.hat) ? -0.036 : 0.034,
    ),
  )
  const locks = ['巾', '相', '纶', '裘', '翎', '盔', '角', '帻'].includes(d.hat) ? 0 : p.low ? 17 : 30
  for (let i = 0; i < locks; i++) {
    const a = (i / locks - 0.5) * tau
    p.strand(
      [
        scalp(a, 0.002, 0.028),
        scalp(a + 0.075, 0.23, 0.049),
        scalp(a + 0.14, 0.58, 0.052),
        scalp(a + 0.35, 0.84, 0.061),
        [0.006, 0.257, -0.047],
      ],
      [0.002, 0.013, 0.014, 0.012, 0.003],
      i % 4 === 0 ? edge : hair,
      5,
      0.55,
      8,
    )
  }
  const loose = d.hat === '散' || d.hat === '菊' || d.hat === '束' || d.hat === '辫' || d.hat === '金'
  for (const s of sides) {
    p.strand(
      [
        [s * 0.051, 0.209, 0.07],
        [s * 0.079, 0.168, 0.046],
        [s * 0.083 * girth, 0.123, 0.024],
        [s * 0.082 * girth, 0.078, 0.023],
      ],
      [0.016, 0.013, 0.009, 0.002],
      hair,
      8,
    )
    if (loose) {
      for (let i = 0; i < (p.low ? 2 : 4); i++) {
        const shift = i * 0.003
        p.strand(
          [
            [s * (0.021 + i * 0.009), 0.199 + 0.002 * i, 0.077],
            [s * (0.071 + shift), 0.168, 0.066 - shift],
            [s * (0.086 + shift), 0.113 + 0.003 * i, 0.055],
            [s * (0.085 + shift * 3), 0.062, 0.07 - shift],
            [s * (0.072 + 0.006 * i), 0.027 - 0.012 * i, 0.077 - shift],
          ],
          [0.002, 0.006, 0.003, 0.002, 0.0002],
          { ...(i % 2 ? edge : hair), wind: 0.045 },
          4,
          0.45,
          10,
        )
      }
    }
  }
  if (d.longHair) {
    for (let i = 0; i < (p.low ? 7 : 12); i++) {
      const u = i / (p.low ? 6 : 11),
        x = (u - 0.5) * 0.127
      const h = d.hat === '束' ? 0.239 : 0.18
      const drop = d.woman ? 0.47 : 0.31
      const tail = (s: number) => -0.12 - 0.16 * s - 0.05 * sin(i)
      const braid = d.hat === '辫'
      const flow: Paint = { ...(i % 4 === 1 ? edge : hair), wind: 0.78 }
      p.strand(
        [
          [x * 0.4, h, -0.056],
          [x, 0.184, -0.151],
          [x * 1.56, 0.046, tail(0.45)],
          [x * 1.8 + 0.066, -0.097, tail(0.89)],
          [x * 2.1 + 0.155, -drop + 0.086 * cos(i), tail(1)],
        ],
        [0.022, 0.024, 0.025, 0.017, 0.00025],
        flow,
        6,
        0.55,
        11,
      )
      if (braid) p.ball([x, 0.18, -0.161], [0.012, 0.008, 0.015], gilt(d.accent), 7)
    }
  }
  if (d.id === 26) {
    p.disk([0.037, 0.121, 0.092], 0.026, 0.02, gilt(0x281c22, 7), 0.009)
    p.strand(
      [
        [-0.078, 0.168, 0.044],
        [-0.013, 0.14, 0.102],
        [0.049, 0.116, 0.093],
        [0.081, 0.094, 0.042],
      ],
      0.004,
      0x211b1e,
    )
  }
}
function whiskers(p: Part, d: Costume) {
  if (d.beard === '无') return
  const beard = gilt(d.hair, -3, 0.146),
    silver = gilt(tint(d.hair, 1.44), -3, 0.17)
  const length = { 髯: 0.307, 须: 0.125, 络: 0.055, 短: 0.046, 虬: 0.138, 仙: 0.221, 胡: 0.094 }[d.beard]
  const curl = d.beard === '虬'
  const broad = ['虬', '络', '髯', '仙', '胡'].includes(d.beard)
  const w = curl ? 0.074 : broad ? 0.063 : d.beard === '短' ? 0.047 : 0.032
  // Flatten the moustache into the philtrum with a finer, upswept outer edge.
  for (const s of sides) {
    const large = d.beard === '髯' || curl
    const k = large ? 0.0083 : 0.0055
    const end = d.beard === '须' ? 0.058 : large ? 0.062 : 0.047
    p.strand(
      [
        [0, 0.058, 0.089],
        [s * 0.013, 0.056, 0.091],
        [s * 0.028, 0.051, 0.087],
        [s * end * 0.75, 0.041, 0.08],
        [s * end * 0.93, large ? 0.028 : 0.021, 0.075],
        [s * end, large ? 0.026 : 0.018, 0.072],
      ],
      [0.004, k, k * 0.96, k * 0.65, k * 0.36, 0.00025],
      beard,
      7,
      0.77,
      10,
    )
    if (broad || d.beard === '短') {
      p.strand(
        [
          [s * 0.081, 0.106, 0.016],
          [s * 0.069, 0.067, 0.048],
          [s * 0.054, 0.027, 0.059],
          [s * 0.031, 0.006, 0.066],
        ],
        [0.005, broad ? 0.014 : 0.01, broad ? 0.021 : 0.015, 0.022],
        beard,
        7,
        0.8,
        8,
      )
    }
  }
  p.ball([0, 0.009, 0.07], [w, 0.025, 0.023], beard, 10)
  // A continuous undercoat follows the jaw. The finer locks share its
  // displacement field so they stay together when the blade catches the wind.
  const sweep = d.beard === '仙' ? 0.079 : d.beard === '髯' ? 0.061 : 0.026
  const shag = curl ? 0.009 : 0.0025
  const bend = (x: number, v: number, reach: number): V => {
    const y = v * reach
    const fullness = 1 + 0.21 * sin(PI * v) - 0.46 * v * v
    const root = 0.032 + x * x * (broad ? 0.012 : 0)
    const flank = 0.035 * x * x
    return [
      w * x * fullness + reach * 0.107 * v * v + shag * sin(7 * x + v * 8) * v,
      root - y - 0.032 * v,
      0.089 +
        sweep * (1 - Math.cos(v * 1.67)) +
        0.028 * Math.sin(v * 2.18) -
        flank * (1 - v * 0.6) +
        shag * sin(7 * x + v * 14) * v,
    ]
  }
  p.grid(p.low ? 16 : 24, 9, beard, (u, v) => {
    const q = u * 2 - 1
    const reach = length * (0.87 - 0.46 * q * q)
    const [x, y, z] = bend(q, v, reach)
    return [x, y, z + 0.004 * sin(PI * u), 0.58 + 0.24 * (1 - v), u, v, v * v * 0.58 * reach]
  })
  const n = p.low ? 11 : 18
  for (let i = 0; i < n; i++) {
    const q = (i / (n - 1)) * 2 - 1
    const reach = length * (0.994 - 0.435 * q * q + 0.075 * sin(i * 4.31))
    const stripe: V[] = []
    for (let j = 0; j <= 6; j++) {
      const t = j / 6
      const [x, y, z] = bend(q, t, reach)
      stripe.push([
        x + (0.004 * sin(i * 7 + t * 4) + 0.006 * t * cos(i * 3)) * t,
        y,
        z + 0.006 + 0.004 * sin(i * 5) * t,
      ])
    }
    const r = w * (p.low ? 0.149 : 0.102)
    p.strand(
      stripe,
      [r * 0.46, r * 1.12, r, r * 0.88, r * 0.56, r * 0.29, 0.0002],
      { ...(i % 5 === 2 ? silver : beard), wind: reach * 0.61 },
      5,
      0.7,
      9,
    )
  }
}
function crown(p: Part, d: Costume) {
  const { hat, accent, cape, metal, flame, hair } = d
  const gold = gilt(accent)
  const trim = gilt(accent, 8)
  const center = -0.033
  const back = hat === '束' ? -0.078 : center
  const plume = hat === '盔' || hat === '翎' || hat === '角'
  if (hat === '髡' || hat === '散') return
  if (hat === '笠') {
    p.lathe(
      [
        [0.206, 0.241, 0.238],
        [0.21, 0.242, 0.238],
        [0.253, 0.151, 0.14],
        [0.32, 0.035, 0.036],
        [0.326, 0.001, 0.001],
      ],
      silk(0xc58a4e, 6, 0, 6),
      34,
    )
    p.band(0.208, 0.244, 0.242, 0.008, gilt(0x563221))
    for (let i = 0; i < 20; i++)
      p.bar([0, 0.33, 0], [sin((i * PI) / 10) * 0.238, 0.209, cos((i * PI) / 10) * 0.238], 0.002, 0xdeb365, 4)
    return
  }
  if (hat === '巾' || hat === '帻' || hat === '裘' || hat === '辫') {
    const c = d.id === 28 || d.id === 41 ? 0xe6e0ce : d.id === 480 ? 0xe3a82d : cape
    if (hat !== '辫') {
      p.lathe(
        [
          [0.158, 0.094, 0.106, -0.008],
          [0.198, 0.102, 0.116, -0.011],
          [0.248, 0.093, 0.099, -0.024],
          [0.27, 0.066, 0.079, -0.043],
          [0.285, 0.001, 0.001, -0.062],
        ],
        silk(c, 6, 0, 3),
        24,
      )
    }
    p.band(0.176, 0.104, 0.119, hat === '裘' ? 0.054 : 0.03, silk(c, 2, 0, 3), -0.012, PI, 0, -0.012)
    p.band(0.162, 0.104, 0.12, 0.004, gold, -0.012, PI, 0, -0.009)
    if (hat === '裘')
      for (let i = 0; i < 28; i++) {
        const a = (i * tau) / 28
        p.ball(
          [sin(a) * 0.102, 0.181 + 0.005 * cos(9 * a), cos(a) * 0.118 - 0.01],
          [0.024, 0.035, 0.022],
          i % 3 === 0 ? 0xb2a299 : 0xddd3c4,
          7,
        )
      }
    for (const s of sides)
      p.strand(
        [
          [0, 0.181, -0.106],
          [s * 0.041, 0.126, -0.148],
          [s * 0.093, 0.023, -0.21],
          [s * 0.139, -0.071, -0.31],
        ],
        [0.021, 0.016, 0.014, 0.001],
        silk(c, 6, 0.85),
        5,
        0.24,
      )
  } else if (plume) {
    p.lathe(
      [
        [0.143, 0.098, 0.108, -0.006],
        [0.188, 0.11, 0.124, -0.004],
        [0.235, 0.096, 0.104, -0.018],
        [0.278, 0.059, 0.082, -0.021],
        [0.294, 0.001, 0.001, -0.018],
      ],
      hat === '翎' ? 0x241922 : gilt(metal, 4),
      28,
    )
    p.band(0.172, 0.108, 0.124, 0.026, trim, -0.006, PI, 0, -0.016)
    for (const s of sides) {
      if (hat !== '翎') {
        p.lathe(
          [
            [0.031, 0.125, 0.118, -0.011],
            [0.091, 0.108, 0.117, -0.012],
            [0.18, 0.105, 0.12, -0.012],
          ],
          gilt(metal, 4),
          10,
          1.12,
          s * 2.2,
        )
        p.band(0.033, 0.129, 0.119, 0.009, gold, -0.011, 1.1, s * 2.2)
        p.strand(
          [
            [s * 0.104, 0.031, 0.047],
            [s * 0.095, 0.111, 0.043],
            [s * 0.09, 0.179, 0.055],
            [s * 0.047, 0.26, 0.056],
            [0, 0.293, -0.014],
          ],
          0.006,
          gold,
        )
      }
      if (hat === '角')
        p.strand(
          [
            [s * 0.077, 0.215, 0.005],
            [s * 0.134, 0.234, 0.018],
            [s * 0.154, 0.277, 0.045],
            [s * 0.139, 0.331, 0.065],
          ],
          [0.023, 0.021, 0.012, 0.001],
          gilt(0xe9cfa3),
          9,
        )
      if (hat === '翎') {
        for (let i = 0; i < 5; i++) {
          const l = 0.336 + 0.008 * i
          p.strand(
            [
              [s * 0.038, 0.247, 0],
              [s * 0.105, l + 0.048, -0.017],
              [s * 0.224, l + 0.067, -0.067],
              [s * 0.32, l - 0.057, -0.147],
              [s * (0.38 + 0.012 * i), 0.034 + 0.025 * i, -0.302],
            ],
            [0.012, 0.019, 0.015, 0.009, 0.0003],
            silk(i % 2 ? 0xb2241a : 0x74132b, 6, 0.78),
            6,
            0.59,
            17,
          )
        }
        p.ball([s * 0.047, 0.264, 0.001], [0.028, 0.034, 0.025], gold)
      }
    }
    if (hat === '盔') {
      const c = d.id === 12 || d.id === 50 || d.id === 546 ? 0xf9e8db : cape
      for (let i = 0; i < (p.low ? 7 : 13); i++) {
        const x = sin(i * 4) * 0.049
        p.strand(
          [
            [0, 0.283, -0.015],
            [x * 0.5, 0.352, -0.06],
            [x, 0.355 + 0.04 * cos(i), -0.136],
            [x * 1.6, 0.248 + 0.046 * cos(i), -0.213],
            [x + 0.11, 0.084 + 0.064 * cos(i), -0.27],
          ],
          [0.013, 0.022, 0.023, 0.019, 0.001],
          silk(tint(c, 0.84 + 0.22 * cos(i)), 6, 0.63),
          5,
          0.72,
          11,
        )
      }
    }
    p.disk([0, 0.194, 0.117], 0.039, 0.051, gilt(accent, 0))
  } else if (hat === '纶' || hat === '相' || hat === '王' || hat === '珠') {
    const tall = hat === '纶' || hat === '相'
    const bottom = tall ? 0.174 : 0.223,
      top = tall ? 0.353 : 0.327
    const x = tall ? 0.096 : 0.053,
      z = tall ? 0.112 : 0.062,
      c = tall ? (hat === '纶' ? 0x293353 : 0x23202c) : 0x332838
    p.lathe(
      [
        [bottom, x, z, -0.009],
        [top - 0.053, x * 1.05, z * 1.05, -0.019],
        [top, x * 1.1, z * 1.07, -0.035],
        [top + 0.005, 0.001, 0.002, -0.035],
      ],
      silk(c, 6, 0, 3),
      tall ? 32 : 12,
    )
    p.band(bottom + 0.012, x + 0.006, z + 0.006, 0.024, trim, -0.009)
    p.band(top, x * 1.1 + 0.004, z * 1.07 + 0.005, 0.009, gold, -0.035)
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6
      p.bar(
        [x * sin(a), bottom, -0.009 + z * cos(a)],
        [x * 1.11 * sin(a), top, z * 1.08 * cos(a) - 0.035],
        0.0018,
        gold,
        4,
      )
    }
    if (hat === '珠' || hat === '王') {
      p.bar([-0.149, 0.27, 0], [0.149, 0.27, 0], 0.004, gold)
      if (hat === '珠') {
        p.lathe(
          [
            [0.321, 0.17, 0.19],
            [0.325, 0.18, 0.196],
            [0.335, 0.18, 0.196],
            [0.336, 0.001, 0.001],
          ],
          gilt(0x47312d, 2),
          4,
          PI,
          PI / 4,
        )
        for (const s of sides)
          for (let i = 0; i < 9; i++) {
            const x = s * 0.124,
              z = 0.134 - i * 0.033
            p.bar([x, 0.33, z], [x, 0.19 + 0.014 * cos(i), z], 0.001, gold, 4)
            p.ball([x, 0.19 + 0.014 * cos(i), z], [0.005, 0.006, 0.005], gem(flame), 6)
          }
      }
    }
  } else {
    const wide = d.woman ? 0.076 : 0.051
    p.ball([0, 0.265, back], [wide, 0.061, 0.066], gilt(hair, -1, 0.18))
    p.band(0.257, wide + 0.007, 0.072, 0.034, gilt(metal, 2), back)
    p.bar([-0.117, 0.263, back], [0.128, 0.27, back], 0.004, gold)
    p.ball([0.128, 0.27, back], [0.009, 0.009, 0.011], gem(flame), 8)
    if (hat === '菊' || hat === '凤') {
      for (const s of sides) {
        for (let i = 0; i < 3; i++) {
          const x = s * (0.068 + 0.017 * i),
            y = 0.229 - 0.013 * i
          const c = hat === '菊' && i % 2 === 0 ? tint(cape, 1.65) : accent
          for (let j = 0; j < 6; j++) {
            const a = (j * PI) / 3
            p.ball(
              [x + 0.014 * cos(a), y + 0.016 * sin(a), 0.034 - i * 0.023],
              [0.009, 0.012, 0.006],
              gilt(c, -1, 0.45),
              6,
            )
          }
          p.ball([x, y, 0.04 - i * 0.023], [0.007, 0.007, 0.005], gem(flame), 8)
          p.bar([x, y, 0.013 - i * 0.024], [x, 0.102 - i * 0.032, 0.007 - i * 0.024], 0.0014, gold, 4)
          p.ball([x, 0.1 - i * 0.032, 0.007 - i * 0.024], [0.004, 0.01, 0.005], gem(flame), 6)
        }
      }
    }
  }
  if (!['裘', '辫', '巾', '帻', '相', '纶'].includes(hat)) {
    const y = plume ? 0.194 : 0.242,
      z = plume ? 0.133 : 0.077
    for (const s of sides) {
      p.strand(
        [
          [0, y - 0.02, z],
          [s * 0.028, y + 0.017, z - 0.007],
          [s * 0.048, y + 0.027, z - 0.021],
          [s * 0.071, y + 0.074, z - 0.053],
        ],
        [0.004, 0.014, 0.009, 0.0004],
        gold,
        7,
        0.49,
      )
      p.strand(
        [
          [0, y - 0.008, z],
          [s * 0.036, y, z - 0.003],
          [s * 0.063, y + 0.019, z - 0.034],
          [s * 0.089, y + 0.044, z - 0.056],
        ],
        [0.004, 0.009, 0.006, 0.0004],
        gold,
        6,
        0.57,
      )
    }
    p.disk([0, y, z], 0.014, 0.024, gold, 0.004)
    p.ball([0, y, z + 0.004], [0.008, 0.014, 0.007], gem(flame), 9)
  } else if (hat !== '裘') {
    p.disk([0, 0.174, 0.109], 0.016, 0.016, gilt(accent, 3), 0.006, 14)
  }
}
export function sculptHead(p: Part, d: Costume) {
  headShape(p, d)
  whiskers(p, d)
  crown(p, d)
  hairpin(p, d)
}
