import type { Costume } from './cast'
import {
  type Part,
  type Side,
  type V,
  type Paint,
  gilt,
  silk,
  gem,
  tint,
  light,
  tau,
  sin,
  cos,
  PI,
  mix,
  sides,
} from './loom'

// Lacquer, cloisonné and cloth share the same bones as the garment. Each plume
// has a ridged, curved vane, a central rachis and a tapered gold edge.
function plume(p: Part, start: V, reach: V, width: number, pigment: Paint, trim: Paint, flutter = 0) {
  const [x, y, z] = start
  const [dx, dy, dz] = reach
  const len = Math.max(0.005, Math.hypot(dx, dy))
  function vane(lo: number, hi: number, mat: Paint, raised = 0) {
    p.grid(lo === -1 && hi === 1 ? 4 : 1, p.low ? 7 : 11, mat, (u, v) => {
      const a = mix(lo, hi, u)
      const bulge = sin(PI * v)
      const d = width * a * (0.11 * (1 - v) + Math.pow(bulge, 0.77))
      return [
        x + dx * v - (dy / len) * d,
        y + dy * v + (dx / len) * d - 0.031 * bulge * (len / 0.18),
        z + dz * v + (0.55 - 0.49 * Math.abs(a)) * width * bulge + raised,
        0.75 + 0.19 * bulge + 0.15 * (1 - Math.abs(a)),
        u,
        v,
        flutter * v * v,
      ]
    })
  }
  vane(-1, 1, pigment)
  vane(-0.059, 0.059, trim, 0.001)
  vane(0.92, 1, trim, 0.0006)
}

// Draw curved sashes as pleated surfaces with narrow piping, anchored at
// the girdle. Deformation is deliberately shared across the piping joins.
function stream(p: Part, d: Costume, s: Side) {
  const flowing = d.crest === '帛' || d.crest === '莲' || d.crest === '潮'
  const amplitude = flowing ? 0.64 : 0.38
  const scale = flowing ? 0.072 : 0.04
  const turn = d.woman ? 0.85 : 1
  function piece(a: number, b: number, paint: Paint) {
    p.grid(b - a > 1 ? 5 : 1, p.low ? 16 : 26, paint, (u, t) => {
      const q = mix(a, b, u)
      const wave = sin(t * PI)
      const x = 0.163 * d.width + amplitude * t + 0.081 * wave * sin(t * 6.45 + s * 0.64)
      const y = 0.116 - t * (flowing ? 0.47 : 0.722) - wave * 0.15 + 0.067 * sin(t * 5.1 + s) * wave
      const z = 0.083 - 0.544 * t * t + wave * 0.148 * cos(t * 6.2 + s * 0.4)
      const w = scale * (0.34 + wave * 0.75 + t * 0.75) * turn
      return [
        s * (x + q * w * cos(t * 5.3 + 0.65)),
        y + q * w * sin(t * 4.9) * 0.82 + 0.07 * Math.abs(q) * t ** 8,
        z + w * (q * sin(t * 6) + cos(q * 3.14) * 0.21),
        0.91 + 0.11 * cos(q * 3.14 + t * 7),
        u,
        t,
        0.7 * t * t,
      ]
    })
  }
  piece(-0.91, 0.91, silk(d.cape, 2))
  piece(-1, -0.91, gilt(d.accent, -1, 0.58))
  piece(0.91, 1, gilt(d.accent, -1, 0.58))
}
function pendant(p: Part, at: V, d: Costume, s: Side, l: number) {
  const [x, y, z] = at
  const metal = gilt(d.accent)
  const end: V = [x + s * 0.02, y - l, z + 0.045]
  p.strand([at, [x + 0.012 * s, y - l * 0.56, z + 0.044], end], 0.0036, metal, 5)
  for (let k = 0; k < 4; k++) {
    const t = (k + 1) / 5
    const r = k % 2 ? 0.0065 : 0.009
    p.ball(
      [x + 0.02 * s * t, y - l * t, z + 0.045 * (1 - (1 - t) ** 2)],
      [r, r, r],
      k % 2 ? metal : gem(d.flame),
      6,
    )
  }
  p.ring(end, 0.02, 0.025, 0.004, metal, 10)
  p.ball(end, [0.012, 0.019, 0.009], gem(d.flame), 8)
  p.strand(
    [
      [end[0], end[1] - 0.022, end[2]],
      [end[0] + s * 0.01, end[1] - 0.047, end[2] + 0.01],
      [end[0] + s * 0.029, end[1] - 0.109, end[2] + 0.011],
    ],
    [0.005, 0.011, 0.019],
    silk(d.cape, 6, 0.054),
    6,
  )
}

