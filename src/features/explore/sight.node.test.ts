import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readRoute, routeFor } from './evidenceLayers.ts'
import { target, plates, pairs, residual, camera, priorities, planHit } from './sight.ts'
import { courts, openGround } from './courtPlan.ts'
test('same-face comparisons exclude self, opposite side and duplicates', () => {
  assert.equal(pairs.length, 9)
  assert.throws(() => residual(plates[0], plates[3]))
  assert.throws(() => residual(plates[0], plates[0]))
  for (const { a, b, rms } of pairs) {
    const reversed = residual(b, a)
    assert.equal(reversed.rms, rms)
    assert.ok(rms > 4 && rms < 16)
  }
})
test('inverse homographies reproduce four band corners and both withheld readings', () => {
  assert.equal(plates.length, 7)
  for (const p of plates) {
    const [a, b, c, d, e, f, g, h] = p.inverse
    const raw = [...p.corners, ...p.checks]
    ;[...target, ...p.projected].forEach(([x, y], i) => {
      const k = g * x + h * y + 1
      assert.ok(
        Math.hypot((a * x + b * y + c) / k - raw[i][0], (d * x + e * y + f) / k - raw[i][1]) < 0.002,
        p.id,
      )
    })
  }
})
test('three stations face their selected roofs without placing a photo or inventing a Y32 lane', () => {
  for (const t of priorities) {
    const record = camera({ ...t, tilt: 0 }, 55, false)
    assert.equal(record.roofIndex, t.roof)
    assert.equal(record.yardIndex, t.yard)
    assert.equal(record.photoLonLat, null)
    assert.equal(record.match, 'unverified')
    assert.equal(record.verticalFov, 55)
    assert.ok(openGround(t.p), t.yard)
    const r = courts[t.index].houses[t.focus].center
    assert.ok((r[0] - t.p[0]) * Math.sin(t.yaw) - (r[1] - t.p[1]) * Math.cos(t.yaw) > 0)
    assert.deepEqual(camera({ ...t, tilt: 0 }, 55, true).virtualLonLat, record.virtualLonLat)
  }
  assert.equal(priorities[2].range, 0)
})
test('public and offline views share deep links', () => {
  for (const page of ['sight', 'rephoto']) assert.equal(readRoute(routeFor(page)), page)
})
test('nearest 2011 edge follows the bearing and does not assume a roof identification', () => {
  for (const [i, t] of priorities.entries()) {
    const hit = planHit(t)!
    assert.equal(hit.roof, t.roof)
    assert.equal(hit.edge, 1)
    assert.equal(hit.contrast?.before, [26.1, 43.3, 28.7][i])
    assert.ok(Math.abs(hit.rangeM - [4.37, 16.67, 3.66][i]) < 0.01)
    assert.notEqual(planHit({ ...t, yaw: t.yaw + Math.PI })?.roof, t.roof)
  }
  assert.equal(planHit({ p: [0, 0], yaw: 0 }), null)
})
