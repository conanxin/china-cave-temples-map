import test from 'node:test'
import assert from 'node:assert/strict'
import { readRoute } from './evidenceLayers.ts'
import { courts, advance, azimuth, courtFeatures, byPoint, onLane, openGround, orient } from './courtPlan.ts'
import { distance, inside, worldAt } from './valley.ts'
import { gradedTerrain, valleyModel, terrain } from './valleyModel.ts'

test('逐院关联回到候选空地，屋面引用保持去重统计', () => {
  assert.equal(readRoute('#/explore/courts'), 'courts')
  assert.equal(courts.length, 34)
  assert.equal(new Set(courts.flatMap((c) => c.houses.map((h) => h.id))).size, 94)
  for (const c of courts) {
    assert.ok(inside(c.center, c.ring) && openGround(c.center), c.id)
    assert.equal(byPoint(c.center).id, c.id)
    assert.ok(c.houses.length >= 2 && c.area > 0)
  }
})
test('33 条模拟路线每 10 厘米复核与屋面、门柱、院墙的间隙，Y32 仅观察', () => {
  assert.deepEqual(
    courts.filter((c) => !c.total).map((c) => c.id),
    ['Y32'],
  )
  for (const c of courts) {
    if (!c.total) {
      assert.equal(c.gate.length, 0)
      assert.deepEqual(onLane(c, 10), c.center)
      continue
    }
    assert.ok(c.street.offset < 0.03)
    assert.ok(distance(onLane(c, c.total), c.center) < 0.001)
    for (let d = 0; d < c.total; d += 0.1) {
      const p = onLane(c, d),
        q = onLane(c, d + 0.1)
      assert.ok(openGround(p) && distance(p, q) < 0.10001 && Number.isFinite(orient(c, d)), c.id + ' ' + d)
    }
  }
})
test('沿 Y8 可手动穿过门洞，长步不会穿过房屋，关掉推演可越过假设墙段', () => {
  const c = courts[7],
    start = c.path[0]
  const end = advance(start, azimuth(start, c.center), c.total)
  assert.ok(distance(end, c.center) < 0.001)
  const next = advance(end, c.focus, 12)
  assert.ok(openGround(next) && distance(end, next) < 12)
  const [a, b] = c.walls[0],
    mid = a.map((x, i) => (x + b[i]) / 2)
  assert.ok(!openGround(mid) && openGround(mid, false))
})
test('院落导出分离影像、推演和模拟通道，外环封闭', () => {
  const f = courtFeatures().features
  assert.equal(new Set(f.map((p) => p.id)).size, 165)
  assert.equal(f.filter((p) => p.properties.kind === '门洞').length, 23)
  assert.equal(f.filter((p) => p.properties.kind === '墙段').length, 75)
  for (const { geometry: g, properties: p } of f) {
    assert.ok(p.reference_only)
    if (g.type === 'Polygon') {
      const ring = g.coordinates[0] as number[][]
      assert.deepEqual(ring[0], ring.at(-1))
      assert.equal(p.level, '影像判读')
    } else assert.ok(p.level === '推演' || p.level === '虚拟通道')
  }
})
test('局部缓坡不修改外部高程，网格材质坐标与顶点匹配', () => {
  const span = (fn: typeof terrain) => {
    const pts = courts[7].ring.map(worldAt).map((p) => fn(p.x, p.z))
    return Math.max(...pts) - Math.min(...pts)
  }
  assert.ok(span(terrain) > 4 && span(gradedTerrain) < 0.6)
  assert.equal(terrain(900, 700), gradedTerrain(900, 700))
  const m = valleyModel(false, true, true)
  assert.ok(m.positions.length === m.colors.length && m.finishes.length === m.positions.length)
  assert.ok(m.finishes.every(Number.isFinite) && m.positions.every(Number.isFinite))
  assert.deepEqual(new Set(m.finishes.filter((_, i) => i % 3 === 2)), new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]))
})
