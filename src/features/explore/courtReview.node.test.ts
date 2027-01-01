import test from 'node:test'
import assert from 'node:assert/strict'
import { courts, openGround } from './courtPlan.ts'
import { distance } from './valley.ts'
import {
  approach,
  facades,
  frames1967,
  framesGeo,
  forCourt,
  notes,
  reviewFeatures,
  bayCount,
} from './courtReview.ts'
const list = [...facades.values()]
test('前后三片分别筛选，通过四角包络检索 34 处院心', () => {
  assert.equal(framesGeo().features.length, 6)
  assert.deepEqual(
    frames1967.filter((f) => f.hit).map((f) => f.id),
    ['DS1101-1069DA103', 'DS1101-1069DF097'],
  )
  for (const f of frames1967) assert.equal(f.count, f.hit ? 34 : 0)
})
test('每个院地有判读说明，每个屋面有四条边缘记录', () => {
  assert.equal(new Set(notes).size, 34)
  assert.equal(list.length, 94)
  assert.equal(courts.flatMap(forCourt).length, 99)
  for (const f of list) {
    assert.equal(f.edges.length, 4)
    for (const [delta, k, peak] of f.edges)
      assert.ok(delta >= 0 && delta <= peak && peak <= 255 && Math.abs(k) <= 2)
  }
  assert.equal(facades.get('R023')!.signal, 1)
  assert.equal(list.filter((f) => f.signal >= 3).length, 66)
})
test('共享、待核、低对比和受阻立面不排门窗', () => {
  assert.deepEqual(
    list.filter((f) => f.adjacent.length > 1).map((f) => f.r.id),
    ['R010', 'R028', 'R199', 'R207', 'R209'],
  )
  for (const f of list) {
    if (f.reason) {
      assert.equal(f.door, undefined)
      assert.equal(f.windows.length, 0)
    } else {
      assert.ok(!f.r.weak && f.adjacent.length === 1 && f.signal >= 2 && f.door)
      assert.ok(f.windows.every((b) => b.j !== f.door.j && b.clear))
    }
  }
  assert.equal(list.filter((f) => f.door && f.door.j !== Math.floor(bayCount(f.r.w) / 2)).length, 14)
})
test('44 条门前观察路线及台阶前净空可通行', () => {
  assert.equal(list.filter((f) => f.door).length, 44)
  for (const f of list)
    if (f.door) {
      const { stand, p } = f.door
      for (let i = 0; i <= 200; i++) {
        const pose = approach(f.c, f, i / 200)
        assert.ok(openGround(pose.p) && Number.isFinite(pose.yaw), f.r.id)
        const q = stand.map((v, j) => v + ((p[j] - v) * i) / 200)
        if (distance(q, p) > 0.245) assert.ok(openGround(q), f.r.id)
      }
    }
})
test('逐屋复核导出分层且不重复，推演门窗保持未实测状态', () => {
  const a = reviewFeatures().features as {
    id: string
    properties: { verified: boolean; layer: string }
    geometry: { type: string }
  }[]
  assert.equal(a.length, 278)
  assert.equal(new Set(a.map((f) => f.id)).size, 278)
  const markers = a.filter((f) => f.geometry.type === 'Point')
  assert.equal(markers.length, 150)
  assert.ok(markers.every((f) => f.properties.verified === false && f.properties.layer.startsWith('模拟')))
})

test('两期同边抽样按屋号去重，保留邻近峰值且不判定存废', () => {
  const edges = list.flatMap((f) => f.revisit)
  assert.equal(edges.length, 376)
  assert(edges.every((e) => e.same <= e.peak && Number.isInteger(e.offset) && Math.abs(e.offset) <= 2))
  const original = edges.filter((e) => e.before >= 12)
  assert.deepEqual(
    [
      original.length,
      original.filter((e) => e.same >= 12).length,
      original.filter((e) => e.peak >= 12).length,
    ],
    [278, 112, 212],
  )
  const low = list.filter((f) => f.signal >= 2 && f.revisit.every((e) => e.before < 12 || e.peak < 12))
  assert.deepEqual(
    low.map((f) => f.r.id),
    ['R011', 'R024', 'R208'],
  )
  const candidates = reviewFeatures().features.filter(
    (f) => 'properties' in f && (f.properties as { layer: string }).layer === '候选屋面',
  )
  assert.equal(candidates.length, 94)
  assert(
    candidates.every((f) => 'properties' in f && (f.properties as { verified: boolean }).verified === false),
  )
})
