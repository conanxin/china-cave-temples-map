import { sample, type Grid, type XY } from './terrain.ts'
export type Camera = { x: number; y: number; yaw: number; pitch: number; range: number; exaggeration: number }
export const startCamera: Camera = { x: 0.49, y: 0.5, yaw: 339, pitch: 34, range: 3180, exaggeration: 1.5 }
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b))
const rad = Math.PI / 180
export function steer(g: Grid, c: Camera, forward: number, right: number): Camera {
  const s = Math.sin(c.yaw * rad),
    k = Math.cos(c.yaw * rad)
  return {
    ...c,
    x: clamp(c.x + (forward * s + right * k) / ((g.w - 1) * g.dx), 0, 1),
    y: clamp(c.y + (-forward * k + right * s) / ((g.h - 1) * g.dy), 0, 1),
  }
}
export function along(g: Grid, c: Camera, from: XY, to: XY, t: number): Camera {
  const u = clamp(t, 0, 1),
    dx = to.x - from.x,
    dy = to.y - from.y
  return {
    ...c,
    x: from.x + dx * u,
    y: from.y + dy * u,
    yaw: (Math.atan2(dx * (g.w - 1) * g.dx, -dy * (g.h - 1) * g.dy) / rad + 360) % 360,
  }
}
export function projectView(g: Grid, c: Camera, width: number, height: number) {
  const mx = (g.w - 1) * g.dx,
    my = (g.h - 1) * g.dy
  const s = Math.sin(c.yaw * rad),
    k = Math.cos(c.yaw * rad),
    p = c.pitch * rad
  const eyeX = c.x * mx - s * c.range * Math.cos(p),
    eyeY = c.y * my + k * c.range * Math.cos(p)
  const z = (sample(g, c) - g.min) * c.exaggeration
  const floor =
    eyeX >= 0 && eyeX <= mx && eyeY >= 0 && eyeY <= my
      ? (sample(g, { x: eyeX / mx, y: eyeY / my }) - g.min) * c.exaggeration
      : 0
  const eyeZ = Math.max(floor + 42, z + c.range * Math.sin(p))
  const tilt = Math.atan2(eyeZ - z, c.range * Math.cos(p))
  const down = Math.sin(tilt),
    horizontal = Math.cos(tilt),
    focal = Math.min(width * 0.79, height * 1.34)
  return (x: number, y: number, h: number) => {
    const rx = x * mx - eyeX,
      ry = y * my - eyeY,
      rh = (h - g.min) * c.exaggeration - eyeZ
    const fwd = rx * s - ry * k
    const depth = fwd * horizontal - rh * down
    return {
      x: width / 2 + (focal * (rx * k + ry * s)) / depth,
      y: height * 0.51 - (focal * (fwd * down + rh * horizontal)) / depth,
      depth,
    }
  }
}

// Software depth buffer keeps the relief usable offline, including without WebGL.
// Interpolate reciprocal depth and projected texture coordinates, not screen-space heights.
export function paintRelief(ctx: CanvasRenderingContext2D, g: Grid, texture: ImageData, c: Camera) {
  const { width: w, height: h } = ctx.canvas
  const project = projectView(g, c, w, h)
  const out = ctx.createImageData(w, h),
    buf = out.data,
    depths = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const f = y / h
    for (let i = y * w * 4; i < (y + 1) * w * 4; i += 4) {
      buf[i] = 168 + 75 * f
      buf[i + 1] = 202 + 36 * f
      buf[i + 2] = 209 + 12 * f
      buf[i + 3] = 255
    }
  }
  const n = g.w * g.h
  const xs = new Float32Array(n),
    ys = new Float32Array(n),
    zs = new Float32Array(n),
    us = new Float32Array(n),
    vs = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const u = (i % g.w) / (g.w - 1),
      v = Math.floor(i / g.w) / (g.h - 1)
    const point = project(u, v, g.z[i])
    xs[i] = point.x
    ys[i] = point.y
    zs[i] = point.depth > 2 ? 1 / point.depth : 0
    us[i] = u * (texture.width - 1) * zs[i]
    vs[i] = v * (texture.height - 1) * zs[i]
  }
  const color = texture.data
  function triangle(a: number, b: number, d: number) {
    if (!zs[a] || !zs[b] || !zs[d]) return
    const x0 = xs[a],
      x1 = xs[b],
      x2 = xs[d],
      y0 = ys[a],
      y1 = ys[b],
      y2 = ys[d]
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2))),
      right = Math.min(w - 1, Math.floor(Math.max(x0, x1, x2)))
    if (left > right) return
    const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2))),
      bottom = Math.min(h - 1, Math.floor(Math.max(y0, y1, y2)))
    if (top > bottom) return
    const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
    if (Math.abs(area) < 0.000001) return
    const du = (y2 - y0) / area,
      dv = (y0 - y1) / area
    for (let y = top; y <= bottom; y++) {
      let u = (left - x0) * du - ((y - y0) * (x2 - x0)) / area,
        v = (left - x0) * dv + ((y - y0) * (x1 - x0)) / area
      for (let x = left; x <= right; x++, u += du, v += dv) {
        const r = 1 - u - v
        if (r < -0.00001 || u < -0.00001 || v < -0.00001) continue
        const iz = r * zs[a] + u * zs[b] + v * zs[d],
          i = y * w + x
        if (iz <= depths[i]) continue
        depths[i] = iz
        const tx = Math.round((r * us[a] + u * us[b] + v * us[d]) / iz),
          ty = Math.round((r * vs[a] + u * vs[b] + v * vs[d]) / iz)
        const j = (ty * texture.width + tx) * 4
        const haze = clamp((1 / iz - 1200) / 10600, 0, 0.45)
        buf[i * 4] = color[j] * (1 - haze) + 197 * haze
        buf[i * 4 + 1] = color[j + 1] * (1 - haze) + 218 * haze
        buf[i * 4 + 2] = color[j + 2] * (1 - haze) + 222 * haze
      }
    }
  }
  for (let y = 1; y < g.h; y++)
    for (let x = 1; x < g.w; x++) {
      const i = y * g.w + x
      triangle(i - g.w - 1, i - g.w, i)
      triangle(i - g.w - 1, i, i - 1)
    }
  // Close the cut edge at the bottom of the dataset, leaving the skyline intact.
  for (let x = 0; x < w; x++) {
    let y = h - 1
    while (y >= 0 && !depths[y * w + x]) y--
    if (y < 0) continue
    for (let k = y + 1; k < h; k++) {
      const i = (k * w + x) * 4,
        fade = Math.min(30, (k - y) * 0.3)
      buf[i] = 112 - fade
      buf[i + 1] = 107 - fade
      buf[i + 2] = 81 - fade
    }
  }
  ctx.putImageData(out, 0, 0)
  return {
    project,
    visible: (p: { x: number; y: number; depth: number }) =>
      p.depth > 0 &&
      p.x >= 0 &&
      p.x < w - 1 &&
      p.y >= 0 &&
      p.y < h - 1 &&
      depths[Math.round(p.y) * w + Math.round(p.x)] <= 1 / Math.max(1, p.depth - 18),
  }
}
