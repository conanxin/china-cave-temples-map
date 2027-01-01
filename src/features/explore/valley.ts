import data from './shifo2011.json' with { type: 'json' }
import { clamp } from './village.ts'
export type Pt = number[]
export const scale = 0.91663489788
export const tile = { x: 107799, y: 49680, z: 17, columns: 8, rows: 6 }
export const dated = [
  { date: '2011-02-01', id: 10, release: '2014-02-20', product: '2014_r01', sensor: 'WV02', source: 0.5 },
  { date: '2016-10-31', id: 7072, release: '2018-03-28', product: '2018_r04', sensor: 'WV03', source: 0.31 },
]
export const imageURL = (i: number, x: number, y: number) =>
  'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/' +
  dated[i].id +
  '/17/' +
  (tile.y + y) +
  '/' +
  (tile.x + x)
export const metadata = (i: number) =>
  'https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_' +
  dated[i].product +
  '/MapServer/6/query?geometry=116.09%2C39.871&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=%2A&returnGeometry=false&f=json'
export function ll([x, y]: Pt) {
  const n = 2 ** tile.z
  return [
    ((tile.x + x / 256) / n - 0.5) * 360,
    (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - (2 * (tile.y + y / 256)) / n))),
  ]
}
export function worldAt([x, y]: Pt) {
  return { x: (x - 1044.2524) * scale, z: (y - 609.599) * scale }
}
export const { matrix, fit, checks, roads, yards } = data
export const gap = ([x, y, u, v]: Pt, apply = true) => {
  const [a, b, c, d, e, f] = matrix
  return scale * Math.hypot(x - (apply ? a * u + c * v + e : u), y - (apply ? b * u + d * v + f : v))
}
export const rmse = (set: Pt[], apply = true) =>
  Math.sqrt(set.reduce((m, p) => m + gap(p, apply) ** 2, 0) / set.length)
export function rect(center: Pt, w: number, h: number, angle: number) {
  const [x, y] = center,
    u = Math.cos(angle),
    v = Math.sin(angle)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => [x + (u * w * i - v * h * j) / 2, y + (v * w * i + u * h * j) / 2])
}
export const roofs = data.roofs.map((row, i) => {
  const [x, y, w, h, t, ink] = row as [number, number, number, number, number, string],
    angle = (t * Math.PI) / 180
  return {
    id: 'R' + String(i + 1).padStart(3, '0'),
    center: [x, y],
    w: w * scale,
    h: h * scale,
    angle,
    ink: ink[0],
    weak: ink.endsWith('?'),
    ring: rect([x, y], w, h, angle),
  }
})
export const uncertain = roofs.filter((r) => r.weak).length
export const roadNames = [
  '东南口至西口',
  '山腰回弯',
  '西坡下路',
  '西口岔道',
  '南侧弯道',
  '东侧短巷',
  '南坡支路',
]
export const distance = (p: Pt, q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1]) * scale
export const routes = roads.map((path, i) => {
  const chain = [0]
  for (let k = 1; k < path.length; k++) chain.push(chain[k - 1] + distance(path[k - 1], path[k]))
  return { path, chain, total: chain.at(-1)!, name: roadNames[i] }
})
export function at(index: number, d: number) {
  const { path, chain, total } = routes[index]
  const t = clamp(d, 0, total)
  const i = Math.max(
      1,
      chain.findIndex((v) => v >= t),
    ),
    s = (t - chain[i - 1]) / (chain[i] - chain[i - 1])
  return path[i].map((v, j) => v * s + (1 - s) * path[i - 1][j])
}
export function pose(index: number, d: number, eye: boolean) {
  const span = eye ? 7 : 18,
    a = at(index, d - span),
    b = at(index, d + span)
  return { ...worldAt(at(index, d)), yaw: Math.atan2(b[0] - a[0], a[1] - b[1]) }
}
export function nearestRoad(p: Pt, restrict?: number) {
  let hit = { index: 0, d: 0, offset: Infinity }
  routes.forEach(({ path, chain }, i) => {
    if (restrict !== undefined && restrict !== i) return
    for (let j = 1; j < path.length; j++) {
      const [x, y] = path[j - 1],
        a = path[j][0] - x,
        b = path[j][1] - y
      const t = clamp(((p[0] - x) * a + (p[1] - y) * b) / (a * a + b * b), 0, 1)
      const offset = distance(p, [x + t * a, y + t * b])
      if (offset < hit.offset) hit = { index: i, d: chain[j - 1] + t * (chain[j] - chain[j - 1]), offset }
    }
  })
  return hit
}
export const stops = [
  ['东南口', 0],
  ['南坡院落', 18],
  ['夹道', 24],
  ['村中', 38],
  ['回弯', 60],
  ['西坡', 79],
  ['西口', roads[0].length - 1],
].map(([label, k]) => ({ label: String(label), d: routes[0].chain[Number(k)] }))
export function inside(p: Pt, ring: Pt[]) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i],
      [u, v] = ring[j]
    if (y > p[1] !== v > p[1] && p[0] < ((u - x) * (p[1] - y)) / (v - y) + x) hit = !hit
  }
  return hit
}
export function geojson(showWeak = true) {
  const polygon = (ring: Pt[]) => {
    const points = ring.map(ll)
    if (
      ring.reduce(
        (s, [x, y], i) => s + x * ring[(i + 1) % ring.length][1] - y * ring[(i + 1) % ring.length][0],
        0,
      ) > 0
    )
      points.reverse()
    return { type: 'Polygon', coordinates: [[...points, points[0]]] }
  }
  const item = (id: string, kind: string, geometry: object, details = {}) => ({
    type: 'Feature',
    id,
    geometry,
    properties: {
      id,
      kind,
      source: 'DigitalGlobe WV02 / Esri Wayback 10 z17',
      date: dated[0].date,
      method: '影像目视判读，未经地面测量',
      ...details,
    },
  })
  return {
    type: 'FeatureCollection',
    features: [
      ...roofs
        .filter((r) => showWeak || !r.weak)
        .map((r) =>
          item(r.id, '候选屋面', polygon(r.ring), { confidence: r.weak ? '待核' : '较清楚', tone: r.ink }),
        ),
      ...yards.map((r, i) => item('Y' + (i + 1), '疑似院内空地', polygon(r))),
      ...routes.map((r, i) =>
        item(
          'L' + (i + 1),
          '道路中心线',
          { type: 'LineString', coordinates: r.path.map(ll) },
          { name: r.name, length_m: Math.round(r.total) },
        ),
      ),
    ],
  }
}