// Curved, overlapping locks are grown across a fur collar. No camera-facing
// quads are needed when the player rotates the figure or moves in for a close-up.
function stole(p: Part, d: Costume) {
  const f = d.id === 4 || d.id === 23 ? 0xb7abac : d.id === 25 ? 0xe1c19e : 0xe2e3ea
  const n = p.low ? 18 : 27
  for (const s of sides) {
    const centre = (t: number): V => [
      s * (0.069 + 0.241 * t) * d.width,
      0.512 + 0.047 * sin(t * PI) - 0.025 * t,
      0.133 - 0.153 * t + 0.039 * sin(t * 4),
    ]
    p.strand(
      [0, 0.16, 0.44, 0.81, 1].map(centre),
      [0.026, 0.053, 0.067, 0.065, 0.033],
      silk(tint(f, 0.84), 2),
      9,
      0.91,
      12,
    )
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      const [x, y, z] = centre(t)
      for (let j = 0; j < (p.low ? 2 : 3); j++) {
        const wave = sin(i * 62.982 + j * 87.12 + s * 16.1)
        const jitter = cos(i * 93.873 + j * 15.1)
        const a = s * (0.05 + 0.028 * wave)
        const b = 0.024 + 0.011 * jitter + (p.low ? 0.056 : 0.033) * j
        p.strand(
          [
            [x - a * 0.25, y + 0.021, z - 0.015],
            [x, y + 0.042 - j * 0.025, z + 0.017 + j * 0.012],
            [x + a * 0.59, y + 0.055 - b * 0.77 + 0.014 * wave, z + 0.032 + j * 0.015 + 0.01 * jitter],
            [x + a, y + 0.071 - b * 1.37 + 0.033 * wave, z + 0.035 + j * 0.018 + 0.015 * jitter],
          ],
          [0.017, 0.025, 0.016 + 0.004 * wave, 0.0004],
          silk(tint(f, 0.9 + 0.12 * wave - (j === 2 ? 0.19 : 0)), -1, 0.015),
          4,
          0.52,
          p.low ? 4 : 5,
        )
      }
    }
  }
}

export function adorn(p: Part, d: Costume) {
  if (!d.crest) return
  const g = gilt(d.accent)
  const silkEdge = silk(d.coat, 6)
  const w = d.width
  if (d.crest === '裘') stole(p, d)
  for (const s of sides) {
    stream(p, d, s)
    const x = s * 0.15 * w
    if (d.crest === '莲' || d.crest === '帛' || d.crest === '星' || d.crest === '珮') {
      const base = d.crest === '莲' ? 0.391 : 0.432
      for (let row = 0; row < (d.crest === '珮' ? 3 : 2); row++) {
        const radius = 0.139 + row * 0.015
        const point = (t: number): V => [
          s * w * radius * t,
          base - 0.024 * row + 0.116 * t * t,
          0.192 - 0.088 * t * t + 0.004 * row,
        ]
        p.strand([0, 0.25, 0.5, 0.75, 1].map(point), 0.0037, g, 5)
        for (let i = 0; i < 6; i++) {
          const t = (i + 0.5) / 6
          const r = i % 2 ? 0.0048 : 0.0071
          p.ball(point(t), [r, r * 1.17, r], i % 2 ? g : gem(d.flame), 6)
        }
      }
      if (d.crest === '莲') {
        for (let i = 0; i < 5; i++) {
          const u = 0.15 + 0.32 * i
          plume(
            p,
            [s * 0.003, 0.338, 0.199],
            [s * 0.095 * sin(u), 0.119 * cos(u) + 0.022, -0.014],
            0.018,
            i % 2 ? g : silkEdge,
            g,
          )
        }
      }
      if (d.crest === '星') {
        const center: V = [s * 0.138 * w, 0.48, 0.12]
        p.ball(center, [0.018, 0.017, 0.016], gem(d.flame))
        for (let i = 0; i < 8; i++) {
          const a = (i * PI) / 4,
            r = i % 2 ? 0.034 : 0.052
          p.strand(
            [
              center,
              [center[0] + sin(a) * r * 0.38, center[1] + cos(a) * r * 0.38, 0.135],
              [center[0] + sin(a) * r, center[1] + cos(a) * r, 0.128],
            ],
            [0.003, 0.009, 0],
            g,
            4,
          )
        }
      }
      if (d.crest === '帛' || d.crest === '珮') {
        // Streamer loops tucked behind the shoulder and anchored again at the waist.
        p.strand(
          [
            [x, 0.492, -0.052],
            [s * 0.297, 0.548, -0.245],
            [s * 0.471, 0.401, -0.354],
            [s * 0.545, 0.169, -0.355],
            [s * 0.461, -0.009, -0.233],
            [s * 0.291, -0.024, -0.128],
            [s * 0.146, 0.103, 0.078],
          ],
          [0.024, 0.051, 0.063, 0.068, 0.06, 0.048, 0.012],
          silk(d.coat, 2, 0.135),
          8,
          0.32,
          22,
        )
      }
    }
    if (d.crest === '虎' || d.crest === '龙') {
      const r = d.crest === '虎' ? 0.059 : 0.044
      p.disk([s * 0.113 * w, 0.436, 0.15], r, r, gilt(d.accent, d.crest === '虎' ? 0 : 3, 0.82), r * 0.48)
      p.ring([s * 0.113 * w, 0.436, 0.149], r, r, 0.005, g)
      for (let i = 0; i < 3; i++)
        plume(
          p,
          [s * 0.126 * w, 0.427 - i * 0.028, 0.139],
          [s * 0.09, 0.067, -0.068],
          0.014,
          gilt(d.metal, 4),
          g,
        )
    }
    if (d.crest === '羽' || d.crest === '潮') {
      for (let i = 0; i < 4; i++) {
        const o = i * 0.036
        plume(
          p,
          [s * 0.106 * w, 0.49 - i * 0.02, 0.085],
          [s * (0.082 + o), 0.138 - o, -0.14],
          0.027,
          i % 2 ? silkEdge : gilt(d.metal, 4),
          g,
        )
      }
    }
    pendant(p, [s * 0.107 * w, 0.087, 0.15], d, s, d.crest === '珮' ? 0.183 : 0.123)
    if (d.crest === '帛' || d.crest === '莲') pendant(p, [s * 0.132 * w, 0.466, 0.143], d, s, 0.121)
  }
  if (d.crest === '星' || d.crest === '珮' || d.crest === '莲') {
    p.ring([0, 0.338, 0.19], 0.034, 0.042, 0.007, g)
    p.ball([0, 0.338, 0.202], [0.02, 0.03, 0.012], gem(d.flame))
  }
}

