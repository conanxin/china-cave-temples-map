import * as T from 'three'
import { bridge, theta } from './cliff.ts'
import { worldAt } from './valley.ts'
import { meshTools } from './villageModel.ts'
import { terrain, gradedTerrain, valleyModel } from './valleyModel.ts'
import { clamp } from './village.ts'

type V = [number, number, number]
const center = worldAt(bridge[0])
const base = { ...center, y: terrain(center.x, center.z) + 0.18, angle: theta }
const co = Math.cos(theta),
  si = Math.sin(theta)
function local(x: number, z: number) {
  const a = x - center.x,
    b = z - center.z
  return [a * co + b * si, b * co - a * si]
}
const near = (x: number, z: number) => Math.hypot(x - center.x - 10, z - center.z) < 47
const ramp = (n: number) => clamp(n, 0, 1)
// Curve the bed away from the viewer beyond the traversable section.
const bend = (v: number) => {
  const k = Math.max(0, -v - 4)
  return v < 0 ? (0.069 * k * k) / (1 + 0.025 * k) : 0.043 * Math.max(0, v - 8) ** 2
}
// The trench and level forecourt are interpretive and restricted to this walk.
function surface(x: number, z: number, late: boolean, floor = false) {
  const h = late ? terrain(x, z) : gradedTerrain(x, z)
  if (!near(x, z)) return h
  const [u, v] = local(x, z)
  const w = ramp((u + 4) / 4) * ramp((25 - u) / 6) * ramp((15 - Math.abs(v)) / 8)
  const pad = h + (base.y - 0.09 - h) * w
  if (floor && Math.abs(v) < 1.9) return pad
  const gap = Math.abs(u - 5.04 - bend(v))
  const trench = ramp((3.04 - gap) / 0.48) * ramp((24 - Math.abs(v)) / 7)
  return pad + (base.y - 2.61 - pad) * trench
}
export const eyeLevel = (x: number, z: number, late: boolean, bed = false) =>
  surface(x, z, late, !bed) + (bed ? 0.07 : 0.15)

