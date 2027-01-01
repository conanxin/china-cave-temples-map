import assert from 'node:assert/strict'
import test from 'node:test'
import { chronicle, eras, matchSites, finds, discoveries } from './epochs.ts'
import { readRoute, routeFor, validCode } from './evidenceLayers.ts'
import { record } from './journey.ts'
import { frame, pan, homeScene, zoomAt, mercator, inverse, W, H } from './panorama.ts'
import { type Photo, pack, unpack, additions } from './album.ts'

test('all catalogue objects have period bins but only verified coordinates go on the terrain', () => {
  assert.equal(chronicle.length, 112)
  assert.equal(chronicle.filter((s) => s.url).length, 28)
  assert.equal(chronicle.filter((s) => !s.pins.length).length, 66)
  assert(chronicle.every((s) => s.bins.size > 0))
  const pins = chronicle.flatMap((s) => s.pins)
  assert.equal(pins.length, 52)
  for (const pin of pins) {
    const { x, y } = mercator(pin.lon, pin.lat)
    assert(x > 0 && x < W && y > 0 && y < H)
    const v = inverse(x, y)
    assert(Math.abs(v.lon - pin.lon) + Math.abs(v.lat - pin.lat) < 1e-9)
  }
})
test('named periods, ranges, and records without coordinates stay distinct', () => {
  assert.deepEqual(
    matchSites(1, 0, '').map((i) => i.c.code),
    ['20'],
  )
  const late = matchSites(eras.indexOf('民国'), 0, '')
  assert.equal(late.length, 3)
  assert(late.every((r) => !r.pins.length))
  assert.equal(matchSites(4, 0, '北山摩崖').length, 0)
  assert.equal(matchSites(4, 0, '莫高窟').length, 1)
  assert.equal(matchSites(0, 2, '07b')[0]?.c.code, '07')
  assert.equal(matchSites(0, 1, '07B').length, 0)
})
test('terrain pan and zoom stay anchored through rotation', () => {
  const c = { ...homeScene, angle: 67, tilt: 53 }
  const { x, y } = frame(c, 900, 520).unproject(415, 213)
  const z = zoomAt(c, 900, 520, 1.65, 415, 213)
  const vp = frame(pan(z, 900, 520, -60, 17), 900, 520).project(x, y)
  assert(Math.abs(vp.x - 355) + Math.abs(vp.y - 230) < 1e-8)
  assert.equal(zoomAt(c, 900, 520, 99, 450, 260).zoom, 18)
})
test('discoveries require both objects and never convert wishes to visits', () => {
  for (const f of finds) {
    assert(validCode(f.target) && f.pair.every(validCode))
    const one = record([], 'view', f.pair[0])
    assert(!discoveries(record(one, 'wish', f.pair[1]), []).some((d) => d.open))
    const both = record(one, 'view', f.pair[1])
    assert.deepEqual(
      discoveries(both, [])
        .filter((d) => d.open)
        .map((d) => d.name),
      [f.name],
    )
    assert(!both.some((m) => m.kind === 'visit'))
  }
})
test('new boards round trip without accepting fake place ids', () => {
  for (const k of ['roads', 'atlas', 'photos']) {
    assert.equal(readRoute(routeFor(k)), k)
    assert(!validCode(k))
    assert.equal(readRoute('#/explore/caves/' + k), 'A1')
  }
})
const photo: Photo = {
  id: 'f1',
  date: '',
  memo: '坡脚',
  code: '07B',
  file: new File(['test original'], '旧照片.webp', { type: 'image/webp', lastModified: 14 }),
}
test('binary photo pack round trips original bytes, captions and blank dates without duplicates', async () => {
  const copy = await unpack(pack([photo, { ...photo, id: 'f2' }]))
  assert.equal(copy.length, 2)
  assert.equal(await copy[1].file.text(), 'test original')
  assert.equal(copy[1].file.name, photo.file.name)
  assert.equal(copy[0].file.lastModified, 14)
  assert.equal(copy[0].memo, '坡脚')
  assert.equal(copy[0].date, '')
  assert.equal(additions([photo], copy)[0].id, 'f2')
})
test('photo import rejects unknown objects, partial data, repeated identifiers and trailing data', async () => {
  await assert.rejects(unpack(pack([{ ...photo, code: 'atlas' }])))
  await assert.rejects(unpack(pack([photo]).slice(0, -1)))
  await assert.rejects(unpack(pack([photo, photo])))
  await assert.rejects(unpack(new Blob([pack([photo]), 'trailing'])))
})
