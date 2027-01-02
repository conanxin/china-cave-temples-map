import { facades, bayCount, bayOffset } from './courtReview.ts'
import { courts } from './courtPlan.ts'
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
// The DEM misses individual terraces. Blend in level pads only for the interpretive view.
// Cache the vertices of a local 3 m mesh. Unaffected cells retain the original triangles.
const pads = courts.map((c) => {
  const { x, z } = worldAt(c.center)
  const radius = Math.max(
    ...c.ring.map((q) => {
      const p = worldAt(q)
      return Math.hypot(p.x - x, p.z - z)
    }),
  )
  return { x, z, y: terrain(x, z), radius }
})
const sub = step / 4
const fine = new Map<number, number>(),
  patches = new Set<number>()
const cell = (i: number, j: number) => i + 4096 * j
for (const p of pads) {
  const r = p.radius + 17
  for (let j = Math.floor((p.z - r) / step); j <= Math.floor((p.z + r) / step); j++)
    for (let i = Math.floor((p.x - r) / step); i <= Math.floor((p.x + r) / step); i++) patches.add(cell(i, j))
}
function localLevel(i: number, j: number) {
  const key = cell(i, j),
    prev = fine.get(key)
  if (prev !== undefined) return prev
  const x = i * sub,
    z = j * sub,
    y = terrain(x, z)
  let sum = 0,
    dy = 0,
    weight = 0
  for (const p of pads) {
    const d = Math.hypot(p.x - x, p.z - z)
    if (d >= p.radius + 16) continue
    const t = clamp((p.radius + 16 - d) / 15, 0, 1),
      f = t * t * (3 - 2 * t)
    const w = f / (d * d + 9)
    weight = Math.max(weight, f)
    dy += w * clamp(p.y - y, -4.3, 4.3)
    sum += w
  }
  const level = sum ? y + (0.88 * weight * dy) / sum : y
  fine.set(key, level)
  return level
}
export function gradedTerrain(x: number, z: number) {
  if (!patches.has(cell(Math.floor(x / step), Math.floor(z / step)))) return terrain(x, z)
  const i = Math.floor(x / sub),
    j = Math.floor(z / sub),
    u = x / sub - i,
    v = z / sub - j
  const a = localLevel(i, j),
    b = localLevel(i + 1, j),
    c = localLevel(i + 1, j + 1),
    d = localLevel(i, j + 1)
  return u > v ? a + (b - a) * u + (c - b) * v : a + (d - a) * v + (c - d) * u
}
const natural = terrain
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
const shades: Record<string, string[]> = {
  s: ['#535c60', '#626562', '#575b58'],
  p: ['#b6b7aa', '#c1b9ab', '#a99f90'],
  t: ['#896f56', '#9a7f67', '#816555'],
  r: ['#a24732', '#914535', '#aa5640', '#983b2c'],
}
export function valleyModel(late: boolean, weak: boolean, detail?: boolean, drawRoads = true,
  patch?: { height:typeof natural; near:(x:number,z:number)=>boolean },
) {
  const realistic = detail && !late
  const terrain = patch?.height ?? (realistic ? gradedTerrain : natural)
  const surface = (x: number, z: number, lift = 0): V => [x, terrain(x, z) + lift, z]
  const finishes: number[] = []
  function coat(tag: number, angle = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    for (let i = finishes.length; i < positions.length; i += 9) {
      const dx = positions[i + 3] - positions[i],
        dz = positions[i + 5] - positions[i + 2]
      const ex = positions[i + 6] - positions[i],
        ez = positions[i + 8] - positions[i + 2]
      const side =
        Math.abs(dz * c - dx * s) + Math.abs(ez * c - ex * s) >
        Math.abs(dx * c + dz * s) + Math.abs(ex * c + ez * s)
      for (let j = i; j < i + 9; j += 3) {
        const x = positions[j],
          y = positions[j + 1],
          z = positions[j + 2],
          u = x * c + z * s,
          v = z * c - x * s
        if (!realistic) finishes.push(0, 0, 0)
        else if (tag >= 7) finishes.push(x, z, tag)
        else if (tag === 2) finishes.push(u, v, tag)
        else finishes.push(side ? v : u, y, tag)
      }
    }
  }
  const { positions, colors, tri, quad, world, block, tree, pick, rnd } = meshTools()
  function groundCell(x: number, z: number, size: number) {
    const a = surface(x, z),
      b = surface(x + size, z),
      c = surface(x + size, z + size),
      d = surface(x, z + size)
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
  for (let j = -halfZ; j < halfZ; j++)
    for (let i = -halfX; i < halfX; i++) {
      if(patch?.near((i+.5)*step,(j+.5)*step)){
        for(let a=0;a<12;a++)for(let b=0;b<12;b++)groundCell(i*step+a,j*step+b,1)
      } else if (realistic && patches.has(cell(i, j))) {
        for (let a = 0; a < 4; a++)
          for (let b = 0; b < 4; b++) groundCell(i * step + a * sub, j * step + b * sub, sub)
      } else groundCell(i * step, j * step, step)
    }
  coat(realistic ? 8 : 0)
  // Project candidate open areas onto the walking surface.
  if (!late)
    for (const ring of yards) {
      const p = ring.map(worldAt)
      const cx = p.reduce((n, t) => n + t.x, 0) / p.length,
        cz = p.reduce((n, t) => n + t.z, 0) / p.length
      for (let i = 0; i < p.length; i++) {
        const a = p[i],
          b = p[(i + 1) % p.length]
        const n = realistic ? 6 : 1
        const at = (s: number, t: number) =>
          surface(
            cx + ((a.x - cx) * s + (b.x - cx) * t) / n,
            cz + ((a.z - cz) * s + (b.z - cz) * t) / n,
            0.085,
          )
        for (let j = 0; j < n; j++)
          for (let k = 0; k < n - j; k++) {
            tri(at(j, k), at(j + 1, k), at(j, k + 1), '#c3af8c')
            if (j + k + 1 < n) tri(at(j + 1, k), at(j + 1, k + 1), at(j, k + 1), '#c3af8c')
          }
      }
    }
  coat(realistic ? 7 : 0)
  if (drawRoads) roadPoints.forEach((path, i) => {
    const width = i === 0 ? 1.93 : i === 5 ? 0.94 : 1.48
    const cross = (j: number, r: number, lift: number) => {
      const a = path[Math.max(0, j - 1)],
        b = path[Math.min(path.length - 1, j + 1)],
        p = path[j]
      const m = r / Math.hypot(b.x - a.x, b.z - a.z)
      return surface(p.x + (b.z - a.z) * m, p.z - (b.x - a.x) * m, lift)
    }
    for (let j = 1; j < path.length; j++) {
      const band = (a: number, b: number, lift: number, tint: string, brightness = 1) => {
        quad(
          cross(j - 1, a, lift),
          cross(j - 1, b, lift),
          cross(j, b, lift),
          cross(j, a, lift),
          tint,
          brightness,
        )
        const k = (j - 1) * 1.75,
          l = j * 1.75
        const tag = !realistic ? 0 : i ? 8 : Math.max(Math.abs(a), Math.abs(b)) <= 0.95 ? 4 : 5
        finishes.push(a, k, tag, b, k, tag, b, l, tag, a, k, tag, b, l, tag, a, l, tag)
      }
      const lift = 0.125 + 0.011 * i
      if (realistic && !i) {
        band(-width, -0.9, lift, '#ac9a83')
        band(-0.9, 0.9, lift, '#c6c1ae', 0.98 + rnd() * 0.04)
        band(0.9, width, lift, '#b5a58e')
      } else band(-width, width, lift, late ? '#c5ae8b' : i ? '#cdb692' : '#daceaf', 0.965 + rnd() * 0.045)
      for (const sign of [-1, 1])
        band(sign * (width - 0.12), sign * width, lift + 0.021, late ? '#ae9573' : '#9d9074')
    }
  })
  // Short masonry runs sit on stepped footings. Gate axis follows the opening, never the house.
  if (realistic)
    for (const court of courts) {
      for (const line of court.walls)
        for (let j = 1; j < line.length; j++) {
          const a = worldAt(line[j - 1]),
            b = worldAt(line[j]),
            dx = b.x - a.x,
            dz = b.z - a.z
          const angle = Math.atan2(dz, dx),
            length = Math.hypot(dx, dz),
            n = Math.ceil(length / 1.75)
          for (let k = 0; k < n; k++) {
            const f = (k + 0.5) / n,
              x = a.x + f * dx,
              z = a.z + f * dz,
              o = { x, z, angle, y: terrain(x, z) }
            const h = 1.58 + (court.index % 4) * 0.095
            block(o, 0, -0.52, 0, length / n + 0.008, h + 0.52, 0.31, '#ad9880')
            coat(court.index % 3 === 0 ? 3 : 1, angle)
            block(o, 0, -0.57, 0, length / n + 0.014, 0.97, 0.365, '#827666')
            coat(3, angle)
            block(o, 0, h, 0, length / n + 0.02, 0.11, 0.425, '#585952')
            coat(0)
          }
        }
      if (!court.gate.length) continue
      const [a, b] = court.gate.map(worldAt),
        angle = Math.atan2(b.z - a.z, b.x - a.x)
      const half = Math.hypot(b.x - a.x, b.z - a.z) / 2
      const o = {
        x: (a.x + b.x) / 2,
        z: (a.z + b.z) / 2,
        angle,
        y: Math.max(terrain(a.x, a.z), terrain(b.x, b.z)),
      }
      for (const s of [-1, 1]) {
        block(o, half * s, -1.4, 0, 0.42, 3.95, 0.55, '#877868')
        coat(1, angle)
        block(o, half * s, -1.42, 0, 0.5, 1.78, 0.63, '#675f53')
        coat(3, angle)
        block(o, s * (half - 0.235), -0.12, 0, 0.105, 2.42, 0.3, '#6c3827')
        block(o, s * half, 2.43, 0, 0.37, 0.135, 1.25, '#623b27')
        coat(6, angle)
        const w = half + 0.52
        quad(
          world(o, -w, 2.58, s * 0.71),
          world(o, w, 2.58, s * 0.71),
          world(o, w, 2.92, 0),
          world(o, -w, 2.92, 0),
          '#505654',
        )
        coat(2, angle)
        block(o, 0, 2.5, s * 0.68, w * 2, 0.09, 0.09, '#3d413f')
      }
      block(o, 0, 2.27, 0, half * 2 + 0.1, 0.29, 0.38, '#6d3c2b')
      block(o, 0, 2.87, 0, half * 2 + 1.1, 0.135, 0.14, '#454642')
      for (const sign of [-1, 1]) {
        for (const v of [-1, 1]) block(o, v * 0.53, 2.4, sign * 0.225, 0.12, 0.115, 0.075, '#916749')
        for (let dx = -half - 0.45; dx < half + 0.47; dx += 0.18) {
          block(o, dx, 2.53, sign * 0.715, 0.089, 0.088, 0.14, '#6a6b63')
        }
        block(o, sign * (half + 0.49), 2.89, 0, 0.138, 0.2, 0.21, '#5a5951')
      }
      coat(0)
    }
  const post = [
    { center: [1718, 1240], w: 48, h: 32, angle: 0.9, ink: 's', weak: false },
    { center: [321, 657], w: 41, h: 8, angle: -0.23, ink: 's', weak: false },
  ]
  const constructs = late ? post : roofs
  for (const [ri, { center, w, h, angle, ink, weak: suspect }] of constructs.entries()) {
    const facade = realistic ? facades.get(roofs[ri].id) : undefined
    const court = facade?.c
    const front = facade?.side ?? 1
    const { x, z } = worldAt(center)
    const col = late ? '#6a89a4' : pick(shades[ink]),
      wall = pick(
        realistic
          ? ['#bfaa91', '#c0b9aa', '#b9ac9c', '#cdbb99', '#aa9988']
          : ['#d0b799', '#c7ae8e', '#c5b7a4', '#cdbb99', '#b59677'],
      )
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
    coat(1, angle)
    block(o, 0, base, 0, w - 0.29, Math.max(0.1, 0.55 - base), h - 0.29, '#817564')
    coat(3, angle)
    for (const s of [-1, 1]) {
      const edge = world(o, -u, eaves, t * s),
        end = world(o, u, eaves, t * s)
      const a = world(o, -u, eaves + rise, 0),
        b = world(o, u, eaves + rise, 0)
      quad(edge, end, b, a, col, s === 1 ? 1 : 0.86)
      coat(2, angle)
      tri(world(o, s * u, eaves, -t), world(o, s * u, eaves, t), world(o, s * u, eaves + rise, 0), wall)
      coat(1, angle)
      // Fascia, doors and paired shutters are interpretive details.
      block(o, 0, eaves - 0.16, s * (t - 0.07), w, 0.16, 0.14, '#584639')
      coat(0)
      if (detail === false || (realistic && (!facade || s !== front))) continue
      if (court) {
        // A projecting sill, wood purlin and tile skirt cast close shadows.
        block(o, 0, eaves - 0.28, s * (t - 0.12), w, 0.14, 0.32, '#584633')
        block(o, 0, eaves - 0.065, s * (t + 0.075), w + 0.13, 0.095, 0.29, '#45433a')
        coat(0)
        for (const end of [-1, 1])
          block(o, end * (u - 0.36), base, s * (t - 0.17), 0.22, eaves - 0.18 - base, 0.14, '#837669')
        coat(1, angle)
      }
      const count = bayCount(w)
      if (court && realistic) {
        for (let i = 0; i < w - 0.36; i += 0.55) {
          const dx = -u + 0.2 + i
          quad(
            world(o, dx, eaves - 0.21, s * t),
            world(o, dx + 0.105, eaves - 0.21, s * t),
            world(o, dx + 0.105, eaves - 0.105, s * t),
            world(o, dx, eaves - 0.105, s * t),
            '#b09873',
          )
        }
        coat(0)
      }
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
        const dx = bayOffset(w, j),
          door = realistic ? j === facade?.door?.j : j === Math.floor(count / 2),
          depth = s * (t - 0.2)
        if (realistic && !door && !facade?.windows.some((b) => b.j === j)) continue
        const [px, , pz] = world(o, dx, 0, depth)
        const sill = Math.min(eaves - 2.66, terrain(px, pz) - o.y + 0.16)
        const y = door ? sill : Math.min(eaves - 0.55 - 1.64, Math.max(0.73, sill + 0.98))
        const size = Math.min(door ? 1.48 : 1.85, (w / count) * 0.69)
        const frame = ri % 3 === 0 ? '#764330' : '#573d2f'
        const height = door ? Math.min(2.74, eaves - 0.5 - y) : 1.64
        const face = (x: number, base: number, d: number, a: number, b: number, color: string) =>
          panel(dx + x, y + base, depth + s * d, a, b, 0, color)
        face(0, -0.08, 0.073, size + 0.2, height + 0.17, frame)
        face(0, 0, 0.088, size, height, door ? '#8f5238' : '#465350')
        coat(door ? 6 : 0, angle)
        face(0, 0, 0.109, 0.07, height, frame)
        if (court && realistic) {
          if (door) {
            block(o, dx, sill - 0.32, s * (t - 0.054), size + 0.33, 0.32, 0.43, '#998b76')
            block(o, dx, sill - 0.125, s * (t - 0.015), size + 0.12, 0.12, 0.25, '#6e5d48')
            coat(3, angle)
            for (const k of [-1, 1]) {
              block(o, dx + k * (size / 2 + 0.08), sill, s * (t - 0.045), 0.13, height, 0.16, frame)
              block(o, dx + k * 0.145, sill + 1.012, s * (t - 0.032), 0.069, 0.1, 0.06, '#453221')
              for (const y of [0.25, 1.83]) face(k * 0.58, y, 0.15, 0.22, 0.042, '#433729')
            }
            block(o, dx, sill + height, s * (t - 0.055), size + 0.51, 0.165, 0.28, '#4e382a')
            coat(6, angle)
            face(0, height - 0.47, 0.123, size, 0.1, frame)
            for (const i of [-1, 1]) {
              face(i * 0.14, 0.99, 0.13, 0.095, 0.155, '#392f23')
              face(i * 0.14, 1.045, 0.14, 0.067, 0.064, '#d6ac6c')
            }
          } else {
            for (const i of [-1, 1]) face(i * size * 0.25, 0, 0.114, 0.04, height, frame)
            for (const v of [0.2, 0.62, 1.08, 1.36]) face(0, v, 0.123, size, 0.04, frame)
            block(o, dx, y - 0.13, s * (t - 0.095), size + 0.33, 0.105, 0.24, '#938370')
            for (const k of [-1, 1]) {
              block(
                o,
                dx + k * (size / 2 + 0.05),
                y - 0.03,
                s * (t - 0.047),
                0.091,
                height + 0.035,
                0.11,
                frame,
              )
              for (let i = 1; i <= 3; i++) face((k * size * (i - 0.5)) / 6, 1.36, 0.134, 0.027, 0.26, frame)
            }
            block(o, dx, y + height + 0.05, s * (t - 0.05), size + 0.31, 0.115, 0.2, frame)
            coat(0)
          }
          for (const i of [-1, 1]) face(i * (size + 0.08) * 0.5, -0.07, 0.121, 0.086, height + 0.16, frame)
        }
        face(0, height + 0.055, 0.13, size + 0.33, 0.12, '#46382c')
        coat(0)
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
  if (!late)
    for (const c of courts)
      for (const q of [c.center, ...c.path, ...c.ring]) {
        const p = worldAt(q)
        mark(p.x, p.z, 3)
      }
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
    if (patch?.near(x,z)||masks.has(Math.floor(x / 6) + ',' + Math.floor(z / 6)) || tone(x, z, late) === 3) continue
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
    if (patch?.near(x,z)||tone(x, z, late) === 3 || masks.has(Math.floor(x / 6) + ',' + Math.floor(z / 6))) continue
    const h = 2 + roll() * 4
    tree({ x, z, y: terrain(x, z) - h * 0.41, angle: 0 }, h)
  }
  coat(0)
  return { positions, colors, finishes }
}
