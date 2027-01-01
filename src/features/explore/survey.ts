import type { Grid, XY } from './terrain.ts'
import { geo } from './trail.ts'
import proj4 from 'proj4'
import { fromArrayBuffer } from 'geotiff'

export type Survey = {
  file: string
  epsg: number
  spacing: number
  ratio: number
  read: (p: XY) => number | undefined
  center: XY
}
export async function readSurvey(bytes: ArrayBuffer, g: Grid, file: string): Promise<Survey> {
  const tif = await fromArrayBuffer(bytes)
  const im = await tif.getImage()
  const keys = im.getGeoKeys() ?? {}
  const epsg = keys.ProjectedCSTypeGeoKey ?? keys.GeographicTypeGeoKey
  const geographic = epsg === 4326 || epsg === 4490
  if (!geographic && !(epsg >= 32601 && epsg <= 32660))
    throw Error('请用 WGS84、CGCS2000 经纬度或 WGS84 北半球 UTM。')
  const tags = im.getFileDirectory()
  if (
    im.getSamplesPerPixel() !== 1 ||
    tags.ModelTransformation ||
    (keys.VerticalUnitsGeoKey && keys.VerticalUnitsGeoKey !== 9001)
  )
    throw Error('需正北朝上的单波段米制高程文件。')
  const [west, north] = im.getOrigin(),
    [dx, dy] = im.getResolution()
  const spacing = Math.max(geographic ? dx * 3600 * g.dx : dx, geographic ? -dy * 3600 * g.dy : -dy)
  if (!(dx > 0 && dy < 0 && spacing > 0 && spacing <= 32))
    throw Error('请使用正北朝上、间距不超过 32 米的 DEM。')
  const utm = geographic
    ? null
    : proj4('EPSG:4326', '+proj=utm +zone=' + (epsg - 32600) + ' +datum=WGS84 +units=m')
  const offset = keys.GTRasterTypeGeoKey === 2 ? 0 : 0.5
  function uv(x: number, y: number) {
    const ll = geo(g, { x, y })
    const [a, b] = utm ? utm.forward([ll.lon, ll.lat]) : [ll.lon, ll.lat]
    return [(a - west) / dx - offset, (b - north) / dy - offset]
  }
  // A small projection lattice avoids a full geodetic transform on every ray step.
  const n = 16
  const mesh = Array.from({ length: (n + 1) ** 2 }, (_, i) =>
    uv((i % (n + 1)) / n, Math.floor(i / (n + 1)) / n),
  )
  const us = mesh.map((p) => p[0]),
    vs = mesh.map((p) => p[1])
  const left = Math.max(0, Math.floor(Math.min(...us)) - 1),
    right = Math.min(im.getWidth(), Math.ceil(Math.max(...us)) + 2)
  const top = Math.max(0, Math.floor(Math.min(...vs)) - 1),
    bottom = Math.min(im.getHeight(), Math.ceil(Math.max(...vs)) + 2)
  const width = right - left,
    height = bottom - top
  if (!(width >= 2 && height >= 2)) throw Error('文件未覆盖当前试区，请切换区域。')
  if (width * height > 16500000) throw Error('试区内超过 1650 万像元，请裁切后加载。')
  const arr = (await im.readRasters({
    window: [left, top, right, bottom],
    samples: [0],
    interleave: true,
  })) as unknown as ArrayLike<number>
  const noData = im.getGDALNoData()
  const z = Float32Array.from(arr, (v) =>
    Number.isFinite(v) && v !== noData && v >= -500 && v <= 9000 ? v : NaN,
  )
  function read(p: XY) {
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return
    const sx = p.x * n,
      sy = p.y * n,
      i = Math.min(n - 1, sx | 0),
      j = Math.min(n - 1, sy | 0)
    const a = sx - i,
      b = sy - j,
      k = j * (n + 1) + i
    const interp = (d: number) =>
      (1 - b) * ((1 - a) * mesh[k][d] + a * mesh[k + 1][d]) +
      b * ((1 - a) * mesh[k + n + 1][d] + a * mesh[k + n + 2][d])
    const x = interp(0) - left,
      y = interp(1) - top
    if (x < 0 || y < 0 || x > width - 1 || y > height - 1) return
    const ix = Math.min(width - 2, x | 0),
      iy = Math.min(height - 2, y | 0),
      idx = iy * width + ix,
      u = x - ix,
      v = y - iy
    const value =
      (1 - v) * ((1 - u) * z[idx] + u * z[idx + 1]) + v * ((1 - u) * z[idx + width] + u * z[idx + width + 1])
    return Number.isFinite(value) ? value : undefined
  }
  let valid = 0,
    center: XY | undefined,
    dist = Infinity
  const ref = utm
    ? utm.inverse([west + (left + width / 2 + offset) * dx, north + (top + height / 2 + offset) * dy])
    : [west + (left + width / 2 + offset) * dx, north + (top + height / 2 + offset) * dy]
  const mid = { x: ((ref[0] - g.west) * 3600) / (g.w - 1), y: ((g.north - ref[1]) * 3600) / (g.h - 1) }
  if (read(mid) != null) {
    center = mid
    dist = 0
  }
  for (let i = 0; i < 10000; i++) {
    const p = { x: ((i % 100) + 0.5) / 100, y: (Math.floor(i / 100) + 0.5) / 100 }
    if (read(p) === undefined) continue
    valid++
    const delta = Math.hypot(p.x - mid.x, p.y - mid.y)
    if (delta < dist) {
      center = p
      dist = delta
    }
  }
  if (!center) throw Error('试区内未找到有效高程。')
  return { file, epsg, spacing, read, ratio: valid / 100, center }
}