export function gorgeModel(late: boolean) {
  const model = valleyModel(late, true, !late, true, { height: (x, z) => surface(x, z, late), near })
  const { positions, colors, world, quad, block, oval, pick, rnd, tree } = meshTools()
  const pt = (u: number, h: number, v: number) => world(base, u, h, v)
  const box = (u: number, h: number, v: number, w: number, t: number, l: number, c: string) =>
    block(base, u, h, v, w, t, l, c)
  const stones = ['#a89782', '#968677', '#817a70', '#897861', '#a79d90']
  const pi = Math.PI
  // Finish groups follow the stone courses, deck, creek floor and rock face.
  const finishes: number[] = []
  function finish(tag: number) {
    for (let i = finishes.length; i < positions.length; i += 3) {
      const [u, v] = local(positions[i], positions[i + 2])
      const h = positions[i + 1] - base.y
      finishes.push(tag === 9 || tag === 12 ? v : u, tag === 9 || tag === 10 || tag === 12 ? h : v, tag)
    }
  }
  // Elliptical intrados. Relief joints are separate wedge faces.
  const arch = (a: number, v: number, r = 0): V =>
    pt(5.04 + (1.79 + r) * Math.cos(a), -2.24 + (1.86 + r) * Math.sin(a), v)
  for (let k = 0; k < 25; k++) {
    const a = (k * pi) / 25,
      b = ((k + 1) * pi) / 25
    for (let j = 0; j < 6; j++) {
      const s = -1.64 + (j * 3.28) / 6,
        e = s + 3.28 / 6
      quad(arch(a, s), arch(b, s), arch(b, e), arch(a, e), stones[(3 * j + 2 * k) % stones.length], 0.43)
      quad(
        arch(a, s, -0.007),
        arch(a + 0.005, s, -0.007),
        arch(a + 0.005, e, -0.007),
        arch(a, e, -0.007),
        '#554940',
        0.6,
      )
    }
    for (const side of [-1, 1]) {
      const v = side * 1.64,
        t = side * 1.67
      const edge = (a: number) => pt(5.04 + 2.04 * Math.cos(a), -0.08, v)
      const q = [arch(a, v, 0.25), arch(b, v, 0.25), edge(b), edge(a)] as const
      const shade = pick(stones)
      quad(...q, shade)
      quad(q[3], q[2], q[1], q[0], shade)
      const r = [arch(a, t), arch(b, t), arch(b, t, 0.25), arch(a, t, 0.25)] as const
      quad(...r, '#c3b9a7')
      quad(r[3], r[2], r[1], r[0], '#c3b9a7')
    }
  }
  for (const u of [2, 8.08]) box(u, -2.85, 0, 2, 2.76, 3.26, '#736758')
  finish(10)
  for (let j = 0; j < 19; j++)
    box(
      0.3 + (j + 0.5) * 0.48,
      -0.11,
      0,
      0.476,
      0.19,
      3.37,
      pick(late ? ['#c4b7a2', '#cfc5b2', '#ccbda7'] : stones),
    )
  finish(11)
  // Uneven stones along the dry ditch. Keep the middle free.
  for (let j = 0; j < 540; j++) {
    const v = (rnd() - 0.5) * 31,
      u = 5.04 + bend(v) + (j % 2 ? 1 : -1) * (0.48 + rnd() * 1.12)
    const r = 0.032 + 0.12 * rnd()
    oval(base, u, -2.589, v, r * 1.32, r * 0.5, r, pick(stones), 4)
  }
  for (let i = 0; i < 24; i++) {
    const u = 3.31 + i * 0.145
    for (let j = 0; j < 150; j++) {
      const v = -15 + j * 0.2
      const f = (x: number, z: number) =>
        pt(x + bend(z), -2.57 + 0.012 * Math.sin(12 * x + z * 7) + 0.008 * Math.cos(z * 17 - x * 8), z)
      quad(
        f(u, v),
        f(u, v + 0.2),
        f(u + 0.145, v + 0.2),
        f(u + 0.145, v),
        pick(['#8c7f68', '#92846d', '#90806c']),
        Math.abs(v) < 1.7 ? 0.65 : 0.89,
      )
    }
  }
  finish(8)
  for (const side of [-1, 1]) {
    const u = 5.04 + side * 2.05
    for (const s of [-1, 1]) {
      for (let j = 0; j < 23; j++) {
        const v = s * (1.58 + j * 0.64),
          e = v + s * 0.64,
          rise = (v: number) => -Math.max(0, Math.abs(v) - 10) * 0.12
        const edge = (v: number, x: number, h: number) => pt(u + bend(v) + side * x, h, v)
        const face = (v: number, h: number) => edge(v, -0.35, h)
        const q = (v: number) => face(v, rise(v))
        quad(face(v, -2.8), face(e, -2.8), q(e), q(v), pick(stones))
        quad(q(v), q(e), edge(e, 0.8, rise(e)), edge(v, 0.8, rise(v)), '#aa9981')
        quad(edge(v, 0.8, -2.8), edge(e, 0.8, -2.8), edge(e, 0.8, rise(e)), edge(v, 0.8, rise(v)), '#726653')
      }
    }
    finish(9)
    for (const s of [-1, 1])
      for (let j = 0; j < 13; j++) {
        const v = s * (1.64 + 0.322 + j * 0.65)
        const lip = (delta: number, x: number, h: number) => pt(u + bend(v + delta) + side * x, h, v + delta)
        const left = (x: number, h: number) => lip(-0.322, x, h),
          right = (x: number, h: number) => lip(0.322, x, h)
        quad(left(-0.405, 0.042), left(0.41, 0.042), right(0.41, 0.042), right(-0.405, 0.042), '#b6ae9d')
        quad(
          left(-0.405, -0.105),
          left(-0.405, 0.042),
          right(-0.405, 0.042),
          right(-0.405, -0.105),
          '#92887c',
        )
      }
    finish(11)
    const v = side * 1.56
    box(5, 0, v, 7.45, 0.14, 0.27, late ? '#dad2be' : '#998d7c')
    if (late) {
      for (let i = 0; i < 7; i++) {
        const u = 1.4 + 1.2 * i
        box(u, 0.07, v, 0.2, 0.9, 0.21, '#ede5d1')
        box(u, 0.97, v, 0.25, 0.09, 0.26, '#fff8eb')
        oval(base, u, 1.1, v, 0.1, 0.1, 0.1, '#e0dac9')
        if (i < 6) {
          box(u + 0.6, 0.18, v, 0.99, 0.34, 0.11, '#cac4b5')
          // Relief outlines, approximate profiles from the parapet photograph.
          for (const t of [-1, 1]) {
            box(u + 0.6, 0.21, v + t * 0.059, 0.85, 0.025, 0.016, '#ded8c9')
            box(u + 0.6, 0.47, v + t * 0.059, 0.85, 0.025, 0.016, '#ded8c9')
            for (let m = 0; m < 8; m++) {
              const a = (2 * Math.PI * m) / 8
              oval(
                base,
                u + 0.6 + 0.104 * Math.cos(a),
                0.35 + 0.076 * Math.sin(a),
                v + t * 0.065,
                0.058,
                0.039,
                0.017,
                '#e4dccb',
                5,
              )
            }
          }
        }
      }
      box(5, 0.68, v, 7.45, 0.15, 0.18, '#ede5d1')
    }
  }
  finish(0)
  for (const side of [-1, 1])
    for (let j = 0; j < 16; j++) {
      const v = side * (11 + rnd() * 8)
      const u = 5.04 + bend(v) + (j % 2 ? 1 : -1) * (2.6 + rnd() * 1.3)
      const [x, , z] = pt(u, 0, v)
      tree({ x, z, y: surface(x, z, late) - 0.25, angle: rnd() }, 1.7 + rnd() * 2.7, true)
    }
  finish(0)
  // A connected scarp with projecting seams, sloping back to the hill.
  const rock = ['#857161', '#927961', '#8a7362', '#846d5d', '#856f60']
  const wall: V[][] = []
  for (let i = 0; i <= 48; i++) {
    const side = (i - 25) * 0.72
    const top = 14.1 - Math.abs(side + 1) * 0.46 + Math.sin(side * 1.3) * 0.66 + rnd() * 0.82
    const seam = rnd() * 0.42 + Math.cos(side * 2.1) * 0.36
    const col: V[] = []
    for (let j = 0; j <= 26; j++) {
      const t = j / 26
      const h = -4 + (top + 4) * t + (rnd() - 0.5) * 0.38
      const v = side + Math.sin(h * 0.53 + side * 0.44) * 0.34 + 0.4 * t + 0.19 * rnd()
      const u =
        18.96 +
        seam +
        0.21 * Math.sin(h * 1.6 + side * 0.7) +
        0.19 * rnd() +
        Math.max(Math.abs(v) - 7, 0) * 0.31 +
        Math.max(h - 9, 0) * 0.49
      col.push(pt(u, h, v))
    }
    col.push(pt(26, top - 1.6, side), pt(34, -4, side))
    wall.push(col)
    if (!i) continue
    const last = wall[i - 1],
      tone = pick(rock)
    for (let j = 1; j < col.length; j++) {
      const shade = 0.92 + 0.12 * rnd() + 0.09 * Math.sin(side * 2.45 + j * 0.29)
      quad(last[j - 1], col[j - 1], col[j], last[j], rnd() < 0.72 ? tone : pick(rock), shade)
    }
  }
  finish(12)
  // A stepped pavement in front of the cliff, with the modern structures only in the later view.
  for (let i = 0; i < 11; i++)
    for (let j = -6; j <= 6; j++)
      box(
        9.72 + i * 0.73,
        -0.29,
        j * 0.86,
        0.725,
        0.29,
        0.85,
        pick(late ? ['#bbae9a', '#c4b8a9', '#c4baa8'] : stones),
      )
  finish(11)
  if (late) {
    const red = '#963c29',
      trim = '#632e21'
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const v = (2.4 + i * 1.26) * s
        for (let j = 0; j < 7; j++) box(9.68, -0.1 + 0.21 * j, v, 0.48, 0.2, 1.255, pick(stones))
        for (let j = -2; j <= 2; j++) box(9.68, 1.35, v + 0.24 * j, 0.18, 0.38, 0.08, '#7b7162')
        box(9.68, 1.71, v, 0.55, 0.15, 1.26, '#776e61')
      }
    function shelter(x: number, z: number, h: number, w: number) {
      for (const i of [-1, 1])
        for (const j of [-1, 1]) {
          box(x + i * w * 0.63, 0, z + j * w * 0.72, 0.2, h, 0.2, red)
          box(x + i * w * 0.63, 0, z + j * w * 0.72, 0.29, 0.21, 0.29, '#968577')
          box(x + i * w * 0.63, h - 0.34, z + j * w * 0.72, 0.38, 0.2, 0.39, trim)
        }
      box(x, h - 0.19, z, w * 1.6, 0.21, w * 1.69, red)
      for (const s of [-1, 1]) {
        for (let j = 0; j < 24; j++) {
          const t = j / 12 - 1,
            f = (u: number, t: number) =>
              pt(x + s * u * w, h + 0.07 + w * (0.56 * (1 - u) ** 1.7 + 0.16 * t ** 4 * u), z + w * t)
          for (let i = 0; i < 5; i++) {
            const u = i / 5,
              b = (i + 1) / 5
            const a = f(u, t),
              c = f(b, t),
              d = f(u, t + 1 / 12),
              e = f(b, t + 1 / 12)
            const ink = j % 2 ? '#565551' : '#484746'
            quad(a, c, e, d, ink)
            quad(d, e, c, a, ink)
          }
        }
      }
      box(x, h + 0.56 * w, z, 0.17, 0.16, w * 2.05, '#545147')
      for (let i = -6; i <= 6; i++)
        box(x - w * 0.74, h - 0.29, z + i * w * 0.114, 0.14, 0.13, 0.11, i % 2 ? '#aa6e33' : '#446051')
    }
    shelter(12.4, -3.86, 3.6, 1.84)
    shelter(16.55, 0.37, 2.97, 1.68)
    box(17.58, 0.02, 0.37, 0.21, 2.9, 2.65, '#564438')
    box(16.73, 0.01, 0.37, 1, 0.29, 1.13, '#81796c')
    oval(base, 16.78, 1.17, 0.37, 0.32, 0.96, 0.38, red, 10)
    oval(base, 16.77, 2.26, 0.37, 0.22, 0.26, 0.22, '#958575', 10)
    box(8.96, 0, 1.42, 0.2, 1.56, 0.88, '#b5b1a6')
  }
  for (let i = 0; i < 26; i++) {
    const x = 13 + rnd() * 14,
      z = (i % 2 ? 1 : -1) * (10 + rnd() * 7)
    const [a, , b] = pt(x, 0, z)
    tree({ x: a, z: b, y: surface(a, b, late) - 0.3, angle: rnd() }, 3 + rnd() * 4, true)
  }
  finish(0)
  // Keep contribution linear in vertex count, without exceeding argument limits.
  for (let i = 0; i < positions.length; i += 3) {
    model.positions.push(positions[i], positions[i + 1], positions[i + 2])
    model.colors.push(colors[i], colors[i + 1], colors[i + 2])
    model.finishes.push(finishes[i], finishes[i + 1], finishes[i + 2])
  }
  return model
}

