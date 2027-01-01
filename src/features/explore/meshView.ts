import { type Grid, sample } from './terrain.ts'
import { type Pose, pointIn, rad } from './trail.ts'
import type { Anchor } from './fieldRoute.ts'

export type Part = {
  xyz: Float32Array
  faces?: Uint32Array
  colors?: Uint8Array
  uv?: Float32Array
  tex?: ImageData
  base: number
}
export type Mesh = { parts: Part[]; vertices: number; faces: number; span: number[] }
export type Layer = { mesh: Mesh; anchor: Anchor }
export type Projector = (
  buf: ImageData,
  depth: Float32Array,
  fx: number,
  horizon: number,
  eye: number,
) => void

export function modelLayer(g: Grid, p: Pose, layer: Layer): Projector {
  const { anchor: a, mesh } = layer
  const at = pointIn(g, a)
  const east = (at.x - p.x) * (g.w - 1) * g.dx,
    south = (at.y - p.y) * (g.h - 1) * g.dy
  return (buf, depth, fx, horizon, eye) => {
    const yaw = p.yaw * rad
    // Use the exact same forward depth and near surface as the terrain renderer.
    raster(
      buf,
      depth,
      mesh,
      fx,
      horizon,
      east * Math.cos(yaw) + south * Math.sin(yaw),
      sample(g, at) + a.lift - eye,
      east * Math.sin(yaw) - south * Math.cos(yaw),
      a.scale,
      (a.yaw - p.yaw) * rad,
    )
  }
}

export function raster(
  buf: ImageData,
  depth: Float32Array,
  mesh: Mesh,
  fx: number,
  horizon: number,
  x0: number,
  y0: number,
  d0: number,
  scale: number,
  angle: number,
) {
  const { width: w, height: h, data } = buf
  const cos = Math.cos(angle) * scale,
    sin = Math.sin(angle) * scale
  for (const { xyz, faces, base, colors, uv, tex } of mesh.parts) {
    const n = xyz.length / 3,
      px = new Float32Array(n),
      py = new Float32Array(n),
      pd = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const j = i * 3,
        x = xyz[j],
        z = xyz[j + 2],
        d = d0 - x * sin - z * cos
      if (d < 0.16) continue
      const sx = w / 2 + ((x0 + x * cos - z * sin) * fx) / d,
        sy = horizon - ((y0 + xyz[j + 1] * scale) * fx) / d
      px[i] = sx
      py[i] = sy
      pd[i] = 1 / d
      if (faces) continue
      const radius = Math.min(2, Math.floor((fx * 0.015) / d))
      for (let y = Math.max(0, Math.floor(sy) - radius); y <= Math.min(h - 1, Math.floor(sy) + radius); y++)
        for (
          let x = Math.max(0, Math.floor(sx) - radius);
          x <= Math.min(w - 1, Math.floor(sx) + radius);
          x++
        ) {
          const idx = y * w + x
          if (depth[idx] && depth[idx] < d) continue
          depth[idx] = d
          data[idx * 4] = colors?.[j] ?? base >> 16
          data[idx * 4 + 1] = colors?.[j + 1] ?? (base >> 8) & 255
          data[idx * 4 + 2] = colors?.[j + 2] ?? base & 255
          data[idx * 4 + 3] = 255
        }
    }
    if (!faces) continue
    for (let k = 0; k < faces.length; k += 3) {
      const a = faces[k],
        b = faces[k + 1],
        c = faces[k + 2]
      if (!pd[a] || !pd[b] || !pd[c]) continue
      const ax = px[a],
        ay = py[a],
        bx = px[b] - ax,
        by = py[b] - ay,
        cx = px[c] - ax,
        cy = py[c] - ay
      const det = bx * cy - by * cx
      if (Math.abs(det) < 0.001) continue
      const left = Math.max(0, Math.floor(Math.min(ax, px[b], px[c]))),
        right = Math.min(w - 1, Math.ceil(Math.max(ax, px[b], px[c])))
      const top = Math.max(0, Math.floor(Math.min(ay, py[b], py[c]))),
        bottom = Math.min(h - 1, Math.ceil(Math.max(ay, py[b], py[c])))
      if (left > right || top > bottom) continue
      const v = 3 * a,
        u = 3 * b,
        m = 3 * c
      const ex = xyz[u] - xyz[v],
        ey = xyz[u + 1] - xyz[v + 1],
        ez = xyz[u + 2] - xyz[v + 2],
        tx = xyz[m] - xyz[v],
        ty = xyz[m + 1] - xyz[v + 1],
        tz = xyz[m + 2] - xyz[v + 2]
      const nx = ey * tz - ez * ty,
        ny = ez * tx - ex * tz,
        nz = ex * ty - ey * tx
      const light =
        tex || colors
          ? 1
          : 0.64 + (0.39 * Math.abs(-0.47 * nx + 0.78 * ny + 0.4 * nz)) / (Math.hypot(nx, ny, nz) || 1)
      for (let y = top; y <= bottom; y++)
        for (let x = left; x <= right; x++) {
          const r = ((x - ax) * cy - (y - ay) * cx) / det,
            s = ((y - ay) * bx - (x - ax) * by) / det,
            q = 1 - r - s
          if (q < 0 || r < 0 || s < 0) continue
          const d = 1 / (q * pd[a] + r * pd[b] + s * pd[c]),
            idx = y * w + x
          if (depth[idx] && depth[idx] <= d) continue
          const A = q * pd[a] * d,
            B = r * pd[b] * d,
            C = s * pd[c] * d
          let red = base >> 16,
            green = (base >> 8) & 255,
            blue = base & 255
          if (tex && uv) {
            const f = uv[a * 2] * A + uv[b * 2] * B + uv[c * 2] * C,
              g = uv[a * 2 + 1] * A + uv[b * 2 + 1] * B + uv[c * 2 + 1] * C
            const i =
              4 *
              (Math.floor((f - Math.floor(f)) * tex.width) +
                Math.floor((g - Math.floor(g)) * tex.height) * tex.width)
            if (tex.data[i + 3] < 64) continue
            red = tex.data[i]
            green = tex.data[i + 1]
            blue = tex.data[i + 2]
          } else if (colors) {
            red = A * colors[v] + B * colors[u] + C * colors[m]
            green = A * colors[v + 1] + B * colors[u + 1] + C * colors[m + 1]
            blue = A * colors[v + 2] + B * colors[u + 2] + C * colors[m + 2]
          }
          const i = idx * 4
          depth[idx] = d
          data[i] = red * light
          data[i + 1] = green * light
          data[i + 2] = blue * light
          data[i + 3] = 255
        }
    }
  }
}
