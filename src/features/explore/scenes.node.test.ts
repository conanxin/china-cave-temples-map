import test from 'node:test'
import assert from 'node:assert/strict'
import { writeArrayBuffer } from 'geotiff'
import { readSurvey } from './survey.ts'
import { footprints, stand, structures, observe } from './landscape.ts'
import { geo, inside } from './trail.ts'
import { zones } from './walk.ts'
import { sample } from './terrain.ts'
import { readRoute, routeFor } from './evidenceLayers.ts'
import { spherical, projectSphere } from './sphere.ts'

const g = zones.find((z) => z.id === 'west')!.g
const origin = { x: 0.4, y: 0.42 }
function tif(delta = 0, step = 0.00005) {
  const { lon, lat } = geo(g, origin)
  return writeArrayBuffer(new Uint8Array(16 * 16).fill(125), {
    width: 16,
    height: 16,
    GeographicTypeGeoKey: 4326,
    ModelPixelScale: [step, step, 0],
    ModelTiepoint: [0, 0, 0, lon + delta, lat, 0],
  })
}
test('small local elevation window overrides the DEM only where it has support', async () => {
  const file = await readSurvey(tif(), g, 'partial.tif')
  const grid = { ...g, fine: file.read }
  assert(file.spacing > 5 && file.spacing < 6)
  assert.equal(sample(grid, file.center), 125)
  assert.equal(file.read({ x: 0.8, y: 0.8 }), undefined)
  assert.equal(sample(grid, { x: 0.8, y: 0.8 }), sample(g, { x: 0.8, y: 0.8 }))
})
test('out-of-area and excessively coarse rasters are rejected', async () => {
  await assert.rejects(readSurvey(tif(1), g, 'outside.tif'), /未覆盖/)
  await assert.rejects(readSurvey(tif(0, 0.001), g, 'coarse.tif'), /间距/)
})
test('four independent sets of building footprints triangulate and provide in-bounds stations', () => {
  let count = 0
  for (const { id, g: grid } of zones) {
    const houses = structures(grid, id)
    assert.equal(houses.length, footprints[id].length)
    count += houses.length
    for (const house of houses) {
      assert(house.tri.length >= 3 && house.tri.length % 3 === 0)
      assert(house.ring.every((p) => p.z < house.roof && p.z > house.base))
    }
    const p = observe(grid, { trees: [], houses, built: true, wood: false }, 0, 1.7)
    assert(inside(p) && Number.isFinite(p.yaw) && Math.abs(p.pitch) <= 44)
  }
  assert.equal(count, 381)
})
const frame = (width: number, height: number) =>
  ({ width, height, data: new Uint8ClampedArray(width * height * 4) }) as ImageData
test('canopy aggregation masks buildings, thresholds and cover bits', () => {
  const im = frame(3, 3),
    mask = new Uint8ClampedArray(36)
  im.data[4] = 64 + 2
  assert.equal(stand(g, im, mask).length, 0)
  im.data[16] = 64 + 12
  assert.equal(stand(g, im, mask)[0].h, 12)
  mask[19] = 255
  assert.equal(stand(g, im, mask).length, 0)
})
test('spherical photo screening and stable direct route', () => {
  assert(spherical(4096, 2048) && !spherical(1600, 900) && !spherical(0, 0))
  assert.equal(readRoute(routeFor('pano')), 'pano')
})
test('equirectangular projection wraps through 360 degrees and reaches both poles', () => {
  const im = frame(8, 5)
  for (let i = 0; i < 40; i++) im.data[i * 4] = i
  function center(yaw: number, pitch = 0) {
    const view = frame(1, 1)
    projectSphere(im, view, { yaw, pitch, fov: 90 })
    return view.data[0]
  }
  assert.equal(center(0), 20)
  assert.equal(center(-180), center(180))
  assert.equal(center(0), center(360))
  assert.equal(center(0, 90), 4)
  assert.equal(center(0, -90), 36)
})
