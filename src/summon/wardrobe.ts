import { adorn, overarm } from './regalia'
import type { Costume } from './cast'
import {
  type Part,
  type Side,
  type V,
  type Cut,
  type Paint,
  PI,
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
const midnight = 0x17182a
export function medallion(p: Part, [x, y, z]: V, r: number, d: Costume, ornament: number, jewel = false) {
  const gold = gilt(d.accent)
  p.disk([x, y, z], r, r, gilt(d.accent, ornament, 0.68), r * 0.22)
  p.ring([x, y, z + 0.002], r, r, r * 0.057, gold)
  p.ring([x, y, z], r * 1.11, r * 1.11, r * 0.049, gilt(d.metal))
  if (jewel) {
    p.disk([x, y, z + r * 0.24], r * 0.29, r * 0.36, gilt(0x35252b), r * 0.04, 10)
    p.ball([x, y, z + r * 0.28], [r * 0.2, r * 0.27, r * 0.15], gem(d.flame), 9)
  }
}
function mantle(p: Part, d: Costume) {
  const { cape, accent, width } = d
  const ends = d.mage || d.lord ? 1.29 : d.woman ? 1.13 : 1.19
  // Curved pleats overlap the nape. The hems move in the same wind field as
  // the ribbons and hair. Weights stay at zero around the shoulder fastenings.
  function cut(start: number, end: number, material: Paint, depth = 0) {
    p.grid(p.low ? 30 : 48, start === 0 ? (p.low ? 14 : 24) : 3, material, (u, t) => {
      const v = mix(start, end, t),
        s = (u - 0.5) * 2
      const b = 0.11 * sin(s * PI * 3 + v * 3)
      const pleat = cos(s * PI * 6 + 0.6 * v) * 0.032 + sin(s * PI * 9 - v) * 0.012
      const x = s * (0.232 * width + 0.52 * Math.sqrt(v)) + 0.2 * v * v + 0.055 * v * cos(s * 9)
      const y = 0.537 - ends * v + 0.15 * s * s * v + b * v * 0.31
      const z =
        -0.116 + 0.081 * s * s - 0.46 * v - 0.19 * v * v + 0.07 * sin(v * 7 + s) - pleat * (0.45 + v) - depth
      return [x, y, z, 0.87 + pleat * 4.2 - 0.2 * (1 - unit(v * 5)), u, t, v * v * (1 + 0.47 * s * s)]
    })
  }
  cut(0, 0.924, silk(cape, 6, 1, 3))
  cut(0.924, 0.966, gilt(accent, 9, 0.44))
  cut(0.966, 0.987, silk(tint(cape, 0.6), 8))
  cut(0.987, 1, gilt(accent, -1, 0.39))
  for (const s of sides) {
    p.strand(
      [
        [s * 0.115, 0.557, -0.004],
        [s * 0.208, 0.519, 0.037],
        [s * 0.246, 0.421, -0.047],
        [s * 0.318, 0.22, -0.156],
        [s * 0.445, -0.017, -0.32],
        [s * 0.756, -0.267, -0.546],
      ],
      [0.044, 0.045, 0.03, 0.032, 0.026, 0.001],
      silk(cape, 2, 1.1),
      6,
      0.43,
      16,
    )
  }
}
function surcoat(p: Part, d: Costume) {
  const { cape, coat, metal, accent, width: w } = d
  const long = d.mage || d.lord
  const skirtLength = long ? 0.921 : d.woman ? 0.44 : 0.413
  const field = long ? silk(coat, 6, 0, 4) : { ...gilt(metal, d.id % 2 ? 4 : 1, 0.62), repeat: 5 }
  const panels = p.low ? 32 : 48
  function cloth(top: number, bottom: number, paint: Paint, halfAngle = PI, offset = 0, push = 0) {
    const slices = Math.max(2, Math.round(12 * (bottom - top)))
    p.grid(Math.max(6, Math.ceil((halfAngle / PI) * panels)), slices, paint, (u, t) => {
      const a = offset + (u - 0.5) * 2 * halfAngle,
        v = mix(top, bottom, t)
      const f = 0.014 * cos(a * 12 + v) + 0.009 * sin(a * 7 - v * 0.6)
      const gap = long ? 0.072 * v * v * cos(a * 2 + 1) : 0.024 * v * cos(a * 5)
      const x = (w * 0.174 + v * (long ? 0.265 : 0.123) + f + push) * sin(a)
      const y = 0.129 - v * skirtLength + gap
      const z = -v * 0.065 + (w * 0.142 + v * (long ? 0.269 : 0.119) + f + push) * cos(a)
      return [x, y, z, 0.901 + f * 6, u, t, (long ? 0.38 : 0.08) * v * v]
    })
  }
  cloth(0, 0.925, field)
  cloth(0.925, 0.968, { ...gilt(accent, 8, 0.59), repeat: 4 })
  cloth(0.968, 1, silk(cape, 2))
  for (const s of sides) {
    cloth(0.02, 0.99, silk(cape, 2), 0.41, 1.28 * s, 0.009)
    cloth(0.88, 0.947, gilt(accent, 9, 0.41), 0.413, 1.28 * s, 0.013)
    cloth(0.972, 0.989, gilt(accent), 0.414, 1.28 * s, 0.014)
    cloth(0.02, 0.95, gilt(accent), 0.012, 0.87 * s, 0.017)
  }
  // Central hanging apron and inlaid emblem.
  const apron = d.mage ? 0.827 : 0.56
  function flap(t0: number, t1: number, m: Paint, widen: number, extra = 0) {
    p.grid(12, Math.max(2, Math.round((t1 - t0) * 14)), m, (u, t) => {
      const s = 2 * u - 1,
        v = mix(t0, t1, t)
      return [
        s * (0.075 + 0.054 * v) * widen + 0.036 * sin(v * 4) * v,
        0.123 - v * apron + 0.052 * v ** 4 * Math.abs(s),
        0.17 * w + 0.211 * v - 0.022 * s * s + cos(s * 8 + v * 4) * 0.004 + extra,
        0.92 + 0.08 * cos(s * 8),
        u,
        t,
        v * v * 0.31,
      ]
    })
  }
  flap(0, 1, gilt(accent, 8, 0.55), 1)
  flap(0, 0.969, silk(cape, 6), 0.918, 0.005)
  flap(0.125, 0.486, gilt(accent, d.woman ? 5 : 3, 0.53), 0.824, 0.009)
  flap(0.825, 0.895, gilt(accent, 9, 0.58), 0.89, 0.01)
}
export function dress(p: Part, d: Costume) {
  const { width: w, cape, coat, metal, accent, woman } = d
  const lord = d.mage || d.lord
  const gold = gilt(accent)
  mantle(p, d)
  surcoat(p, d)
  const neck = d.woman ? 0xe7a47c : d.heavy ? 0xb57455 : 0xd0906b
  p.grid(24, 8, neck, (u, v) => {
    const a = (u - 0.5) * 2 * PI
    const curve = 0.051 + (1 - v) ** 3 * 0.079
    return [curve * sin(a), 0.5 + 0.154 * v, 0.01 + curve * cos(a) + v * 0.006, 0.34 + 0.47 * sin(v * PI)]
  })
  p.lathe(
    [
      [0.473, 0.172 * w, 0.113],
      [0.55, 0.118 * w, 0.112],
      [0.59, 0.083, 0.092],
      [0.595, 0.063, 0.07],
    ],
    silk(cape, 2, 0, 2),
    28,
    PI,
    0,
    -0.029,
  )
  p.band(0.584, 0.094, 0.096, 0.01, gilt(accent, 8, 0.34), 0, PI, 0, -0.034)
  const armor: Cut[] = [
    [-0.02, 0.177 * w, 0.128],
    [0.12, 0.147 * w, 0.108],
    [0.223, 0.15 * w, 0.11],
    [0.334, 0.189 * w, 0.135, 0.009],
    [0.406, 0.208 * w, 0.137, 0.006],
    [0.47, 0.221 * w, 0.12],
    [0.503, 0.19 * w, 0.099],
    [0.545, 0.094 * w, 0.081],
    [0.55, 0.066, 0.066],
  ]
  p.lathe(armor, silk(coat, 6, 0, 3), 36)
  if (!lord) {
    p.lathe(
      [
        [0.13, 0.16 * w, 0.13],
        [0.219, 0.168 * w, 0.126],
        [0.279, 0.18 * w, 0.131],
        [0.368, 0.218 * w, 0.154, 0.011],
        [0.425, 0.224 * w, 0.146, 0.006],
        [0.49, 0.216 * w, 0.125],
        [0.532, 0.14 * w, 0.106],
        [0.536, 0.075, 0.061],
      ],
      { ...gilt(metal, d.id % 2 ? 1 : 4, 0.57), repeat: 4 },
      40,
    )
    for (let j = 0; j < 3; j++) {
      const x = [0.178, 0.187, 0.204][j] * w,
        z = [0.134, 0.146, 0.157][j]
      p.band(0.217 + j * 0.043, x, z, 0.012, gold, 0, 1.76, 0, -0.026)
    }
    p.band(0.482, 0.23 * w, 0.138, 0.035, { ...gilt(accent, 9, 0.62), repeat: 3 }, 0, 1.55, 0, -0.052)
    p.band(0.506, 0.211 * w, 0.129, 0.009, gold, 0, 1.61, 0, -0.056)
    for (const s of sides) {
      p.strand(
        [
          [s * 0.06, 0.463, 0.126],
          [s * 0.15 * w, 0.406, 0.13],
          [s * 0.204 * w, 0.36, 0.073],
          [s * 0.148 * w, 0.251, 0.088],
          [s * 0.134 * w, 0.19, 0.086],
        ],
        [0.023, 0.027, 0.023, 0.019, 0.012],
        gilt(tint(metal, 0.58), 2),
        7,
        0.56,
      )
      p.strand(
        [
          [s * 0.061, 0.465, 0.14],
          [s * 0.146 * w, 0.41, 0.142],
          [s * 0.193 * w, 0.354, 0.093],
          [s * 0.138 * w, 0.251, 0.102],
          [s * 0.134 * w, 0.19, 0.101],
        ],
        0.005,
        gold,
      )
      for (let i = 0; i < 4; i++) {
        const x = s * (0.074 + 0.023 * i) * w
        p.strand(
          [
            [x * 0.9, 0.363, 0.173 - 0.01 * i],
            [x, 0.359 + i * 0.017, 0.172 - 0.009 * i],
            [x * 1.18, 0.401 + i * 0.014, 0.154 - 0.014 * i],
          ],
          [0.006, 0.016, 0.001],
          gilt(accent),
          6,
          0.48,
          6,
        )
      }
    }
    medallion(p, [0, 0.362, 0.167], 0.083 * w, d, woman ? 5 : [3, 0, 7][d.id % 3])
  } else {
    for (const s of sides) {
      const lift = s < 0 ? 0.015 : 0
      const lapel: V[] = [
        [s * 0.12, 0.54, 0.047],
        [s * 0.115, 0.478, 0.106 + lift],
        [s * 0.058, 0.421, 0.145 + lift],
        [-s * 0.045, 0.333, 0.159 + lift],
        [-s * 0.112, 0.216, 0.119 + lift],
        [-s * 0.136, 0.13, 0.072],
      ]
      p.strand(lapel, [0.061, 0.05, 0.046, 0.044, 0.038, 0.026], silk(cape, 2), 8, 0.35, 13)
      for (const dir of sides)
        p.strand(
          lapel.map(([x, y, z]): V => [x + 0.037 * dir, y, z + 0.011]),
          0.004,
          gold,
          5,
        )
      p.strand(
        [
          [s * 0.139, 0.486, 0.077],
          [s * 0.181, 0.421, 0.084],
          [s * 0.184, 0.338, 0.051],
          [s * 0.134, 0.164, 0.071],
        ],
        [0.027, 0.025, 0.021, 0.023],
        gilt(accent, 2, 0.41),
        6,
        0.43,
      )
    }
    medallion(p, [0.079, 0.432, 0.159], 0.046, d, d.woman ? 5 : 3, true)
  }
  // Woven collar, corded shoulder fastenings and lamellar belt.
  p.lathe(
    [
      [0.468, 0.161 * w, 0.146],
      [0.511, 0.137 * w, 0.131],
      [0.547, 0.102, 0.115],
      [0.571, 0.084, 0.089],
      [0.573, 0.061, 0.057],
    ],
    silk(cape, 6, 0, 2),
    32,
    PI,
    0,
    -0.017,
  )
  p.band(0.524, 0.135 * w, 0.134, 0.017, { ...gilt(accent, 9, 0.36), repeat: 3 }, 0, PI, 0, -0.021)
  if (d.id === 0 || d.id === 12 || d.id === 47 || d.id === 599) {
    for (let k = 0; k < 3; k++) {
      const c = k === 0 ? 0xd6dce0 : tint(cape, 1.3 - 0.17 * k)
      p.strand(
        [
          [-0.182 * w, 0.524 + k * 0.007, 0],
          [-0.113, 0.496 + k * 0.019, 0.112],
          [-0.041, 0.465 + k * 0.022, 0.147],
          [0.105, 0.51 + k * 0.017, 0.127],
          [0.218 * w, 0.514 + k * 0.022, -0.023],
        ],
        [0.036, 0.03, 0.029, 0.032, 0.04],
        silk(c, 6),
        8,
        0.68,
        13,
      )
    }
    for (let i = 0; i < 2; i++) {
      p.strand(
        [
          [0.086, 0.549, -0.067],
          [0.271, 0.584, -0.152],
          [0.44, 0.553, -0.223],
          [0.66, 0.529 + i * 0.093, -0.332],
          [0.863, 0.642 - i * 0.128, -0.513],
        ],
        [0.034, 0.045, 0.044, 0.031, 0.003],
        silk(i ? coat : cape, 2, 1.05),
        6,
        0.3,
        15,
      )
    }
  }
  p.band(0.119, 0.181 * w, 0.15, 0.094, gilt(0x3b2222, 8, 0.24))
  for (const y of [0.08, 0.154]) p.band(y, 0.183 * w, 0.152, 0.012, gold)
  for (const s of sides) {
    for (let i = 1; i <= 4; i++) {
      const a = i * 0.343
      p.band(0.117, 0.187 * w, 0.156, 0.052, gilt(metal, 7), 0, 0.141, a * s)
    }
    p.strand(
      [
        [s * 0.05, 0.129, 0.156],
        [s * 0.127 * w, 0.078, 0.139],
        [s * 0.18 * w, 0.052, 0.079],
        [s * 0.202 * w, 0.098, -0.019],
      ],
      0.009,
      gilt(accent, -1, 0.59),
    )
    p.ball([s * 0.161 * w, 0.069, 0.126], [0.015, 0.019, 0.015], gem(d.flame), 9)
    p.strand(
      [
        [s * 0.154 * w, 0.076, 0.126],
        [s * 0.166 * w, -0.017, 0.164],
        [s * 0.199 * w, -0.107, 0.198],
        [s * 0.213 * w, -0.251, 0.195],
      ],
      [0.006, 0.011, 0.017, 0.009],
      silk(cape, 6, 0.115),
    )
  }
  medallion(p, [0, 0.116, 0.164], 0.052 * w, d, 7, true)
  adorn(p, d)
}

export function sleeves(bicep: Part, fore: Part, d: Costume, s: Side) {
  const { cape, coat, metal, accent } = d
  const gauntlet = gilt(metal, 4, 0.62)
  overarm(bicep, d, s)
  const soft = d.mage || d.lord
  const w = d.woman ? 0.83 : d.heavy ? 1.09 : 1
  const gold = gilt(accent)
  bicep.ball([0, -0.022, 0], [0.099 * w, 0.094, 0.102 * w], silk(cape, 6))
  bicep.lathe(
    [
      [-0.344, 0.06 * w, 0.063 * w],
      [-0.298, 0.078 * w, 0.074 * w],
      [-0.274, 0.085 * w, 0.081 * w],
      [-0.25, 0.072 * w, 0.07 * w],
      [-0.155, 0.097 * w, 0.098 * w],
      [-0.025, 0.094 * w, 0.099 * w],
    ],
    silk(soft ? coat : cape, 6, 0, 3),
  )
  bicep.band(-0.254, 0.081 * w, 0.082 * w, 0.031, gilt(accent, 8, 0.28))
  bicep.ball([0, -0.314, 0], [0.063 * w, 0.064 * w, 0.063 * w], silk(coat, 6))
  if (!soft) {
    for (let k = 0; k < 3; k++) {
      const r = (0.141 - k * 0.014) * w,
        y = -0.088 - k * 0.055
      bicep.lathe(
        [
          [y, r, r, 0, s * 0.012],
          [y + 0.022, r - 0.003, r - 0.005, 0, s * 0.01],
          [y + 0.09, r * 0.745, r * 0.76, 0, s * 0.006],
        ],
        { ...gilt(metal, k ? 4 : 1, 0.7), repeat: 3 },
        24,
        PI,
        0,
        -0.008,
      )
      bicep.band(y + 0.007, r + 0.007, r + 0.003, 0.016, gold, 0, PI, 0, -0.009)
    }
    bicep.lathe(
      [
        [-0.074, 0.139 * w, 0.151 * w],
        [-0.018, 0.146 * w, 0.147 * w],
        [0.051, 0.124 * w, 0.126 * w],
        [0.095, 0.087 * w, 0.091 * w],
        [0.103, 0.028 * w, 0.052 * w],
        [0.104, 0.001, 0.001],
      ],
      gilt(metal, 2),
      28,
    )
    bicep.band(-0.048, 0.15 * w, 0.155 * w, 0.026, { ...gilt(accent, 9), repeat: 4 }, 0, PI, 0, -0.025)
    bicep.band(0.028, 0.139 * w, 0.144 * w, 0.01, gold, 0, PI, 0, 0.011)
    const z = 0.147 * w
    bicep.disk(
      [s * 0.025, -0.011, z],
      0.083 * w,
      0.074 * w,
      gilt(d.id === 0 && !d.crest ? 0xecf4fe : accent, d.woman ? 5 : d.crest === '龙' ? 3 : 0, 0.65),
      0.035,
    )
    bicep.ring([s * 0.025, -0.011, z], 0.084 * w, 0.075 * w, 0.006, gold)
    for (let i = 0; i < (d.id === 6 || d.id === 0 ? 3 : 2); i++) {
      const length = d.id === 6 || d.id === 11 ? 1 : d.weapon === '弓' ? 0.19 : 0.46
      const y = 0.046 - i * 0.021
      bicep.strand(
        [
          [s * 0.03, y, z - 0.01],
          [s * 0.086 * w, y + 0.012, 0.122 * w],
          [s * 0.15 * w, y + 0.052 - i * 0.019, 0.064 * w],
          [s * (0.18 - 0.007 * i) * w, y + (0.123 - i * 0.05) * length, 0],
        ],
        [0.01, 0.033, 0.022, 0.0008],
        i === 0 ? gold : gilt(metal, 2),
        7,
        0.61,
      )
    }
  } else {
    bicep.band(-0.073, 0.11 * w, 0.11 * w, 0.065, { ...gilt(accent, 2, 0.41), repeat: 3 })
    bicep.band(-0.115, 0.106 * w, 0.106 * w, 0.015, gold)
    medallion(bicep, [0, -0.052, 0.101 * w], 0.042, d, d.woman ? 5 : 3)
  }
  fore.ball([0, -0.289, 0], [0.045 * w, 0.052, 0.045 * w], leatherTone(d))
  fore.lathe(
    [
      [-0.296, 0.039 * w, 0.04 * w],
      [-0.21, 0.048 * w, 0.051 * w],
      [-0.116, 0.071 * w, 0.069 * w],
      [-0.066, 0.078 * w, 0.074 * w],
      [0, 0.062 * w, 0.061 * w],
    ],
    soft ? silk(coat, 6) : gauntlet,
  )
  if (soft) {
    fore.lathe(
      [
        [-0.264, 0.114 * w, 0.115 * w],
        [-0.191, 0.136 * w, 0.128 * w, 0, -s * 0.017],
        [-0.071, 0.114 * w, 0.114 * w, 0, -s * 0.015],
        [-0.012, 0.087 * w, 0.086 * w],
      ],
      silk(coat, 2, 0, 2),
    )
    fore.band(-0.24, 0.131 * w, 0.126 * w, 0.036, { ...gilt(accent, 8, 0.35), repeat: 3 })
    fore.band(-0.214, 0.135 * w, 0.129 * w, 0.009, gold)
    fore.lathe(
      [
        [-0.266, 0.119 * w, 0.118 * w],
        [-0.265, 0.034, 0.034],
      ],
      silk(cape, 2),
    )
  } else {
    fore.band(-0.078, 0.084 * w, 0.084 * w, 0.031, { ...gilt(accent, 9), repeat: 3 })
    fore.band(-0.223, 0.059 * w, 0.058 * w, 0.021, gold)
    fore.band(-0.26, 0.054 * w, 0.053 * w, 0.018, gilt(accent, 8))
    for (const dir of sides)
      fore.strand(
        [
          [dir * 0.044, -0.083, 0.068 * w],
          [dir * 0.028, -0.176, 0.064 * w],
          [0, -0.225, 0.054 * w],
        ],
        [0.008, 0.005, 0.002],
        gold,
      )
    fore.disk([0, -0.145, 0.07 * w], 0.032, 0.052, gilt(accent, 7), 0.009)
  }
}
// A closed grip winds four finger segments around the handle axis. Thumb and
// fingertips sit in front of the shaft, with the heel of the hand behind it.
const leatherTone = (d: Costume) => (d.woman ? 0xf0b79a : d.type === 1 ? 0xab6548 : 0xd59069)
export function hand(p: Part, d: Costume, s: Side, open: boolean) {
  const leather = leatherTone(d)
  const g = d.mage || d.lord ? leather : 0x593734
  p.ball([s * 0.013, 0, -0.022], [0.042, 0.053, 0.034], g)
  p.ball([s * 0.037, -0.003, -0.004], [0.024, 0.049, 0.026], g)
  if (!d.mage && !d.lord) p.disk([s * 0.016, 0.002, -0.053], 0.031, 0.034, gilt(d.metal, 7), -0.01, 12)
  for (let i = 0; i < 4; i++) {
    const y = 0.032 - i * 0.02,
      r = 0.012 - i * 0.00056
    const path: V[] = open
      ? [
          [s * 0.033, y, -0.014],
          [s * 0.024, y, 0.026],
          [s * 0.019, y * 1.1, 0.05 - 0.005 * i],
          [-s * 0.008, y * 1.12, 0.059 - 0.007 * i],
        ]
      : [
          [s * 0.038, y, 0],
          [s * 0.023, y, 0.024],
          [-s * 0.012, y, 0.027],
          [-s * 0.024, y, 0.013],
        ]
    p.strand(path, [r, r, r * 0.94, r * 0.77], leather, 7, 0.97, 6)
    p.ball(path[3], [0.008, 0.008, 0.009], leather, 6)
    if (!open && i === 1) p.ball([s * 0.014, y, 0.028], [0.009, 0.011, 0.004], gilt(d.accent), 7)
  }
  p.strand(
    [
      [-s * 0.009, 0.011, -0.026],
      [-s * 0.033, 0.046, -0.002],
      [-s * 0.03, 0.043, 0.021],
      [-s * 0.017, 0.026, 0.036],
    ],
    [0.024, 0.018, 0.015, 0.012],
    leather,
    7,
    0.95,
    7,
  )
  p.ball([-s * 0.018, 0.024, 0.036], [0.011, 0.012, 0.011], leather, 7)
}
export function boots(thigh: Part, shin: Part, foot: Part, d: Costume) {
  const { cape, coat, metal, accent } = d,
    w = d.woman ? 0.84 : d.heavy ? 1.13 : 1
  const gold = gilt(accent),
    leather = gilt(tint(coat, 0.53), 6, 0.25)
  if (!d.mage && !d.lord) {
    thigh.lathe(
      [
        [-0.461, 0.079 * w, 0.075 * w],
        [-0.381, 0.084 * w, 0.089 * w],
        [-0.248, 0.092 * w, 0.106 * w],
        [-0.08, 0.109 * w, 0.115 * w],
        [0, 0.09, 0.102],
      ],
      silk(tint(coat, 0.69), 6),
    )
    shin.ball([0, 0.002, 0], [0.084 * w, 0.089, 0.091 * w], leather)
    shin.lathe(
      [
        [-0.453, 0.051 * w, 0.059],
        [-0.3, 0.064 * w, 0.068],
        [-0.144, 0.08 * w, 0.088],
        [-0.046, 0.081 * w, 0.078],
        [0, 0.061 * w, 0.06],
      ],
      leather,
    )
    shin.lathe(
      [
        [-0.377, 0.064 * w, 0.069],
        [-0.304, 0.072 * w, 0.074],
        [-0.143, 0.089 * w, 0.091],
        [-0.089, 0.091 * w, 0.088],
      ],
      { ...gilt(metal, 4, 0.56), repeat: 3 },
      20,
      1.83,
    )
    for (const y of [-0.365, -0.315, -0.117])
      shin.band(y, (0.089 + y * 0.067 + 0.006) * w, 0.093 + y * 0.062, 0.018, gold)
    shin.band(-0.126, 0.097 * w, 0.093, 0.041, { ...gilt(accent, 9), repeat: 3 })
    shin.disk([0, -0.016, 0.078], 0.08 * w, 0.095, gilt(metal, 0), 0.027)
    shin.ring([0, -0.016, 0.082], 0.08 * w, 0.095, 0.007, gold)
    shin.band(-0.419, 0.067 * w, 0.07, 0.032, silk(cape, 2))
  } else {
    shin.lathe(
      [
        [-0.454, 0.049, 0.055],
        [-0.337, 0.062, 0.064],
        [-0.194, 0.069, 0.08],
      ],
      leather,
      12,
    )
  }
  foot.lathe(
    [
      [-0.104, 0.063 * w, 0.137, 0.062],
      [-0.087, 0.068 * w, 0.141, 0.064],
      [-0.051, 0.07 * w, 0.141, 0.064],
      [-0.024, 0.066 * w, 0.115, 0.038],
      [0.03, 0.058 * w, 0.068],
      [0.042, 0.051 * w, 0.057],
    ],
    leather,
    18,
  )
  foot.band(-0.093, 0.073 * w, 0.15, 0.021, gilt(midnight), 0.065)
  foot.band(-0.08, 0.072 * w, 0.149, 0.008, gold, 0.065)
  foot.lathe(
    [
      [-0.084, 0.061 * w, 0.06, 0.148],
      [-0.05, 0.063 * w, 0.063, 0.151],
      [-0.028, 0.058 * w, 0.048, 0.159],
      [-0.016, 0.003, 0.003, 0.173],
    ],
    gilt(metal, 2),
    14,
  )
  foot.band(-0.044, 0.067 * w, 0.061, 0.01, gold, 0.153)
}
