import data from './gateReadings.json' with { type: 'json' }
import { courts, azimuth } from './courtPlan.ts'
import { facades } from './courtReview.ts'
import { ll, roofs, scale } from './valley.ts'

export const { plates, roads, target, size } = data
export type Plate = (typeof plates)[number]
export function residual(a: Plate, b: Plate) {
  if (a.face !== b.face || a.id === b.id) throw Error('需要同面两张不同照片')
  const checks = a.projected.map(([x, y], i) => {
    const dx = b.projected[i][0] - x,
      dy = b.projected[i][1] - y
    return { dx, dy, length: Math.hypot(dx, dy) }
  })
  return { checks, rms: Math.sqrt(checks.reduce((s, c) => s + c.length ** 2, 0) / checks.length) }
}
export const pairs = plates.flatMap((a) =>
  plates.filter((b) => a.face === b.face && a.id < b.id).map((b) => ({ a, b, ...residual(a, b) })),
)
export const priorities = [
  ['Y3', 'R011'],
  ['Y8', 'R024'],
  ['Y32', 'R208'],
].map(([yard, roof]) => {
  const c = courts.find((c) => c.id === yard)!
  const focus = c.houses.findIndex((h) => h.id === roof)
  const r = c.houses[focus]
  return { yard, roof, focus, index: c.index, yaw: azimuth(c.center, r.center), p: c.center, range: c.total }
})
export type Pose = { p: number[]; yaw: number; tilt: number; index: number; focus: number }
const degrees = (rad: number) => (rad * 180) / Math.PI
// Intersect the horizontal bearing with candidate roof edges, not the rendered walls.
// It intentionally ignores height, terrain, vegetation and the camera pitch.
export function planHit({ p, yaw }: Pick<Pose, 'p' | 'yaw'>) {
  const x = Math.sin(yaw),
    y = -Math.cos(yaw)
  let min = 100 / scale
  let hit = null
  for (const roof of roofs) {
    const ring = roof.ring
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length]
      const u = b[0] - a[0],
        v = b[1] - a[1],
        dx = a[0] - p[0],
        dy = a[1] - p[1]
      const denom = x * v - y * u
      if (Math.abs(denom) < 1e-9) continue
      const t = (dx * v - dy * u) / denom,
        along = (dx * y - dy * x) / denom
      if (t <= 1e-7 || t > min || along < 0 || along > 1) continue
      min = t
      const edge = facades.get(roof.id)?.revisit[i]
      hit = {
        roof: roof.id,
        edge: i + 1,
        rangeM: t * scale,
        point: ll([p[0] + t * x, p[1] + t * y]),
        contrast: edge ?? null,
      }
    }
  }
  return hit
}
export function camera(v: Pose, fov: number, late: boolean) {
  const c = courts[v.index]
  return {
    yardIndex: c.id,
    roofIndex: c.houses[v.focus]?.id ?? null,
    scene: late ? '2016-10' : '2011-02',
    virtualLonLat: ll(v.p),
    bearing: ((degrees(v.yaw) % 360) + 360) % 360,
    pitch: -degrees(v.tilt),
    verticalFov: fov,
    height: 1.63,
    plan2011: planHit(v),
    photoLonLat: null,
    match: 'unverified',
  }
}
export function jsonFile(file: string, data: unknown) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  link.href = url
  link.download = file + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
