import * as T from 'three'
import { climate } from './weather'
import type { Atmosphere } from '../engine/solar'
import type { Costume } from './cast'
import { type Performer, impact, smooth } from './rig'
import { mix, PI, sin, cos } from './loom'
import { dial, paving, veil } from './seal'

function motes(d: Costume, mobile: boolean) {
  const count = mobile ? 304 : 704
  const set = new T.BufferGeometry()
  const seed = new Float32Array(count * 3)
  let x = 82897 + d.id
  for (let i = 0; i < seed.length; i++) {
    x = (x * 16807) % 2147483647
    seed[i] = x / 2147483647
  }
  set.setAttribute('position', new T.BufferAttribute(seed, 3))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 }, glow: { value: new T.Color(d.flame) }, pixel: { value: 1 } },
    vertexShader: `
   uniform float time;
   uniform float pixel;
   varying vec2 spark;
   void main(){
    float age=time-2.312;
    vec3 a=position;
    float w=6.283185*a.x;
    vec3 pos;
    float gain;
    float size;
    if(a.z<.63){
     float rise=fract(a.z*13.+time*(.056+.13*a.x));
     pos=vec3(sin(w)*(.52+a.y*2.)+.39*sin(rise*5.+w),rise*3.-.41,cos(w)*1.76-.315);
     gain=sin(rise*3.14159)*(.56+.44*sin(w*18.+time*3.2));
     size=2.+14.*pow(a.y,4.);
     spark=vec2(gain,a.y);
    }else{
     float travel=max(0.,age-a.x*.174);
     float r=.063+(1.-exp(-travel*2.73))*(.4+2.35*a.y);
     pos=vec3(sin(w)*r,1.+cos(w)*r-.58*travel*travel,(a.z-.741)*r*4.);
     gain=smoothstep(.00,.074,travel)*(1.-smoothstep(.31,1.042,travel));
     size=7.+17.*a.y;
     spark=vec2(gain,fract(13.13*a.z));
    }
    vec4 mv=modelViewMatrix*vec4(pos,1.);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(size*pixel/max(.75,-mv.z),1.,46.);
   }`,
    fragmentShader: `
   uniform vec3 glow;
   varying vec2 spark;
   void main(){
    vec2 p=(gl_PointCoord-.5)*2.;
    float a=spark.y*3.14159;
    vec2 s=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
    float b=length(p);
    float core=max(0.,1.-length(s*vec2(3.7,1.35)));
    float f=max(0.,1.-b);
    float alpha=spark.x*(core*1.95+.44*f*f);
    vec3 ember=mix(glow,vec3(1.,.64,.235),step(.22,spark.y))+.57*core;
    gl_FragColor=vec4(ember,alpha);
   }`,
  })
  const points = new T.Points(set, mat)
  points.frustumCulled = false
  points.renderOrder = 6
  return points
}
// Record the actual tip trajectory before the entrance begins. Trail shape is
// independent of frame rate and the geometry never has to be read back from WebGL.
function sweep(d: Costume, actor: Performer, left: boolean) {
  const count = 68,
    steps = 5
  const path = new T.BufferGeometry()
  const points: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  const bow = d.weapon === '弓'
  const reach = bow
    ? 0.93
    : d.mage && d.weapon !== '杖'
      ? 0.62
      : d.weapon === '双戟'
        ? 0.652
        : d.weapon.includes('剑') || d.weapon === '盾'
          ? 0.944
          : 1.162
  const start = bow ? impact : 1.721
  const span = bow ? 0.218 : 1.118
  const bone = bow ? actor.skeleton.bones.find((p) => p.name === 'arrow')! : actor.rig[left ? 1 : 0].arm.end
  for (let i = 0; i <= count; i++) {
    const t = i / count
    actor.turn(start + t * span)
    for (let j = 0; j <= steps; j++) {
      const u = j / steps
      const pt = bow
        ? new T.Vector3(0.106 * (u - 0.5), 0.017, 0.936)
        : new T.Vector3(0, reach * (0.38 + 0.62 * u), 0.016)
      pt.applyMatrix4(bone.matrixWorld)
      points.push(pt.x, pt.y, pt.z)
      uv.push(t, u)
      const v = i * (steps + 1) + j
      if (i && j) idx.push(v - steps - 2, v - steps - 1, v, v - steps - 2, v, v - 1)
    }
  }
  path.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  path.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  path.setIndex(idx)
  const mat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    uniforms: { head: { value: 0 }, aura: { value: new T.Color(d.flame) }, bow: { value: bow } },
    vertexShader: `
   varying vec2 pos;
   void main(){pos=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,
    fragmentShader: `
   varying vec2 pos;
   uniform float head;
   uniform vec3 aura;
   uniform bool bow;
   void main(){
     float f=head-pos.x;
     float r=bow?1.-2.*abs(pos.y-.5):pos.y;
     float edge=smoothstep(.71,.996,r);
     float band=pow(max(.0,cos(44.*r-4.*pos.x)),26.)*.624;
     float alpha=(smoothstep(.0,.037,f)-smoothstep(.044,.523,f))*sin(3.141592*pos.x);
     gl_FragColor=vec4(aura+.6*edge,alpha*(.49+edge+band)*r*r);
   }`,
  })
  const ribbon = new T.Mesh(path, mat)
  ribbon.renderOrder = 4
  return {
    ribbon,
    update(t: number) {
      const progress = (t - start) / span
      ribbon.visible = progress > 0 && progress < 1.53
      mat.uniforms.head.value = progress
    },
  }
}
export function landscape(d: Costume, actor: Performer, mobile: boolean, season?: Atmosphere) {
  const set = new T.Group()
  const gilded = dial(mobile),
    dust = veil(),
    pave = paving(mobile)
  const table = new T.Mesh(
    new T.CircleGeometry(1.53, 80),
    new T.MeshBasicMaterial({ map: pave, color: 0xacc3ce }),
  )
  table.rotation.x = -PI / 2
  set.add(table)
  const platform = new T.Mesh(
    new T.CylinderGeometry(1.532, 1.476, 0.166, 80, 1, true),
    new T.MeshBasicMaterial({ color: 0x373336 }),
  )
  platform.position.y = -0.084
  set.add(platform)

  function shine(color: number, order = 1) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: dust,
        color,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    sprite.renderOrder = order
    set.add(sprite)
    return sprite
  }
  const aura = shine(0xffbe53)
  const azure = shine(d.flame)
  const blast = shine(d.flame, 5)
  const tip = shine(0xffce6b, 5)
  const spots = sidesOfDais()
  function sidesOfDais() {
    return Array.from({ length: 8 }, (_, i) => {
      const a = i * PI * 0.25
      const light = shine(i % 2 ? d.flame : 0xffbc68)
      light.position.set(sin(a) * 1.392, 0.076, cos(a) * 1.392)
      light.scale.setScalar(0.496)
      return light
    })
  }
  function plate(map: T.Texture, blend = true) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        blending: blend ? T.AdditiveBlending : T.NormalBlending,
        side: T.DoubleSide,
      }),
    )
    set.add(mesh)
    return mesh
  }
  const ring = plate(gilded),
    halo = plate(gilded)
  const shade = plate(dust, false)
  const coil = plate(gilded)
  shade.material.color.setHex(0x00010a)
  shade.rotation.x = -PI / 2
  shade.material.opacity = 0.96
  coil.rotation.x = -PI / 2
  ring.renderOrder = 2
  halo.renderOrder = 2
  const anim = motes(d, mobile)
  set.add(anim)
  const air = climate(d, mobile, season)
  if (air) set.add(air)
  const trails = [sweep(d, actor, false)]
  if (d.weapon.startsWith('双')) trails.push(sweep(d, actor, true))
  for (const sw of trails) set.add(sw.ribbon)
  const ringGroup = new T.Group()
  ringGroup.add(ring, halo)
  set.add(ringGroup)
  const head = actor.rig[0].arm.end
  const arrow = actor.skeleton.bones.find((p) => p.name === 'arrow')
  const L =
    d.weapon === '扇'
      ? 0.523
      : d.weapon === '杖'
        ? 0.92
        : d.mage
          ? 0.309
          : d.weapon === '双戟'
            ? 0.634
            : d.weapon.includes('剑') || d.weapon === '盾'
              ? 0.922
              : 1.153
  const step = (t: number, depth: number, angle: number, camera: T.PerspectiveCamera, pixels: number) => {
    const entry = smooth(0.044, 1.432, t)
    const settle = smooth(2.672, 3.835, t)
    const arc = t - impact
    const wave = Math.max(arc, 0)
    const burst = Math.exp(-((arc / 0.238) ** 2))
    const raise = smooth(0.286, 1.611, t)
    const center = new T.Vector3(-0.744 * sin(angle), 1.432 + raise * 0.026, depth - 0.744 * cos(angle))
    ringGroup.position.copy(center)
    ringGroup.quaternion.copy(camera.quaternion)
    ring.scale.setScalar(2.34 + burst * 0.49 - raise * 0.197)
    ring.rotation.z = 0.041 * t + 0.093 * sin(0.441 * t) + smooth(1.582, 2.806, t) * 0.791
    ring.material.opacity = 0.658 * entry + burst * 0.29
    halo.scale.setScalar(1.597 + burst * 0.162)
    halo.rotation.z = -t * 0.128
    halo.material.opacity = entry * 0.226
    aura.position.copy(center)
    aura.scale.setScalar(2.318 + burst)
    aura.material.opacity = 0.832 + 0.142 * cos(3 * t)
    azure.position.set(-0.52, 0.707, depth - 0.489)
    azure.scale.setScalar(2.41 + burst)
    azure.material.opacity = 0.41 + burst * 0.71
    for (const sw of trails) sw.update(t)
    tip.position.set(0, arrow ? 0 : L, arrow ? 0.916 : 0.012).applyMatrix4((arrow || head).matrixWorld)
    tip.material.opacity = arrow && !arrow.visible ? 0 : 0.715 + burst * 0.24 + 0.16 * sin(6 * t)
    tip.scale.setScalar(0.292 + burst * 0.679)
    blast.material.opacity = burst * 0.92
    blast.scale.setScalar(1.712 + wave * 0.3)
    blast.position.set(-0.034, 1.321, depth + 0.595)
    shade.position.set(0, 0.004, depth)
    shade.scale.set(1.615, 1.31, 1)
    coil.position.y = 0.01
    coil.scale.setScalar(2.86 + burst * 0.21)
    coil.rotation.z = -t * 0.069
    coil.material.opacity = 0.478 + 0.38 * burst
    for (let i = 0; i < spots.length; i++) spots[i].material.opacity = 0.76 + 0.22 * sin(t * 2 + i * 0.65)
    if (air) air.material.uniforms.time.value = t
    anim.material.uniforms.time.value = t
    anim.material.uniforms.pixel.value = Math.max(0.72, Math.min(1.93, pixels / 607))
    anim.material.opacity = mix(1, 0.764, settle)
  }
  function dispose() {
    set.traverse((node) => {
      if (node instanceof T.Sprite || node instanceof T.Mesh || node instanceof T.Points) {
        if (!(node instanceof T.Sprite)) node.geometry.dispose()
        node.material.dispose()
      }
    })
    gilded.dispose()
    dust.dispose()
    pave.dispose()
  }
  return { set, step, dispose }
}
