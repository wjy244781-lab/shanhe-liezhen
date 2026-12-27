import * as T from 'three'
import type { Costume } from './cast'
import type { Atmosphere } from '../engine/solar'

// A separate world-space layer lets fast rain pass in front of the shoulders
// while the distant lanterns and petals disappear behind the weapon or cloak.
const kinds = [
  'snow',
  'rain',
  'petal',
  'gold',
  'willow',
  'stars',
  'firefly',
  'spray',
  'lantern',
  'ink',
] as const
type Air = (typeof kinds)[number]
export function climate(d: Costume, mobile: boolean, season?: Atmosphere) {
  let air: Air | undefined
  if (d.look === 'solar') air = season
  if (d.look === 'ink') air = 'ink'
  if (d.look === 'foil') air = 'gold'
  if (d.crest && !air)
    air =
      d.scene === 'frostgate'
        ? 'snow'
        : d.scene === 'peachisle'
          ? 'petal'
          : d.scene === 'lightcourt'
            ? 'lantern'
            : d.scene === 'tiderise'
              ? 'spray'
              : d.crest === '星'
                ? 'stars'
                : 'willow'
  if (!air) return
  const count =
    (mobile ? 1 : 2) *
    (air === 'lantern' ? 27 : air === 'rain' ? 226 : air === 'snow' ? 168 : air === 'firefly' ? 92 : 62)
  const positions: number[] = [],
    seeds: number[] = [],
    idx: number[] = []
  let seed = 19713 + 91 * d.id
  function roll() {
    seed = (seed * 48271) % 2147483647
    return seed / 2147483647
  }
  const rows = air === 'petal' || air === 'willow' || air === 'gold' || air === 'ink' ? 3 : 1
  for (let n = 0; n < count; n++) {
    const a = roll(),
      b = roll(),
      c = roll(),
      f = roll()
    for (let i = 0; i <= rows; i++) {
      const u = i / rows
      const bend = rows > 1 ? Math.sin(u * Math.PI) : 0
      for (const s of [-1, 1]) {
        positions.push((rows === 1 ? 1 : 0.084 + bend * 0.883) * s, 2 * u - 1, bend * 0.43)
        seeds.push(a, b, c, f)
      }
      const k = positions.length / 3 - 2
      if (i) idx.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('seed', new T.Float32BufferAttribute(seeds, 4))
  geo.setIndex(idx)
  const kind = kinds.indexOf(air)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: air === 'firefly' || air === 'stars' ? T.AdditiveBlending : T.NormalBlending,
    uniforms: { time: { value: 0 }, kind: { value: kind } },
    vertexShader: `
      attribute vec4 seed;
      uniform float time;
      uniform int kind;
      varying vec2 uvw;
      varying vec2 variation;
      varying float opacity;
      const float tau=6.2831853;
      mat2 spin(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
      void main(){
        vec4 r=seed;
        float t=time;
        float wind=sin(t*1.2+r.x*tau);
        float vortex=smoothstep(1.64,2.39,t)*(1.-smoothstep(2.42,3.34,t));
        float drift=.127;
        float speed=.056+r.z*.065;
        if(kind==1){speed=.81+r.z*.45;drift=0.;}
        if(kind==8){speed=.024+r.x*.025;drift=.058;}
        bool goingUp=kind==6||kind==7||kind==8;
        float age=fract(r.y+speed*t);
        float depth=r.z*2.28-1.55;
        float x=(r.x-.5)*5.44;
        float height=(goingUp?age:1.-age)*3.71-.7;
        x+=drift*(2.*wind+cos(r.w*14.+age*10.));
        if(kind==1)x+=.88*age;
        if(kind==7){
          height=.02+sin(age*3.14159)*(.15+.67*r.w);
          x*=.58+age*.37;
          depth+=cos(tau*r.w)*age*.33;
        }
        if(kind==8){depth=-1.63-2.44*r.z;x*=1.48;}
        if(kind==5||kind==6)height+=.089*cos(t*1.267+12.*r.x);
        vec3 world=vec3(x,height,depth);
        world.x+=vortex*x*.27;
        world.z+=vortex*depth*.13;
        vec3 q=position;
        float base=.003+.006*r.w*r.w;
        if(kind==1){
          q.xy*=vec2(.0013,.075)*(.54+.62*r.z);
          q.xy=spin(-.237)*q.xy;
        }else if(kind>=2&&kind<=4||kind==9){
          vec2 span=(kind==4?vec2(.009,.047):vec2(.015,.023))*(.44+r.w);
          q.xy*=span;
          q.z*=span.x;
          q.xz=spin(t*(1.02+2.6*r.x)+r.w*19.)*q.xz;
          q.xy=spin(t*(.83+1.6*r.z)+r.w*19.+vortex*4.)*q.xy;
        }else if(kind==8){
          q.xy*=vec2(.059,.073)*(.4+r.w);
        }else{
          q*=kind==6?base*4.:kind==5?base*2.76:base;
        }
        uvw=position.xy;
        variation=r.zw;
        opacity=sin(3.14159265*age)*(.66+.34*r.z)*smoothstep(.06,.8,time);
        if(kind==5||kind==6)opacity*=.6+.4*sin(time*5.+r.w*56.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(world+q,1.);
      }
    `,
    fragmentShader: `
      uniform int kind;
      varying vec2 uvw;
      varying vec2 variation;
      varying float opacity;
      void main(){
        float a=opacity;
        vec3 color=vec3(.95,.972,1.);
        float r=length(uvw);
        float b=variation.x;
        if(kind==1){
          color=vec3(.76,.84,.99);
          a*=.49*(1.-abs(uvw.y))*(1.-abs(uvw.x)*.86);
        }else if(kind==8){
          float extent=max(abs(uvw.x)*(1.36+.34*abs(uvw.y)),abs(uvw.y)*1.2);
          float fire=1.-smoothstep(.1,1.,extent);
          color=mix(vec3(.87,.172,.04),vec3(1.,.967,.67),fire);
          a*=1.-smoothstep(.75,.91,extent);
          if(abs(uvw.y)>.63)color*=.39;
        }else if(kind>=2&&kind<=4||kind==9){
          if(kind==2)color=mix(vec3(1.,.46,.568),vec3(1.,.943,.911),b);
          if(kind==3)color=mix(vec3(.91,.314,.067),vec3(1.,.944,.436),b);
          if(kind==4)color=mix(vec3(.29,.6,.228),vec3(.8,.978,.647),b);
          if(kind==9)color=b>.83?vec3(.863,.136,.108):vec3(.06,.078,.084);
          color*=.8+.2*uvw.y+.17*(1.-abs(uvw.x));
        }else{
          a*=1.-smoothstep(.035,.98,r);
          if(kind==6)color=vec3(.8,1.,.382);
          if(kind==5)a*=.63+.32/max(.05,abs(uvw.x*uvw.y)*82.);
          if(kind==7)color=vec3(.73,.978,1.);
        }
        gl_FragColor=vec4(color,a);
      }
    `,
  })
  const flakes = new T.Mesh(geo, material)
  flakes.renderOrder = 5
  flakes.frustumCulled = false
  return flakes
}
