import test from 'node:test'
import assert from 'node:assert/strict'
import { along, startCamera } from './flight.ts'
import {
  covered,
  appendFix,
  flightPath,
  windowLegs,
  example,
  meters,
  zones,
  gap,
  summary,
  type Walk,
} from './walk.ts'
import { record } from './journey.ts'
import { type Entry } from './journal.ts'
import { keyFor, readRoute, routeMode, routeFor } from './evidenceLayers.ts'
import { signature, mergeArchive, exportArchive } from './archivePack.ts'
const a = { lat: 39.87, lon: 116.085 }
const b = { lat: 39.87, lon: 116.086 }
const outside = { lat: 40, lon: 116.085 }
const route: Walk = {
  id: '001',
  name: 'sample',
  source: 'GPS',
  legs: [[a, b], [outside]],
  saved: '2026-01-01',
}
const g = zones.find((zone) => zone.id === 'west')!.g
const note: Entry = {
  id: 'example',
  mode: '问题',
  body: 'test',
  fields: {},
  target: keyFor('A1'),
  updatedAt: '2026-01-01T00:00:00Z',
}
test('segments do not contribute phantom distances when they are disconnected', () => {
  assert.equal(summary(route).distance, meters(a, b))
  assert.ok(meters(a, b) > 85 && meters(a, b) < 86)
  assert.equal(gap(a, outside), true)
  assert.equal(gap({ ...a, time: '2025-01-01T01:00:00Z' }, { ...b, time: '2025-01-01T01:09:01Z' }), true)
})
test('stationary samples and resumed trips', () => {
  const single = { ...route, legs: [[a]] }
  assert.equal(appendFix(single, { ...a, lon: a.lon + 0.000001 }, false), single)
  assert.equal(appendFix(single, b, false).legs.length, 1)
  assert.equal(appendFix(single, b, true).legs.length, 2)
})
test('points outside the selected terrain separate playback paths', () => {
  assert.deepEqual(
    windowLegs({ ...route, legs: [[a, outside, b]] }, g).map((p) => p.length),
    [1, 1],
  )
  assert.equal(
    covered([
      [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { x: -0.1, y: 0 },
        { x: 0, y: 0 },
      ],
    ]).size,
    2,
  )
})
test('playback uses metric distance and keeps the last grid position', () => {
  const points = [
    { x: 0, y: 0 },
    { x: 0.1, y: 0 },
    { x: 1, y: 0 },
  ]
  const p = flightPath(g, points)
  assert.equal(p.at(startCamera, 0.5).x, 0.5)
  assert.equal(p.at(startCamera, 1).x, 1)
  assert.equal(p.at(startCamera, 0.4).yaw, along(g, startCamera, points[0], points[2], 0.4).yaw)
})
test('example paths fit each window and remain out of personal collections', () => {
  for (const zone of zones) {
    const w = example(zone.g)
    assert.equal(windowLegs(w, zone.g)[0].length, 100)
    assert.equal(w.source, '演示')
    assert.throws(() => mergeArchive(exportArchive([], [], [w]), [], [], []))
  }
})
test('archive, image and replay URLs retain the surface', () => {
  assert.equal(readRoute(routeFor('archive')), 'archive')
  for (const mode of ['1957', 'sat', 'replay']) {
    const path = routeFor('A1', mode)
    assert.equal(routeMode(path), mode)
    assert.equal(readRoute(path), 'A1')
  }
})
test('private bundle round-trips once, including notes with reordered keys', () => {
  const text = exportArchive([note], record([], 'wish', 'A1'), [route])
  const first = mergeArchive(text, [], [], [])
  assert.deepEqual([first.items.length, first.marks.length, first.added.length], [1, 1, 1])
  const next = mergeArchive(text, [note], first.marks, first.added)
  assert.equal(next.items.length, 1)
  assert.equal(next.added.length, 0)
  assert.equal(signature(route), signature({ ...route, legs: [[{ ...a, accuracy: 4 }, b], [outside]] }))
})
test('archive rejects malformed coordinates or conflicting IDs before modification', () => {
  for (const w of [
    { ...route, legs: [[{ ...a, lon: 185 }]] },
    { ...route, legs: [[a]] },
    { ...route, id: 'pending' },
  ]) {
    assert.throws(() => mergeArchive(exportArchive([], [], [w]), [], [], [route]))
  }
  assert.throws(() => mergeArchive(exportArchive([{ ...note, body: 'other' }], [], []), [note], [], []))
})
