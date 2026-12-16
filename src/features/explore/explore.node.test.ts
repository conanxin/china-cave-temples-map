import test from 'node:test'
import assert from 'node:assert/strict'
import { boundCount, caveFor, caves, lookup, markerCount, matchCode } from './caveAdapter.ts'
import { field, keyFor, pilotFrom, readRoute, routeFor } from './evidenceLayers.ts'
import { exportBook, mergeBook } from './journal.ts'

test('national index remains independent of site and camera records', () => {
  assert.deepEqual(
    [caves.length, markerCount, boundCount, caves.filter((c) => !c.points.length).length],
    [112, 52, 2, 66],
  )
  assert.equal(lookup('07', '全部').length, 1)
  assert.equal(matchCode(lookup('07a', '全部')[0], '07a'), '07A')
  assert.deepEqual(
    caveFor('07A')?.points.map((p) => p.markerLabel),
    ['07A', '07B'],
  )
  assert.equal(lookup('金灯寺', '待定位')[0].points.length, 0)
  assert.equal(caveFor('05')?.bounds.length, 0)
  assert.equal(caveFor('05')?.spatialExtents?.length, 2)
  assert.deepEqual(
    caves.filter((c) => c.bounds.length).map((c) => c.code),
    ['31', '46'],
  )
})
test('stable URLs and distinct keys for parent, child, fieldwork and claims', () => {
  for (const code of [...field.map((f) => f[0]), '07', '07A', '112', 'journal'])
    assert.equal(readRoute(routeFor(code)), code)
  assert.equal(readRoute('#/explore/caves/A2'), 'A1')
  assert.notEqual(keyFor('07'), keyFor('07A'))
  assert.notEqual(keyFor('H2a'), keyFor('H2b'))
})
test('unknown geometry or changed catalog rejected, only four legacy pins allowed', () => {
  const sample = {
    schema: 'cn-history-atlas/private-pilot/0.1',
    snapshotDate: '2026-12-16',
    visibility: 'private',
    anchors: field.slice(0, 6).map(([code], i) => ({
      id: keyFor(code),
      kind: 'legacy_photo_position',
      location: i < 4 ? { crs: 'WGS84', lng: i, lat: i } : null,
    })),
    catalog: caves.map((s) => ({ name: s.name, Code: s.code })),
  }
  assert.equal(pilotFrom(sample).pins.length, 4)
  sample.anchors[4].location = sample.anchors[0].location
  assert.throws(() => pilotFrom(sample))
  sample.anchors[4].location = null
  sample.catalog[0].name = 'unmatched'
  assert.throws(() => pilotFrom(sample))
})
test('legacy, round trip, duplicate, conflict and unknown target', () => {
  const legacy = {
    schema: 'field-note/0.1',
    visibility: 'private',
    items: ['BJ-A1', 'BJ1921', 'CAVE-07'].map((id) => ({
      id,
      body: '原手记',
      updatedAt: '2026-12-01T00:00:00Z',
    })),
  }
  const { items } = mergeBook([], JSON.stringify(legacy))
  assert.deepEqual(
    items.map((n) => n.target),
    [keyFor('A1'), keyFor('1921'), keyFor('07')],
  )
  assert.deepEqual(mergeBook([], exportBook(items)).items, items)
  assert.equal(mergeBook(items, JSON.stringify(legacy)).skipped, 3)
  assert.throws(() => mergeBook(items, exportBook([{ ...items[0], body: '另一版本' }])), /冲突/)
  assert.throws(() => mergeBook(items, exportBook([{ ...items[0], target: 'other:A1' }])))
  assert.equal(items[0].body, '原手记')
})
