import earcut from 'earcut'
import { sample, type Grid, type XY, type Region } from './terrain.ts'
import { pointIn, rad, type Pose } from './trail.ts'
import blocks from './scenes/buildings.json' with { type: 'json' }
export const footprints = blocks.areas
type P = { x: number; y: number; z: number }
type Tree = P & { h: number; id: number }
type House = { ring: P[]; tri: number[]; roof: number; base: number; temple: boolean }
export type Environment = { trees: Tree[]; houses: House[]; wood: boolean; built: boolean }
export function structures(g: Grid, region: Region): House[] {
  const mx = g.dx * (g.w - 1),
    my = g.dy * (g.h - 1)
  return footprints[region].map((b) => {
    const ring = b.outline.map(([lon, lat]) => {
      const p = pointIn(g, { lon, lat })
      return { x: p.x * mx, y: p.y * my, z: sample(g, p) }
    })
    const tri = earcut(ring.flatMap((v) => [v.x, v.y]))
    const ys = ring.map((v) => v.z),
      base = Math.min(...ys) - 1
    const temple = /庙|殿|山门|楼|塔|寺|阁|亭|钟|祠/.test(b.name) || b.type === 'temple'
    return { ring, tri, base, temple, roof: Math.max(...ys) + (temple ? 6 : 5) }
  })
}
export function stand(g: Grid, data: ImageData, occupied: Uint8ClampedArray) {
  const trees: Tree[] = [],
    mx = g.dx * (g.w - 1),
    my = g.dy * (g.h - 1)
  const { width: w, height: h } = data
  // Aggregate the canopy into local peaks. These represent patches, not a stem inventory.
  for (let j = 0; j < h - 2; j += 3)
    for (let i = 0; i < w - 2; i += 3) {
      let high = 0,
        index = 0
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) {
          const q = (j + a) * w + i + b
          const z = data.data[q * 4] & 63
          if (z > high) {
            high = z
            index = q
          }
        }
      const cover = data.data[index * 4] >> 6
      if (high < 3 || occupied[index * 4 + 3] || (cover === 3 && high < 5)) continue
      const x = ((index % w) + 0.5) / w,
        y = (Math.floor(index / w) + 0.5) / h
      trees.push({ x: x * mx, y: y * my, z: sample(g, { x, y }), h: high, id: index })
    }
  return trees
}
type Vert = { x: number; y: number; d: number }
export function scenery(
  env: Environment,
  g: Grid,
  c: Pose,
  buf: ImageData,
  depth: Float32Array,
  fx: number,
  horizon: number,
  eyeZ: number,
) {
  const { width: w, height: h, data } = buf
  const camX = c.x * (g.w - 1) * g.dx,
    camY = c.y * (g.h - 1) * g.dy
  const sx = Math.sin(c.yaw * rad),
    sy = -Math.cos(c.yaw * rad)
  const vertex = (p: P, z: number) => {
    const dx = p.x - camX,
      dy = p.y - camY,
      d = dx * sx + dy * sy
    return { x: w / 2 + (fx * (dy * sx - dx * sy)) / d, y: horizon + ((eyeZ - z) * fx) / d, d }
  }
  function paint(i: number, d: number, r: number, b: number, t: number) {
    const haze = Math.min(0.78, d * 0.00045)
    data[4 * i] = r * (1 - haze) + 198 * haze
    data[4 * i + 1] = b * (1 - haze) + 211 * haze
    data[4 * i + 2] = t * (1 - haze) + 209 * haze
    depth[i] = d
  }
  function face(a: Vert, b: Vert, f: Vert, r: number, v: number, t: number) {
    if (a.d < 0.6 || b.d < 0.6 || f.d < 0.6) return
    const l = Math.max(0, Math.floor(Math.min(a.x, b.x, f.x))),
      right = Math.min(w - 1, Math.ceil(Math.max(a.x, b.x, f.x)))
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y, f.y))),
      end = Math.min(h - 1, Math.ceil(Math.max(a.y, b.y, f.y)))
    if (l > right || top > end) return
    const area = (b.x - a.x) * (f.y - a.y) - (f.x - a.x) * (b.y - a.y)
    if (Math.abs(area) < 0.01) return
    for (let y = top; y <= end; y++)
      for (let x = l; x <= right; x++) {
        const u = ((x - a.x) * (f.y - a.y) - (y - a.y) * (f.x - a.x)) / area
        const m = ((y - a.y) * (b.x - a.x) - (x - a.x) * (b.y - a.y)) / area
        if (u < 0 || m < 0 || u + m > 1) continue
        const d = 1 / ((1 - u - m) / a.d + u / b.d + m / f.d),
          i = y * w + x
        if (!depth[i] || d < depth[i]) paint(i, d, r, v, t)
      }
  }
  if (env.built)
    for (const { ring, base, roof, tri, temple } of env.houses) {
      const low = ring.map((p) => vertex(p, base)),
        high = ring.map((p) => vertex(p, roof))
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length,
          a = ring[i],
          b = ring[j]
        const light =
          0.65 + 0.36 * Math.abs((b.x - a.x + 0.6 * (b.y - a.y)) / (Math.hypot(b.x - a.x, b.y - a.y) || 1))
        const tint: [number, number, number] = temple
          ? [163 * light, 88 * light, 58 * light]
          : [222 * light, 206 * light, 173 * light]
        const baseEdge = vertex(a, roof - 0.42),
          nextEdge = vertex(b, roof - 0.42)
        face(low[i], baseEdge, low[j], ...tint)
        face(baseEdge, nextEdge, low[j], ...tint)
        face(baseEdge, high[i], nextEdge, 70 * light, 67 * light, 60 * light)
        face(high[i], high[j], nextEdge, 70 * light, 67 * light, 60 * light)
      }
      for (let i = 0; i < tri.length; i += 3)
        face(
          high[tri[i]],
          high[tri[i + 1]],
          high[tri[i + 2]],
          temple ? 76 : 134,
          temple ? 79 : 129,
          temple ? 72 : 121,
        )
    }
  if (!env.wood) return
  // Spherical crown clusters in the same depth buffer as the terrain and walls.
  for (const tree of env.trees) {
    const dx = tree.x - camX,
      dy = tree.y - camY,
      d = dx * sx + dy * sy
    if (d < 2.5 || d > 1650 || Math.abs(dy * sx - dx * sy) > (w * 0.51 * d) / fx + tree.h * 0.53) continue
    const mid = vertex(tree, tree.z + tree.h * 0.62)
    const s = (fx * tree.h) / d
    if (mid.y < -0.65 * s || mid.y > h + 0.6 * s) continue
    const id = tree.id
    const color = (id * 13) % 31,
      width = (Math.min(6, tree.h * 0.38) * fx) / d
    if (s > 15) {
      const left = Math.max(0, Math.round(mid.x - s * 0.022)),
        right = Math.min(w - 1, Math.ceil(mid.x + s * 0.022))
      for (let y = Math.max(0, Math.floor(mid.y)); y < Math.min(h, mid.y + s * 0.69); y++)
        for (let x = left; x <= right; x++) {
          const i = y * w + x
          if (!depth[i] || depth[i] > d) paint(i, d, 76, 61, 41)
        }
    }
    const count = s > 30 ? 14 : s > 8 ? 5 : 1
    for (let n = 0; n < count; n++) {
      const k = (n * 17 + id) % 101,
        ang = k * 2.39996
      const radius = Math.max(0.7, width * (n ? 0.32 + (k % 23) * 0.007 : 1))
      const tx = mid.x + (n ? Math.cos(ang) * width * 0.75 : 0),
        ty = mid.y + (n ? Math.sin(ang) * s * 0.24 : 0)
      const ry = Math.max(1, s * (n ? 0.153 : 0.362))
      const l = Math.max(0, Math.ceil(tx - radius)),
        r = Math.min(w - 1, Math.floor(tx + radius))
      const top = Math.max(0, Math.ceil(ty - ry)),
        end = Math.min(h - 1, Math.floor(ty + ry))
      for (let y = top; y <= end; y++) {
        const q = (y - ty) / ry
        for (let x = l; x <= r; x++) {
          const u = (x - tx) / radius,
            i = y * w + x,
            inside = 1 - q * q - u * u
          if (inside < 0 || (depth[i] && depth[i] < d - tree.h * 0.51)) continue
          const t = Math.sqrt(inside),
            dist = Math.max(0.35, d - ((t * radius + (n ? width * 0.7 : 0)) * d) / fx)
          if (depth[i] && depth[i] < dist) continue
          const grain = ((x * 37 + y * 131 + id) % 29) / 180
          const light = 0.69 + 0.27 * t - 0.2 * q - 0.16 * u + grain
          paint(i, dist, (59 + color) * light, (88 + color) * light, (53 + color * 0.45) * light)
        }
      }
    }
  }
}
// Score candidate camera stations in metres. This is a virtual viewpoint,
// not a claim that these locations are accessible on foot.
export function observe(g: Grid, env: Environment, index: number, eye: number): Pose {
  const target = env.houses[index],
    ring = target.ring
  const mx = g.dx * (g.w - 1),
    my = g.dy * (g.h - 1)
  const x = ring.reduce((s, p) => s + p.x, 0) / ring.length,
    y = ring.reduce((s, p) => s + p.y, 0) / ring.length
  const span = Math.max(...ring.map((p) => Math.hypot(p.x - x, p.y - y)))
  const z = target.roof - 2.5
  const others = env.houses.filter(
    (h) => h !== target && h.ring.some((p) => Math.hypot(p.x - x, p.y - y) < span * 4 + 125),
  )
  const trees = env.wood ? env.trees.filter((t) => Math.hypot(t.x - x, t.y - y) < span * 3 + 75) : []
  let score = Infinity,
    best: Pose = { x: x / mx, y: y / my, pitch: 0, yaw: 0 }
  for (const radius of [span * 1.7 + 19, span + 11, span * 2.2 + 40]) {
    for (let i = 0; i < 32; i++) {
      const theta = (i * Math.PI) / 16,
        dx = Math.sin(theta),
        dy = Math.cos(theta)
      const a = x + radius * dx,
        b = y + radius * dy,
        p = { x: a / mx, y: b / my }
      if (p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1) continue
      const camera = sample(g, p) + eye
      const pitch = Math.atan2(z - camera, radius) / rad
      let loss = Math.abs(pitch + 3) + Math.abs(radius - span * 1.7 - 19) * 0.3
      for (let k = 1; k < 26; k++) {
        const f = k / 26,
          ground = sample(g, { x: (x + f * dx * radius) / mx, y: (y + f * dy * radius) / my })
        if (ground > z + (camera - z) * f - 0.5) loss += 10
      }
      for (const t of trees) {
        const u = (t.x - x) * dx + (t.y - y) * dy
        if (u < 0 || u > radius + 2 || t.z + t.h < z + ((camera - z) * u) / radius) continue
        const lateral = Math.abs((t.x - x) * dy - (t.y - y) * dx)
        if (lateral < Math.min(6, t.h * 0.5) + 2) loss += 30
      }
      for (const h of others) {
        for (let j = 0; j < h.ring.length; j++) {
          const r = h.ring[j],
            s = h.ring[(j + 1) % h.ring.length]
          const l = (r.x - x) * dy - (r.y - y) * dx,
            m = (s.x - x) * dy - (s.y - y) * dx
          if (l >= 0 === m >= 0) continue
          const v = l / (l - m),
            u = (r.x + v * (s.x - r.x) - x) * dx + (r.y + v * (s.y - r.y) - y) * dy
          if (u >= 0 && u <= radius && h.roof > z + ((camera - z) * u) / radius - 0.8) loss += 100
        }
      }
      if (loss < score) {
        score = loss
        best = { ...p, yaw: (360 - i * 11.25) % 360, pitch: Math.max(-44, Math.min(44, pitch)) }
      }
    }
  }
  return best
}
