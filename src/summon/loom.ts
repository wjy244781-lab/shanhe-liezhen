import * as T from 'three'
export type V = [number, number, number]
export type Cut = [y: number, halfWidth: number, depth: number, front?: number, side?: number]
export const PI = Math.PI,
  tau = 2 * PI
export const sin = Math.sin,
  cos = Math.cos
export const unit = (x: number) => Math.max(0, Math.min(1, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function tint(color: number, gain: number) {
  return (
    (Math.min(255, Math.round((color >> 16) * gain)) << 16) +
    (Math.min(255, Math.round(((color >> 8) & 255) * gain)) << 8) +
    Math.min(255, Math.round((color & 255) * gain))
  )
}
// Positive Z points towards the audience. All pattern coordinates start at the top left.
export type Paint = {
  color: number
  tile?: number
  gloss?: number
  wind?: number
  repeat?: number
  alpha?: number
}
export const gilt = (color: number, tile = -1, gloss = 0.86): Paint => ({ color, tile, gloss })
export const silk = (color: number, tile = 6, wind = 0, repeat = 1): Paint => ({
  color,
  tile,
  gloss: 0.17,
  wind,
  repeat,
})
export const gem = (color: number): Paint => ({ color, gloss: 1.25 })
export const light = (color: number): Paint => ({ color, gloss: 2 })
type Textile = Paint | number
type Sample = [x: number, y: number, z: number, ao?: number, u?: number, v?: number, wind?: number]
type Strip = (u: number, v: number, i: number, j: number) => Sample
const cells = [0, 420, 837, 1254],
  rows = [0, 400, 817, 1254]
// All the rigid armour sections share one skinned mesh and one shader. Vertex
// positions start in joint-local coordinates. The rest pose has identity joints.
export class Loom {
  bones: T.Bone[] = []
  private positions: number[] = []
  private palette: number[] = []
  private uv: number[] = []
  private fx: number[] = []
  private skin: number[] = []
  private indices: number[] = []
  constructor(
    readonly face: number,
    readonly low = false,
  ) {}
  part(name: string, parent?: Part) {
    const bone = new T.Bone()
    bone.name = name
    parent?.bone.add(bone)
    this.bones.push(bone)
    return new Part(this, bone, this.bones.length - 1)
  }
  grid(id: number, cols: number, rowsCount: number, material: Textile, sample: Strip) {
    const m: Paint = typeof material === 'number' ? { color: material } : material
    const { color, tile = -1, gloss = 0.06, wind = 0, repeat = 1 } = m
    const base = this.positions.length / 3
    let a = 0,
      b = 0,
      w = 1,
      h = 1
    if (tile === -2) {
      a = (this.face % 2) * 0.5 + 0.002
      b = ((this.face % 4) >> 1) * 0.5 + 0.002
      w = h = 0.496
    } else if (tile >= 0) {
      const c = Math.min(tile, 8) % 3,
        r = Math.floor(Math.min(tile, 8) / 3)
      a = (cells[c] + 5) / 1254
      b = (rows[r] + 5) / 1254
      w = (cells[c + 1] - cells[c] - 10) / 1254
      h = (rows[r + 1] - rows[r] - 10) / 1254
      if (tile >= 8) {
        const trim = [820, 939, 1068, 1254]
        b = (trim[tile - 8] + 6) / 1254
        h = (trim[tile - 7] - trim[tile - 8] - 12) / 1254
      }
    }
    const rc = (color >> 16) / 255,
      gc = ((color >> 8) & 255) / 255,
      bc = (color & 255) / 255
    for (let j = 0; j <= rowsCount; j++) {
      const v = j / rowsCount
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          [x, y, z, ao = 1, s = u, t = v, sway = wind] = sample(u, v, i, j)
        this.positions.push(x, y, z)
        this.palette.push(rc * ao, gc * ao, bc * ao)
        // Reflect repeated UVs. An integer number of repeats can fold at a grid line.
        const stretch = repeat === 1 ? s : 1 - Math.abs(((s * repeat) % 2) - 1)
        this.uv.push(a + unit(stretch) * w, b + unit(t) * h)
        this.fx.push(tile === -2 ? 2 : tile >= 0 ? 1 : tile === -3 ? -1 : 0, gloss, sway)
        this.skin.push(id, 0, 0, 0)
        if (i && j) {
          const p = base + j * (cols + 1) + i
          this.indices.push(p - cols - 2, p - cols - 1, p, p - cols - 2, p, p - 1)
        }
      }
    }
  }
  bake() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('dye', new T.Float32BufferAttribute(this.palette, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('surface', new T.Float32BufferAttribute(this.fx, 3))
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.skin, 4))
    const weights = new Float32Array(this.skin.length)
    for (let i = 0; i < weights.length; i += 4) weights[i] = 1
    geo.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const skeleton = new T.Skeleton(this.bones)
    return { geometry: geo, skeleton }
  }
}
export class Part {
  constructor(
    private loom: Loom,
    readonly bone: T.Bone,
    readonly id: number,
  ) {}
  get low() {
    return this.loom.low
  }
  child(name: string) {
    return this.loom.part(name, this)
  }
  grid(cols: number, rows: number, material: Textile, sample: Strip) {
    this.loom.grid(this.id, cols, rows, material, sample)
  }
  // Contours are ordered from bottom to top. Their centres can be offset for
  // fitted belts, pointed sabatons, helmets and asymmetric plate armour.
  lathe(cuts: Cut[], m: Textile, segments = this.low ? 16 : 24, arc = PI, angle = 0, sag = 0) {
    const y0 = cuts[0][0],
      span = cuts.at(-1)![0] - y0 || 1
    this.grid(segments, cuts.length - 1, m, (u, _v, _i, j) => {
      const [y, rx, rz, z = 0, x = 0] = cuts[j]
      const a = (2 * u - 1) * arc + angle
      return [x + rx * sin(a), y + sag * cos(a), z + rz * cos(a), j === 0 ? 0.76 : 1, u, 1 - (y - y0) / span]
    })
  }
  ball([x, y, z]: V, [rx, ry, rz]: V, m: Textile, n = this.low ? 8 : 12) {
    this.grid(n, Math.max(4, n >> 1), m, (u, v) => {
      const t = PI * (v - 0.5),
        a = (2 * u - 1) * PI
      return [x + rx * sin(a) * cos(t), y + ry * sin(t), z + rz * cos(a) * cos(t), 0.9 + 0.1 * v, u, 1 - v]
    })
  }
  // A parallel-transported frame prevents ribbons and tapered locks twisting
  // when the tangent crosses the vertical.
  strand(path: V[], radius: number | number[], m: Textile, sides = 6, squash = 1, steps = path.length * 2) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
    const axis = new T.Vector3(),
      side = new T.Vector3(),
      up = new T.Vector3(),
      point = new T.Vector3()
    let r = 0
    this.grid(sides, steps, m, (u, v, i, j) => {
      if (!i) {
        curve.getPoint(v, point)
        curve.getTangent(v, axis)
        if (!j) up.set(0, 0, 1)
        if (Math.abs(up.dot(axis)) > 0.998) up.set(0, 1, 0)
        side.crossVectors(axis, up).normalize()
        up.crossVectors(side, axis).normalize()
        if (typeof radius === 'number') r = radius
        else {
          const f = v * (radius.length - 1),
            k = Math.floor(f)
          r = mix(radius[k], radius[Math.min(k + 1, radius.length - 1)], f - k)
        }
      }
      const a = u * tau,
        dx = cos(a) * r,
        dy = sin(a) * r * squash
      const breeze = typeof m === 'number' ? 0 : m.wind || 0
      return [
        point.x + side.x * dx + up.x * dy,
        point.y + side.y * dx + up.y * dy,
        point.z + side.z * dx + up.z * dy,
        0.94 + 0.06 * cos(2 * a),
        u,
        v,
        breeze * v * v,
      ]
    })
  }
  bar(from: V, to: V, r: number, m: Textile, sides = 7) {
    this.strand([from, to], r, m, sides, 1, 1)
  }
  band(y: number, rx: number, rz: number, depth: number, m: Textile, z = 0, arc = PI, offset = 0, sag = 0) {
    const d = depth * 0.5
    this.lathe(
      [
        [y - d, rx - 0.005, rz - 0.005, z],
        [y - d * 0.72, rx, rz, z],
        [y + d * 0.72, rx, rz, z],
        [y + d, rx - 0.005, rz - 0.005, z],
      ],
      m,
      this.low ? 16 : 32,
      arc,
      offset,
      sag,
    )
  }
  disk(center: V, rx: number, ry: number, m: Textile, raised = 0.012, n = this.low ? 16 : 28) {
    const [x, y, z] = center
    this.grid(n, 4, m, (u, v) => {
      const a = u * tau,
        p = Math.max(0.0001, v)
      return [
        x + sin(a) * rx * p,
        y + cos(a) * ry * p,
        z + raised * (1 - p * p),
        1,
        0.5 + 0.5 * p * sin(a),
        0.5 - 0.5 * p * cos(a),
      ]
    })
  }
  ring(center: V, rx: number, ry: number, t: number, m: Textile, n = this.low ? 18 : 30) {
    const [x, y, z] = center
    this.grid(n, 6, m, (u, v) => {
      const a = u * tau,
        b = v * tau
      return [x + sin(a) * (rx + t * cos(b)), y + cos(a) * (ry + t * cos(b)), z + sin(b) * t]
    })
  }
}
export const sides = [-1, 1] as const
export type Side = (typeof sides)[number]
