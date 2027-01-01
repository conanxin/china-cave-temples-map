import test from 'node:test'
import assert from 'node:assert/strict'
import {
  niches,
  altar,
  halls,
  buildings,
  route,
  frame,
  dist,
  eras,
  lengths,
  privatePlates,
  firstView,
} from './village.ts'
import { model } from './villageModel.ts'
import { stops, nearest } from './villageStops.ts'
import { readRoute } from './evidenceLayers.ts'

test('旧村地址、独立路径、转向和站点', () => {
  assert.equal(readRoute('#/explore/shifo'), 'shifo')
  for (const site of ['temple', 'street'] as const) {
    const n = lengths[site]
    assert.ok(firstView(site).d < n)
    assert.deepEqual(route(site, n + 1), route(site, n))
    for (let d = 0; d < n; d++) {
      const { x, y, z, yaw } = frame(site, d)
      assert.ok([x, y, z, yaw].every(Number.isFinite))
      assert.ok(dist({ x, z }, route(site, d + 1)) < 1.1)
    }
    for (const s of stops[site]) {
      assert.ok(s.d >= 0 && s.d <= n)
      assert.equal(nearest(site, s.d), s)
    }
  }
  assert.ok(dist(route('street', 400), route('temple', 0)) > 500)
})
test('村庄仅在1993年推测图层绘制院落，不把户数当作房数', () => {
  for (const era of eras) {
    const on = buildings('street', era.id, true)
    assert.equal(on.homes.length > 0, era.id === 'occupied')
    assert.notEqual(on.homes.length, 53)
    assert.equal(buildings('street', era.id, false).homes.length, 0)
    assert.equal(on.halls.length, 0)
  }
})
test('造像志所记18尊、两期、龛型和像高', () => {
  assert.equal(niches.length, 16)
  assert.deepEqual(
    niches.filter((n) => n.phase === 1).map((n) => n.n),
    [4, 5, 6, 10, 11, 13, 15],
  )
  assert.deepEqual(
    niches.flatMap((n) => n.cm),
    [85, 85, 87, 85, 85, 87, 85, 51, 85, 85, 85, 80, 80, 86, 60, 80, 58, 88],
  )
  assert.ok(niches.every((n, i) => n.count === n.cm.length && (!i || n.z > niches[i - 1].z)))
  assert.equal(niches[0].shape, '葫芦形')
})
test('戒台寺分期处理千佛阁与三层方坛', () => {
  assert.equal(
    altar.reduce((n, v) => n + Math.round(v.h * 100), 0),
    325,
  )
  assert.deepEqual(
    altar.map((v) => v.size),
    [11.3, 9.6, 8.1],
  )
  assert.equal(halls.length, 24)
  assert.deepEqual(
    eras.map((e) => buildings('temple', e.id, true).halls.some((h) => h.name === '千佛阁')),
    [false, true, false, true],
  )
  assert.ok(halls.every((h) => h.depth > 1 && h.w >= h.depth - 0.01))
})
test('图版只允许个人文件内嵌的位图', () => {
  const p = {
    images: {
      one: 'data:image/webp;base64,YWJj',
      two: 'https://example.org',
      three: 'data:image/svg+xml;base64,YWJj',
    },
  }
  assert.deepEqual(privatePlates(p, 'https:'), {})
  assert.deepEqual(privatePlates(null, 'file:'), {})
  assert.deepEqual(privatePlates(p, 'file:'), { one: p.images.one })
})
test('各期网格能完整生成，拆迁与分期确实改变几何', () => {
  const size = (s: 'street' | 'temple', e: (typeof eras)[number]['id'], early = false) => {
    const { positions, colors } = model(s, e, true, early)
    assert.equal(positions.length, colors.length)
    assert.equal(positions.length % 9, 0)
    assert.ok(positions.every(Number.isFinite) && colors.every(Number.isFinite))
    return positions.length
  }
  for (const site of ['street', 'temple'] as const) {
    const counts = eras.map((e) => size(site, e.id))
    assert.equal(new Set(counts).size, 4)
    if (site === 'street') {
      assert.ok(size(site, 'ming', true) < counts[0])
      assert.ok(counts[2] > counts[3])
    }
  }
})
