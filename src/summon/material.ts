import * as T from 'three'
import craft from '../../public/art/mithril.webp'
import young from '../../public/art/visage-a.webp'
import women from '../../public/art/visage-b.webp'
import grey from '../../public/art/visage-c.webp'
import type { Costume } from './cast'
const images = new Map<string, Promise<HTMLImageElement>>()
async function image(url: string) {
  let current = images.get(url)
  if (!current) {
    const img = new Image()
    img.src = url
    current = img
      .decode()
      .then(() => img)
      .catch((err) => {
        images.delete(url)
        throw err
      })
    images.set(url, current)
  }
  return current
}
// Paintings load in groups of four. The classic script wrapper makes WebGL
// textures safe to use when the standalone game is opened from a file: URL.
// The original three atlases also provide a fallback for unreliable networks.
const originals = [young, women, grey]
type Plate = HTMLScriptElement & { shanheImage?: string }
const plates = new Map<string, Promise<HTMLImageElement>>()
function fetchPlate(key: string) {
  const recent = plates.get(key)
  if (recent) {
    plates.delete(key)
    plates.set(key, recent)
    return recent
  }
  const tile = new Promise<HTMLImageElement>((resolve, reject) => {
    const tag: Plate = document.createElement('script')
    tag.async = true
    tag.src = './faces/' + key + '.js'
    let done = false
    const complete = () => {
      if (done) return
      done = true
      tag.remove()
      tag.onload = tag.onerror = null
      clearTimeout(timeout)
      const url = tag.shanheImage
      if (!url?.startsWith('data:image/webp;base64,')) return reject(new Error('面部纹理加载失败'))
      const img = new Image()
      img.src = url
      img.decode().then(() => resolve(img), reject)
    }
    const timeout = window.setTimeout(complete, 3200)
    tag.onload = complete
    tag.onerror = complete
    document.head.append(tag)
  })
  plates.set(key, tile)
  // Bound the decoded image cache when browsing all hundred officers on mobile.
  while (plates.size > 4) plates.delete(plates.keys().next().value!)
  void tile.catch(() => {
    if (plates.get(key) === tile) plates.delete(key)
  })
  return tile
}
async function facialArt(d: Costume) {
  if (d.visage >= 12) {
    try {
      return { face: await fetchPlate(d.atlas), cell: d.visage }
    } catch {
      // A missing plate must never block the reward or another attempt.
    }
  }
  return { face: await image(originals[Math.floor(d.type / 4)]), cell: d.type }
}
export async function fabric(d: Costume) {
  const [armor, { face, cell }] = await Promise.all([image(craft), facialArt(d)])
  function map(img: HTMLImageElement) {
    const t = new T.Texture(img)
    t.flipY = false
    t.anisotropy = 2
    t.needsUpdate = true
    return t
  }
  return { relief: map(armor), face: map(face), cell }
}
export const bodyVertex = `
#include <common>
#include <skinning_pars_vertex>
attribute vec3 dye;
attribute vec3 surface;
varying vec2 vUv;
varying vec3 vDye;
varying vec3 vFinish;
varying vec3 vNormal;
varying vec3 vPoint;
uniform float time;
uniform float gust;
void main(){
 vec3 transformed=position;
 vec3 objectNormal=normal;
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <skinning_vertex>
 float w=surface.z;
 if(w>0.0){
  float wave=time*3.6 + 7.8*transformed.y + 6.*transformed.z;
  float force=0.68+gust*0.8;
  transformed.x+=w*(0.154+0.09*sin(wave+transformed.x*5.)+0.04*sin(wave*1.92))*force;
  transformed.y+=w*(0.09+0.05*sin(wave+transformed.x*4.1)+0.056*cos(wave*0.44))*force;
  transformed.z+=w*(0.084*cos(wave-5.22*transformed.x)-0.136)*force;
  objectNormal.x+=w*0.157*sin(wave);
 }
 vNormal=mat3(modelMatrix)*objectNormal;
 vUv=uv;
 vDye=dye;
 vFinish=surface;
 vec4 world=modelMatrix*vec4(transformed,1.0);
 vPoint=world.xyz;
 gl_Position=projectionMatrix*viewMatrix*world;
}
`
export const bodyFragment = `
varying vec2 vUv;
varying vec3 vDye;
varying vec3 vFinish;
varying vec3 vNormal;
varying vec3 vPoint;
uniform sampler2D face;
uniform sampler2D relief;
uniform vec3 aura;
uniform vec3 sun;
uniform float flare;
uniform float time;
uniform float style;
uniform float entry;
uniform sampler2D occlusion;
uniform mat4 shadow;
uniform float texel;
float sampleLight(vec2 uv,float depth){
 return smoothstep(-.00074,.00031,texture2D(occlusion,uv).r-depth);
}
float direct(vec3 n,vec3 key){
 vec3 coord=(shadow*vec4(vPoint+n*.0016,1.)).xyz*.5+.5;
 float depth=coord.z-.00048-.00092*(1.-abs(dot(n,key)));
 vec2 uv=coord.xy;
 if(min(uv.x,uv.y)<0.||max(uv.x,uv.y)>1.)return 1.;
 float sum=sampleLight(uv,depth);
 sum+=sampleLight(uv+vec2(.47,1.18)*texel,depth);
 sum+=sampleLight(uv+vec2(1.23,-.57)*texel,depth);
 sum+=sampleLight(uv-vec2(1.21,-.48)*texel,depth);
 sum+=sampleLight(uv-vec2(.62,1.15)*texel,depth);
 return .2*sum;
}
void main(){
 vec3 n=normalize(vNormal+vec3(.000001));
 vec3 eye=normalize(cameraPosition-vPoint);
 if(dot(n,eye)<0.) n=-n;
 float frontal=max(0.,dot(n,eye));
 vec3 key=normalize(vec3(-.47,.7,.66));
 float lit=direct(n,key);
 float wrap=clamp((dot(key,n)+.36)*.75,0.,1.);
 float tex=texture2D(relief,vUv).g;
 float gloss=vFinish.g;
 bool flesh=vFinish.r>1.5;
 vec3 base=vDye;
 if(vFinish.r<-.5) {
   // Longitudinal filaments are attenuated when their footprint becomes
   // smaller than a pixel. This also avoids glitter in mobile action shots.
   float lock=vUv.x+.035*sin(vUv.y*10.+vUv.x*7.);
   float phase=lock*84.;
   float fine=1.-smoothstep(1.1,3.6,fwidth(phase));
   float fiber=sin(phase)*.76+sin(phase*1.38+vUv.y*5.)*.24;
   base*=.98+fine*fiber*.17;
   gloss*=.62+.3*fine*fiber;
 }else if(flesh){
   base*=texture2D(face,vUv).rgb;
 }else if(vFinish.r>.5){
   base*=mix(.40+tex*.99,.19+tex*1.48,clamp(gloss,0.,1.));
 }
 float metal=smoothstep(.14,.84,gloss);
 vec3 ambient=mix(vec3(.226,.231,.296),vec3(.477,.559,.688),n.y*.5+.5);
 vec3 lighting=ambient+vec3(.715,.598,.496)*wrap*(.278+.722*lit);
 if(flesh) lighting=mix(lighting,vec3(1.,.943,.899),.354);
 vec3 color=base*lighting;
 vec3 refl=reflect(-eye,n);
 // Narrow sky bands and a warm sunset give curved polished steel a moving
 // reflection without shipping an environment cube map.
 float sky=smoothstep(-.18,.6,refl.y);
 float horizon=exp(-abs(refl.y-.08)*13.);
 vec3 env=mix(vec3(.17,.14,.19),vec3(.65,.785,.94),sky);
 env+=vec3(1.,.77,.41)*horizon;
 color+=metal*(env*base*.5-base*.23);
 float spec=pow(max(0.,dot(refl,key)),mix(17.,65.,metal));
 float second=pow(max(0.,dot(refl,normalize(vec3(.79,.2,.48)))),34.);
 color+=gloss*(vec3(1.,.84,.63)*spec*.684*lit+vec3(.54,.72,1.)*second*.69);
 float rim=pow(1.-frontal,2.33);
 float gold=max(0.,dot(n,normalize(sun)));
 float blue=max(0.,dot(n,normalize(vec3(-.7,.21,-.71))));
 color+=(.17+gloss*.51+rim)*(.96*gold*vec3(1.,.696,.386)+.79*blue*vec3(.33,.65,1.));
 color+=rim*vec3(.92,.79,.616)*.114;
 color*=.909+.091*lit;
 if(!flesh){
   vec3 excess=max(vec3(0.),color-.83);
   color=min(vec3(.83),color)+.17*(1.-exp(-5.88*excess));
 }
 color+=aura*flare*(.091+.51*rim+.23*metal);
 if(gloss>1.05)color+=base*(gloss>1.5?1.14:.38);
 if(style>.5 && style<1.5){
   // Ink density follows normals and the local lighting. Sample paper grain
   // in garment space so it does not slide when orbiting the camera.
   float y=dot(color,vec3(.23,.66,.11));
   float grain=fract(sin(dot(floor(vUv*907.),vec2(12.987,78.232)))*43758.545);
   float strokes=smoothstep(.092,.88,y+grain*.054-.026);
   float edge=1.-smoothstep(.12,.46,frontal);
   float dry=floor(strokes*5.+.5)/5.;
   float ink=mix(strokes,dry,flesh?.076:.326);
   ink*=1.-.84*edge;
   vec3 rice=mix(vec3(.047,.074,.093),vec3(1.,.953,.826),ink);
   color=mix(rice,color,flesh?.24:.018);
   if(gloss>1.05)color=vec3(1.,.207,.108)*(.51+.62*y);
 }else if(style>1.5&&!flesh){
   float line=fract(.69*vPoint.x+.36*vPoint.y-.33*vPoint.z-time*.432);
   float sheen=pow(max(0.,1.-abs(line-.5)*5.9),3.);
   float fleck=pow(max(0.,sin(vUv.x*620.+vUv.y*455.)),12.);
   float amount=clamp(.23+.61*metal+.29*sheen,0.,1.);
   float brightness=dot(color,vec3(.246,.635,.119));
   vec3 goldFoil=mix(vec3(.075,.025,.03),vec3(1.,.73,.33),smoothstep(.064,.786,brightness));
   color=mix(color,goldFoil,amount);
   color+=vec3(1.,.89,.534)*(.32*sheen+.36*rim*metal+.41*fleck*sheen);
 }
 color*=.3+.7*entry;
 color+=vec3(1.,.81,.45)*(1.-entry)*rim*.44;
 color*=.7+.3*smoothstep(.01,1.13,vPoint.y);
 gl_FragColor=vec4(color,1.);
}
`
export function paint(
  d: Costume,
  maps: Awaited<ReturnType<typeof fabric>>,
  sun: ReturnType<typeof sunlight>,
) {
  return new T.ShaderMaterial({
    uniforms: {
      face: { value: maps.face },
      relief: { value: maps.relief },
      occlusion: { value: sun.target.depthTexture },
      shadow: { value: sun.matrix },
      texel: { value: 1 / sun.target.width },
      time: { value: 0 },
      gust: { value: 0 },
      entry: { value: 1 },
      flare: { value: 0 },
      style: { value: d.look === 'ink' ? 1 : d.look === 'foil' ? 2 : 0 },
      aura: { value: new T.Color(d.flame) },
      sun: { value: new T.Vector3(0.89, 0.54, -0.73) },
    },
    vertexShader: bodyVertex,
    fragmentShader: bodyFragment,
    side: T.DoubleSide,
  })
}

export function sunlight(mobile: boolean) {
  const size = mobile ? 640 : 1280
  const target = new T.WebGLRenderTarget(size, size, {
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType),
  })
  const camera = new T.OrthographicCamera(-1.45, 1.45, 1.45, -1.45, 0.1, 8)
  const matrix = new T.Matrix4()
  const uniforms = { time: { value: 0 }, gust: { value: 0 } }
  const depth = new T.ShaderMaterial({
    uniforms,
    vertexShader: bodyVertex,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
    colorWrite: false,
    side: T.DoubleSide,
  })
  return {
    target,
    matrix,
    expose(renderer: T.WebGLRenderer, scene: T.Scene, t: number, move: number, z: number) {
      camera.position.set(-1.88, 3.89, 2.64 + z)
      camera.lookAt(0, 1.09, z)
      camera.updateMatrixWorld()
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      uniforms.time.value = t
      uniforms.gust.value = move
      scene.overrideMaterial = depth
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      scene.overrideMaterial = null
    },
    dispose() {
      target.dispose()
      depth.dispose()
    },
  }
}
