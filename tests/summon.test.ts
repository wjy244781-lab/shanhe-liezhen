import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { heroes, pools } from '../src/engine/roster'
import { costume } from '../src/summon/cast'
import { assemble, duration, impact } from '../src/summon/rig'
import sharp from 'sharp'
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
