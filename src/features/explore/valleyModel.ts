import { meshTools } from './villageModel.ts'
import { height, clamp } from './village.ts'
import levels from './shifoTone.json' with { type: 'json' }
import { at, roofs, routes, scale, worldAt, yards } from './valley.ts'

type V = [number, number, number]
const step = 12,
  halfX = 90,
  halfZ = 81
// Use the same triangulation for the walking surface, road and ground mesh.
const grid = Array.from({ length: halfZ * 2 + 1 }, (_, j) =>
  Array.from({ length: halfX * 2 + 1 }, (_, i) => height((i - halfX) * step, (j - halfZ) * step)),
)
export function terrain(x: number, z: number) {
  const a = clamp(x / step + halfX, 0, 2 * halfX - 0.001),
    b = clamp(z / step + halfZ, 0, 2 * halfZ - 0.001)
  const i = Math.floor(a),
    j = Math.floor(b),
    u = a - i,
    v = b - j
  const tl = grid[j][i],
    tr = grid[j][i + 1],
    bl = grid[j + 1][i],
    br = grid[j + 1][i + 1]
  return u > v ? tl + (tr - tl) * u + (br - tr) * v : tl + (bl - tl) * v + (br - bl) * u
}
const surface = (x: number, z: number, lift = 0): V => [x, terrain(x, z) + lift, z]
const roadPoints = routes.map(({ total }, i) =>
  Array.from({ length: Math.ceil(total / 1.75) + 1 }, (_, k) => worldAt(at(i, Math.min(total, k * 1.75)))),
)
// Four image brightness classes per ~22 m cell. A shaded slope is not evidence of a tree.
const muted = ['#706d4a', '#898056', '#a58d6b', '#b29d7e']
const foliage = ['#4f633f', '#70824c', '#978665', '#b4a083']
function tone(x: number, z: number, late: boolean) {
  const i = clamp(Math.floor(((x / scale + 1044.2524) * 86) / 2048), 0, 85)
  const j = clamp(Math.floor(((z / scale + 609.599) * 64) / 1536), 0, 63)
  return Number(levels[+late][j][i])
}
const finishes: Record<string, string[]> = {
  s: ['#535c60', '#626562', '#575b58'],
  p: ['#b6b7aa', '#c1b9ab', '#a99f90'],
  t: ['#896f56', '#9a7f67', '#816555'],
  r: ['#a24732', '#914535', '#aa5640', '#983b2c'],
}
export function valleyModel(late: boolean, weak: boolean) {
  const { positions, colors, tri, quad, world, block, tree, pick, rnd } = meshTools()
  for (let j = -halfZ; j < halfZ; j++)
    for (let i = -halfX; i < halfX; i++) {
      const x = i * step,
        z = j * step
      const a = surface(x, z),
        b = surface(x + step, z),
        c = surface(x + step, z + step),
        d = surface(x, z + step)
      const earth = late ? foliage : muted
      const color = earth[tone(x, z, late)]
      // Interpolate surface tones at the shared ground vertices.
      const light = 0.91 + 0.045 * Math.cos(z * 0.12) + 0.055 * Math.sin(x * 0.084 + z * 0.06)
      const k = colors.length
      quad(a, d, c, b, color, light)
      for (const [n, [tx, , tz]] of [a, d, c, a, c, b].entries()) {
        const t = tone(tx, tz, late),
          hex = parseInt(earth[t].slice(1), 16)
        for (let channel = 0; channel < 3; channel++) {
          const s = ((hex >> ((2 - channel) * 8)) & 255) / 255
          colors[k + n * 3 + channel] = Math.pow((s + 0.055) / 1.055, 2.4) * light
        }
      }
    }
  // Mark possible court interiors without closing them with conjectural walls.
  if (!late)
    for (const ring of yards) {
      const p = ring.map(worldAt)
      const cx = p.reduce((n, t) => n + t.x, 0) / p.length,
        cz = p.reduce((n, t) => n + t.z, 0) / p.length
      for (let i = 0; i < p.length; i++) {
        const a = p[i],
          b = p[(i + 1) % p.length]
        tri(surface(cx, cz, 0.075), surface(a.x, a.z, 0.075), surface(b.x, b.z, 0.075), '#d4bb8e')
      }
    }
  roadPoints.forEach((path, i) => {
    const width = i === 0 ? 1.93 : i === 5 ? 0.94 : 1.48
    const cross = (j: number, r: number, lift: number) => {
      const a = path[Math.max(0, j - 1)],
        b = path[Math.min(path.length - 1, j + 1)],
        p = path[j]
      const m = r / Math.hypot(b.x - a.x, b.z - a.z)
      return surface(p.x + (b.z - a.z) * m, p.z - (b.x - a.x) * m, lift)
    }
    for (let j = 1; j < path.length; j++) {
      const band = (a: number, b: number, lift: number, tint: string, brightness = 1) =>
        quad(
          cross(j - 1, a, lift),
          cross(j - 1, b, lift),
          cross(j, b, lift),
          cross(j, a, lift),
          tint,
          brightness,
        )
      const lift = 0.125 + 0.011 * i
      band(-width, width, lift, late ? '#c5ae8b' : i ? '#cdb692' : '#daceaf', 0.965 + rnd() * 0.045)
      for (const sign of [-1, 1])
        band(sign * (width - 0.12), sign * width, lift + 0.021, late ? '#ae9573' : '#9d9074')
    }
  })
  const post = [
    { center: [1718, 1240], w: 48, h: 32, angle: 0.9, ink: 's', weak: false },
    { center: [321, 657], w: 41, h: 8, angle: -0.23, ink: 's', weak: false },
  ]
  const constructs = late ? post : roofs
  for (const { center, w, h, angle, ink, weak: suspect } of constructs) {
    const { x, z } = worldAt(center)
    const col = late ? '#6a89a4' : pick(finishes[ink]),
      wall = pick(['#d0b799', '#c7ae8e', '#c5b7a4', '#cdbb99', '#b59677'])
    if (suspect && !weak) continue
    const o = { x, z, y: terrain(x, z), angle }
    const u = w * 0.5,
      t = h * 0.5
    const cornerHeights = [-u, u].flatMap((s) =>
      [-t, t].map((r) => {
        const [a, , b] = world(o, s, 0, r)
        return terrain(a, b) - o.y
      }),
    )
    const eaves = Math.max(3 + Math.min(1.3, t * 0.22), Math.max(...cornerHeights) + 1.75),
      base = Math.min(-1, ...cornerHeights) - 1.3
    const rise = Math.min(2.7, t * (ink === 'p' ? 0.23 : 0.41))
    block(o, 0, base, 0, w - 0.42, eaves - base, h - 0.42, wall)
    block(o, 0, base, 0, w - 0.29, Math.max(0.1, 0.55 - base), h - 0.29, '#817564')
    for (const s of [-1, 1]) {
      const edge = world(o, -u, eaves, t * s),
        end = world(o, u, eaves, t * s)
      const a = world(o, -u, eaves + rise, 0),
        b = world(o, u, eaves + rise, 0)
      quad(edge, end, b, a, col, s === 1 ? 1 : 0.86)
      tri(world(o, s * u, eaves, -t), world(o, s * u, eaves, t), world(o, s * u, eaves + rise, 0), wall)
      // Fascia, doors and paired shutters are interpretive details.
      block(o, 0, eaves - 0.16, s * (t - 0.07), w, 0.16, 0.14, '#584639')
      const count = Math.max(3, Math.round(w / 3.8))
      const panel = (
        dx: number,
        y: number,
        side: number,
        width: number,
        size: number,
        thickness: number,
        col: string,
      ) => {
        const corner = (i: number, j: number) =>
          world(o, dx + (i * width) / 2, y + j * size, side + (s * thickness) / 2)
        quad(corner(-1, 0), corner(1, 0), corner(1, 1), corner(-1, 1), col)
      }
      for (let j = 0; j < count; j++) {
        const dx = ((j + 0.5) / count - 0.5) * (w - 0.86),
          door = j === Math.floor(count / 2),
          depth = s * (t - 0.2)
        const y = eaves - (door ? 3.35 : 2.55)
        const size = door ? 1.42 : Math.min(1.62, (w / count) * 0.63)
        if (door) {
          panel(dx, y, depth, size, 2.48, 0.12, '#724739')
          panel(dx, y, depth + s * 0.07, 0.065, 2.45, 0.06, '#3f352c')
        } else {
          panel(dx, y, depth, size, 1.42, 0.09, '#4e5852')
          panel(dx, y, depth + s * 0.058, 0.075, 1.39, 0.05, '#987b5a')
          panel(dx, y + 0.97, depth + s * 0.058, size, 0.055, 0.05, '#d8c49f')
        }
        panel(dx, eaves - 0.96, depth + s * 0.08, size + 0.18, 0.105, 0.33, '#665444')
      }
    }
    block(o, 0, eaves + rise - 0.06, 0, w, 0.14, 0.19, '#554a40')
  }
  // Background trees are decorative. Exclude paths and buildings by spatial cells.
  const masks = new Set<string>()
  function mark(x: number, z: number, r: number) {
    for (let a = Math.floor((x - r) / 6); a <= Math.floor((x + r) / 6); a++)
      for (let b = Math.floor((z - r) / 6); b <= Math.floor((z + r) / 6); b++) masks.add(a + ',' + b)
  }
  for (const path of roadPoints) for (const p of path) mark(p.x, p.z, 4)
  for (const r of constructs) {
    const p = worldAt(r.center)
    mark(p.x, p.z, Math.hypot(r.w, r.h) * 0.5)
  }
  // Keep the same planting pattern when weak roof candidates are hidden.
  let seed = 53
  const roll = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  for (let i = 0; i < 3600; i++) {
    const x = (roll() - 0.5) * 1860,
      z = (roll() - 0.43) * 1300
    const h = 3 + roll() * 7
    if (masks.has(Math.floor(x / 6) + ',' + Math.floor(z / 6)) || tone(x, z, late) === 3) continue
    const y = terrain(x, z)
    const near = Math.abs(z - 0.55 * x - 42) < 164
    if (!near && i > 1550) continue
    if (!late && i > 2400) continue
    if (near && i % 5 === 0) tree({ x, y, z, angle: 0 }, h, true)
    else tree({ x, y: y - h * 0.42, z, angle: 0 }, h * 1.35)
  }
  // Shrubs along the slopes. The location of an individual plant is not observed.
  for (let i = 0; i < 640; i++) {
    const p = roadPoints[0][Math.floor(roll() * roadPoints[0].length)]
    const x = p.x + roll() * 156 - 78,
      z = p.z + roll() * 156 - 78
    if (tone(x, z, late) === 3 || masks.has(Math.floor(x / 6) + ',' + Math.floor(z / 6))) continue
    const h = 2 + roll() * 4
    tree({ x, z, y: terrain(x, z) - h * 0.41, angle: 0 }, h)
  }
  return { positions, colors }
}
