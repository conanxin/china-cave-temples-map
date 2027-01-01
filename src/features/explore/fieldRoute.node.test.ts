import test from 'node:test'
import assert from 'node:assert/strict'
import { zones, type Walk } from './walk.ts'
import { linesFor, geo } from './trail.ts'
import { atTime, fromTags, moveTo, pointAt, nextStation, station } from './fieldRoute.ts'
import { readRoute, routeFor } from './evidenceLayers.ts'
import { archModel } from './archModel.ts'
import { raster } from './meshView.ts'
const g = zones.find((z) => z.id === 'west')!.g,
  line = linesFor(g, 'west', [])[0]
const start = Date.parse('2023-02-17T02:00:00Z')
const a = { ...geo(g, line.line[0]), time: new Date(start).toISOString() }
const b = { ...a, lon: a.lon - 0.0005, time: new Date(start + 40000).toISOString() }
const walk: Walk = { id: 'test', name: 'test', source: 'GPX', saved: '', legs: [[a, b]] }
test('direct entry and projection preserve the measured camera GPS', () => {
  assert.equal(readRoute(routeFor('xishan')), 'xishan')
  const item = { id: 'p', title: 'p', detail: '', date: '', position: { ...geo(g, pointAt(line, 370)) } }
  item.position.lat += 0.0001
  const pos = structuredClone(item.position)
  const s = station(g, line, item)
  assert.deepEqual(s.position, pos)
  assert(s.distance > 353 && s.distance < 387 && s.offset <= 12)
  assert.equal(nextStation([s], s.distance, false), undefined)
  assert.equal(nextStation([s], s.distance - 0.05, false), s)
  assert.equal(nextStation([s], s.distance + 1, true), s)
})
test('zero initial animation delta does not stop. Frame overshoot pauses at station in both directions', () => {
  assert.deepEqual(moveTo(0, -0.01, 8, false, 80), { d: 0, pause: false })
  assert.deepEqual(moveTo(80, 0, 8, true, 80), { d: 80, pause: false })
  assert.deepEqual(moveTo(0, 0.34, 35, false, 80, 6), { d: 6, pause: true })
  assert.deepEqual(moveTo(26, 0.34, 35, true, 80, 19), { d: 19, pause: true })
  assert.deepEqual(moveTo(3, 0.3, 12, true, 80), { d: 0, pause: true })
})
test('timestamps interpolate only within a unique, short and continuously recorded leg', () => {
  const t = start + 20000
  assert.equal(atTime([walk], t)?.position.lon, (a.lon + b.lon) / 2)
  assert.equal(atTime([{ ...walk, legs: [[a], [b]] }], t), undefined)
  assert.equal(atTime([{ ...walk, source: '计划' }], t), undefined)
  assert.equal(atTime([walk, walk], t), undefined)
  assert.equal(
    atTime([{ ...walk, legs: [[a, { ...b, time: new Date(start + 93000).toISOString() }]] }], t),
    undefined,
  )
  assert.equal(atTime([{ ...walk, legs: [[a, { ...b, lat: b.lat + 1 }]] }], t), undefined)
})
test('photo time uses explicit offsets or China time, optional clock correction and prefers camera coordinates', () => {
  const tags = { DateTimeOriginal: '2023:02:17 10:00:20' }
  assert.equal(fromTags(tags, [walk], 0).position?.method, '轨迹推算')
  assert.equal(fromTags({ ...tags, OffsetTimeOriginal: '+07:00' }, [walk], 0).position, undefined)
  assert.equal(fromTags({ ...tags, OffsetTimeOriginal: '+07:00' }, [walk], -60).position?.method, '轨迹推算')
  assert.equal(
    fromTags({ ...tags, latitude: a.lat, longitude: a.lon }, [walk], 0).position?.method,
    '照片 GPS',
  )
})
test('the historical gate leaves the opening clear, is occluded by foreground and has no georeference', () => {
  const mesh = archModel(),
    width = 320,
    height = 200
  assert(!('anchor' in mesh))
  const image = { width, height, data: new Uint8ClampedArray(width * height * 4) } as ImageData
  const depth = new Float32Array(width * height)
  raster(image, depth, mesh, 180, 120, 0, -1.6, 10, 1, 0)
  assert.equal(depth[width * 120 + 160], 0)
  assert(depth[width * 120 + 200] > 0)
  depth.fill(0.2)
  image.data.fill(0)
  raster(image, depth, mesh, 180, 120, 0, -1.6, 10, 1, 0)
  assert.equal(image.data.some(Boolean), false)
})
