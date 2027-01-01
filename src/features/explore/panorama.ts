// Source grid is an unbroken Web Mercator mosaic of 8 × 7 Mapzen z5 tiles.
export const W = 2048,
  H = 1792
const rad = Math.PI / 180
export function mercator(lon: number, lat: number) {
  return {
    x: ((lon + 180) * 8192) / 360 - 21 * 256,
    y: (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) * 4096 - 9 * 256,
  }
}
export const inverse = (x: number, y: number) => ({
  lon: ((x + 21 * 256) * 360) / 8192 - 180,
  lat: Math.atan(Math.sinh(Math.PI * (1 - (y + 9 * 256) / 4096))) / rad,
})
export const homeScene = { ...mercator(104, 35.8), zoom: 1, angle: 0, tilt: 40 }
export type Scene = typeof homeScene
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
export function bounded(c: Scene): Scene {
  return {
    ...c,
    x: clamp(c.x, 100, W - 100),
    y: clamp(c.y, 120, H - 80),
    zoom: clamp(c.zoom, 0.85, 18),
    tilt: clamp(c.tilt, 0, 63),
  }
}
export function frame(c: Scene, w: number, h: number) {
  const k = Math.min(w / 1510, h / 926) * c.zoom
  const s = Math.sin(c.angle * rad),
    a = Math.cos(c.angle * rad),
    squash = Math.cos(c.tilt * rad)
  const gain = Math.sin(c.tilt * rad) * Math.min(w * 0.097, h * 0.14) * Math.pow(c.zoom, 0.32)
  const project = (x: number, y: number, z = 0) => ({
    x: w / 2 + k * ((x - c.x) * a + (y - c.y) * s),
    y: h * 0.52 + k * ((y - c.y) * a - (x - c.x) * s) * squash - (gain * z) / 8500,
  })
  const unproject = (x: number, y: number) => ({
    x: c.x + ((x - w / 2) * a - ((y - h * 0.52) * s) / squash) / k,
    y: c.y + ((x - w / 2) * s + ((y - h * 0.52) * a) / squash) / k,
  })
  return { a, s, k, squash, gain, project, unproject }
}
export function pan(c: Scene, w: number, h: number, dx: number, dy: number) {
  const { a, s, k, squash } = frame(c, w, h)
  return bounded({
    ...c,
    x: c.x - (dx * a - (dy * s) / squash) / k,
    y: c.y - (dx * s + (dy * a) / squash) / k,
  })
}
export function zoomAt(c: Scene, w: number, h: number, factor: number, x: number, y: number) {
  const p = frame(c, w, h).unproject(x, y)
  const next = bounded({ ...c, zoom: c.zoom * factor })
  const q = frame(next, w, h).unproject(x, y)
  return bounded({ ...next, x: c.x + p.x - q.x, y: c.y + p.y - q.y })
}
export type Ground = { height: Uint16Array; rgb: Uint8ClampedArray }
export function makeGround(grid: Uint8Array): Ground {
  if (grid.length !== W * H) throw Error('地形块尺寸不符')
  const height = Uint16Array.from(grid, (b) => Math.round((b * b * 8500) / 65025))
  const rgb = new Uint8ClampedArray(W * H * 3)
  const stops = [
    [0, 112, 158, 126],
    [160, 154, 184, 138],
    [530, 196, 199, 148],
    [1200, 221, 200, 147],
    [2300, 197, 160, 110],
    [3600, 168, 129, 100],
    [4520, 179, 151, 129],
    [5600, 234, 227, 202],
    [6800, 255, 254, 243],
    [8600, 255, 255, 255],
  ]
  for (let i = 0; i < height.length; i++) {
    const v = height[i]
    if (!v) {
      rgb[i * 3] = 96
      rgb[i * 3 + 1] = 148
      rgb[i * 3 + 2] = 159
      continue
    }
    let j = 0
    while (v > stops[j + 1][0]) j++
    const l = stops[j],
      u = stops[j + 1],
      t = (v - l[0]) / (u[0] - l[0])
    const dx = (height[i + 1] ?? v) - (height[i - 1] ?? v),
      dy = (height[i + W] ?? v) - (height[i - W] ?? v)
    const hill = (0.8 + (dx + dy * 0.8) / 820) / Math.hypot(1, dx / 460, dy / 460)
    const shade = clamp((hill - 0.71) * 0.7, -0.51, 0.46)
    for (let n = 0; n < 3; n++) rgb[i * 3 + n] = (l[n + 1] * (1 - t) + u[n + 1] * t) * (1 + shade)
  }
  return { height, rgb }
}
export function elevation(g: Ground, x: number, y: number) {
  if (x < 0 || x >= W - 1 || y < 0 || y >= H - 1) return 0
  const u = x | 0,
    v = y | 0,
    i = v * W + u,
    t = x - u,
    b = y - v,
    r = g.height
  return ((1 - t) * r[i] + t * r[i + 1]) * (1 - b) + ((1 - t) * r[i + W] + t * r[i + W + 1]) * b
}
// Orthographic column renderer. March each column from near to far and hide
// samples behind the lowest visible ridge. Markers use the same projection.
export function renderGround(ctx: CanvasRenderingContext2D, g: Ground, c: Scene) {
  const w = ctx.canvas.width,
    h = ctx.canvas.height
  const out = ctx.createImageData(w, h),
    data = out.data,
    { k, s, a, squash, gain, unproject } = frame(c, w, h)
  const step = Math.min(0.86, Math.max(0.35, k * 0.6)),
    dx = (s * step) / k / squash,
    dy = (-a * step) / k / squash
  for (let x = 0; x < w; x++) {
    let bottom = h
    const p = unproject(x, h + gain + 1)
    let u = p.x,
      v = p.y
    for (let y = h + gain + 1; y >= -1 && bottom > 0; y -= step, u += dx, v += dy) {
      const ok = u >= 0 && u < W - 1 && v >= 0 && v < H - 1
      const z = ok ? elevation(g, u, v) : 0
      const top = Math.max(0, Math.floor(y - (gain * z) / 8500))
      if (top >= bottom) continue
      const i = (v | 0) * W + (u | 0),
        fx = u - (u | 0),
        fy = v - (v | 0)
      const air = (1 - Math.min(1, y / h)) * 0.14
      for (let m = 0; m < 3; m++) {
        let col = 182 + m * 9
        if (ok) {
          const j = 3 * i + m,
            r = g.rgb
          col =
            (r[j] * (1 - fx) + r[j + 3] * fx) * (1 - fy) +
            (r[j + W * 3] * (1 - fx) + r[j + W * 3 + 3] * fx) * fy
          col = col * (1 - air) + air * 222
        }
        for (let yy = top; yy < bottom; yy++) data[4 * (yy * w + x) + m] = col
      }
      for (let yy = top; yy < bottom; yy++) data[4 * (yy * w + x) + 3] = 255
      bottom = top
    }
  }
  ctx.putImageData(out, 0, 0)
}
