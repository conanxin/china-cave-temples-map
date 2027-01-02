import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readRoute, routeFor } from './evidenceLayers.ts'
import { distance, worldAt, checks } from './valley.ts'
import { openGround } from './courtPlan.ts'
import {
  bridge,
  angle,
  crossD,
  exitD,
  stations,
  track,
  position,
  walkFrame,
  tie,
  crossingTurn,
  span,
  bandDist,
  sections,
  samples,
  fitError,
  spatialFile,
} from './cliff.ts'
import { eyeLevel } from './cliffModel.ts'

test('bridge detail uses the registered grid once, without treating image endpoints as abutments', () => {
  assert.equal(routeFor('cliff'), '#/explore/cliff')
  assert.equal(readRoute('#/explore/cliff'), 'cliff')
  assert.deepEqual(
    bridge.map((p) => p.map((x) => +x.toFixed(2))),
    [
      [1079.14, 654.75],
      [1088.38, 652.26],
    ],
  )
  assert.equal(((angle * 180) / Math.PI).toFixed(1), '74.9')
  assert.equal(((crossingTurn * 180) / Math.PI).toFixed(1), '79.3')
  assert.equal(span.toFixed(1), '8.8')
  assert.equal(checks.length, 7)
  assert.ok(tie.offset < fitError && bandDist[0] > fitError && fitError > 1.5)
})
test('both alignments leave the six roof polygons clear', () => {
  assert.equal(sections.length, 13)
  assert.equal(samples.length, 6)
  assert.equal(samples.filter((r) => r.weak).length, 3)
  assert.ok(sections[0].shift < 0 && Math.max(...sections.map((r) => r.shift)) > 9)
  assert.ok(samples.every((r) => r.road > 2.5 && r.band > 2.5))
  assert.equal(samples.find((r) => r.id === 'R086')?.band.toFixed(1), '12.8')
})
test('the walk leaves the street and rejoins it, with a continuous turn and clear path in both views', () => {
  assert.equal(stations.length, 9)
  assert.ok(stations.every((s, i) => !i || s.d > stations[i - 1].d))
  assert.equal(track.total.toFixed(1), '200.2')
  assert.ok(distance(position(crossD), position(exitD)) < 1e-6)
  assert.equal(walkFrame(crossD).yaw, angle)
  let last = walkFrame(0)
  for (let i = 1; i <= Math.ceil(track.total * 10); i++) {
    const f = walkFrame(i / 10),
      a = f.yaw - last.yaw
    assert.ok(distance(last.p, f.p) <= 0.101 && openGround(f.p), String(i))
    assert.ok(
      Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.071 && Math.abs(last.tilt - f.tilt) < 0.03,
      String(i),
    )
    const p = worldAt(last.p),
      q = worldAt(f.p)
    for (const late of [false, true])
      assert.ok(Math.abs(eyeLevel(p.x, p.z, late) - eyeLevel(q.x, q.z, late)) < 0.08)
    last = f
  }
})
test('exports include the two courts and no purported surveyed fixes', () => {
  const data = spatialFile()
  assert.equal(data.features.length, 13)
  for (const f of data.features) assert.equal((f.properties as { status: string }).status, 'hypothesis')
  assert.ok(data.features.some((f) => (f.properties as { id: string }).id === 'Y17'))
})
