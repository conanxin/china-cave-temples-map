import { zones } from './walk.ts'
import { sample, localPoint } from './terrain.ts'
import { linesFor, geo } from './trail.ts'
import { pointAt } from './fieldRoute.ts'
import { figures, mainWay } from './reading.ts'
import { footprints } from './landscape.ts'

export type Site = 'street' | 'temple'
export type Ground = { x: number; z: number }
export type View = { d: number; yaw: number; tilt: number; eye: boolean; radius: number }
export type Epoch = 'ming' | 'archive' | 'occupied' | 'relocated'
export const eras: { id: Epoch; year: string; label: string; street: string; temple: string }[] = [
  {
    id: 'ming',
    year: '明代',
    label: '题刻与行旅',
    street: '以两期佛龛和万历题刻为线索。淡色引路线表示行进方向，民居和庵宇形制留空。',
    temple: '明代记述先经永庆庵后到戒坛。以今日坛基示意院区位置，明代建筑形制留空。',
  },
  {
    id: 'archive',
    year: '民国',
    label: '香道与旧照',
    street: '从修路题记和游记看进香路径。聚落只示意范围，暂不向早期投放拆迁前的院落。',
    temple: '按文物志所记旧阁尺寸推演千佛阁。仅展示部分主体，院落位置借用今天的轮廓。',
  },
  {
    id: 'occupied',
    year: '1993',
    label: '拆迁前',
    street: '以《地名志》出版年为索引。沿沟两侧交错排院，留出村街。建筑开关可用于对照道路与崖面。',
    temple: '《门头沟文物志》第 35 页记千佛阁在 1965 年落架。此期保留阁址，周边建筑参考现代轮廓。',
  },
  {
    id: 'relocated',
    year: '2013 后',
    label: '村落搬迁',
    street: '据《京西古道》移去成片住宅，保留古槐、石路和崖壁。空地表示资料中断，未调查逐户拆除情况。',
    temple: '以当代建筑轮廓为参照，比较旧照中的屋脊与现有院落。屋顶与立面仍为示意。',
  },
]
const g = zones.find((z) => z.id === 'west')!.g
const line = linesFor(g, 'west', []).find((l) => l.way === mainWay)!
const local = (lon: number, lat: number) => ({ x: (lon - 116.09) * 85350, z: (39.871 - lat) * 111195 })
export const height = (x: number, z: number) =>
  sample(g, localPoint(g, 116.09 + x / 85350, 39.871 - z / 111195))
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max))
export const dist = (p: Ground, q: Ground) => Math.hypot(p.x - q.x, p.z - q.z)
// Separate synthetic paths. There is no inferred continuation across the missing stretch.
const court = [
  [-747, 255],
  [-783, 264],
  [-794, 266],
  [-797, 254],
  [-813, 258],
  [-819, 270],
  [-826, 273],
  [-831, 263],
  [-857, 268],
  [-866, 263],
  [-867, 223],
  [-887, 201],
  [-912, 194],
].map(([x, z]) => ({ x, z }))
const steps = court.map((p, i) => (i ? dist(p, court[i - 1]) : 0))
export const lengths = { street: 400, temple: steps.reduce((a, b) => a + b) }
export function route(site: Site, d: number): Ground {
  d = clamp(d, 0, lengths[site])
  if (site === 'street') {
    const { lon, lat } = geo(g, pointAt(line, 850 + d))
    return local(lon, lat)
  }
  let left = clamp(d, 0, lengths.temple)
  for (let i = 1; i < court.length; i++) {
    if (left <= steps[i]) {
      const a = court[i - 1],
        b = court[i],
        f = left / steps[i]
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }
    }
    left -= steps[i]
  }
  return court.at(-1)!
}
// Positive offset on the traveller's right. The modelling frame uses X east, Z south.
export function frame(site: Site, d: number, right = 0, span = 6) {
  const a = route(site, d - span),
    b = route(site, d + span),
    p = route(site, d)
  const yaw = Math.atan2(b.x - a.x, a.z - b.z)
  const x = p.x + Math.cos(yaw) * right,
    z = p.z + Math.sin(yaw) * right
  return { x, z, yaw, y: height(x, z) }
}
export const bridgeRise = (site: Site, d: number) =>
  site === 'street' ? Math.max(0, 1 - Math.abs(d - 28) / 9) * 0.84 : 0
