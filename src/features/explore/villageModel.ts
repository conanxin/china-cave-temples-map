import { Color } from 'three'
import {
  type Site,
  type Epoch,
  type Ground,
  frame,
  route,
  clamp,
  dist,
  buildings,
  bridgeRise,
  height,
  lengths,
} from './village.ts'
import { niches, altar } from './village.ts'

type V = [number, number, number]
type Base = Ground & { y: number; angle: number }
const pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos
const world = (o: Base, x: number, y: number, z: number): V => [
  o.x + cos(o.angle) * x - sin(o.angle) * z,
  o.y + y,
  o.z + sin(o.angle) * x + cos(o.angle) * z,
]
const palette = ['#707e49', '#828b50', '#536a48', '#667848', '#a49b53', '#597356', '#9a813d']
const tile = ['#58594f', '#636258', '#4d5550', '#686256']
const lime = ['#dabf9a', '#e0cbab', '#cdc2aa', '#b99d80', '#c8ac88']
const stone = '#928171',
  wood = '#6c3725',
  red = '#9f4127',
  edge = '#353d39'
const axis = Array.from({ length: 101 }, (_, i) => route('street', i * 4))
// Low relief along the valley floor allows narrow courtyards on a 30 m grid.
// This local grading is part of the interpretation and never edits the shared DEM.
export function ground(site: Site, x: number, z: number) {
  const y = height(x, z)
  if (site !== 'street' || x < -147 || x > 150 || z < -132 || z > 168) return y
  let best = 34 ** 2,
    p: Ground | undefined
  for (let i = 1; i < axis.length; i++) {
    const a = axis[i - 1],
      b = axis[i]
    if (Math.abs(a.x - x) > 39 || Math.abs(a.z - z) > 39) continue
    const u = b.x - a.x,
      v = b.z - a.z
    const t = clamp(((x - a.x) * u + (z - a.z) * v) / (u * u + v * v), 0, 1)
    const px = a.x + t * u,
      pz = a.z + t * v
    const d = (x - px) ** 2 + (z - pz) ** 2
    if (d < best) {
      best = d
      p = { x: px, z: pz }
    }
  }
  if (!p) return y
  const ratio = clamp((34 - Math.sqrt(best)) / 16, 0, 1) * 0.81
  return y + (height(p.x, p.z) - y) * ratio
}
export function meshTools() {
  const positions: number[] = [],
    colors: number[] = []
  let seed = 1703
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = (a: string[]) => a[Math.floor(rnd() * a.length)]
  const cache = new Map<string, Color>()
  function tri(a: V, b: V, c: V, hex: string, light = 1) {
    const ink = cache.get(hex) ?? new Color(hex)
    cache.set(hex, ink)
    positions.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) colors.push(ink.r * light, ink.g * light, ink.b * light)
  }
  function quad(a: V, b: V, c: V, d: V, hex: string, light = 1) {
    tri(a, b, c, hex, light)
    tri(a, c, d, hex, light)
  }
  function block(o: Base, x: number, y: number, z: number, w: number, h: number, t: number, col: string) {
    const face = (a: number, b: number) => [world(o, a, y, b), world(o, a, y + h, b)]
    const [a, e] = face(x - w / 2, z - t / 2),
      [b, f] = face(x + w / 2, z - t / 2),
      [c, g] = face(x + w / 2, z + t / 2),
      [d, k] = face(x - w / 2, z + t / 2)
    quad(e, k, g, f, col)
    quad(a, e, f, b, col, 0.84)
    quad(b, f, g, c, col, 0.9)
    quad(c, g, k, d, col, 0.94)
    quad(d, k, e, a, col, 0.87)
    quad(a, b, c, d, col, 0.72)
  }
  function oval(
    o: Base,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    t: number,
    col: string,
    n = 6,
  ) {
    const top = world(o, x, y + h, z),
      bot = world(o, x, y - h, z)
    const ring = (i: number) => world(o, x + w * cos((i * 2 * pi) / n), y, z + t * sin((i * 2 * pi) / n))
    for (let i = 0; i < n; i++) {
      const a = ring(i),
        b = ring(i + 1)
      tri(top, b, a, col, 0.85 + 0.14 * (i % 3))
      tri(bot, a, b, col, 0.76)
    }
  }
  function tree(o: Base, h: number, lush = false) {
    const leaf = pick(palette)
    const crown = (x: number, y: number, z: number, w: number, t: number, col: string, n: number) => {
      const a = world(o, x, y + t, z),
        b = world(o, x, y - t, z)
      const ring = (i: number, sign: number) => {
        const angle = i * ((2 * pi) / n) + sign * 0.19,
          r = w * (0.8 + 0.12 * sin(7 * angle + o.x))
        return world(o, x + r * cos(angle), y + t * sign * 0.46, z + r * sin(angle))
      }
      for (let i = 0; i < n; i++) {
        const c = ring(i, 1),
          d = ring(i + 1, 1),
          e = ring(i, -1),
          f = ring(i + 1, -1)
        tri(a, d, c, col, 1.06)
        quad(c, d, f, e, col, 0.9 + 0.05 * sin(i))
        tri(b, e, f, col, 0.69)
      }
    }
    if (lush) block(o, 0, -0.5, 0, h * 0.045, h * 0.82, h * 0.048, '#584a34')
    crown(0, h * 0.69, 0, h * 0.35, h * 0.36, leaf, lush ? 7 : 4)
    if (!lush) return
    for (let i = 0; i < 4; i++) {
      const a = i * pi * 0.5
      crown(
        h * 0.21 * cos(a),
        h * (0.56 + rnd() * 0.22),
        h * 0.23 * sin(a),
        h * 0.24,
        h * 0.22,
        i === 2 ? pick(palette) : leaf,
        5,
      )
    }
  }
  return { positions, colors, rnd, pick, tri, quad, block, oval, tree, world }
}
export function model(site: Site, era: Epoch, hypothesis: boolean, early = false) {
  const { positions, colors, rnd, pick, tri, quad, block, oval, tree } = meshTools()
  const street = site === 'street',
    plan = buildings(site, era, hypothesis)
  const high = (x: number, z: number) => ground(site, x, z)
  const anchor = (x: number, z: number, angle = 0, dy = 0): Base => ({ x, z, y: high(x, z) + dy, angle })
  function boulder(o: Base, x: number, z: number, w: number, h: number, depth: number) {
    // Vary the rock silhouette independently of settlement and planting.
    const ring = (i: number, top: boolean) => {
      const a = (2 * pi * i) / 7,
        s = top ? 0.72 + 0.09 * cos(17 * a + x) : 1
      return world(
        o,
        x + w * cos(a) * s,
        top ? h * (0.86 + 0.14 * cos(i * 4 + x)) : -3,
        z + depth * s * sin(a),
      )
    }
    for (let i = 0; i < 7; i++) {
      const a = ring(i, true),
        b = ring(i + 1, true)
      quad(ring(i, false), a, b, ring(i + 1, false), '#97816a', 0.86 + 0.12 * cos(i * 3 + x))
      tri(a, world(o, x, h * 0.98, z), b, '#928369')
    }
  }
  // Build a nested terrain grid in metres, denser near the paths.
  const centre = street ? { x: 0, z: 20 } : { x: -853, z: 245 }
  const grid = [0]
  for (let n = 0; n < 1600;) {
    n += n < 155 ? 3.5 : n < 280 ? 13 : 38
    grid.push(n)
    grid.unshift(-n)
  }
  const terrain = grid.map((z) =>
    grid.map((x) => {
      const a = centre.x + x,
        b = centre.z + z
      return [a, high(a, b), b] as V
    }),
  )
  for (let j = 1; j < grid.length; j++)
    for (let i = 1; i < grid.length; i++) {
      const a = terrain[j - 1][i - 1],
        b = terrain[j][i - 1],
        c = terrain[j][i],
        d = terrain[j - 1][i]
      const slope = Math.abs(c[1] - a[1]) / (c[0] - a[0])
      const tone = slope > 0.53 ? '#96936b' : slope > 0.24 ? '#869465' : '#acab7a'
      quad(a, b, c, d, tone, 0.94 + 0.07 * rnd())
    }
  for (let i = 0; i < 2450; i++) {
    const x = centre.x + (rnd() - 0.5) * 720,
      z = centre.z + (rnd() - 0.5) * 720
    if (
      street
        ? axis.some((p) => dist(p, { x, z }) < 23 + rnd() * 12)
        : x > -986 && x < -748 && z > 145 && z < 328
    )
      continue
    const local = Math.abs(centre.x - x) + Math.abs(centre.z - z) < 250
    tree(anchor(x, z, rnd() * pi), local ? 3 + rnd() * 6 : 6 + rnd() * 12, local && i % 6 === 0)
  }
  // Road surface follows the slope at both edges. Gaps in the evidence use a thin guide.
  const ribbon = (d: number, off: number, rise = 0): V => {
    const { x, z } = frame(site, d, off, 5)
    return [x, high(x, z) + 0.19 + rise + (plan.bridge ? bridgeRise(site, d) : 0), z]
  }
  const band = (d: number, end: number, a: number, b: number, col: string, rise = 0) =>
    quad(ribbon(d, a, rise), ribbon(d, b, rise), ribbon(end, b, rise), ribbon(end, a, rise), col)
  for (let d = 0; d < lengths[site]; d++) {
    const end = Math.min(d + 1, lengths[site])
    if (era === 'ming') {
      band(d, end, -0.4, 0.4, '#d7b480')
      continue
    }
    if (!street) {
      band(d, end, -1.55, 1.55, d % 2 ? '#cbc2ae' : '#c6baa5')
      continue
    }
    if (d < 297) {
      band(d, end, -1.5, 1.5, pick(['#c2aa83', '#c7ae86', '#c8af87']))
      for (const off of [-1.32, 1.32]) band(d, end, off - 0.18, off + 0.18, '#aa9471', 0.02)
    } else {
      band(d, end, -2.5, 2.5, '#a19b85')
      for (const side of [-1, 1]) {
        band(
          d + 0.02,
          end - 0.015,
          Math.min(0, side * 1.05),
          Math.max(0, side * 1.05),
          pick(['#c1b79f', '#d2c6b0', '#b9b49f']),
          0.05,
        )
        band(d, end, side * 2.24, side * 2.5, '#bfb398', 0.1)
        if (hypothesis)
          for (let j = 0; j < 6; j++) {
            const [x, y, z] = ribbon(d + (j % 3) * 0.3, side * (1.35 + Math.floor(j / 3) * 0.53))
            oval({ x, y, z, angle: 0 }, 0, 0, 0, 0.27, 0.09, 0.19, j % 2 ? '#908675' : '#b5aa93', 5)
          }
      }
    }
  }
  function roof(o: Base, w: number, t: number, y: number, h: number, temple: boolean, col: string) {
    const half = w / 2 + 0.6,
      lip = t / 2 + 0.62,
      cap = temple ? half * 0.77 : half
    const L = world(o, -cap, y + h, 0),
      R = world(o, cap, y + h, 0)
    for (const side of [-1, 1]) {
      const a = world(o, -half, y, side * lip),
        b = world(o, half, y, side * lip)
      const c = world(o, -half * 0.95, y + h * 0.31, side * lip * 0.52),
        d = world(o, half * 0.95, y + h * 0.31, side * lip * 0.52)
      quad(a, b, d, c, col)
      quad(c, d, R, L, col, 0.94)
      const e = world(o, side * half, y, lip),
        f = world(o, side * half, y, -lip)
      const g = world(o, side * half * 0.95, y + h * 0.31, lip * 0.52),
        k = world(o, side * half * 0.95, y + h * 0.31, -lip * 0.52)
      quad(e, f, k, g, temple ? col : '#ae9e82')
      tri(g, k, side > 0 ? R : L, temple ? col : '#ae9e82')
      block(o, 0, y - 0.17, side * lip, half * 2, 0.18, 0.17, edge)
      if (temple) block(o, side * cap, y + h, 0, 0.23, 0.58, 0.26, stone)
      for (let n = -half; n < half; n += temple ? 0.42 : 0.59) {
        const p = (x: number): V => world(o, x, y + 0.022, side * lip)
        const q = (x: number): V => world(o, x * 0.95, y + h * 0.31 + 0.023, side * lip * 0.52)
        quad(p(n), p(n + 0.045), q(n + 0.045), q(n), edge)
      }
    }
    block(o, 0, y + h - 0.05, 0, cap * 2 + 0.36, 0.23, 0.26, temple ? '#90826b' : edge)
  }
  function facade(o: Base, w: number, t: number, h: number, temple: boolean, portal = false) {
    const j = temple ? 0.72 : 0.36,
      wall = temple ? '#b04d30' : pick(lime)
    const opening = portal ? 4.2 : 0
    for (const sign of [-1, 1]) {
      const x = (sign * (w + opening)) / 4,
        width = (w - opening) * 0.5
      block(o, x, -3, 0, width + 0.3, 3 + j, t + 0.55, stone)
      block(o, x, j, 0, width, h - j, t, wall)
    }
    if (portal) block(o, 0, h - 1, 0, w, 1, t, wall)
    for (const s of [-1, 1]) {
      const z = (s * t) / 2
      block(o, 0, h - 0.52, z, w + 0.24, 0.49, 0.52, temple ? '#254a43' : '#554236')
      if (!portal) {
        block(o, 0, j, z, temple ? 3 : 1.5, h * 0.75, 0.16, wood)
        block(o, 0, j, z + s * 0.095, 0.07, h * 0.75, 0.03, edge)
        block(o, 0, j - 0.18, z + s * 0.42, temple ? 4 : 2, 0.21, 0.9, stone)
      }
      for (const sign of [-1, 1]) {
        const x = sign * w * 0.307
        block(o, x, h * 0.35, z, 1.65, h * 0.35, 0.14, wood)
        block(o, x, h * 0.35 + 0.12, z + s * 0.084, 1.45, h * 0.35 - 0.2, 0.05, '#354541')
        for (const k of [-0.36, 0, 0.36])
          block(o, x + k, h * 0.35, z + s * 0.122, 0.055, h * 0.35, 0.034, '#af8962')
        block(o, x, h * 0.53, z + s * 0.13, 1.55, 0.05, 0.035, '#b89c76')
      }
      if (temple) {
        const n = w > 16 ? 8 : 6
        for (let i = 0; i <= n; i++) {
          const x = (i / n - 0.5) * (w - 0.3)
          if (portal && Math.abs(x) < 1.65) continue
          block(o, x, j, z + s * 0.31, 0.31, h - j, 0.34, red)
          block(o, x, h - 0.63, z + s * 0.34, 0.66, 0.25, 0.62, '#c68f46')
        }
        block(o, 0, h - 1.19, z + s * 0.52, 2.3, 0.91, 0.13, '#28423c')
      }
    }
    roof(o, w, t, h, temple ? Math.min(5, t * 0.32) : 1.38, temple, temple ? '#485653' : pick(tile))
  }
  for (const p of plan.homes) {
    const o = anchor(p.x, p.z, p.angle, 0.33)
    block(o, 0, -1.9, 2.16, p.width + 1.22, 1.84, 9.5, '#b59f79')
    for (let i = 0; i < 3; i++) {
      block(o, 0, -0.85, 7.13 + i * 0.32, 1.85, 0.84 - i * 0.13, 0.41, stone)
    }
    if (p.d % 3 !== 1) {
      const [x, y, z] = world(o, p.side * (p.width * 0.5 - 0.95), 0, 3.93)
      const wing = { x, y, z, angle: o.angle + pi / 2 }
      block(wing, 0, -1.2, 0, 4.17, 3.5, 2.3, '#c2a480')
      roof(wing, 4.2, 2.3, 2.3, 0.75, false, tile[3])
    }
    facade(o, p.width, 5.1, 3.08 + rnd() * 0.58, false)
    for (const s of [-1, 1]) {
      block(o, s * (p.width * 0.5 + 0.6), -1.8, 4, 0.29, 3.36, 5.6, '#a79477')
      block(o, s * (p.width * 0.5 + 0.6), 1.56, 4, 0.38, 0.14, 5.8, edge)
      const part = p.width * 0.5 - 0.35
      block(o, s * (part / 2 + 0.95), -1.7, 6.75, part, 3.18, 0.32, '#c4ae8b')
      block(o, s * (part / 2 + 0.95), 1.48, 6.75, part, 0.12, 0.41, edge)
      block(o, s * 1, -1, 6.75, 0.22, 3.24, 0.44, '#87553c')
    }
    block(o, 0, -0.12, 6.75, 1.84, 2.32, 0.15, wood)
    block(o, 0, 0.18, 6.87, 0.045, 2, 0.04, edge)
    for (const a of [-1, 1]) {
      block(o, a * 0.18, 0.87, 6.86, 0.09, 0.12, 0.055, '#bca462')
      block(o, a * (p.width / 4 + 0.78), -0.85, 6.75, p.width / 2 - 0.25, 1.22, 0.39, stone)
    }
    block(o, 0, 2.19, 6.75, 2.73, 0.22, 1.12, edge)
    block(o, 0, 2.39, 6.75, 2.25, 0.18, 0.63, tile[1])
    const v = frame(site, p.d - 7, p.side * 6.7)
    tree(anchor(v.x, v.z), 3.7 + rnd() * 3.6, true)
  }
  if (street) {
    if (plan.bridge)
      for (let i = 20; i < 37; i++) {
        const a = frame(site, i)
        const o = anchor(a.x, a.z, a.yaw, bridgeRise(site, i))
        block(o, 0, -2.2, 0, 3.8, 2.33, 1.2, stone)
        for (const s of [-1, 1]) block(o, s * 1.72, 0.13, 0, 0.25, i % 4 === 0 ? 0.85 : 0.36, 1.17, '#baac97')
      }
    if (era === 'occupied' || era === 'relocated')
      for (const [d, s] of [
        [48, 1],
        [53, -1],
      ]) {
        const p = frame(site, d, s * 3.9)
        tree(anchor(p.x, p.z), 12.5, true)
      }
    // The south-side spring is a relative placement. No inferred temple superstructure.
    const shrine = anchor(52, 115, pi, 0.5)
    block(shrine, 0, -2.8, 0, 9, 3.3, 6, stone)
    for (let n = 0; n < 3; n++) block(shrine, 0, -1, 3.4 + 0.62 * n, 3.6, 1.43 - 0.18 * n, 0.71, '#b6ab91')
    for (let i = 0; i < 5; i++) boulder(shrine, -6 + i * 3.2, -3.45, 3.7, 5 + 0.75 * (i % 2), 2.55)
    block(shrine, 0, 0.42, -0.58, 2.36, 1.48, 0.19, '#352e28')
    oval(shrine, 0, 1.82, -0.58, 1.18, 1.13, 0.09, '#352e28', 14)
    for (let i = 0; i < 11; i++) {
      const a = (i * pi) / 10
      block(shrine, 1.32 * cos(a), 1.76 + 1.2 * sin(a), -0.58, 0.42, 0.42, 0.63, '#b6a184')
    }
    for (const side of [-1, 1]) block(shrine, side * 1.37, 0.4, -0.58, 0.42, 1.47, 0.63, stone)
    block(shrine, -2.6, 0.52, 0.06, 1.12, 1.34, 0.58, '#ad9981')
    for (let i = 0; i < 7; i++) block(shrine, -2.6, 1.63 - 0.132 * i, 0.36, 0.12, 0.08, 0.02, wood)
    if (hypothesis && era === 'occupied')
      for (const s of [-1, 1]) block(shrine, s * 3.3, 0.52, 1.5, 0.78, 0.43, 0.8, '#a6947e')
    // West-facing sequence. No invented image of Yongqing Hermitage.
    const cliff = anchor(12, -45, pi / 2)
    for (let i = 0; i < 9; i++) boulder(cliff, (i - 4) * 4, -3.42, 5.3, 6 + ((i * 7) % 4), 4)
    for (let i = 0; i < 37; i++) boulder(cliff, -16 + i * 0.9, 2.27, 0.79, 0.13 + 0.17 * cos(i), 0.43)
    for (const f of niches) {
      const x = f.z - cliff.z,
        z = 1.9 + 0.2 * sin(f.n),
        y = 1.12 + 0.36 * cos(f.n)
      const face = { ...cliff, y: high(cliff.x, f.z) }
      block(face, x, -3, z - 1.72, 1.87, 8 + 0.5 * sin(f.n), 3.18, '#ad9376')
      if (early && f.phase !== 1) continue
      const back = '#594433',
        wide = f.n === 2 ? 0.83 : 0.58
      if (f.phase === 1) oval(face, x, y + 0.44, z - 0.17, 0.65, 0.65, 0.14, back, 16)
      else if (f.n === 1) {
        oval(face, x, y + 0.26, z - 0.17, 0.53, 0.47, 0.13, back, 12)
        oval(face, x, y + 0.89, z - 0.17, 0.4, 0.39, 0.14, back, 12)
      } else {
        block(face, x, y - 0.08, z - 0.18, wide * 2, 0.86, 0.16, back)
        oval(face, x, y + 0.74, z - 0.18, wide, 0.55, 0.15, back, 14)
      }
      f.cm.forEach((cm, i) => {
        const u = x + (i - (f.count - 1) / 2) * 0.52,
          H = cm * 0.01
        block(face, u, y - 0.089, z, 0.5, 0.09, 0.36, '#b69b76')
        oval(face, u, y + 0.14 * H, z, 0.26, 0.14 * H, 0.17, '#cfb78d')
        oval(face, u, y + 0.44 * H, z, 0.19, 0.32 * H, 0.16, '#d9bd90', 8)
        oval(face, u, y + 0.855 * H, z, 0.117, 0.145 * H, 0.116, '#d9bd90', 8)
      })
    }
    for (let i = 0; i < 78; i++) {
      const d = i * 5,
        p = frame(site, d, (i % 2 ? 1 : -1) * (16 + 6 * sin(i)))
      if ((d < 100 && !(i % 2 === 0 && d >= 66)) || d > 293 || (d > 211 && i % 2 === 0))
        tree(anchor(p.x, p.z), 4 + Math.abs(sin(i)) * 5, true)
    }
    if (era === 'archive')
      for (const side of [-1, 1])
        for (let d = 116; d < 270; d++) band(d, d + 1, side * 6, side * 11, '#c19867', 0.15)
  } else {
    if (era !== 'ming') {
      // Short stretches of the enclosure, suggested by the red wall in plate 4.
      for (const [x, z, angle, n] of [
        [-769, 241, 1.36, 7],
        [-835, 317, -0.2, 14],
        [-919, 153, -0.22, 13],
        [-976, 194, 1.42, 10],
      ]) {
        for (let j = 0; j < n; j++) {
          const o = anchor(x + j * 6 * cos(angle), z + j * 6 * sin(angle), angle)
          block(o, 0, -1, 0, 6.12, 2, 0.7, stone)
          block(o, 0, 0.91, 0, 6.1, 2.54, 0.55, '#a94e34')
          block(o, 0, 3.45, 0, 6.16, 0.18, 0.91, edge)
        }
      }
    }
    if (era === 'occupied') {
      const o = anchor(-885, 289, -1.77)
      block(o, 0, -4, 0, 27, 4.24, 24, stone)
    }
    for (const h of plan.halls) {
      const o = anchor(h.x, h.z, h.angle, 0.76)
      if (h.name === '戒台殿' && !plan.roofs) {
        block(o, 0, -4, 0, 26, 4.38, 26, '#c3ad8c')
        let base = 0.38
        for (const level of altar) {
          block(o, 0, base, 0, level.size, level.h, level.size, '#a89580')
          block(o, 0, base + level.h - 0.12, 0, level.size + 0.16, 0.12, level.size + 0.16, '#d1bd9b')
          base += level.h
        }
      } else if (!plan.roofs) block(o, 0, -3, 0, h.w, 3.38, h.depth, '#c3ad8c')
      else if (h.name === '千佛阁' && era === 'archive') {
        facade(o, 27, 24, 8.4, true)
        for (const [i, y] of [10.1, 18.1].entries()) {
          const w = 24 - 3 * i,
            t = 21 - 3 * i
          block(o, 0, y, 0, w, 7.9, t, red)
          block(o, 0, y + 2.5, 0, w + 0.2, 3, t + 0.3, '#514539')
          for (let k = -4; k <= 4; k++) block(o, (k * (w - 0.5)) / 8, y, 0, 0.4, 7.9, t + 0.55, red)
          roof(o, w, t, y + 7.9, 4.5, true, '#485653')
        }
      } else if (h.name === '戒台殿') {
        facade(o, 21.4, 21.4, 10.8, true)
        block(o, 0, -3, 0, 26, 3.5, 26, stone)
        for (let side = 0; side < 4; side++) {
          const a = { ...o, angle: o.angle + (side * pi) / 2 }
          for (let i = 0; i < 5; i++) {
            const x = -12.2 + 4.88 * i
            block(a, x, 0.5, 12.2, 0.47, 10, 0.47, red)
            block(a, x, 0.48, 12.2, 0.79, 0.5, 0.79, '#b6aa97')
            block(a, x, 9.75, 12.2, 1.18, 0.56, 1.36, '#945d2a')
          }
          block(a, 0, 0.5, 10.75, 3.45, 6, 0.27, wood)
          block(a, 0, 9.63, 12.4, 25.5, 0.86, 0.58, '#2e5047')
          block(a, 0, 8.64, 12.62, 3.02, 1.4, 0.29, '#312c24')
          for (const s of [-1, 1]) {
            block(a, 5.9 * s, 3.2, 10.77, 3.75, 2.98, 0.19, '#353e38')
            for (let i = 0; i < 7; i++)
              block(a, 5.9 * s - 1.66 + 0.55 * i, 3.18, 10.92, 0.11, 3.1, 0.12, '#a56a43')
          }
        }
        roof(o, 26, 26, 10.8, 4.8, true, '#485653')
        block(o, 0, 11.6, 0, 20, 4.1, 20, '#85462e')
        roof(o, 21, 21, 15.7, 5.1, true, '#495653')
      } else {
        const tall = /楼|阁/.test(h.name)
        const high = h.w > 16 ? 6.8 : 4.9
        facade(o, h.w - 0.9, h.depth - 0.96, high, true, h.name === '山门殿')
        if (tall) {
          block(o, 0, high + 0.25, 0, h.w * 0.67, 4.7, h.depth * 0.68, red)
          roof(o, h.w * 0.83, h.depth * 0.83, high + 4.85, 3.2, true, '#485653')
        }
      }
    }
    for (const [x, z] of [
      [-775, 246],
      [-788, 251],
      [-813, 283],
      [-822, 283],
      [-860, 286],
      [-874, 249],
      [-903, 181],
      [-918, 237],
      [-851, 209],
      [-844, 221],
    ])
      tree(anchor(x, z), 10, true)
  }
  return { positions, colors }
}
