import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  baseline,
  errors,
  film,
  pairs,
  checks,
  closure,
  gap,
  pairsCsv,
  project,
  warp,
  width,
  height,
} from './film.ts'

test('1967 strip checks are in held blocks, separated from adjacent duplicates', () => {
  assert.equal(film.raw, 671)
  assert.equal(pairs.length, 322)
  assert.equal(checks.length, 87)
  const blocks = new Set(checks.map((t) => [Math.floor(t.x / 50), Math.floor(t.y / 26)].join('/')))
  pairs.forEach((t, i) => {
    if (!t.check) assert(!blocks.has([Math.floor(t.x / 50), Math.floor(t.y / 26)].join('/')))
    for (let j = 0; j < i; j++) assert(Math.hypot(pairs[j].x - t.x, pairs[j].y - t.y) >= 8)
  })
})
test('1967: report held residuals in pixel units for both fits', () => {
  assert.equal(errors.median.toFixed(3), '0.497')
  assert.equal(errors.p90.toFixed(3), '1.444')
  assert.equal(errors.rms.toFixed(3), '0.804')
  assert.equal(baseline.rms.toFixed(3), '4.171')
  assert.deepEqual(project(400, 23, []), [400, 23])
})
test('terrain solution differs from catalogue interpolation; both use pixel edges', () => {
  assert.equal(gap.toFixed(2), '21.72')
  assert.equal(closure.toFixed(2), '1.11')
  assert.deepEqual(
    film.local.map((x) => x.peak.slice(1)),
    [
      [0, 0],
      [1, -1],
    ],
  )
})
test('aft resampling preserves linear gradients and masks the unmatched edges', () => {
  const source = new Uint8ClampedArray(width * height * 4)
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++) source[(width * row + col) * 4] = row * 2
  const result = warp(source)
  const k = (width * 60 + 800) * 4
  assert.equal(result[k], Math.round((project(800.5, 60.5)[1] - 0.5) * 2))
  assert.equal(result[k + 3], 255)
  assert.equal(result[(width * 113 + 800) * 4 + 3], 0)
})
test('CSV contains all check points, original observations and both residuals', () => {
  const rows = pairsCsv().trim().split('\r\n')
  assert.equal(rows.length, pairs.length + 1)
  assert.equal(rows.filter((s) => s.includes(',check,')).length, checks.length)
  assert(rows.every((row) => row.split(',').length === 8))
})