export const yards = [108, 129, 149, 168, 189, 208, 228, 248, 270, 286].flatMap((d, i) =>
  [-1, 1].flatMap((side) => {
    if ((d > 205 && side === 1) || (i === 0 && side === -1)) return []
    const m = d + (side === 1 ? 4 : -3)
    const p = frame('street', m, side * (9 + (i % 3) * 0.6))
    return [{ ...p, d: m, side, width: 9 + ((i * 7 + side + 2) % 4), angle: p.yaw + (side * Math.PI) / 2 }]
  }),
)
export const halls = footprints.west.flatMap((b) => {
  if (!/殿|阁|楼|堂|亭/.test(b.name)) return []
  const ring = b.outline.map(([x, y]) => local(x, y))
  const { x, z } = ring[0]
  if (x < -990 || x > -755 || z < 150 || z > 340) return []
  // Fit an oriented bounding rectangle instead of assigning the modern polygon to an earlier date.
  const next = ring.map((_, i) => ring[(i + 1) % ring.length])
  const i = ring
    .map((p, j) => dist(p, next[j]))
    .reduce((best, len, j) => (len > dist(ring[best], next[best]) ? j : best), 0)
  let angle = Math.atan2(next[i].z - ring[i].z, next[i].x - ring[i].x)
  if (Math.sin(angle) > 0) angle += Math.PI
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const u = ring.map((p) => p.x * c + p.z * s),
    v = ring.map((p) => p.z * c - p.x * s)
  const mid = (a: number[]) => (Math.min(...a) + Math.max(...a)) / 2
  return [
    {
      name: b.name,
      id: b.id,
      angle,
      x: mid(u) * c - mid(v) * s,
      z: mid(v) * c + mid(u) * s,
      w: Math.max(...u) - Math.min(...u),
      depth: Math.max(...v) - Math.min(...v),
    },
  ]
})
export function buildings(site: Site, era: Epoch, hypothesis: boolean) {
  const chosen = halls.filter((h) => {
    if (site !== 'temple') return false
    if (era === 'ming') return h.name === '戒台殿'
    if (era === 'archive')
      return ['山门殿', '天王殿', '大雄宝殿', '戒台殿', '钟楼', '鼓楼', '千佛阁'].includes(h.name)
    return era === 'relocated' || h.name !== '千佛阁'
  })
  return {
    homes: site === 'street' && era === 'occupied' && hypothesis ? yards : [],
    halls: chosen,
    roofs: hypothesis && era !== 'ming',
    bridge: site === 'street' && era === 'occupied' && hypothesis,
  }
}
// 齐鸿浩《石佛村的摩崖造像》329–332 页。数值为像高（厘米），不含龛框。
const stature = [85, 87, 85, 87, 85, 51, 85, 85, 85, 80, 80, 86, 60, 80, 58, 88]
export const niches = figures.map((f) => ({
  ...f,
  cm: f.n === 2 ? [85, 87, 85] : [stature[f.n - 1]],
  shape: f.n === 1 ? '葫芦形' : f.phase === 1 ? '圆形' : f.n === 3 ? '弧顶，残损' : '弧顶长方形',
  page: f.n <= 5 ? 329 : f.n <= 11 ? 330 : 331,
  z: -45 + (f.n - 8.5) * 1.8,
}))
export const altar = [
  { size: 11.3, h: 1.4 },
  { size: 9.6, h: 0.95 },
  { size: 8.1, h: 0.9 },
]
export const firstView = (site: Site): View => ({
  d: site === 'street' ? 161 : 34,
  yaw: site === 'street' ? 0.36 : 0.22,
  tilt: 0.49,
  eye: false,
  radius: site === 'street' ? 64 : 92,
})
export function privatePlates(data: unknown, protocol: string): Record<string, string> {
  const entries = (data as { images?: Record<string, unknown> })?.images
  if (protocol !== 'file:' || !entries) return {}
  return Object.fromEntries(
    Object.entries(entries).filter(
      (e): e is [string, string] =>
        typeof e[1] === 'string' && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(e[1]),
    ),
  )
}
