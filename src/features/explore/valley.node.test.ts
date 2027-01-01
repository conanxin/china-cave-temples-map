import test from 'node:test'
import assert from 'node:assert/strict'
import { readRoute } from './evidenceLayers.ts'
import {
  routes,
  roofs,
  roads,
  yards,
  scale,
  ll,
  fit,
  checks,
  rmse,
  gap,
  at,
  pose,
  distance,
  nearestRoad,
  geojson,
  inside,
  matrix,
} from './valley.ts'
import { terrain, valleyModel } from './valleyModel.ts'
test('影像坐标换算、拟合和独立检查残差可复算', () => {
  assert.equal(readRoute('#/explore/valley'), 'valley')
  const [lon, lat] = ll([1044.2524, 609.599])
  assert.ok(Math.abs(lon - 116.09) < 1e-7 && Math.abs(lat - 39.871) < 1e-7)
  assert.equal(fit.length, 9)
  assert.equal(checks.length, 7)
  assert.equal(new Set([...fit, ...checks].map((p) => p.slice(0, 2).join())).size, 16)
  // A least squares residual is orthogonal to all three design columns.
  for (const j of [0, 1])
    for (const k of [2, 3, 4]) {
      const dot = fit.reduce(
        (s, p) => s + (p[k] ?? 1) * (p[j] - matrix[j] * p[2] - matrix[j + 2] * p[3] - matrix[j + 4]),
        0,
      )
      assert.ok(Math.abs(dot) < 0.0002)
    }
  assert.equal(rmse(checks, false).toFixed(2), '2.41')
  assert.equal(rmse(checks).toFixed(2), '1.57')
  assert.equal(rmse(fit).toFixed(2), '1.78')
  assert.ok(checks.some((p) => gap(p) > gap(p, false)))
})
test('屋面中心点、两档导出、院内空地与闭合外环', () => {
  assert.equal(roofs.length, 242)
  assert.ok(roofs.every((r) => inside(r.center, r.ring)))
  assert.equal(yards.length, 34)
  const all = geojson().features
  assert.equal(all.length, 283)
  assert.equal(new Set(all.map((f) => f.id)).size, 283)
  assert.equal(geojson(false).features.length, 235)
  for (const f of all) {
    const g = f.geometry as { type: string; coordinates: number[][][] }
    if (g.type === 'Polygon') {
      const ring = g.coordinates[0]
      assert.deepEqual(ring[0], ring.at(-1))
      assert.ok(ring.every((p) => p[0] > 116.07 && p[0] < 116.11 && p[1] > 39.85 && p[1] < 39.89))
    }
  }
})
test('逐米回放全部道路，无跳跃，且中心线两侧不穿入屋面', () => {
  assert.equal(routes.length, 7)
  assert.equal(Math.round(routes[0].total), 1532)
  for (const [i, r] of routes.entries()) {
    assert.deepEqual(at(i, -4), roads[i][0])
    assert.deepEqual(at(i, r.total + 5), r.path.at(-1))
    for (let d = 0; d < r.total; d++) {
      const p = at(i, d),
        q = at(i, d + 1),
        a = pose(i, d, true),
        b = pose(i, d + 1, false)
      assert.ok(distance(p, q) <= 1.000001 && Number.isFinite(a.yaw + b.yaw))
      assert.ok(Math.abs(terrain(a.x, a.z) - terrain(b.x, b.z)) < 1.5)
      if (d % 25 === 0) assert.ok(nearestRoad(p, i).offset < 1e-6)
      for (const roof of roofs) {
        if (distance(roof.center, p) > Math.hypot(roof.w, roof.h) * 0.5 + 2.4) continue
        const dx = (p[0] - roof.center[0]) * scale,
          dz = (p[1] - roof.center[1]) * scale
        const c = Math.cos(roof.angle),
          s = Math.sin(roof.angle)
        const gap = Math.hypot(
          Math.max(0, Math.abs(dx * c + dz * s) - roof.w / 2),
          Math.max(0, Math.abs(-dx * s + dz * c) - roof.h / 2),
        )
        assert.ok(gap > (i === 0 ? 1.93 : i === 5 ? 0.94 : 1.48), roof.id + ' ' + i + ' ' + d)
      }
    }
  }
})
test('切换两期后几何有效且分离', () => {
  const count = (late: boolean) => {
    const mesh = valleyModel(late, true)
    assert.equal(mesh.positions.length, mesh.colors.length)
    assert.ok(mesh.positions.every(Number.isFinite) && mesh.colors.every(Number.isFinite))
    return mesh.positions.length / 9
  }
  assert.ok(count(false) > count(true))
})
