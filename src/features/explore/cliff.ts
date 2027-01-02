import data from './shifoCrossing.json' with { type: 'json' }
import {
  at,
  routes,
  nearestRoad,
  distance,
  ll,
  matrix,
  scale,
  roofs,
  inside,
  checks,
  rmse,
  polygon,
  type Pt,
} from './valley.ts'
import { azimuth, courts } from './courtPlan.ts'
import { clamp } from './village.ts'

export const survey =
  'https://wwj.beijing.gov.cn/bjww/resource/cms/article/bjww_362762/10872052/2020101016413536793.pdf#page=22'
export const photo2016 = 'https://club.autohome.com.cn/bbs/thread/b53f3eecbf159f77/50767190-1.html'
export const photo2015 = 'https://you.yaochufa.com/funny/v_2139'
export const reports = [
  'https://www.fobao.cn/news/show-2276.html',
  'https://news.sina.cn/sa/2004-09-02/detail-ikkntiam0941795.d.html',
]
export function projectTile([x, y]: Pt) {
  const u = data.corner[0] + x / data.factor,
    v = data.corner[1] + y / data.factor
  const [a, b, c, d, e, f] = matrix
  return [a * u + c * v + e, b * u + d * v + f]
}
export const bridge = data.bridgePixels.map(projectTile),
  margin = data.marginPixels.map(projectTile)
export const angle = azimuth(bridge[0], bridge[1]),
  span = distance(bridge[0], bridge[1])
export const tie = nearestRoad(bridge[0], 0)
export const streetHeading = azimuth(at(0, tie.d - 10), at(0, tie.d + 10))
export const crossingTurn = Math.acos(Math.cos(angle - streetHeading))
export const fitError = rmse(checks)
export const theta = angle - Math.PI / 2
export const point = (u: number, v = 0) => [
  bridge[0][0] + (Math.cos(theta) * u - Math.sin(theta) * v) / scale,
  bridge[0][1] + (Math.sin(theta) * u + Math.cos(theta) * v) / scale,
]
export const sections = data.rows.map((r) => ({ ...r, shift: (r.band - r.road) * scale }))
export const band = sections.map((r) => [r.band, r.y])
const road = routes[0]
export const south = courts[16],
  north = courts[14]
export const main = road.path.filter(
  (_, i) => road.chain[i] > south.street.d && road.chain[i] < north.street.d,
)
export const trace = [south.path[0], ...main, north.path[0]]
function poly(path: Pt[]) {
  const chain = [0]
  for (let i = 1; i < path.length; i++) chain.push(chain[i - 1] + distance(path[i], path[i - 1]))
  return { path, chain, total: chain.at(-1)! }
}
export function locate(path: Pt[], p: Pt) {
  let gap = Infinity,
    d = 0,
    len = 0
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      u = b[0] - a[0],
      v = b[1] - a[1]
    const t = clamp(((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1), 0, 1)
    const l = distance(a, b),
      dis = distance(p, [a[0] + t * u, a[1] + t * v])
    if (dis < gap) {
      gap = dis
      d = len + t * l
    }
    len += l
  }
  return { gap, d }
}
export const bandDist = bridge.map((p) => locate(band, p).gap)
// Symmetric segment-end distances suffice for disjoint edges. Detect crossings separately.
function gapToRing(line: Pt[], ring: Pt[]) {
  const closed = ring.concat([ring[0]])
  const cross = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
  if (line.some((p) => inside(p, ring))) return 0
  for (let i = 1; i < line.length; i++)
    for (let j = 1; j < closed.length; j++) {
      const [a, b, c, d] = [line[i - 1], line[i], closed[j - 1], closed[j]]
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0
    }
  return Math.min(...ring.map((p) => locate(line, p).gap), ...line.map((p) => locate(closed, p).gap))
}
const testRoad = poly([
  [sections.at(-1)!.road, 685],
  ...main.filter((p) => p[1] < 685 && p[1] > 625),
  [sections[0].road, 625],
])
export const samples = roofs
  .filter((r) => r.center[1] >= 625 && r.center[1] <= 685 && locate(testRoad.path, r.center).gap <= 28)
  .map((r) => ({
    id: r.id,
    weak: r.weak,
    road: gapToRing(testRoad.path, r.ring),
    band: gapToRing(band, r.ring),
    ring: r.ring,
  }))
