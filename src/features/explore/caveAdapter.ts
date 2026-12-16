import { sites } from '../../data/sites.ts'
import { getVerifiedDisplayPoints } from '../../map/getVerifiedDisplayPoints.ts'
import { getSpatialExtentPolygons } from '../../map/getSpatialExtentPolygons.ts'

export const sourceURL =
  'https://github.com/conanxin/china-cave-temples-map/blob/27a56f4721975dd9a4415aedbff6a15e9a49e407/src/data/sites.ts'
export const caves = sites.map((site) => ({
  ...site,
  points: getVerifiedDisplayPoints([site]).map((p) => p.point),
  bounds: getSpatialExtentPolygons([site]),
}))
export type Cave = (typeof caves)[number]
export const caveFor = (code: string) =>
  caves.find((s) => s.code === code || s.points.some((p) => p.markerLabel === code))
export const markerCount = caves.reduce((sum, s) => sum + s.points.length, 0)
export const boundCount = caves.reduce((sum, s) => sum + s.bounds.length, 0)
export const filters = ['全部', '有坐标', '待定位', '有组成点', '有范围记录'] as const
export function lookup(query: string, filter: string) {
  const q = query.trim().toUpperCase()
  return caves.filter((s) => {
    if (
      (filter === '有坐标' && !s.points.length) ||
      (filter === '待定位' && s.points.length) ||
      (filter === '有组成点' && !s.subpoints?.length) ||
      (filter === '有范围记录' && !s.spatialExtents?.length)
    )
      return false
    if (/^\d+[A-Z]?$/.test(q))
      return s.code === q || String(s.id) === q || s.points.some((p) => p.markerLabel === q)
    return [
      s.name,
      ...s.aliases,
      s.province,
      s.prefecture,
      s.county,
      s.locality,
      ...s.mainPeriods,
      ...s.points.map((p) => p.subpointName),
    ].some((v) => v?.toUpperCase().includes(q))
  })
}
export function matchCode(cave: Cave, q: string) {
  return (
    cave.points.find((p) => [p.markerLabel, p.subpointName].includes(q.trim().toUpperCase()))?.markerLabel ??
    cave.code
  )
}
