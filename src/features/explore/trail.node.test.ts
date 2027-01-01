import assert from 'node:assert/strict'
import test from 'node:test'
import { zones, meters, type Walk } from './walk.ts'
import {
  routes,
  linesFor,
  regionOf,
  geo,
  stride,
  pointIn,
  inside,
  nearest,
  heading,
  bearing,
  arrivalGate,
  alongRoad,
  spots,
  validPosition,
  type Spot,
  type Reading,
} from './trail.ts'
import { pack, unpack, type Photo } from './album.ts'
import { routeFor, readRoute } from './evidenceLayers.ts'
import { sample } from './terrain.ts'
const g = zones.find((z) => z.id === 'west')!.g
const lines = linesFor(g, 'west', [])
test('four independent OSM ways and a direct entry into walk mode', () => {
  assert.equal(readRoute(routeFor('walk')), 'walk')
  assert.deepEqual(
    lines.map((l) => l.line.length),
    [75, 64, 14, 20],
  )
  assert.deepEqual(
    lines.map((l) => Math.round(l.path.length)),
    [2058, 1135, 107, 521],
  )
  assert(lines.every((l) => l.line.every(inside)))
  assert.deepEqual(linesFor(zones.find((z) => z.id === '07B')!.g, '07B', []), [])
})
test('distance interpolation is continuous and reaches both endpoints in both directions', () => {
  for (const line of lines) {
    let prev = alongRoad(g, line, 0, false)
    for (let d = 1; d <= line.path.length; d += 1) {
      const now = alongRoad(g, line, d, false)
      assert(meters(geo(g, prev), geo(g, now)) <= 1.01)
      assert(now.yaw >= 0 && now.yaw < 360)
      assert(Math.abs(sample(g, now) - sample(g, prev)) < 2)
      prev = now
    }
    const p = alongRoad(g, line, Infinity, true)
    assert(meters(geo(g, p), geo(g, line.line.at(-1)!)) < 1e-5)
    assert(Math.abs(nearest(g, line, p) - line.path.length) < 1e-6)
  }
})
test('walk steps are in metres and clamp at terrain bounds', () => {
  for (const z of zones) {
    const origin = { x: 0.5, y: 0.5, yaw: 90, pitch: 0 }
    const p = stride(z.g, origin, 100, 0)
    assert.equal(regionOf(geo(z.g, p)), z.id)
    assert(Math.abs(meters(geo(z.g, p), geo(z.g, origin)) - 100) < 0.1)
    assert.equal(heading(Math.round(bearing(z.g, origin, p))), 90)
    assert.equal(stride(z.g, p, 100000, 0).x, 1)
  }
})
test('no invented bridge across a GPX break or an out-of-window stretch', () => {
  const leg = routes[0].points.slice(0, 4)
  const w: Walk = {
    source: 'GPX',
    name: 'split',
    id: 'p',
    saved: '',
    legs: [leg, [...leg, { lon: 0, lat: 0 }, ...leg]],
  }
  const paths = linesFor(g, 'west', [w]).filter((r) => !r.way)
  assert.equal(paths.length, 3)
  assert(paths.every((l) => l.line.length === 4))
})
test('photo pack preserves bearing and provenance and remains compatible with unlocated photos', async () => {
  const fix = routes[0].points[4]
  const p: Photo = {
    code: 'A1',
    date: '',
    id: 'image',
    memo: '现场',
    file: new File(['private'], 'old.jpg', { type: 'image/jpeg' }),
    position: { ...fix, yaw: 22, accuracy: 11, method: '现场定位' },
  }
  const list = await unpack(pack([p, { ...p, id: 'blank', position: undefined }]))
  assert.deepEqual(list[0].position, p.position)
  assert.equal(list[1].position, undefined)
  assert(meters(geo(g, pointIn(g, fix)), fix) < 0.01)
  assert.equal(spots(undefined, list).length, 56)
  assert.equal(spots(undefined, []).length, 55)
})
test('positions reject invalid bounds, direction and missing method', async () => {
  const position = { lat: 39, lon: 116, method: '坐标录入' as const }
  assert(validPosition(position))
  for (const wrong of [
    { lat: 96 },
    { lon: -200 },
    { yaw: 360 },
    { yaw: -1 },
    { accuracy: -1 },
    { accuracy: Infinity },
  ])
    assert(!validPosition({ ...position, ...wrong }))
  await assert.rejects(
    unpack(
      pack([
        {
          id: 'x',
          date: '',
          memo: '',
          code: '07',
          file: new File(['a'], 'x.png', { type: 'image/png' }),
          position: { ...position, yaw: 500 },
        },
      ]),
    ),
  )
})
const station: Spot = {
  ...routes[0].points[0],
  radius: 75,
  code: 'H2a',
  id: 'st',
  name: '观察点',
  question: '记录',
}
const fix = (stamp: number, accuracy = 7): Reading => ({
  lat: station.lat,
  lon: station.lon,
  stamp,
  accuracy,
})
test('nearby tasks require dwell time, ignore identical timestamps and do not fire twice', () => {
  const trigger = arrivalGate()
  for (const t of [100, 100, 1500]) assert.equal(trigger([station], fix(t), t).length, 0)
  assert.deepEqual(trigger([station], fix(2100), 2100), [station])
  assert.deepEqual(trigger([station], fix(4500), 4500), [])
})
test('weak, stale, uncertain edge and isolated samples do not trigger a task', () => {
  const trigger = arrivalGate()
  for (const p of [
    fix(0),
    fix(3000, 36),
    fix(6000),
    { ...fix(9000, 20), lat: station.lat + 0.00055 },
    fix(12000),
    fix(55000),
  ]) {
    assert.equal(trigger([station], p, p.stamp).length, 0)
  }
  assert.equal(trigger([station], fix(58000), 90000).length, 0)
  assert.equal(trigger([station], fix(92000), 92000).length, 0)
})
