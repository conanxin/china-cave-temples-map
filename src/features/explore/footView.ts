import type { Projector } from './meshView.ts'
import { scenery, type Environment } from './landscape.ts'
import { sample, type Grid, type XY } from './terrain.ts'
import { clamp } from './flight.ts'
import { rad, type Pose, type Line } from './trail.ts'

// Rays are parameterized by forward distance in metres. Each nearer sample
// conceals the terrain below it. The trace uses the same projection and depths.
export function drawEye(
  ctx: CanvasRenderingContext2D,
  g: Grid,
  texture: ImageData,
  c: Pose,
  eye: number,
  line?: Line,
  environment?: Environment,
  model?: Projector,
) {
  const { width: w, height: h } = ctx.canvas,
    fx = Math.min(w * 0.76, h * 1.47)
  const horizon = h * 0.49 + Math.tan(c.pitch * rad) * fx
  const mx = (g.w - 1) * g.dx,
    my = (g.h - 1) * g.dy
  const sx = Math.sin(c.yaw * rad),
    sy = -Math.cos(c.yaw * rad),
    z = sample(g, c) + eye
  const buf = ctx.createImageData(w, h),
    data = buf.data,
    depth = new Float32Array(w * h)
  const tw = texture.width,
    th = texture.height,
    colors = texture.data
  const sunX = w / 2 + Math.tan((138 - c.yaw) * rad) * fx
  const sunY = horizon - 0.32 * fx
  for (let x = 0; x < w; x++) {
    const side = (x + 0.5 - w * 0.5) / fx,
      dx = (sx - sy * side) / mx,
      dy = (sy + sx * side) / my
    let lower = h
    for (let d = 0.5; d < 5350 && lower > 0; d += Math.min(9, d * 0.024 + 0.045)) {
      const u = c.x + d * dx,
        v = c.y + d * dy
      if (u < 0 || v < 0 || u > 1 || v > 1) break
      const elevation = sample(g, { x: u, y: v })
      const top = Math.max(0, Math.round(horizon + ((z - elevation) * fx) / d))
      if (top >= lower) continue
      const tx = u * (tw - 1.0001),
        ty = v * (th - 1.0001),
        ix = tx | 0,
        iy = ty | 0
      const j = (iy * tw + ix) * 4,
        a = tx - ix,
        b = ty - iy
      const haze = 1 - Math.exp(-d / 2450)
      const grain =
        (Math.sin(166 * u * mx + 4 * Math.cos(v * my * 32)) * 4 +
          Math.sin(v * my * 3 + Math.sin(u * mx * 4)) * 5) *
        Math.max(0, 1 - d / 58)
      for (let n = 0; n < 3; n++) {
        const i = j + n
        const t =
          (1 - b) * ((1 - a) * colors[i] + a * colors[i + 4]) +
          b * ((1 - a) * colors[i + tw * 4] + a * colors[i + tw * 4 + 4])
        const channel = (t + grain) * (1 - haze * 0.88) + haze * [184, 202, 209][n]
        for (let y = top; y < lower; y++) data[4 * (y * w + x) + n] = channel
      }
      for (let y = top; y < lower; y++) {
        depth[y * w + x] = d
        data[4 * (y * w + x) + 3] = 255
      }
      lower = top
    }
    const light = Math.cos((138 - c.yaw) * rad) > 0
    for (let y = 0; y < lower; y++) {
      const t = clamp(((horizon - y) / fx) * 1.52, 0, 1),
        i = (y * w + x) * 4
      const glow = light ? Math.max(0, 1 - (Math.hypot(x - sunX, y - sunY) / fx) * 1.6) ** 4 : 0
      data[i] = 241 - 157 * t + 126 * glow
      data[i + 1] = 236 - 86 * t + 68 * glow
      data[i + 2] = 213 - 21 * t + 26 * glow
      data[i + 3] = 255
    }
  }
  if (environment) scenery(environment, g, c, buf, depth, fx, horizon, z)
  model?.(buf, depth, fx, horizon, z)
  ctx.putImageData(buf, 0, 0)
  function project(p: XY, height: number) {
    const dx = (p.x - c.x) * mx,
      dy = (p.y - c.y) * my,
      d = dx * sx + dy * sy
    const x = w / 2 + (fx * (dy * sx - dx * sy)) / d,
      y = horizon + ((z - sample(g, p) - height) * fx) / d
    if (d < 0.52 || x < 0 || x >= w || y < 0 || y >= h) return
    const near = depth[Math.floor(y) * w + Math.floor(x)]
    if (near && near < d * 0.95 - 0.8) return
    return { x, y, d }
  }
  if (line) {
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass ? '#ffd474' : '#2b302fb8'
      let last: ReturnType<typeof project>
      for (let i = 1; i < line.line.length; i++) {
        const p = line.line[i - 1],
          q = line.line[i],
          len = Math.hypot((q.x - p.x) * mx, (q.y - p.y) * my)
        const steps = Math.ceil(len / 1.3)
        for (let k = 0; k <= steps; k++) {
          const t = k / steps
          const pt = project({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, 0.13)
          if (last && pt) {
            ctx.lineWidth = clamp((fx * 0.24) / pt.d, 1.5, 8) + (pass ? 0 : 2.8)
            ctx.beginPath()
            ctx.moveTo(last.x, last.y)
            ctx.lineTo(pt.x, pt.y)
            ctx.stroke()
          }
          last = pt
        }
      }
    }
    ctx.restore()
  }
  return project
}
