import { fitAffine, applyTransform } from '../../georef/fitTransform.ts'
import type { Grid, XY, Region } from './terrain.ts'

export type Tie = { image: XY; map: XY; role: 'fit' | 'check' }
export type Sheet = { name: string; width: number; height: number; fingerprint: string; exercise: boolean }
export const exercisePairs: Tie[] = [
  [0.12, 0.12],
  [0.85, 0.1],
  [0.91, 0.82],
  [0.13, 0.91],
  [0.48, 0.5],
].map(([x, y], i) => ({
  image: { x, y },
  map: { x: 0.1 + 0.8 * x + (i === 4 ? 0.004 : 0), y: 0.1 + 0.8 * y },
  role: i === 4 ? 'check' : 'fit',
}))

export function register(grid: Grid, pairs: Tie[]) {
  const fit = pairs.filter((p) => p.role === 'fit')
  if (fit.length < 3) throw Error('至少需要三对控制点。')
  for (const key of ['image', 'map'] as const) {
    const pts = fit.map((p) => p[key])
    const mean = (axis: 'x' | 'y') => pts.reduce((s, p) => s + p[axis], 0) / pts.length
    const mx = mean('x'),
      my = mean('y')
    let xx = 0,
      yy = 0,
      xy = 0
    for (const p of pts) {
      xx += (p.x - mx) ** 2
      yy += (p.y - my) ** 2
      xy += (p.y - my) * (p.x - mx)
    }
    if (xx * yy - xy * xy < 1e-6 * (1 + (xx + yy) ** 2))
      throw Error('控制点过近或近似共线，请重新选择分布较开的点。')
  }
  const model = fitAffine(
    fit.map((p, i) => ({ id: String(i), pixel: p.image, ground: { lng: p.map.x, lat: p.map.y } })),
  )
  const [a, b, , d, e] = model.params
  if (!model.params.every(Number.isFinite) || Math.abs(a * e - b * d) < 1e-7)
    throw Error('图像被压缩成直线，请核查同名点。')
  const residuals = pairs.map((p) => {
    const { lng, lat } = applyTransform(model, p.image)
    return Math.hypot((lng - p.map.x) * (grid.w - 1) * grid.dx, (lat - p.map.y) * (grid.h - 1) * grid.dy)
  })
  const rmse = (role: Tie['role']) => {
    const v = residuals.filter((_, i) => pairs[i].role === role)
    return v.length ? Math.sqrt(v.reduce((s, d) => s + d * d, 0) / v.length) : null
  }
  return { model, residuals, fit: rmse('fit')!, check: rmse('check'), mirrored: a * e - b * d < 0 }
}

// World file order A, D, B, E, C, F. The origin is the centre of the top-left pixel.
export function worldFile(g: Grid, source: Sheet, result: ReturnType<typeof register>) {
  const [a, b, c, d, e, f] = result.model.params
  const dx = (g.w - 1) / 3600,
    dy = -(g.h - 1) / 3600
  const A = (a * dx) / source.width,
    D = (d * dy) / source.width,
    B = (b * dx) / source.height,
    E = (e * dy) / source.height
  return (
    [A, D, B, E, g.west + dx * c + (A + B) / 2, g.north + dy * f + (D + E) / 2]
      .map((n) => n.toFixed(14))
      .join('\n') + '\n'
  )
}
export function importTies(json: string, region: Region, source: Sheet): Tie[] {
  const doc = JSON.parse(json)
  const ok = (p: XY) => p && [p.x, p.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
  if (
    doc?.schema !== 'atlas-registration/1' ||
    doc.region !== region ||
    doc.source?.fingerprint !== source.fingerprint ||
    doc.source.width !== source.width ||
    doc.source.height !== source.height ||
    doc.source.exercise !== source.exercise
  )
    throw Error('区域或原图不匹配，请先选择同一份原图。')
  if (
    !Array.isArray(doc.pairs) ||
    doc.pairs.length > 100 ||
    !doc.pairs.every((p: Tie) => p && ok(p.image) && ok(p.map) && ['fit', 'check'].includes(p.role))
  )
    throw Error('点对格式错误。')
  return doc.pairs
}
