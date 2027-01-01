import plans from './shifoCourts.json' with { type: 'json' }
import { distance, polygon, ll, scale, roofs, yards, inside, nearestRoad, type Pt } from './valley.ts'
import { clamp } from './village.ts'
export const azimuth = (a: Pt, b: Pt) => Math.atan2(b[0] - a[0], a[1] - b[1])
export const courts = plans.map((p, i) => {
  const ring = yards[i]
  const area = Math.abs(
    (ring.reduce(
      (n, [x, y], i) => n + x * ring[(i + 1) % ring.length][1] - y * ring[(i + 1) % ring.length][0],
      0,
    ) *
      scale ** 2) /
      2,
  )
  const chain = p.path.map(() => 0)
  for (let k = 1; k < chain.length; k++) chain[k] = chain[k - 1] + distance(p.path[k - 1], p.path[k])
  const houses = p.roofs.map((n) => roofs[n - 1])
  return {
    ...p,
    id: 'Y' + (i + 1),
    index: i,
    houses,
    area,
    ring,
    chain,
    total: chain.at(-1) ?? 0,
    street: nearestRoad(p.path[0] ?? p.center),
    focus: azimuth(p.center, houses[0].center),
  }
})
export type Court = (typeof courts)[number]
export function onLane(c: Court, d: number) {
  if (!c.path.length) return c.center
  const t = clamp(d, 0, c.total)
  const k = Math.max(
    1,
    c.chain.findIndex((n) => n >= t),
  )
  const s = (t - c.chain[k - 1]) / (c.chain[k] - c.chain[k - 1])
  return c.path[k - 1].map((v, j) => v + s * (c.path[k][j] - v))
}
export function orient(c: Court, d: number) {
  if (!c.total) return c.focus
  const heading = azimuth(onLane(c, d - 1.35), onLane(c, d + 1.35))
  const dif = c.focus - heading
  const t = clamp((d - c.total + Math.min(3, c.total * 0.45)) / Math.min(3, c.total * 0.45), 0, 1)
  return heading + Math.atan2(Math.sin(dif), Math.cos(dif)) * t * t * (3 - 2 * t)
}
export function byPoint(p: Pt) {
  const found = courts.find((c) => inside(p, c.ring))
  if (found) return found
  const related = courts.filter((c) => c.houses.some((h) => inside(p, h.ring)))
  return (related.length ? related : courts).reduce((best, c) =>
    distance(p, c.center) < distance(p, best.center) ? c : best,
  )
}
const segments = courts.flatMap((c) => c.walls.flatMap((l) => l.slice(1).map((p, i) => [l[i], p])))
const posts = courts.flatMap((c) => c.gate)
const cos = Math.cos,
  sin = Math.sin
export function openGround(p: Pt, details = true) {
  const [x, y] = p
  if (x < 190 || x > 1840 || y < 215 || y > 1410) return false
  for (const r of roofs) {
    const dx = (x - r.center[0]) * scale,
      dz = (y - r.center[1]) * scale
    if (Math.abs(dx) > 39 || Math.abs(dz) > 39) continue
    const u = dx * cos(r.angle) + dz * sin(r.angle),
      v = dz * cos(r.angle) - dx * sin(r.angle)
    if (Math.hypot(Math.max(0, Math.abs(u) - r.w / 2), Math.max(0, Math.abs(v) - r.h / 2)) < 0.23)
      return false
  }
  if (!details) return true
  for (const [a, b] of segments) {
    if (Math.abs(a[0] - x) > 35 || Math.abs(a[1] - y) > 35) continue
    const u = b[0] - a[0],
      v = b[1] - a[1]
    const t = clamp(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v), 0, 1)
    if (Math.hypot(x - a[0] - u * t, y - a[1] - v * t) * scale < 0.43) return false
  }
  return !posts.some((q) => distance(p, q) < 0.47)
}
// Substeps keep low-frame-rate devices from tunnelling through walls.
export function advance(p: Pt, yaw: number, meters: number, details = true) {
  const n = Math.max(1, Math.ceil(Math.abs(meters) / 0.11))
  const dx = (sin(yaw) * meters) / (scale * n),
    dy = (-cos(yaw) * meters) / (scale * n)
  let at = p
  for (let i = 0; i < n; i++) {
    const [x, y] = at
    const q = [x + dx, y + dy]
    if (openGround(q, details)) at = q
    else if (openGround([x + dx, y], details)) at = [x + dx, y]
    else if (openGround([x, y + dy], details)) at = [x, y + dy]
    else break
  }
  return at
}
export function courtFeatures() {
  const features = courts.flatMap((c) => {
    const item = (kind: string, coords: Pt[], level: string, index = 0) => ({
      type: 'Feature',
      id: [c.id, kind, index + 1].join('-'),
      properties: {
        yard: c.id,
        kind,
        level,
        roof_refs: c.houses.map((h) => h.id).join(','),
        basis: '2011-02-01 卫星影像与空间推演，未取得逐户测绘',
        reference_only: true,
      },
      geometry:
        kind === '候选院内空地' ? polygon(coords) : { type: 'LineString', coordinates: coords.map(ll) },
    })
    return [
      item('候选院内空地', c.ring, '影像判读'),
      ...c.walls.map((w, i) => item('墙段', w, '推演', i)),
      ...(c.gate.length ? [item('门洞', c.gate, '推演')] : []),
      ...(c.path.length ? [item('入院路线', c.path, '虚拟通道')] : []),
    ]
  })
  return { type: 'FeatureCollection', features }
}
