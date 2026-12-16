import assert from 'node:assert/strict'
import test from 'node:test'
import { decode, localPoint, reliefs, sample, transect } from './terrain.ts'
import { gcj02ToWgs84 } from '../../geo/gcj02ToWgs84.ts'
import { caveFor } from './caveAdapter.ts'
test('four windows preserve DEM values and corners', () => {
  for (const source of Object.values(reliefs)) {
    const g = decode(source)
    assert.equal(g.z.length, g.w * g.h)
    assert.equal(Math.min(...g.z), g.min)
    assert.equal(Math.max(...g.z), g.max)
    assert.equal(sample(g, { x: 0, y: 0 }), g.z[0])
    assert.equal(sample(g, { x: 1, y: 1 }), g.z.at(-1))
    assert.deepEqual(localPoint(g, g.west, g.north), { x: 0, y: 0 })
  }
})
test('GCJ-02 catalog markers fall inside their own WGS84 crops', () => {
  for (const code of ['07A', '07B', '20'] as const) {
    const p = caveFor(code)!.points.find((pt) => pt.markerLabel === code)!
    const a = localPoint(decode(reliefs[code]), ...gcj02ToWgs84(p.lng, p.lat))
    assert.ok(Math.abs(a.x - 0.5) < 0.07 && Math.abs(a.y - 0.5) < 0.07)
  }
})
test('profile has reversible distance and signed endpoint heights', () => {
  const g = decode(reliefs.west),
    a = { x: 0, y: 0 },
    b = { x: 1, y: 1 }
  const ab = transect(g, a, b),
    ba = transect(g, b, a)
  assert.equal(ab.delta, -ba.delta)
  assert.equal(ab.length, ba.length)
  assert.ok(ab.length > 4600 && ab.length < 4800)
  assert.deepEqual(ab.values, ba.values.reverse())
  assert.equal(transect(g, a, a).length, 0)
})
