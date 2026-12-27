import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { plates } from '../src/summon/faces'
import { Vector3 } from 'three'
import { stylesFor } from '../src/engine/recruit'
import { raiment } from '../src/engine/solar'
import { climate } from '../src/summon/weather'
import type { Look } from '../src/summon/cast'
import { heroes, pools } from '../src/engine/roster'
import { costume } from '../src/summon/cast'
import { assemble, duration, impact } from '../src/summon/rig'
import sharp from 'sharp'
test('百相 · 五星独立贴图，固定四人一组，五种造型沿用本人面孔', async () => {
  const appearances = new Set<string>()
  const images = new Set<string>()
  assert.equal(plates.length, 25)
  assert.deepEqual(
    [...plates.flat()].sort((a, b) => a - b),
    [...pools[2]].sort((a, b) => a - b),
  )
  for (const [group, ids] of plates.entries()) {
    assert.equal(ids.length, 4)
    const name = 'visage-' + String.fromCharCode(97 + group)
    const pic = sharp('public/art/' + name + '.webp')
    const { width, height } = await pic.metadata()
    assert.equal(width, height)
    assert.ok(width! >= 1024)
    for (const [i, id] of ids.entries()) {
      const d = costume(id)
      assert.equal(d.atlas, name)
      assert.equal(d.visage, group * 4 + i)
      if (group < 3) assert.equal(d.type, d.visage)
      const key = d.atlas + '@' + i
      appearances.add(key)
      const length = Math.floor(width! / 2)
      const left = (i % 2) * length,
        top = (i >> 1) * length
      const crop = await pic
        .clone()
        .extract({ left, top, width: length, height: length })
        .resize(92, 92)
        .raw()
        .toBuffer()
      images.add(createHash('sha256').update(crop).digest('hex'))
      for (const style of stylesFor(id)) {
        const v = costume(id, style.id as Look)
        assert.equal(v.atlas, name)
        assert.equal(v.visage, d.visage)
      }
    }
  }
  assert.equal(images.size, 100)
  assert.equal(appearances.size, 100)
})
test('五星武将 · 名录与原画匹配，两档骨骼模型完整，300 帧动作连接平滑', async () => {
  const cast = pools[2]
  assert.equal(cast.length, 100)
  const looks = new Set<string>(),
    arms = new Set<string>()
  for (const name of ['visage-a', 'visage-b', 'visage-c', 'mithril', 'summit']) {
    const pic = sharp('public/art/' + name + '.webp')
    const { width, height } = await pic.metadata()
    if (name !== 'summit') assert.deepEqual([width, height], [1254, 1254])
    assert.ok((await pic.stats()).entropy > 4)
  }
  for (const id of cast) {
    const d = costume(id)
    assert.equal(d.name, heroes[id].name)
    arms.add(d.weapon)
    looks.add([d.face, d.hat, d.cape, d.coat, d.metal, d.weapon, d.beard, d.width].join('-'))
    for (const mobile of [true, false]) {
      const actor = assemble(d, mobile)
      const { geometry, skeleton } = actor
      try {
        assert.ok(skeleton.bones.length >= 15)
        const vertices = geometry.getAttribute('position').count
        assert.ok(geometry.index!.count / 3 < (mobile ? 44000 : 69000))
        assert.ok(geometry.index!.count / 3 > 20000)
        for (const [key, attr] of Object.entries(geometry.attributes)) {
          assert.equal(attr.count, vertices, key)
          assert.ok(!attr.array.some((v) => !Number.isFinite(v)), d.name + key)
        }
        assert.ok(!geometry.index!.array.some((n) => n >= vertices || n < 0))
        assert.ok(!geometry.getAttribute('skinIndex').array.some((n) => n >= skeleton.bones.length))
        let last: Vector3[] | undefined
        const tip = () => actor.rig.map((a) => new Vector3(0, 0.3, 0).applyMatrix4(a.arm.end.matrixWorld))
        const span = mobile ? 300 : 0
        for (let f = 0; f <= span; f++) {
          actor.turn(f / 60)
          const now = tip()
          now.forEach((q, i) => {
            assert.ok(Number.isFinite(q.length()))
            if (last) assert.ok(q.distanceTo(last[i]) < 0.142, d.name + ' ' + f)
          })
          last = now
        }
        actor.turn(impact)
        const a = tip()
        actor.turn(duration)
        assert.ok(a[0].distanceTo(tip()[0]) > 0.043, d.name)
        actor.turn(impact)
        assert.deepEqual(tip(), a)
        for (const b of skeleton.bones) assert.ok(b.matrixWorld.elements.every(Number.isFinite), b.name)
      } finally {
        geometry.dispose()
        skeleton.dispose()
      }
    }
  }
  assert.equal(looks.size, 100)
  assert.equal(arms.size, 18)
})
test('弓手 · 箭尾随弦，放箭后弦回弹，重新播放时箭恢复', () => {
  for (const id of pools[2].filter((id) => costume(id).weapon === '弓')) {
    const a = assemble(costume(id), true)
    const find = (key: string) => a.skeleton.bones.find((b) => b.name === key)!
    try {
      a.turn(2.013)
      const arrow = find('arrow')
      const held = arrow.getWorldPosition(new Vector3())
      for (const key of ['string-1', 'string1']) {
        const end = new Vector3(0, 1, 0).applyMatrix4(find(key).matrixWorld)
        assert.ok(held.distanceTo(end) < 0.0001)
      }
      const length = find('string1').scale.y
      a.turn(2.492)
      assert.ok(find('string1').scale.y < length)
      assert.ok(arrow.getWorldPosition(new Vector3()).distanceTo(held) > 1.3)
      a.turn(3.75)
      assert.equal(arrow.visible, false)
      a.turn(0)
      assert.equal(arrow.visible, true)
    } finally {
      a.geometry.dispose()
      a.skeleton.dispose()
    }
  }
})