export const toBridge = poly(
  [...south.path].reverse().concat(
    main.filter((p) => p[1] > bridge[0][1]),
    [at(0, tie.d), bridge[1], point(13.5)],
  ),
)
export const back = poly([
  point(13.5),
  bridge[1],
  at(0, tie.d),
  ...main.filter((p) => p[1] < bridge[0][1]),
  ...north.path,
])
const turn = toBridge.total
export const track = poly([...toBridge.path, ...back.path.slice(1)])
export const crossD = toBridge.chain.at(-3)!
export const exitD = turn + back.chain[2]
export function position(d: number) {
  d = clamp(d, 0, track.total)
  const i = Math.max(
      1,
      track.chain.findIndex((s) => s >= d),
    ),
    from = track.path[i - 1],
    to = track.path[i]
  const fraction = (d - track.chain[i - 1]) / (track.chain[i] - track.chain[i - 1])
  return from.map((n, j) => n + (to[j] - n) * fraction)
}
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x))
export function walkFrame(d: number) {
  const p = position(d)
  let yaw = azimuth(position(d - 3), position(d + 3)),
    tilt = 0.055
  const s = d - turn
  if (Math.abs(s) <= 4) {
    // A continuous look left at the rock and then back across the bridge.
    yaw = angle - Math.PI * clamp((s + 1.25) / 4.5, 0, 1)
  }
  if (s < -4 && d > crossD - 9) {
    const t = clamp((d - crossD + 9) / 8, 0, 1)
    yaw += wrap(angle - yaw) * t
  }
  const look = clamp((d - crossD + 6) / 12, 0, 1) * clamp((turn + 4 - d) / 5, 0, 1)
  yaw -= 0.2 * look * clamp((d - crossD) / 9, 0, 1)
  const bankside = Math.exp(-(((d - crossD + 11) / 5) ** 2)) * clamp((crossD - d) / 3, 0, 1)
  yaw += 0.89 * bankside
  tilt += 0.17 * bankside
  tilt -= look * (0.16 + 0.46 * clamp((d - crossD) / 12, 0, 1))
  return { p, yaw, tilt }
}
export const stations = [
  {
    name: 'Y17 院心',
    d: 0,
    photo: 0,
    note: '按候选院心出发，沿模拟支路靠近村街。R091 至 R093 的朝向可以对读，门位未知。',
  },
  {
    name: '南侧巷口',
    d: south.total,
    photo: 0,
    note: '向北沿旧村主线走。屋面是 2011 年的判读框，沿街院墙和入口仍为推演。',
  },
  {
    name: '沟边',
    d: crossD - 11,
    photo: 0,
    note: '向右看。桥洞、沟岸、白栏和亭子在同一张照片里。模型按这层关系组织。',
  },
  {
    name: '桥头',
    d: crossD,
    photo: 1,
    note: '主线继续向北，横向通道折向崖前。向东的短段参考 2016 年亮带，桥下走向为推演。',
  },
  {
    name: '桥面',
    d: crossD + span * 0.56,
    photo: 2,
    note: '2016 年照片中残碑上可读到二〇一一年重修。2 月的卫星图无法确定当时的桥面形制。',
  },
  {
    name: '崖前',
    d: turn - 2,
    photo: 3,
    note: '抬头辨认上排圆龛和下排并列造像，再向左看一龛三尊。不同龛组之间的距离仍为估计。',
  },
  { name: '回望村街', d: turn + 5, photo: 4, note: '回到桥头再往北走。跨沟线和主街是两条不同的线。' },
  {
    name: '北侧转弯',
    d: exitD + 29,
    photo: 5,
    note: '这里离开桥区，沿路转折。可以回看路西的候选屋面和另一条浅色带。',
  },
  {
    name: 'Y15 院心',
    d: track.total,
    photo: 1,
    note: '沿模拟通道进入 Y15，检视 R071 至 R073。这段路没有提供逐户院界。',
  },
]
export function spatialFile() {
  const features: { type: string; geometry: object; properties: object }[] = []
  function line(id: string, path: Pt[], source: string) {
    features.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: path.map(ll) },
      properties: { id, source, status: 'hypothesis' },
    })
  }
  line('road', trace, '2011 candidate road')
  line('band', band, '2011 pale line, function unknown')
  line('bridge', bridge, '2016 crossing proxy only')
  line('margin', margin, '2016 shadow margin, not cliff survey')
  line('walk', track.path, 'virtual walk, includes return')
  for (const c of [south, north])
    features.push({
      type: 'Feature',
      geometry: polygon(c.ring),
      properties: { id: c.id, source: '2011 candidate courtyard', status: 'hypothesis' },
    })
  for (const { ring, ...rest } of samples)
    features.push({
      type: 'Feature',
      geometry: polygon(ring),
      properties: { ...rest, source: '2011 candidate roof, distances in m', status: 'hypothesis' },
    })
  return { type: 'FeatureCollection', features }
}

// A separate virtual observation transect. Do not use this as a surveyed access path.
export const bedLength = 14
export function bedFrame(d: number) {
  const t = clamp(d, 0, bedLength),
    v = bedLength / 2 - t
  const lookUp = Math.exp(-((v * v) / 8))
  return { p: point(5.04, v), yaw: theta + 0.48 * clamp((-v - 1) / 6, 0, 1), tilt: -0.115 - 0.22 * lookUp }
}