// Map two photographic details over separate irregular rock faces. The mesh is not a scan.
export function photoFaces(scene: T.Scene, sources: string[], repaint: () => void) {
  let closed = false
  const objects: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = []
  const loader = new T.TextureLoader()
  const patches = [
    { u: 17.94, v: -4.79, y: 5.12, w: 5.35, h: 3.56, crop: [0, 0, 1, 1] },
    { u: 17.82, v: -0.29, y: 6.26, w: 4.6, h: 4.37, crop: [0.306, 0.369, 0.652, 0.623] },
  ]
  patches.forEach(({ u, v, y, w, h, crop }, n) => {
    const tex = loader.load(sources[n], () => {
      if (!closed) {
        m.visible = true
        repaint()
      }
    })
    tex.colorSpace = T.SRGBColorSpace
    const geo = new T.BufferGeometry(),
      verts: number[] = [],
      uv: number[] = [],
      fade: number[] = [],
      idx: number[] = []
    for (let j = 0; j <= 20; j++)
      for (let i = 0; i <= 28; i++) {
        const s = i / 28,
          t = j / 20
        const a = u + 0.15 * Math.cos(13 * s + 5 * t) + 0.1 * Math.sin(17 * t) + 0.24 * Math.abs(2 * s - 1)
        const b = v + w * (s - 0.5) + 0.125 * Math.cos(j * 1.62) * Math.abs(2 * s - 1) ** 4
        const r = y + h * (0.5 - t) + 0.12 * Math.cos(i * 2.33) * Math.abs(2 * t - 1) ** 4
        verts.push(base.x + a * co - b * si, base.y + r, base.z + a * si + b * co)
        fade.push(1, 1, 1, ramp(Math.min(s, t, 1 - s, 1 - t) * 9))
        uv.push(
          crop[0] + (crop[2] - crop[0]) * s + (n ? 0.11 * (1 - s) * ramp(1 - t * 2) : 0),
          1 - crop[1] - (crop[3] - crop[1]) * t,
        )
        const k = i + j * 29
        if (i && j) idx.push(k - 30, k - 1, k, k - 30, k, k - 29)
      }
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(fade, 4))
    geo.setIndex(idx)
    const m = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        map: tex,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        color: n ? '#fff9ef' : '#96897e',
      }),
    )
    m.visible = false
    objects.push(m)
    scene.add(m)
  })
  return () => {
    closed = true
    for (const o of objects) {
      scene.remove(o)
      o.geometry.dispose()
      o.material.map?.dispose()
      o.material.dispose()
    }
  }
}
