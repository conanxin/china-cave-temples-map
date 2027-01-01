import west from './dem/west.json' with { type: 'json' }
import north from './dem/07A.json' with { type: 'json' }
import south from './dem/07B.json' with { type: 'json' }
import kong from './dem/20.json' with { type: 'json' }

export const reliefs = { west, '07A': north, '07B': south, '20': kong }
export type Region = keyof typeof reliefs
export type Grid = ReturnType<typeof decode> & { fine?: (p: XY) => number | undefined }
export type XY = { x: number; y: number }
export function decode(source: typeof west) {
  const data = Uint8Array.from(atob(source.data), (c) => c.charCodeAt(0))
  const view = new DataView(data.buffer)
  if (view.byteLength !== 2 * source.w * source.h) throw Error('地形数据长度不符')
  const z = Array.from({ length: source.w * source.h }, (_, i) => view.getInt16(i * 2, true))
  const dy = 111195 / 3600
  const dx = dy * Math.cos(((source.north - (source.h - 1) / 7200) * Math.PI) / 180)
  return { ...source, z, dx, dy }
}
export function localPoint(grid: Grid, lng: number, lat: number) {
  return { x: ((lng - grid.west) * 3600) / (grid.w - 1), y: ((grid.north - lat) * 3600) / (grid.h - 1) }
}
export function sample(g: Grid, { x, y }: XY) {
  const precise = g.fine?.({ x, y })
  if (precise !== undefined) return precise
  const c = Math.min(g.w - 1, Math.max(0, x * (g.w - 1))),
    r = Math.min(g.h - 1, Math.max(0, y * (g.h - 1)))
  const left = Math.min(g.w - 2, Math.floor(c)),
    top = Math.min(g.h - 2, Math.floor(r))
  const a = c - left,
    b = r - top,
    i = top * g.w + left
  return (1 - b) * ((1 - a) * g.z[i] + a * g.z[i + 1]) + b * ((1 - a) * g.z[i + g.w] + a * g.z[i + g.w + 1])
}
export function transect(g: Grid, p: XY, q: XY) {
  const dx = (q.x - p.x) * (g.w - 1) * g.dx,
    dy = (q.y - p.y) * (g.h - 1) * g.dy
  const length = Math.hypot(dx, dy)
  const count = Math.max(1, Math.ceil(length / 30))
  const values = Array.from({ length: count + 1 }, (_, i) =>
    Math.round(sample(g, { x: p.x + ((q.x - p.x) * i) / count, y: p.y + ((q.y - p.y) * i) / count })),
  )
  const delta = values[count] - values[0]
  return { length: Math.round(length), values, delta, low: Math.min(...values), high: Math.max(...values) }
}

// North-up, oblique light from NW. Interpolation smooths display only.
export function drawTerrain(canvas: HTMLCanvasElement, g: Grid, contours: boolean) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const width = (canvas.width = 1120),
    height = (canvas.height = Math.round((width * (g.h - 1) * g.dy) / ((g.w - 1) * g.dx)))
  const buf = ctx.createImageData(width, height)
  const stops = [
    [189, 212, 190],
    [127, 166, 139],
    [196, 192, 142],
    [215, 173, 122],
    [251, 239, 205],
  ]
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const x = i / (width - 1),
        y = j / (height - 1),
        u = 0.55 / (g.w - 1),
        v = 0.55 / (g.h - 1)
      const h = sample(g, { x, y })
      const gx = (sample(g, { x: x + u, y }) - sample(g, { x: x - u, y })) / (1.1 * g.dx)
      const gy = (sample(g, { x, y: y + v }) - sample(g, { x, y: y - v })) / (1.1 * g.dy)
      const light = (0.72 + 1.02 * (gx + gy)) / Math.hypot(1, 2 * gx, 2 * gy)
      const t = Math.min(3.999, Math.max(0, (4 * (h - g.min)) / (g.max - g.min || 1)))
      const k = Math.floor(t),
        a = t - k
      const line = Math.abs(h - 25 * Math.round(h / 25))
      const ink =
        contours && h > 2
          ? Math.max(0, 1 - line / Math.max(0.45, 4.3 * Math.hypot(gx, gy))) *
            (Math.round(h / 25) % 4 ? 0.29 : 0.53)
          : 0
      const index = (j * width + i) * 4
      for (let m = 0; m < 3; m++) {
        const color = stops[k][m] * (1 - a) + stops[k + 1][m] * a
        buf.data[index + m] = (color + 78 * (light - 0.55)) * (1 - ink) + ink * 42
      }
      buf.data[index + 3] = 255
    }
  ctx.putImageData(buf, 0, 0)
}