export function overarm(p: Part, d: Costume, s: Side) {
  const kind = d.crest
  if (!kind || kind === '裘' || kind === '帛' || kind === '珮') return
  const armored = !(d.mage || d.lord)
  const g = gilt(d.accent)
  if (kind === '龙' || kind === '虎') {
    const z = armored ? 0.158 : 0.1
    for (const q of sides) {
      const a = s * q
      p.strand(
        [
          [s * 0.026, 0.016, z],
          [a * 0.037 + s * 0.028, 0.046, z + 0.017],
          [a * 0.06 + s * 0.035, 0.107, z - 0.021],
          [a * 0.083 + s * 0.043, 0.146, z - 0.079],
        ],
        [0.013, 0.024, 0.012, 0.0007],
        g,
        7,
        0.82,
        10,
      )
      p.ball([s * 0.024 + 0.022 * q, -0.003, z + 0.026], [0.009, 0.004, 0.006], light(d.flame), 6)
    }
  } else {
    const count = kind === '羽' ? 6 : 4
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1),
        r = (kind === '羽' ? 0.196 : 0.149) * (d.weapon === '弓' ? 0.71 : 1)
      const a = mix(0.2, 1.58, t)
      const h = d.crest === '潮' ? gilt(d.metal, 4) : silk(i % 2 ? d.coat : d.cape, 2)
      plume(
        p,
        [s * 0.059, 0.056 - 0.061 * t, 0.044],
        [s * r * sin(a), r * cos(a), -0.072],
        0.025,
        h,
        g,
        0.012,
      )
    }
  }
}

export function hairpin(p: Part, d: Costume) {
  const kind = d.crest
  if (!kind || d.hat === '笠' || d.hat === '髡') return
  const gold = gilt(d.accent)
  const x = d.woman ? 0.087 : 0.084
  if (d.woman && (kind === '莲' || kind === '帛' || kind === '珮')) {
    const o: V = [-x, 0.192, 0.068]
    for (let j = 0; j < 2; j++) {
      for (let k = 0; k < 7; k++) {
        const a = (tau * (k + j / 2)) / 7
        const r = j ? 0.026 : 0.044
        p.strand(
          [
            o,
            [o[0] + sin(a) * r * 0.52, o[1] + cos(a) * r * 0.52, o[2] + 0.009 + j * 0.009],
            [o[0] + sin(a) * r, o[1] + cos(a) * r, o[2] + 0.002 + j * 0.017],
          ],
          [0.005, 0.011, 0.003],
          j ? gilt(d.accent, -1, 0.65) : silk(d.cape, -1),
          6,
          0.47,
          4,
        )
      }
    }
    p.ball([o[0], o[1], o[2] + 0.023], [0.009, 0.009, 0.007], gem(d.flame), 8)
    pendant(p, [-x - 0.02, 0.186, 0.031], d, -1, 0.092)
  } else if (kind === '星' || kind === '龙' || kind === '羽') {
    for (const s of sides) {
      for (let j = 0; j < 3; j++) {
        plume(
          p,
          [s * x, 0.172 + j * 0.006, 0.045],
          [s * (0.066 - j * 0.018), 0.045 + j * 0.023, -0.079],
          0.011,
          j === 1 ? gold : gilt(d.metal, 4),
          gold,
        )
      }
    }
  }
}
