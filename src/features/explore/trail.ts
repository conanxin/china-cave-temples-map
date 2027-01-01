import osm from './roads-osm.json' with { type: 'json' }
import { type Grid, type XY, type Region, localPoint, sample } from './terrain.ts'
import { clamp, steer, startCamera } from './flight.ts'
import { type Fix, type Walk, flightPath, windowLegs, zones, meters } from './walk.ts'
import { chronicle } from './epochs.ts'
import { type Pilot, titleFor, fieldFor } from './evidenceLayers.ts'
import type { Photo } from './album.ts'

export type Position = {
  lon: number
  lat: number
  yaw?: number
  method: '地图估位' | '坐标录入' | '旧机位' | '现场定位' | '漫游估位' | '照片 GPS' | '轨迹推算'
  accuracy?: number
}
export type Pose = XY & { yaw: number; pitch: number }
export const rad = Math.PI / 180
export const heading = (v: number) => ((v % 360) + 360) % 360
export const names: Record<Region, string> = {
  west: '北京西山',
  '07A': '北响堂山',
  '07B': '南响堂山',
  '20': '孔望山',
}
export const pointIn = (g: Grid, p: Fix) => localPoint(g, p.lon, p.lat)
export function geo(g: Grid, p: XY) {
  return { lon: g.west + (p.x * (g.w - 1)) / 3600, lat: g.north - (p.y * (g.h - 1)) / 3600 }
}
export const inside = ({ x, y }: XY) => x >= 0 && x <= 1 && y >= 0 && y <= 1
export const regionOf = (p: Fix) => zones.find((z) => inside(pointIn(z.g, p)))?.id
export const asPose = (g: Grid, p: Position) => ({ ...pointIn(g, p), yaw: p.yaw ?? 0, pitch: 0 })
export function validPosition(p: Position) {
  return (
    !!p &&
    Number.isFinite(p.lon) &&
    Math.abs(p.lon) <= 180 &&
    Number.isFinite(p.lat) &&
    Math.abs(p.lat) <= 90 &&
    (p.yaw === undefined || (Number.isFinite(p.yaw) && p.yaw >= 0 && p.yaw < 360)) &&
    (p.accuracy === undefined || (Number.isFinite(p.accuracy) && p.accuracy >= 0)) &&
    ['地图估位', '坐标录入', '旧机位', '现场定位', '漫游估位', '照片 GPS', '轨迹推算'].includes(p.method)
  )
}
export function bearing(g: Grid, a: XY, b: XY) {
  return heading(Math.atan2((b.x - a.x) * g.dx * (g.w - 1), (a.y - b.y) * g.dy * (g.h - 1)) / rad)
}
export const routes = osm.ways.map((w) => ({
  id: 'way-' + w.id,
  way: w.id,
  name: w.name + (w.id === 1469840228 ? ' · 短段' : ''),
  points: w.coordinates.map(([lon, lat]) => ({ lon, lat })),
}))
export function linesFor(g: Grid, region: Region, walks: Walk[]) {
  const map =
    region === 'west'
      ? routes.map((r) => ({ id: r.id, name: r.name, way: r.way, line: r.points.map((p) => pointIn(g, p)) }))
      : []
  const personal = walks.flatMap((w) =>
    windowLegs(w, g).map((line, i) => ({
      id: w.id + '-' + i,
      name: w.source + ' · ' + w.name + ' · 段 ' + (i + 1),
      way: 0,
      line,
    })),
  )
  return [...map, ...personal]
    .map((r) => ({ ...r, path: flightPath(g, r.line) }))
    .filter((r) => r.path.length > 2)
}
export type Line = ReturnType<typeof linesFor>[number]
export function stride(g: Grid, c: Pose, forward: number, right: number) {
  const { x, y } = steer(g, { ...startCamera, ...c }, forward, right)
  return { ...c, x, y }
}
export function alongRoad(g: Grid, line: Line, d: number, reverse: boolean): Pose {
  const t = clamp(d / line.path.length, 0, 1)
  const { x, y, yaw } = line.path.at(startCamera, t)
  const sign = reverse ? -1 : 1
  const a = line.path.at(startCamera, clamp((d - sign * 8) / line.path.length, 0, 1))
  const b = line.path.at(startCamera, clamp((d + sign * 24) / line.path.length, 0, 1))
  const pitch =
    Math.atan2(
      sample(g, b) - sample(g, a),
      Math.max(8, Math.hypot((b.x - a.x) * g.dx * (g.w - 1), (b.y - a.y) * g.dy * (g.h - 1))),
    ) / rad
  return {
    x,
    y,
    yaw: a.x === b.x && a.y === b.y ? heading(yaw + (reverse ? 180 : 0)) : bearing(g, a, b),
    pitch: clamp(pitch * 0.85 - 4, -32, 26),
  }
}
export function nearest(g: Grid, line: Line, pose: XY) {
  const w = (g.w - 1) * g.dx,
    h = (g.h - 1) * g.dy
  let best = Infinity,
    d = 0,
    offset = 0
  for (let i = 1; i < line.line.length; i++) {
    const a = line.line[i - 1],
      b = line.line[i],
      vx = (b.x - a.x) * w,
      vy = (b.y - a.y) * h
    const x = (pose.x - a.x) * w,
      y = (pose.y - a.y) * h,
      span = Math.hypot(vx, vy)
    const s = clamp((vx * x + vy * y) / (span || 1), 0, span)
    const delta = Math.hypot(x - (vx * s) / (span || 1), y - (vy * s) / (span || 1))
    if (delta < best) {
      best = delta
      d = offset + s
    }
    offset += span
  }
  return d
}
export type Spot = Fix & {
  id: string
  code: string
  name: string
  question: string
  radius: number
  photo?: Photo
}
export function spots(pilot: Pilot | undefined, photos: Photo[]): Spot[] {
  const caves = chronicle.flatMap((r) =>
    r.pins.map((p) => ({
      id: 'cave-' + p.id,
      code: p.id,
      name: p.name,
      lon: p.lon,
      lat: p.lat,
      radius: 150,
      question: '从公共观察点看，崖面、谷口和道路之间有什么关系？记录一处可核对的地形参照。',
    })),
  )
  const stations = (pilot?.pins ?? []).map((p) => ({
    id: 'legacy-' + p.code,
    code: p.code,
    name: titleFor(p.code),
    lon: p.lng,
    lat: p.lat,
    radius: 55,
    question: fieldFor(p.code)![2],
  }))
  const stops = routes[0].points
  const waypoints = [0, Math.floor(stops.length / 2), stops.length - 1].map((n, i) => ({
    ...stops[n],
    id: 'lt-' + i,
    code: 'H2a',
    name: ['古道东侧观察点', '古道中段观察点', '古道西侧观察点'][i],
    radius: 75,
    question: [
      '辨认道路交会处的坡度和铺装变化，哪一侧能看清旧路？',
      '从能安全停留的位置观察，路面材料、排水和坡脚是否连续？',
      '回望来路，哪一处转折遮住了视线？写下一处可在旧照里复核的参照。',
    ][i],
  }))
  const images = photos.flatMap((photo) =>
    photo.position
      ? [
          {
            id: 'photo-' + photo.id,
            code: photo.code,
            name: '复拍 · ' + titleFor(photo.code),
            question: '找出旧照中仍可辨认的固定参照，记录方向、遮挡与变化。',
            radius: 55,
            lon: photo.position.lon,
            lat: photo.position.lat,
            photo,
          },
        ]
      : [],
  )
  return [...images, ...stations, ...waypoints, ...caves]
}
export type Reading = Fix & { accuracy: number; stamp: number }
export function usable(p: Reading, now: number) {
  return (
    Number.isFinite(p.accuracy) &&
    p.accuracy >= 0 &&
    p.accuracy <= 35 &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lon) <= 180 &&
    now - p.stamp >= -1000 &&
    now - p.stamp <= 20000
  )
}
export function nearby(sites: Spot[], p: Reading) {
  return sites.map((spot) => ({ spot, distance: meters(spot, p) })).sort((a, b) => a.distance - b.distance)
}
// Require two fresh, independent samples. Keep fired ids for this foreground session.
export function arrivalGate() {
  const sent = new Set<string>(),
    waiting = new Map<string, number>()
  let last = -Infinity
  return (sites: Spot[], p: Reading, now = Date.now()) => {
    const arrived: Spot[] = []
    if (p.stamp <= last) return arrived
    if (!usable(p, now)) {
      waiting.clear()
      return arrived
    }
    last = p.stamp
    for (const { spot, distance } of nearby(sites, p)) {
      if (sent.has(spot.id)) continue
      if (distance + p.accuracy > spot.radius) {
        waiting.delete(spot.id)
        continue
      }
      const since = waiting.get(spot.id)
      if (since === undefined || p.stamp - since > 30000) {
        waiting.set(spot.id, p.stamp)
        continue
      }
      if (p.stamp - since >= 2000) {
        sent.add(spot.id)
        arrived.push(spot)
      }
    }
    return arrived
  }
}