test('试穿 · 五星全部 424 种外观、124 套立体衣装的装配、场景与两档几何', async () => {
  let total = 0,
    sets = 0,
    bows = 0
  const emblems = new Set(),
    grounds = new Set(),
    airs = new Set()
  for (const id of pools[2]) {
    const base = costume(id)
    for (const style of stylesFor(id)) {
      const look = style.id as Look
      const d = costume(id, look)
      total++
      assert.equal(d.name, heroes[id].name)
      assert.equal(d.face, base.face)
      assert.equal(d.look, look)
      grounds.add(d.scene)
      const air = climate(d, true, look === 'solar' ? raiment(id)?.air : undefined)
      if (!look) {
        assert.equal(air, undefined)
        continue
      }
      assert.ok(air)
      assert.ok(air.geometry.getAttribute('seed').count === air.geometry.getAttribute('position').count)
      airs.add(air.material.uniforms.kind.value)
      air.geometry.dispose()
      air.material.dispose()
      if (look === 'ink' || look === 'foil') {
        assert.equal(d.weapon, base.weapon)
        assert.equal(d.crest, undefined)
        continue
      }
      sets++
      assert.ok(d.crest)
      emblems.add(d.crest)
      assert.notDeepEqual([d.coat, d.cape, d.metal], [base.coat, base.cape, base.metal])
      for (const mobile of [true, false]) {
        const a = assemble(d, mobile)
        const { geometry, skeleton } = a
        try {
          assert.ok(geometry.index!.count / 3 < (mobile ? 46000 : 69000), d.name + look)
          for (const attr of Object.values(geometry.attributes))
            assert.ok(attr.array.every(Number.isFinite), d.name)
          const n = geometry.getAttribute('position').count
          assert.ok(geometry.index!.array.every((i) => i >= 0 && i < n))
          assert.ok(geometry.getAttribute('skinIndex').array.every((k) => k < skeleton.bones.length))
          let last: Vector3[] | undefined
          for (let j = 0; j <= (mobile ? 150 : 0); j++) {
            a.turn(j / 30)
            const now = a.rig.map((r) => new Vector3(0, 0.3, 0).applyMatrix4(r.arm.end.matrixWorld))
            for (const [i, hand] of now.entries()) {
              assert.ok(Number.isFinite(hand.length()), d.name)
              if (last) assert.ok(hand.distanceTo(last[i]) < 0.284, d.name + ' ' + look + ' ' + j)
            }
            last = now
          }
          for (const t of [impact, duration, 0]) {
            a.turn(t)
            for (const bone of skeleton.bones)
              assert.ok(bone.matrixWorld.elements.every(Number.isFinite), d.name)
          }
          if (d.weapon === '弓') {
            const arrow = skeleton.bones.find((b) => b.name === 'arrow')
            assert.equal(arrow?.visible, true)
            a.turn(duration)
            assert.equal(arrow?.visible, false)
            bows++
          }
        } finally {
          geometry.dispose()
          skeleton.dispose()
        }
      }
    }
  }
  assert.equal(total, 424)
  assert.equal(sets, 124)
  assert.ok(bows > 2)
  assert.equal(grounds.size, 5)
  assert.equal(emblems.size, 9)
  assert.equal(airs.size, 10)
  for (const ground of grounds) {
    const picture = sharp('public/art/' + ground + '.webp')
    const { width, height } = await picture.metadata()
    assert.ok(width > 1400 && height > 800)
    assert.ok((await picture.stats()).entropy > 4)
  }
})
