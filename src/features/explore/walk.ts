import { type Grid, type Region, type XY, localPoint, reliefs, decode } from './terrain.ts'
import { along, type Camera } from './flight.ts'
import { today } from './journey.ts'

export type Fix = { lat: number; lon: number; ele?: number; time?: string; accuracy?: number }
export type Walk = {
  id: string
  name: string
  source: 'GPS' | 'GPX' | '计划' | '演示'
  saved: string
  legs: Fix[][]
}
export const zones = (Object.keys(reliefs) as Region[]).map((id) => ({
  id,
  g: decode(reliefs[id]),
  code: id === 'west' ? 'A1' : id,
}))
export const cols = 40,
  rows = 28
export function km(m: number) {
  return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(2) + ' km'
}
export function meters(a: Fix, b: Fix) {
  const r = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)))
}
export function summary(w: Walk) {
  let distance = 0,
    count = 0,
    seconds = 0,
    lo = Infinity,
    hi = -Infinity
  for (const leg of w.legs)
    for (const [i, p] of leg.entries()) {
      count++
      if (p.ele !== undefined) {
        lo = Math.min(lo, p.ele)
        hi = Math.max(hi, p.ele)
      }
      if (!i) continue
      const prev = leg[i - 1]
      distance += meters(prev, p)
      if (prev.time && p.time) seconds += Math.max(0, Date.parse(p.time) - Date.parse(prev.time)) / 1000
    }
  const first = w.legs[0]?.[0]?.time
  return { distance, count, seconds, lo, hi, day: first ? today(new Date(first)) : w.saved.slice(0, 10) }
}
export function gap(a: Fix, b: Fix) {
  const d = meters(a, b)
  if (d > 350) return true
  if (!a.time || !b.time) return false
  const dt = (Date.parse(b.time) - Date.parse(a.time)) / 1000
  return dt < 0 || dt > 300 || (dt > 0 && d > 60 && d / dt > 20)
}
export function appendFix(w: Walk, p: Fix, split: boolean) {
  const last = w.legs.at(-1),
    prev = last?.at(-1)
  if (!split && prev && meters(prev, p) < 4) return w
  const legs =
    split || !last || !prev || gap(prev, p) ? [...w.legs, [p]] : [...w.legs.slice(0, -1), [...last, p]]
  return { ...w, legs }
}
const inside = (p: XY) => p.x >= 0 && p.y >= 0 && p.x <= 1 && p.y <= 1
export function windowLegs(w: Walk, g: Grid) {
  const paths: XY[][] = []
  for (const leg of w.legs) {
    let line: XY[] = []
    for (const { lon, lat } of leg) {
      const p = localPoint(g, lon, lat)
      if (!inside(p)) {
        line = []
        continue
      }
      if (!line.length) paths.push(line)
      line.push(p)
    }
  }
  return paths
}
export function covered(paths: XY[][]) {
  const cells = new Set<number>()
  for (const leg of paths)
    for (const p of leg)
      if (inside(p))
        cells.add(
          Math.min(rows - 1, Math.floor(p.y * rows)) * cols + Math.min(cols - 1, Math.floor(p.x * cols)),
        )
  return cells
}
export function flightPath(g: Grid, leg: XY[]) {
  const s = [0]
  for (let i = 1; i < leg.length; i++) {
    const a = leg[i - 1],
      b = leg[i]
    s.push(s[i - 1] + Math.hypot((b.x - a.x) * g.dx * (g.w - 1), (b.y - a.y) * g.dy * (g.h - 1)))
  }
  const length = s.at(-1) ?? 0
  function point(d: number) {
    let left = 0,
      right = leg.length - 1
    while (right - left > 1) {
      const m = (left + right) >> 1
      if (s[m] <= d) left = m
      else right = m
    }
    const a = leg[left],
      b = leg[right],
      t = (d - s[left]) / (s[right] - s[left] || 1)
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
  }
  function at(c: Camera, t: number) {
    const d = Math.max(0, Math.min(1, t)) * length
    const a = point(Math.max(0, d - 35)),
      b = point(Math.min(length, d + 35))
    return { ...along(g, c, a, b, 0), ...point(d) }
  }
  return { at, length }
}
export function example(g: Grid): Walk {
  return {
    id: 'demo',
    name: '示例曲线',
    source: '演示',
    saved: '',
    legs: [
      Array.from({ length: 100 }, (_, i) => {
        const u = i / 99
        return {
          lon: g.west + ((0.12 + 0.76 * u) * (g.w - 1)) / 3600,
          lat: g.north - ((0.66 - 0.33 * u + 0.13 * Math.sin(9 * u)) * (g.h - 1)) / 3600,
        }
      }),
    ],
  }
}
function number(v: string | null, max: number) {
  const n = Number(v)
  if (!v?.trim() || !Number.isFinite(n) || Math.abs(n) > max) throw Error('坐标或高程无效，未导入。')
  return n
}
export const uid = () => crypto.randomUUID?.() ?? Date.now() + '-' + Math.random()
export function readGPX(xml: string, name: string): Walk {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('请使用普通 GPX 文件。')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.documentElement.localName !== 'gpx' || doc.querySelector('parsererror'))
    throw Error('不是有效的 GPX 文件。')
  const find = (e: Element, key: string) => Array.from(e.children).filter((c) => c.localName === key)
  const root = doc.documentElement
  const tracks = find(root, 'trk'),
    plan = !tracks.length
  const list = plan ? find(root, 'rte') : tracks.flatMap((t) => find(t, 'trkseg'))
  const legs: Fix[][] = []
  let count = 0
  for (const group of list) {
    let line: Fix[] = []
    for (const el of find(group, plan ? 'rtept' : 'trkpt')) {
      if (++count > 50000) throw Error('单个文件超过 5 万点，请分段导入。')
      const p: Fix = { lat: number(el.getAttribute('lat'), 90), lon: number(el.getAttribute('lon'), 180) }
      const h = find(el, 'ele')[0],
        time = find(el, 'time')[0]?.textContent?.trim()
      if (h) p.ele = number(h.textContent, 15000)
      if (time && Number.isFinite(Date.parse(time))) p.time = new Date(time).toISOString()
      if (!plan && line.length && gap(line[line.length - 1], p)) line = []
      if (!line.length) legs.push(line)
      line.push(p)
    }
  }
  if (!count) throw Error('未找到轨迹段或路线点。')
  const label = find((plan ? list : tracks)[0], 'name')[0]?.textContent?.trim()
  return {
    id: uid(),
    name: (label || name.replace(/\.gpx$/i, '') || '导入轨迹').slice(0, 100),
    source: plan ? '计划' : 'GPX',
    saved: today(),
    legs,
  }
}
export function gpx(w: Walk) {
  const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const title = '<name>' + esc(w.name) + '</name>',
    plan = w.source === '计划',
    pt = plan ? 'rtept' : 'trkpt'
  const parts = w.legs
    .map((leg) => {
      const body = leg
        .map(
          (p) =>
            '<' +
            pt +
            ' lat="' +
            p.lat +
            '" lon="' +
            p.lon +
            '">' +
            (p.ele == null ? '' : '<ele>' + p.ele + '</ele>') +
            (p.time ? '<time>' + p.time + '</time>' : '') +
            '</' +
            pt +
            '>',
        )
        .join('\n')
      return plan ? '<rte>' + title + body + '</rte>' : '<trkseg>' + body + '</trkseg>'
    })
    .join('\n')
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Field Atlas" xmlns="http://www.topografix.com/GPX/1/1">' +
    (plan ? parts : '<trk>' + title + parts + '</trk>') +
    '</gpx>'
  )
}
export function ink(c: HTMLCanvasElement, paths: XY[][], cells: Set<number>, fog: boolean, plan: boolean) {
  const ctx = c.getContext('2d')!,
    w = c.width,
    h = c.height
  ctx.save()
  if (fog) {
    ctx.fillStyle = 'rgba(5,33,40,.69)'
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    for (const cell of cells)
      ctx.rect(((cell % cols) * w) / cols, (Math.floor(cell / cols) * h) / rows, w / cols, h / rows)
    ctx.fill('evenodd')
    ctx.strokeStyle = 'rgba(255,255,255,.12)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 1; i < cols; i++) {
      ctx.moveTo((w * i) / cols, 0)
      ctx.lineTo((w * i) / cols, h)
    }
    for (let i = 1; i < rows; i++) {
      ctx.moveTo(0, (h * i) / rows)
      ctx.lineTo(w, (h * i) / rows)
    }
    ctx.stroke()
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (plan) ctx.setLineDash([10, 10])
  ctx.beginPath()
  for (const leg of paths)
    leg.forEach(({ x, y }, i) => {
      if (!i) ctx.moveTo(x * w, y * h)
      else ctx.lineTo(x * w, y * h)
    })
  ctx.strokeStyle = '#0e3434'
  ctx.lineWidth = 9
  ctx.stroke()
  ctx.strokeStyle = plan ? '#fff' : '#ffcc60'
  ctx.lineWidth = 4
  ctx.stroke()
  for (const leg of paths)
    if (leg.length) {
      const a = leg[0]
      ctx.fillStyle = '#fffae7'
      ctx.beginPath()
      ctx.arc(a.x * w, a.y * h, 7, 0, Math.PI * 2)
      ctx.fill()
    }
  ctx.restore()
}
