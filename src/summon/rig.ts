import * as T from 'three'
import type { Costume } from './cast'
import { Loom, type Side, type Part, type V, PI, sin, cos, mix, unit, sides, gilt } from './loom'
import { sculptHead } from './head'
import { dress, sleeves, boots, hand } from './wardrobe'
import { armory, shaft, bowSpan, stringZ } from './arms'

const vec = (...p: V) => new T.Vector3(...p)
const down = vec(0, -1, 0)
export const smooth = (a: number, b: number, t: number) => {
  const f = unit((t - a) / (b - a))
  return f * f * (3 - 2 * f)
}
export const impact = 2.31,
  settled = 3.77,
  duration = 5.62
export function beats(t: number) {
  const walk = smooth(0, 1.36, t),
    prepare = smooth(1.16, 2.024, t)
  const strike = smooth(2.017, 2.42, t),
    returning = smooth(2.63, 3.72, t)
  const tension = prepare - strike,
    attack = strike - returning
  return { walk, prepare, strike, returning, tension, attack }
}
type Limb = { upper: T.Bone; lower: T.Bone; end: T.Bone; span: number; reach: number }
function limb(upper: Part, lower: Part, end: Part, span: number, reach: number): Limb {
  return { upper: upper.bone, lower: lower.bone, end: end.bone, span, reach }
}
// Analytic two-link IK. All targets are in the actor's reference frame, so feet
// can plant on the dais and a drawn bowstring can follow the archer's fingers.
function bend(limb: Limb, base: T.Vector3, target: T.Vector3, hint: T.Vector3, frame: T.Quaternion) {
  const { upper, lower, end, span, reach } = limb
  const dir = target.clone().sub(base),
    len = dir.length()
  dir.normalize()
  const l = Math.min(span + reach - 0.001, Math.max(Math.abs(span - reach) + 0.001, len))
  const x = (l * l + span * span - reach * reach) / (2 * l)
  const r = Math.sqrt(Math.max(0, span * span - x * x))
  const first = hint
    .addScaledVector(dir, -hint.dot(dir))
    .normalize()
    .multiplyScalar(r)
    .addScaledVector(dir, x)
  const second = dir.multiplyScalar(l).sub(first)
  const q = new T.Quaternion().setFromUnitVectors(down, first.normalize())
  const q2 = new T.Quaternion().setFromUnitVectors(down, second.normalize())
  upper.quaternion.copy(frame).invert().multiply(q)
  lower.position.set(0, -span, 0)
  lower.quaternion.copy(q).invert().multiply(q2)
  end.position.set(0, -reach, 0)
  return q2
}
function limbs(hip: Part, spine: Part, d: Costume, s: Side) {
  const prefix = s < 0 ? 'right' : 'left'
  const upper = spine.child(prefix + 'Shoulder'),
    lower = upper.child(prefix + 'Elbow'),
    fist = lower.child(prefix + 'Hand')
  const thigh = hip.child(prefix + 'Thigh'),
    shin = thigh.child(prefix + 'Shin'),
    boot = shin.child(prefix + 'Ankle')
  const free = s === 1 && !['盾', '弓', '双戟', '双剑'].includes(d.weapon)
  sleeves(upper, lower, d, s)
  hand(fist, d, s, free && (d.mage || d.id === 1))
  armory(spine, fist, d, s)
  boots(thigh, shin, boot, d)
  return {
    side: s,
    arm: limb(upper, lower, fist, 0.313, 0.328),
    leg: limb(thigh, shin, boot, 0.443, 0.436),
    free,
  }
}
type Attitude = [x: number, y: number, z: number, tilt: number, twist: number, roll: number]
function adjust(a: Attitude, b: Attitude, v: number): Attitude {
  return a.map((f, i) => mix(f, b[i], v)) as Attitude
}
function pose(d: Costume, s: Side, t: number, breath: number, free: boolean) {
  const { walk, tension, attack } = beats(t)
  const k = d.weapon
  let stand: Attitude, wind: Attitude, lash: Attitude, intro: Attitude
  if (free) {
    stand = d.mage ? [0.26, 0.301, 0.362, -0.28, -1.31, -0.89] : [0.365, -0.03, 0.157, 0.36, -1.29, -0.18]
    intro = [0.318, -0.121, 0.17, -0.24, -0.54, -0.42]
    wind = [0.148, 0.437, 0.376, -0.39, -1.21, -0.57]
    lash = [0.598, 0.327, 0.332, -0.47, -0.56, -0.7]
  } else if (k === '盾' && s === 1) {
    intro = [0.427, 0.168, 0.161, -0.04, 0.68, -0.12]
    stand = [0.396, 0.202, 0.326, 0.04, 0.56, -0.18]
    wind = [0.243, 0.383, 0.474, 0, -0.32, 0.15]
    lash = [0.418, 0.219, 0.416, -0.135, 0.09, -0.27]
  } else if (d.mage && k !== '杖') {
    const fan = k === '扇'
    intro = [-0.368, 0.134, 0.316, 0.352, 0.37, 0.79]
    stand = fan
      ? [-0.264, 0.26, 0.429, -0.24, 0.18, 0.66]
      : k === '琴'
        ? [-0.364, 0.202, 0.321, 0.27, 0.38, 0.41]
        : [-0.356, 0.286, 0.388, 0.01, 0.36, 0.36]
    wind = [-0.064, 0.432, 0.421, -0.058, -0.454, -0.43]
    lash = [-0.525, 0.45, 0.388, -0.365, 0.093, 1.27]
  } else if (k === '剑' || k === '双剑' || k === '双戟') {
    const sign = -s
    intro = [s * 0.345, 0.011, 0.188, 0.61, sign * 0.354, sign * 2.13]
    stand = [s * 0.362, 0.128 + 0.046 * s, 0.375, 0.16, 0.15 * sign, (k === '双戟' ? 0.61 : 0.416) * sign]
    wind = s < 0 ? [-0.52, 0.745, 0.248, -0.69, -0.21, 0.36] : [0.156, 0.334, 0.461, 0.9, 0.08, 0.24]
    lash = s < 0 ? [0.233, 0.254, 0.574, 0.425, 0.15, -1.927] : [0.634, 0.261, 0.188, 0.153, 0.29, -1.88]
  } else {
    const staff = k === '杖'
    intro = [-0.451, 0.09, 0.106, 0.421, 0.24, 0.74]
    stand = [
      -0.412,
      0.132,
      0.29,
      staff ? -0.018 : -0.289,
      0.146,
      staff ? 0.098 : d.id === 1 ? 0.416 : d.id === 6 ? 0.29 : 0.19,
    ]
    wind = [-0.55, 0.514, 0.105, -0.937, -0.71, 1.557]
    lash = [-0.128, 0.357, 0.614, 1.412, -0.172, -0.186]
    if (['锤', '斧', '刀', '戟'].includes(k)) {
      wind = [-0.428, 0.573, 0.236, -0.37, 0.147, 0.741]
      lash = [0.091, 0.293, 0.601, 0.59, 0.341, -1.77]
    }
    if (staff) {
      wind = [-0.464, 0.655, 0.186, 0.16, 0.04, 0.47]
      lash = [-0.507, 0.088, 0.283, 0.031, 0.371, 0.063]
    }
  }
  // Distinct held poses after the action. A double-edged sword, staff or fan
  // should read differently even when viewed against the same horizon.
  const varied = sin(d.id * 2.416 + 0.6)
  const calm = sin(t * 1.062 + d.id)
  if (free) {
    if (d.id === 1)
      stand = [0.096 + 0.024 * calm, 0.44 + 0.076 * calm, 0.244 + 0.018 * calm, 0.461, -1.262, -0.48]
    else if (d.id === 2) stand = [0.257, 0.128, 0.267, -0.423, -1.52, -0.9]
    else if (d.id === 0 || d.id === 17 || d.id === 599) stand = [0.306, 0.154, 0.198, 0.478, -1.758, 0.652]
    else if (k === '扇' && d.old) stand = [0.102, 0.493, 0.283, -0.61, -0.914, 0.76]
    else if (k === '笛' || k === '琴' || k === '简') stand = [0.092, 0.225, 0.329, -0.246, -1.66, 0.522]
    else if (d.woman) stand = [0.355, 0.191, 0.313, -0.39, -0.907, -1.03]
    else if (d.heavy || d.id % 3 === 2) stand = [0.304, 0.134, 0.211, 0.62, -1.47, 0.672]
    else if (d.mage) stand = [0.376, 0.314 + 0.155 * varied, 0.295, -0.453, -0.83, -0.989]
    else stand[1] += 0.083 * varied
  } else if (s === -1) {
    if (k === '扇') {
      stand =
        d.id === 2
          ? [-0.294, 0.176, 0.396, -0.057, 0.089, 0.717]
          : d.woman
            ? [-0.387, 0.113, 0.332, -0.11, 0.238, 0.519]
            : [-0.337, 0.182 + varied * 0.068, 0.354, 0.162, 0.21, 0.72 + varied * 0.142]
      stand[5] += sin(t * 2.11) * 0.055
    } else if (k === '剑') {
      if ([4, 9, 49, 497].includes(d.id)) stand = [-0.132, 0.033, 0.369, -0.035, 0.09, 3.097]
      else if (d.woman || d.id === 5) stand = [-0.315, 0.183, 0.362, 0.25, 0.214, 0.81]
      else stand = [-0.361, 0.129 + varied * 0.075, 0.315, -0.2, 0.29, 0.35 + varied * 0.15]
    } else if (k === '琴') stand = [-0.251, 0.189, 0.374, -0.066, 0.455, 0.313]
    else if (k === '笛') stand = [-0.18, 0.247, 0.34, 0.1, 0.11, -1.129]
    else if (k === '简') stand = [-0.143, 0.293 + 0.041 * varied, 0.329, -0.301, 0.158, -0.64 + 0.24 * varied]
    else if (k === '双剑' || k === '双戟') {
      stand[5] = 0.91
      stand[1] = 0.319
    } else if (k === '戟' && d.id === 6) stand = [-0.483, 0.227, 0.22, -0.397, 0.057, 0.147]
    else if (k === '矛' || k === '枪')
      stand = [-0.423, 0.132 + varied * 0.086, 0.309, -0.367, 0.113, 0.18 + 0.144 * varied]
    else if (k === '锤' || k === '斧') stand = [-0.443, 0.106 + 0.062 * varied, 0.293, -0.47, 0.424, 0.383]
    else if (k === '刀' && d.id !== 1) stand = [-0.418, 0.169, 0.241, -0.38, 0.211, 0.18 + varied * 0.18]
    else if (k === '盾') stand = [-0.394, 0.089 + 0.078 * varied, 0.375, 0.183, 0.051, 0.76 - 0.214 * varied]
  } else if (k === '双剑' || k === '双戟') stand = [0.39, 0.126, 0.179, 0.257, 0.204, -0.442]
  else if (k === '盾') stand = [0.412, 0.214 + 0.052 * varied, 0.285, 0.118, 0.406 + 0.267 * varied, -0.227]
  stand[5] += 0.031 * calm
  const ready = adjust(intro, stand, walk)
  const a = ready.map((q, i) => q + (wind[i] - q) * tension + (lash[i] - q) * attack) as Attitude
  a[1] += breath * 0.009 + 0.077 * s * sin(t * 5.4) * (1 - walk)
  a[2] += 0.064 * s * cos(t * 5.4) * (1 - walk)
  return {
    target: vec(a[0], a[1], a[2]),
    rotation: new T.Quaternion().setFromEuler(new T.Euler(a[3], a[4], a[5], 'YXZ')),
  }
}
function archer(hip: Part, d: Costume) {
  const arrow = hip.child('arrow')
  shaft(arrow, d)
  const strings = sides.map((side) => {
    const thread = hip.child('string' + side)
    thread.bar([0, 0, 0], [0, 1, 0], 0.0022, gilt(0xffebc9), 4)
    return thread.bone
  })
  return (t: number, breath: number) => {
    const aim = smooth(0.93, 1.732, t) - smooth(2.69, 3.72, t)
    const draw = smooth(1.303, 2.03, t) - smooth(impact - 0.04, impact + 0.038, t)
    const idle = smooth(0, 1.29, t)
    const angle = mix(0.536, 1.178, aim)
    const rotation = new T.Quaternion().setFromEuler(
      new T.Euler(-0.126 * aim, angle, -0.53 + 0.529 * aim, 'YXZ'),
    )
    const direction = vec(0, 0, 1).applyQuaternion(rotation)
    const center = vec(
      mix(0.444, 0.608, aim),
      mix(0.063 + 0.164 * idle, 0.596, aim) + 0.008 * breath,
      mix(0.32, 0.473, aim),
    )
    const root = center.clone().addScaledVector(direction, stringZ - 0.037 - 0.659 * draw)
    root.y += 0.036
    const progress = unit((t - impact) / 0.273)
    const leave = smooth(impact - 0.038, impact + 0.037, t) - smooth(2.72, 3.56, t)
    const grip = root.clone().addScaledVector(direction, -leave * 0.758)
    grip.y -= 0.12 * leave
    grip.z += 0.121 * leave
    const rest = smooth(2.71, 3.726, t)
    grip.lerp(vec(-0.342, -0.028 + 0.012 * breath, 0.187), rest)
    arrow.bone.visible = t < impact + 0.277
    arrow.bone.scale.setScalar(arrow.bone.visible ? 1 : 0.0000001)
    arrow.bone.quaternion.copy(rotation)
    arrow.bone.position.copy(root).addScaledVector(direction, progress * 3.32 * (1 - smooth(3.2, 3.35, t)))
    for (let i = 0; i < 2; i++) {
      const vec0 = vec(0, bowSpan * sides[i], stringZ)
        .applyQuaternion(rotation)
        .add(center)
      const to = root.clone().sub(vec0)
      const str = strings[i]
      str.position.copy(vec0)
      str.scale.y = to.length()
      str.quaternion.setFromUnitVectors(vec(0, 1, 0), to.normalize())
    }
    return {
      front: { rotation, target: center },
      rear: {
        rotation: rotation.clone().multiply(new T.Quaternion().setFromAxisAngle(vec(0, 0, 1), 1.4)),
        target: grip,
      },
      aim,
    }
  }
}
export function assemble(d: Costume, low = false, visage = d.visage) {
  const loom = new Loom(visage, low)
  const hip = loom.part('hips'),
    spine = hip.child('spine'),
    head = spine.child('head')
  dress(spine, d)
  sculptHead(head, d)
  const rig = sides.map((s) => limbs(hip, spine, d, s))
  const bow = d.weapon === '弓' ? archer(hip, d) : null
  const { geometry, skeleton } = loom.bake()
  const turn = (t: number) => {
    const { walk, tension, attack } = beats(t)
    const still = t >= settled,
      breath = sin(t * 2.23)
    const lean = smooth(1.196, 2.272, t) - smooth(2.617, 3.71, t)
    const draw = bow?.(t, breath)
    const arrive = sin(walk * 2 * PI)
    const step = sin(walk * 2 * PI + 0.25)
    const depth = -0.715 * (1 - walk)
    const base = 0.918 - 0.044 * (1 - walk) * step * step - 0.077 * lean
    const gait = 0.035 * arrive
    hip.bone.position.set(gait, base, depth)
    const individual = sin(d.id * 4.823 + 1.31)
    const restYaw =
      (d.id === 1 || d.id === 6 ? 0.387 : d.mage ? -0.19 + 0.131 * individual : 0.143 + 0.242 * individual) *
      walk
    const bodyYaw = draw
      ? -0.286 - 0.619 * draw.aim
      : restYaw + 0.508 * tension - 0.651 * attack + 0.063 * (1 - walk) * sin(7 * t)
    spine.bone.position.set(0, breath * 0.007 + 0.012, 0)
    spine.bone.rotation.set(
      0.064 * (1 - walk) + 0.114 * attack - 0.035 + 0.014 * breath,
      bodyYaw,
      0.043 * tension - 0.056 * attack + 0.041 * individual * walk,
      'YXZ',
    )
    head.bone.position.set(0, 0.584, 0.041)
    head.bone.scale.set(1.074, 1.046, 1.057)
    head.bone.rotation.set(
      0.272 * (1 - smooth(0.34, 1.45, t)) - 0.033 + breath * 0.014 + 0.045 * attack,
      draw
        ? 0.226 + 1.572 * draw.aim
        : -bodyYaw * 0.88 -
            0.154 * walk -
            0.182 * tension +
            0.084 * attack -
            0.12 * (1 - walk) +
            0.032 * sin(t * 1.17),
      0.016 * breath - 0.094 * tension + 0.039 * attack - 0.052 * individual,
      'YXZ',
    )
    const frame = spine.bone.quaternion
    for (const { side: s, arm, leg, free } of rig) {
      const footSlide = s === 1 ? smooth(0, 0.53, walk) : smooth(0.45, 1, walk)
      const lift = sin(footSlide * PI)
      const stride = (s === 1 ? 0.14 : -0.085) + 0.715 * (footSlide - walk) + s * 0.078 * lean
      const stepTarget = vec(
        s * ((d.mage ? 0.142 : 0.199) + 0.036 * lean) - gait,
        0.105 - base + 0.119 * lift,
        stride,
      )
      leg.upper.position.set(s * 0.098 * d.width, 0, 0)
      const shin = bend(leg, leg.upper.position, stepTarget, vec(s * 0.278, 0, 1), hip.bone.quaternion)
      leg.end.quaternion
        .copy(shin)
        .invert()
        .multiply(new T.Quaternion().setFromEuler(new T.Euler(-0.174 * lift, s * 0.264, 0.014 * s)))
      arm.upper.position.set(s * 0.227 * d.width, 0.453, 0)
      const shoulder = arm.upper.position.clone().applyQuaternion(frame).add(spine.bone.position)
      const { target, rotation } = draw ? (s === 1 ? draw.front : draw.rear) : pose(d, s, t, breath, free)
      const hint = draw ? vec(0.17 * s, -0.58, -1) : vec(0.51 * s, -0.87, -1)
      const fore = bend(arm, shoulder, target, hint, frame)
      arm.end.quaternion.copy(fore).invert().multiply(rotation)
    }
    hip.bone.updateMatrixWorld(true)
    return { base, depth, still }
  }
  return { geometry, skeleton, root: hip.bone, turn, rig, head: head.bone }
}
export type Performer = ReturnType<typeof assemble>
