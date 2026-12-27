import type { Costume, Weapon } from './cast'
import {
  type Part,
  type V,
  type Paint,
  type Side,
  PI,
  tau,
  sin,
  cos,
  gilt,
  silk,
  gem,
  tint,
  sides,
  light,
} from './loom'
import { medallion } from './wardrobe'

type Blade = [height: number, center: number, radius: number, spine: number]
const steel = gilt(0xcdedff, -1, 0.96)
const onyx = gilt(0x20202c, -1, 0.26)
// Each metal edge slopes up to a raised ridge. A second contour forms the
// sharpened bevel, reflecting the sky and rim lights as the wrist turns.
function edge(p: Part, cuts: Blade[], metal: Paint = steel) {
  for (const side of sides) {
    p.grid(6, cuts.length - 1, metal, (_u, v, i, j) => {
      const [y, x, w, z] = cuts[j]
      const s = [-1, -0.84, -0.12, 0, 0.12, 0.84, 1][i]
      const highlight = [1.45, 1.19, 0.54, 1.31, 0.9, 0.78, 1.38][side > 0 ? i : 6 - i]
      return [x + w * s, y, side * (1 - Math.abs(s)) * z, highlight, 0.5 + 0.5 * s, v]
    })
  }
}
function pendant(p: Part, d: Costume, pos: V, size: number) {
  const [x, y, z] = pos
  const c = [0, 12, 15, 599].includes(d.id) ? 0xd12426 : d.cape
  p.ball(pos, [size * 0.079, size * 0.08, size * 0.09], gilt(d.accent), 10)
  for (let i = 0; i < (p.low ? 5 : 10); i++) {
    const a = i * 2.4
    p.strand(
      [
        [x, y, z],
        [x + sin(a) * size * 0.087, y - size * 0.24, z + cos(a) * size * 0.079],
        [x + size * (0.13 * sin(a) + 0.06), y - size * 0.64, z + size * 0.145 * cos(a)],
        [x + size * (0.21 * sin(a) + 0.09), y - size * (1 + 0.12 * cos(a * 4)), z + size * 0.207 * cos(a)],
      ],
      [size * 0.016, size * 0.058, size * 0.036, 0.0006],
      silk(tint(c, 1 + 0.27 * sin(a)), 6, 0.58),
      4,
      0.62,
      8,
    )
  }
}
function polearm(p: Part, d: Costume, kind: Weapon, short: boolean, s: Side) {
  const gold = gilt(d.accent),
    iron = gilt(d.metal, 2)
  const sword = kind === '剑' || kind === '双剑'
  const base = sword ? 0.112 : short ? 0.32 : 0.794
  const end = sword ? -0.151 : short ? -0.293 : -0.875
  const r = sword ? 0.023 : 0.016
  p.bar([0, end, 0], [0, base, 0], r, kind === '枪' ? gilt(0x67819a) : onyx, 10)
  p.bar([0, -0.1, 0], [0, 0.099, 0], r + 0.002, silk(0x5e3029, 6), 10)
  for (const y of [end + 0.012, -0.096, 0.091, base - 0.081, base - 0.018]) {
    p.band(y, r + 0.007, r + 0.007, 0.019, gold, 0, PI)
  }
  p.lathe(
    [
      [end - 0.08, 0.001, 0.001],
      [end - 0.023, 0.03, 0.03],
      [end + 0.021, 0.018, 0.018],
    ],
    gilt(d.metal, 4),
    10,
  )
  p.lathe(
    [
      [base - 0.114, 0.016, 0.016],
      [base - 0.04, 0.03, 0.03],
      [base, 0.048, 0.048],
      [base + 0.034, 0.022, 0.022],
    ],
    gilt(d.accent, 4),
    12,
  )
  if (sword) {
    edge(p, [
      [base, 0, 0.048, 0.014],
      [base + 0.15, 0, 0.044, 0.013],
      [0.68, 0, 0.031, 0.011],
      [0.843, 0, 0.021, 0.009],
      [0.958, 0, 0, 0],
    ])
    p.bar([0, 0.155, 0.015], [0, 0.682, 0.011], 0.0025, gold, 4)
    for (const t of sides) {
      p.strand(
        [
          [0, 0.132, 0],
          [0.081 * t, 0.11, 0],
          [0.112 * t, 0.13, 0],
          [0.139 * t, 0.171, 0],
        ],
        [0.029, 0.022, 0.014, 0.0004],
        gold,
        7,
      )
    }
    if (![4, 9, 49, 497].includes(d.id)) pendant(p, d, [0, end - 0.042, 0], 0.236)
    else p.ball([0, end - 0.036, 0], [0.025, 0.039, 0.025], gem(d.flame), 9)
  } else if (kind === '刀') {
    edge(p, [
      [base, 0, 0.033, 0.023],
      [0.883, 0.03, 0.075, 0.029],
      [0.954, 0.035, 0.116, 0.033],
      [1.069, 0.001, 0.105, 0.025],
      [1.157, -0.058, 0.072, 0.017],
      [1.275, -0.172, 0, 0.001],
    ])
    for (const t of sides) {
      p.strand(
        [
          [0.015, base, 0.017 * t],
          [0.079, 0.919, 0.037 * t],
          [0.002, 1.057, 0.029 * t],
          [-0.115, 1.208, 0.009 * t],
        ],
        [0.02, 0.038, 0.02, 0.0003],
        gilt(d.accent, 3),
        7,
        0.28,
      )
    }
    p.strand(
      [
        [0, 0.824, 0],
        [-0.069, 0.876, 0],
        [-0.118, 0.823, 0],
        [-0.113, 0.914, 0],
      ],
      [0.029, 0.027, 0.013, 0.001],
      gold,
    )
    for (let k = 0; k < 3; k++) p.ring([-0.103, 0.978 + k * 0.052, 0.001], 0.025, 0.027, 0.005, gold, 14)
    pendant(p, d, [0, base - 0.071, 0], 0.282)
  } else if (kind === '斧') {
    for (const t of sides)
      edge(
        p,
        [
          [0.662, t * 0.227, 0, 0],
          [0.765, t * 0.179, 0.047, 0.022],
          [0.863, t * 0.117, 0.13, 0.033],
          [0.942, t * 0.112, 0.124, 0.029],
          [1.04, t * 0.161, 0.054, 0.015],
          [1.11, t * 0.187, 0, 0],
        ],
        iron,
      )
    edge(p, [
      [0.922, 0, 0.049, 0.042],
      [1.188, 0, 0.001, 0.001],
    ])
    p.ball([0, 0.894, 0], [0.081, 0.083, 0.055], gilt(d.accent, 0))
  } else if (kind === '锤') {
    p.ball([0, 0.863, 0], [0.145, 0.168, 0.142], gilt(tint(d.metal, 0.67), 4), 18)
    for (let k = 0; k < 8; k++) {
      const a = (k * PI) / 4
      p.strand(
        [
          [sin(a) * 0.095, 0.813, cos(a) * 0.095],
          [sin(a) * 0.164, 0.903, cos(a) * 0.164],
          [sin(a) * 0.21, 0.96, cos(a) * 0.21],
        ],
        [0.044, 0.031, 0.001],
        iron,
        6,
      )
    }
    for (const y of [0.777, 0.855, 0.945]) p.band(y, 0.153, 0.153, 0.021, gold)
    edge(p, [
      [0.97, 0, 0.052, 0.032],
      [1.123, 0, 0.001, 0.001],
    ])
  } else if (kind === '杖') {
    p.ring([0, 0.918, 0], 0.124, 0.138, 0.012, gold)
    p.ring([0, 0.918, 0.007], 0.099, 0.113, 0.006, gilt(d.metal))
    p.ball([0, 0.918, 0], [0.061, 0.078, 0.064], gem(d.flame))
    for (let k = 0; k < 8; k++) {
      const a = (k * PI) / 4
      p.ball(
        [0.125 * sin(a), 0.918 + 0.139 * cos(a), 0],
        [0.018, 0.023, 0.019],
        k % 2 ? gold : gem(d.flame),
        8,
      )
    }
    for (const s of sides)
      p.strand(
        [
          [s * 0.045, 0.79, 0],
          [s * 0.118, 0.81, 0],
          [s * 0.164, 0.886, 0],
          [s * 0.156, 0.992, 0],
        ],
        [0.007, 0.018, 0.01, 0.0001],
        gold,
      )
    pendant(p, d, [0.128, 0.906, 0], 0.27)
  } else {
    const offset = kind === '矛' ? 0.03 : 0
    edge(p, [
      [base, 0, 0.029, 0.013],
      [base + 0.111, offset, 0.058, 0.017],
      [base + 0.19, -offset, 0.041, 0.014],
      [base + 0.287, offset, 0.024, 0.01],
      [base + (short ? 0.332 : 0.436), 0, 0.001, 0.001],
    ])
    p.strand(
      [
        [0, base, 0.016],
        [offset, base + 0.111, 0.019],
        [-offset, base + 0.19, 0.018],
        [offset, base + 0.287, 0.01],
      ],
      [0.013, 0.009, 0.006, 0.0004],
      gold,
      5,
      0.36,
    )
    if (kind === '戟' || kind === '双戟') {
      for (const t of sides) {
        if ((d.id === 13 || short) && s === t) continue
        edge(p, [
          [base - 0.088, t * 0.061, 0.001, 0],
          [base - 0.01, t * 0.122, 0.022, 0.008],
          [base + 0.11, t * 0.152, 0.036, 0.013],
          [base + 0.186, t * 0.139, 0.023, 0.009],
          [base + 0.305, t * 0.055, 0.001, 0],
        ])
        for (const y of [base + 0.025, base + 0.137])
          p.strand(
            [
              [0, y, 0],
              [0.075 * t, y + 0.011, 0],
              [0.141 * t, y, 0],
            ],
            [0.018, 0.011, 0.02],
            gold,
          )
      }
    }
    pendant(p, d, [0, base - 0.036, 0], short ? 0.18 : 0.338)
  }
  medallion(p, [0, base, 0.036], sword ? 0.028 : 0.041, d, 0, true)
}
function scholar(p: Part, d: Costume) {
  const gold = gilt(d.accent)
  if (d.weapon === '扇') {
    p.bar([0, -0.151, 0], [0, 0.24, 0], 0.017, gilt(0x654335), 9)
    for (let i = 0; i <= 12; i++) {
      const t = (i - 6) / 6,
        a = t * 0.884,
        l = 0.594 - 0.074 * t * t
      const dark = [10, 37].includes(d.id)
      const color = dark ? (i % 2 ? 0x353444 : 0x514756) : i % 2 ? 0xfff4d5 : 0xe4e3dc
      const quill = (v: number): V => [
        (v - 0.06) * sin(a) * l,
        (v - 0.06) * cos(a) * l + 0.096,
        -0.058 * t * t + 0.032 * sin(v * PI),
      ]
      p.grid(8, 12, silk(color, 6), (u, v) => {
        const [x, y, z] = quill(v),
          k = (u * 2 - 1) * 0.051 * sin(v * PI) ** 0.61
        return [
          x + k * cos(a),
          y - k * sin(a) - 0.015 * Math.abs(k) * sin(v * 37),
          z - 0.25 * Math.abs(k),
          0.81 + 0.19 * u + 0.08 * cos(118 * v + 160 * Math.abs(k)),
        ]
      })
      p.strand(
        [quill(0.005), quill(0.47), quill(0.99)],
        [0.006, 0.004, 0.0003],
        dark ? gilt(0x937564) : gilt(0xfff6e2),
        5,
      )
    }
    p.disk([0, 0.144, 0.037], 0.079, 0.087, gilt(d.accent, 5), 0.021)
    pendant(p, d, [0, -0.131, 0], 0.224)
  } else if (d.weapon === '笛') {
    p.bar([0, -0.149, 0], [0, 0.49, 0], 0.017, gilt(0xf3efd3), 10)
    for (let i = 0; i < 6; i++) p.ball([0, 0.14 + 0.042 * i, 0.016], [0.005, 0.008, 0.003], onyx, 6)
    for (const y of [-0.149, 0.106, 0.444, 0.478]) p.band(y, 0.019, 0.02, 0.009, gold)
    pendant(p, d, [0, -0.116, 0], 0.271)
  } else if (d.weapon === '琴') {
    p.lathe(
      [
        [-0.438, 0.051, 0.026],
        [-0.398, 0.084, 0.036],
        [-0.213, 0.1, 0.038],
        [0.043, 0.073, 0.025],
        [0.432, 0.124, 0.038],
        [0.702, 0.105, 0.043],
        [0.752, 0.093, 0.021],
      ],
      gilt(0x783229, 2, 0.32),
      14,
    )
    for (let i = 0; i < 7; i++)
      p.bar([(i - 3) * 0.017, -0.37, 0.042], [(i - 3) * 0.019, 0.69, 0.048], 0.00145, gold, 4)
    p.band(0.686, 0.115, 0.053, 0.027, gold)
    pendant(p, d, [0.036, -0.37, 0], 0.17)
  } else if (d.weapon === '简') {
    for (let i = 0; i < 9; i++) {
      const a = i * 0.269
      p.bar(
        [sin(a) * 0.094, -0.119, -0.086 + cos(a) * 0.09],
        [sin(a) * 0.106, 0.28, -0.086 + cos(a) * 0.09],
        0.017,
        gilt(i % 2 ? 0xd5a366 : 0x926536, -1, 0.26),
      )
    }
    for (const y of [0.201, -0.077]) p.band(y, 0.116, 0.117, 0.012, gold, -0.086, 1.16, 1.04)
  } else {
    const length = d.weapon === '灯' ? 0.187 : 0.121
    p.bar([0, -0.11, 0], [0, length, 0], 0.015, gold, 9)
    if (d.weapon === '灯') {
      p.lathe(
        [
          [0.153, 0.032, 0.032],
          [0.24, 0.106, 0.106],
          [0.265, 0.09, 0.09],
          [0.284, 0.01, 0.01],
        ],
        gilt(d.accent, 2),
        8,
      )
      p.ball([0, 0.321, 0], [0.071, 0.097, 0.073], light(0xffcc6c), 10)
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4
        p.strand(
          [
            [0, 0.214, 0],
            [0.087 * sin(a), 0.305, 0.087 * cos(a)],
            [0.078 * sin(a), 0.38, 0.078 * cos(a)],
            [0, 0.427, 0],
          ],
          [0.015, 0.007, 0.006, 0.014],
          gold,
          5,
        )
      }
    } else {
      p.ring([0, 0.183, 0], 0.106, 0.106, 0.008, gold)
      p.disk([0, 0.182, 0.001], 0.098, 0.098, gilt(0xffcbd3, 5, 0.47))
      for (const s of sides)
        p.strand(
          [
            [0.105 * s, 0.189, 0],
            [0.165 * s, 0.24, -0.039],
            [0.326 * s, 0.074, -0.06],
            [0.264 * s, -0.211, -0.132],
            [0.57 * s, -0.366, -0.213],
            [0.871 * s, -0.268, -0.285],
          ],
          [0.021, 0.048, 0.058, 0.056, 0.049, 0.001],
          silk(d.cape, 2, 1.25),
          7,
          0.21,
          23,
        )
    }
    pendant(p, d, [0, -0.097, 0], 0.248)
  }
}
export const bowSpan = 0.719
export const stringZ = -0.156
function bow(p: Part, d: Costume) {
  const gold = gilt(d.accent)
  p.bar([0, -0.14, 0], [0, 0.14, 0], 0.019, gilt(0x312324), 9)
  for (const s of sides) {
    const stem: V[] = [
      [0, 0.088 * s, 0],
      [0, 0.242 * s, 0.038],
      [0, 0.438 * s, -0.017],
      [0, 0.621 * s, -0.164],
      [0, 0.69 * s, -0.187],
      [0, s * bowSpan, stringZ],
    ]
    p.strand(stem, [0.023, 0.034, 0.032, 0.021, 0.015, 0.005], gilt(d.metal, 2), 9, 1, 24)
    for (const side of sides)
      p.strand(
        stem.map(([x, y, z]): V => [x + side * 0.019, y, z + 0.004]),
        [0.004, 0.006, 0.006, 0.004, 0.003, 0.001],
        gold,
        5,
      )
    p.strand(
      [
        [0, s * 0.211, 0.056],
        [0, s * 0.28, 0.135],
        [0, s * 0.358, 0.16],
        [0, s * 0.442, 0.158],
      ],
      [0.012, 0.036, 0.018, 0.001],
      gold,
      7,
    )
    p.strand(
      [
        [0, s * 0.281, 0.035],
        [0, s * 0.39, 0.078],
        [0, s * 0.478, 0.071],
      ],
      [0.021, 0.022, 0.001],
      gilt(d.metal),
      6,
    )
    p.ball([0, s * 0.231, 0.058], [0.013, 0.033, 0.018], gem(d.flame))
  }
}
export function shaft(p: Part, d: Costume) {
  p.bar([0, 0, 0], [0, 0, 0.834], 0.006, gilt(0xf4c680))
  p.strand(
    [
      [0, 0, 0.827],
      [0, 0, 0.849],
      [0, 0, 0.935],
    ],
    [0.01, 0.027, 0.001],
    steel,
    5,
  )
  for (let k = 0; k < 3; k++) {
    const a = (k * tau) / 3
    p.strand(
      [
        [0, 0, 0.024],
        [0.018 * sin(a), 0.018 * cos(a), 0.062],
        [0, 0, 0.176],
      ],
      [0.004, 0.014, 0.001],
      silk(d.cape),
      5,
    )
  }
}
function quiver(p: Part, d: Costume) {
  p.strand(
    [
      [-0.137, 0.031, -0.169],
      [0.14, 0.383, -0.168],
      [0.234, 0.554, -0.145],
    ],
    [0.05, 0.07, 0.082],
    gilt(d.metal, 2),
    11,
  )
  for (let k = 0; k < 7; k++) {
    const x = 0.219 + 0.048 * sin(k * 2.4),
      y = 0.548 + 0.033 * cos(k * 2),
      z = -0.153 - 0.032 * sin(k)
    p.bar([x, y - 0.066, z], [x + 0.105, y + 0.219, z], 0.005, gilt(d.accent))
    p.strand(
      [
        [x + 0.058, y + 0.111, z],
        [x + 0.086, y + 0.201, z],
        [x + 0.102, y + 0.213, z],
      ],
      [0.004, 0.021, 0.005],
      silk(k % 2 ? d.cape : 0xfaebca),
      5,
      0.39,
    )
  }
}
export function armory(body: Part, grip: Part, d: Costume, s: Side) {
  const k = d.weapon
  if (k === '弓') {
    if (s === 1) {
      bow(grip, d)
      quiver(body, d)
    }
  } else if (k === '双戟' || k === '双剑') polearm(grip, d, k, true, s)
  else if (s === -1) {
    if (d.mage && k !== '杖') scholar(grip, d)
    else polearm(grip, d, k === '盾' ? '剑' : k, false, s)
  } else if (k === '盾') {
    const r = 0.338
    grip.disk([0, 0, 0.079], r, r * 1.16, gilt(d.metal, 4), 0.083)
    grip.ring([0, 0, 0.08], r, r * 1.16, 0.02, gilt(d.accent))
    grip.ring([0, 0, 0.13], r * 0.778, r * 0.891, 0.011, gilt(d.accent))
    medallion(grip, [0, 0, 0.158], 0.172, d, 0)
    for (let i = 0; i < 16; i++) {
      const a = (i * PI) / 8
      grip.ball([sin(a) * r * 0.9, cos(a) * r * 1.033, 0.107], [0.013, 0.013, 0.014], gilt(d.accent), 6)
    }
  }
}
