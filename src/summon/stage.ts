import * as T from 'three'
import type { Atmosphere } from '../engine/solar'
import { landscape } from './effects'
import { costume, type Look } from './cast'
import { assemble, beats, smooth, impact } from './rig'
import { fabric, paint, sunlight } from './material'
import { mix, cos, sin } from './loom'

export async function theatre(
  canvas: HTMLCanvasElement,
  id: number,
  mobile: boolean,
  signal: AbortSignal,
  look: Look = '',
  season?: Atmosphere,
) {
  const d = costume(id, look)
  const maps = await fabric(d)
  if (signal.aborted) {
    maps.face.dispose()
    maps.relief.dispose()
    throw new Error('cancelled')
  }
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
    premultipliedAlpha: true,
  })
  if (!gl || gl.isContextLost()) {
    maps.face.dispose()
    maps.relief.dispose()
    throw new Error('WebGL2 unavailable')
  }
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const camera = new T.PerspectiveCamera(35, 1, 0.038, 32)
  const space = new T.Scene()
  const actor = assemble(d, mobile, maps.cell)
  const sun = sunlight(mobile)
  const pigment = paint(d, maps, sun)
  const figure = new T.SkinnedMesh(actor.geometry, pigment)
  figure.add(actor.root)
  figure.bind(actor.skeleton, new T.Matrix4())
  figure.frustumCulled = false
  space.add(figure)
  const field = landscape(d, actor, mobile, season)
  space.add(field.set)
  let aspect = 1,
    w = 1,
    h = 1
  function resize(width: number, height: number, scale: number) {
    w = Math.max(1, width)
    h = Math.max(1, height)
    aspect = w / h
    renderer.setPixelRatio(scale)
    renderer.setSize(w, h, false)
  }
  function render(t: number, orbit: number, zoom: number, clear = 0, lift = 0) {
    const { walk, attack, tension, returning } = beats(t)
    const { depth } = actor.turn(t)
    const flash = Math.exp(-(((t - impact) / 0.226) ** 2))
    const uniforms = pigment.uniforms
    uniforms.time.value = t
    uniforms.gust.value = attack + flash
    uniforms.flare.value = flash
    uniforms.entry.value = smooth(0, 0.91, t)
    const portrait = aspect < 1.05
    const rise = smooth(0, 1.52, t)
    const close = smooth(0.73, 1.84, t)
    const widen = smooth(1.942, 2.54, t)
    const arc = mix(-0.982, -0.046, rise) + 0.293 * tension + 0.496 * attack - 0.167 * returning + orbit
    const final = d.hat === '翎' ? 2.146 : 2.022
    const sceneSpan = 2.217 - 0.739 * close + 1.132 * widen - (2.61 - final) * returning
    const span = mix(sceneSpan, 2.456, clear) * (1 + Math.max(0, 0.529 - aspect) * 0.85)
    const dist = (span / (2 * Math.tan((camera.fov * Math.PI) / 360))) * zoom
    const targetY = mix(
      1.088 + 0.355 * close - 0.451 * widen + 0.151 * returning - 0.088 * clear,
      portrait ? 1.486 : 1.575,
      Math.min(1, (1 - zoom) * 2),
    )
    const height = 0.428 + 0.722 * walk - 0.421 * attack + 0.045 * returning
    camera.position.set(sin(arc) * dist, height + (1 - zoom) * 0.78 + lift * 0.43, cos(arc) * dist + depth)
    camera.lookAt(0, targetY + lift, depth)
    camera.clearViewOffset()
    camera.aspect = aspect
    const nudge = portrait ? 0 : Math.min(0.157, 0.187 / aspect + 0.037)
    camera.setViewOffset(w, h, w * nudge * smooth(2.68, 3.74, t) * (1 - clear), 0, w, h)
    camera.updateProjectionMatrix()
    field.set.visible = false
    sun.expose(renderer, space, t, attack + flash, depth)
    field.set.visible = true
    field.step(t, depth, arc, camera, renderer.domElement.height)
    renderer.render(space, camera)
  }
  const dispose = (reuseCanvas = false) => {
    field.dispose()
    sun.dispose()
    actor.geometry.dispose()
    actor.skeleton.dispose()
    pigment.dispose()
    maps.face.dispose()
    maps.relief.dispose()
    // A live fitting-room canvas is reused for the next outfit. Losing that
    // context posts a deferred event that would also cancel the new renderer.
    if (reuseCanvas && !gl.isContextLost()) renderer.resetState()
    renderer.dispose()
    if (!reuseCanvas && !gl.isContextLost()) renderer.forceContextLoss()
  }
  return { resize, render, dispose, scene: d.scene, visage: maps.cell }
}
