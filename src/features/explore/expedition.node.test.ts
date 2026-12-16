import test from 'node:test'
import assert from 'node:assert/strict'
import { decode, reliefs, sample } from './terrain.ts'
import { along, steer, startCamera, projectView } from './flight.ts'
import { register, exercisePairs, worldFile, importTies } from './registration.ts'
import { mergeMarks, missions, record, type Mark } from './journey.ts'
import { keyFor, readRoute, routeFor, routeMode } from './evidenceLayers.ts'
import type { Entry } from './journal.ts'

const g = decode(reliefs.west)
const sheet = { name: 'scan.png', width: 600, height: 300, fingerprint: 'id', exercise: false }
const pack = (marks: Mark[]) => JSON.stringify({ schema: 'atlas-trail/1', visibility: 'private', marks })
const day = '2024-01-13'
function note(code: string, mode: Entry['mode'], date = day): Entry {
  return { id: code, mode, target: keyFor(code), updatedAt: day, fields: { 观察日期: date }, body: '记录' }
}
test('shareable surface and board routes survive reloading', () => {
  for (const [id, mode] of [
    ['A2', '3d'],
    ['1923', 'align'],
    ['07B', '3d'],
    ['tasks', ''],
    ['tracks', ''],
  ]) {
    const path = routeFor(id, mode)
    assert.equal(readRoute(path), id)
    assert.equal(routeMode(path), mode)
  }
})
test('steering is bounded and transect playback keeps the sight centre fixed in all four regions', () => {
  for (const data of Object.values(reliefs)) {
    const grid = decode(data)
    const c = along(grid, startCamera, { x: 0, y: 0.4 }, { x: 1, y: 0.4 }, 0.75)
    assert.equal(c.yaw, 90)
    assert.equal(steer(grid, c, 999999, 0).x, 1)
    assert.equal(steer(grid, c, -999999, 0).x, 0)
    const project = projectView(grid, c, 800, 500)
    const p = project(c.x, c.y, sample(grid, c))
    assert.ok(p.depth > 0 && Math.abs(p.x - 400) < 1e-7 && Math.abs(p.y - 255) < 1e-7)
  }
})
test('a held-out landmark does not affect the affine fit', () => {
  const fit = register(g, exercisePairs.slice(0, 4)),
    withCheck = register(g, exercisePairs)
  assert.deepEqual(fit.model.params, withCheck.model.params)
  assert.equal(fit.check, null)
  assert.ok(withCheck.fit < 1e-7)
  assert.ok(Math.abs(withCheck.check! - 0.004 * (g.w - 1) * g.dx) < 1e-7)
})
test('reject degenerate control points and flag reflected sheets', () => {
  assert.throws(() => register(g, exercisePairs.slice(0, 2)))
  assert.throws(() =>
    register(
      g,
      exercisePairs.map((p) => ({ ...p, image: { x: p.image.x, y: p.image.x } })),
    ),
  )
  assert.equal(
    register(
      g,
      exercisePairs.map((p) => ({ ...p, map: { ...p.map, x: 1 - p.map.x } })),
    ).mirrored,
    true,
  )
})
test('world file uses pixel centres with a north-up negative row increment', () => {
  const solution = register(g, exercisePairs)
  const [A, D, B, E, C, F] = worldFile(g, sheet, solution).trim().split('\n').map(Number)
  assert.ok(Math.abs(D) + Math.abs(B) < 1e-10 && A > 0 && E < 0)
  assert.ok(Math.abs(C - (A + B) / 2 - g.west - (0.1 * (g.w - 1)) / 3600) < 1e-9)
  assert.ok(Math.abs(F - (D + E) / 2 - g.north + (0.1 * (g.h - 1)) / 3600) < 1e-9)
  assert.ok(Math.abs(C + (sheet.width - 0.5) * A - g.west - (0.9 * (g.w - 1)) / 3600) < 1e-10)
})
test('point import requires matching original and region, and normalized positions', () => {
  const d = { schema: 'atlas-registration/1', region: 'west', source: sheet, pairs: exercisePairs }
  assert.deepEqual(importTies(JSON.stringify(d), 'west', sheet), d.pairs)
  assert.throws(() => importTies(JSON.stringify(d), '20', sheet))
  assert.throws(() => importTies(JSON.stringify(d), 'west', { ...sheet, fingerprint: 'other' }))
  assert.throws(() =>
    importTies(JSON.stringify({ ...d, pairs: [{ ...d.pairs[0], map: { x: 2, y: 0 } }] }), 'west', sheet),
  )
})
test('online actions never substitute for a dated visit with a matching field note', () => {
  const online = record(record(record([], 'roam', 'A2'), 'view', 'A2'), 'wish', 'A2')
  const check = (marks: Mark[], items: Entry[]) => missions(marks, items)[3].steps.map((s) => s.done)
  assert.deepEqual(check(online, [note('A2', '现场')]), [false, false, false, false])
  const marks = record(online, 'visit', 'A2', day)
  assert.deepEqual(check(marks, [note('A2', '练习'), note('A2', '现场', '2023-03-03')]), [
    true,
    false,
    false,
    false,
  ])
  assert.deepEqual(check(marks, [note('A2', '现场'), note('H2a', '判断')]), [true, true, true, false])
  assert.deepEqual(check(marks, [note('A2', '现场'), note('H2a', '判断'), note('H2b', '判断')]), [
    true,
    true,
    true,
    true,
  ])
  assert.equal(record(marks, 'visit', '1923'), marks)
})
test('Xiangtang children each require exploration and the parent owns the comparison', () => {
  const first = record([], 'roam', '07A')
  assert.deepEqual(
    missions(first, [note('07A', '问题')])[2].steps.map((s) => s.done),
    [true, false, false],
  )
  assert.ok(missions(record(first, 'roam', '07B'), [note('07', '问题')])[2].steps.every((s) => s.done))
})
test('trail merge is idempotent, preserves different dates and rejects conflicts and impossible dates', () => {
  const m = record([], 'visit', '20', day, 'memo')
  assert.deepEqual(mergeMarks(m, pack(m)), m)
  assert.equal(mergeMarks(m, pack(record([], 'visit', '20', '2024-02-29'))).length, 2)
  for (const date of [day, '2023-02-29', '2099-10-01'])
    assert.throws(() => mergeMarks(m, pack(record([], 'visit', '20', date, 'other'))))
  assert.equal(m[0].memo, 'memo')
})
