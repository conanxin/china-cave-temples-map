import type { Grid, XY } from './terrain.ts'
import { type Walk, type Fix, meters } from './walk.ts'
import { type Line, geo, pointIn, nearest, inside } from './trail.ts'
import { startCamera, clamp } from './flight.ts'
import type { Photo } from './album.ts'
import { titleFor, type Pilot, fieldFor } from './evidenceLayers.ts'

export type RecordPoint = {
  id: string
  title: string
  detail: string
  date: string
  position: Fix
  photo?: Photo
  code?: string
}
export type Station = RecordPoint & { distance: number; offset: number; foot: XY }
export const pointAt = (line: Line, d: number) => line.path.at(startCamera, clamp(d / line.path.length, 0, 1))
export function station(g: Grid, line: Line, item: RecordPoint): Station {
  const distance = nearest(g, line, pointIn(g, item.position)),
    foot = pointAt(line, distance)
  return { ...item, distance, foot, offset: meters(geo(g, foot), item.position) }
}
export function stations(g: Grid, line: Line, pilot: Pilot | undefined, photos: Photo[]) {
  const pins: RecordPoint[] = (pilot?.pins ?? []).map((p) => ({
    id: 'anchor-' + p.code,
    title: p.code + ' · ' + titleFor(p.code),
    detail: fieldFor(p.code)?.[2] ?? '',
    code: p.code,
    date: '2012',
    position: { lat: p.lat, lon: p.lng },
  }))
  const shots: RecordPoint[] = photos.flatMap((photo) =>
    photo.position && inside(pointIn(g, photo.position))
      ? [
          {
            id: 'shot-' + photo.id,
            title: photo.memo || photo.file.name,
            photo,
            code: photo.code,
            position: photo.position,
            detail: photo.position.method,
            date: photo.date,
          },
        ]
      : [],
  )
  return [...pins, ...shots].map((item) => station(g, line, item)).sort((a, b) => a.distance - b.distance)
}
// A timestamp can be matched only once and within a continuous recorded leg.
// Plan lines and demonstrators cannot produce a camera position.
export function atTime(walks: Walk[], ms: number) {
  if (!Number.isFinite(ms)) return
  const matches: { position: Fix; walk: string }[] = []
  for (const w of walks) {
    if (w.source !== 'GPX' && w.source !== 'GPS') continue
    for (const leg of w.legs) {
      const exact = leg.filter((p) => p.time && Date.parse(p.time) === ms)
      if (exact.length) {
        matches.push(...exact.map((position) => ({ position, walk: w.name })))
        continue
      }
      for (let i = 1; i < leg.length; i++) {
        const a = leg[i - 1],
          b = leg[i]
        if (!a.time || !b.time) continue
        const start = Date.parse(a.time),
          end = Date.parse(b.time)
        if (!(start < ms && ms < end && end - start <= 90000 && meters(a, b) <= 120)) continue
        const t = (ms - start) / (end - start)
        matches.push({
          position: { lat: a.lat + t * (b.lat - a.lat), lon: a.lon + t * (b.lon - a.lon) },
          walk: w.name,
        })
      }
    }
  }
  return matches.length === 1 ? matches[0] : undefined
}
export function fromTags(tags: Record<string, unknown>, walks: Walk[], minutes: number) {
  const stamp = String(tags.DateTimeOriginal ?? '').replace(/^(\d{4}):(\d\d):(\d\d) /, '$1-$2-$3T')
  const date = /^\d{4}-\d\d-\d\dT/.test(stamp) ? stamp.slice(0, 10) : ''
  const tz = /^[+-]\d\d:\d\d$/.test(String(tags.OffsetTimeOriginal))
    ? String(tags.OffsetTimeOriginal)
    : '+08:00'
  const time = date ? Date.parse(stamp + tz) + minutes * 60000 : NaN
  const lat = tags.latitude,
    lon = tags.longitude
  const direction = tags.GPSImgDirection
  const yaw =
    typeof direction === 'number' && direction >= 0 && direction < 360 && tags.GPSImgDirectionRef === 'T'
      ? direction
      : undefined
  if (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    (lon || lat)
  ) {
    return { date, position: { lat, lon, yaw, method: '照片 GPS' as const }, reason: '照片 GPS' }
  }
  const link = atTime(walks, time)
  if (link)
    return {
      date,
      position: { lat: link.position.lat, lon: link.position.lon, yaw, method: '轨迹推算' as const },
      reason: '时间匹配 · ' + link.walk,
    }
  return { date, reason: date ? '无唯一的同期轨迹' : '缺少拍摄时间或位置' }
}
export function nextStation(list: Station[], d: number, reverse: boolean) {
  const options = reverse ? list.slice().reverse() : list
  return options.find((p) => (reverse ? p.distance < d - 1e-6 : p.distance > d + 1e-6))
}
export function moveTo(
  d: number,
  seconds: number,
  speed: number,
  reverse: boolean,
  length: number,
  stop?: number,
) {
  const dest = clamp(d + (reverse ? -1 : 1) * clamp(seconds, 0, 0.35) * speed, 0, length)
  const hit = stop != null && (reverse ? stop < d && stop >= dest : stop > d && stop <= dest)
  return { d: hit ? stop : dest, pause: hit || (reverse ? dest === 0 : dest === length) }
}
export type Anchor = {
  lat: number
  lon: number
  yaw: number
  lift: number
  scale: number
  zUp: boolean
  era: string
}
export type ModelPlacement = Anchor & { file: File; id: string }
export function placements(put?: ModelPlacement, drop?: string) {
  return new Promise<ModelPlacement[]>((resolve, reject) => {
    const req = indexedDB.open('atlas-local-meshes', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('models', { keyPath: 'id' })
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('models', put || drop ? 'readwrite' : 'readonly'),
        s = tx.objectStore('models')
      if (put) s.put(put)
      if (drop) s.delete(drop)
      const list = s.getAll()
      tx.oncomplete = () => {
        db.close()
        resolve(list.result)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}
