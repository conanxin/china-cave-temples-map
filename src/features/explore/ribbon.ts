import { type Line, geo } from './trail.ts'
import { type Grid, sample } from './terrain.ts'
import { pointAt } from './fieldRoute.ts'
import type { Layer, Part } from './meshView.ts'
// A guide painted over a single leg. The fixed display width does not describe
// the width, materials or proven age of a historic road.
export function ribbon(g: Grid, line: Line, d: number, paving?: ImageData): Layer {
  const anchor = pointAt(line, d),
    h = sample(g, anchor),
    mx = (g.w - 1) * g.dx,
    my = (g.h - 1) * g.dy
  const a = Math.max(0, Math.floor(d) - 160),
    b = Math.min(line.path.length, Math.ceil(d) + 160)
  const uv: number[] = []
  const positions: number[] = [],
    tri: number[] = [],
    c: number[] = []
  for (let i = 0; i <= Math.ceil((b - a) * 2); i++) {
    const at = Math.min(b, a + i / 2),
      middle = pointAt(line, at)
    const p = pointAt(line, at - 1.8),
      q = pointAt(line, at + 1.8)
    const dx = (q.x - p.x) * mx,
      dy = (q.y - p.y) * my,
      length = Math.hypot(dx, dy) || 1
    const offsets = paving ? [-2.5, -2.29, -0.92, 0, 0.92, 2.29, 2.5] : [-1, -0.85, 0, 0.85, 1]
    for (let j = 0; j < offsets.length; j++) {
      const x = middle.x + (offsets[j] * dy) / length / mx,
        y = middle.y - (offsets[j] * dx) / length / my
      const idx = positions.length / 3
      if (paving) uv.push(0.5 + offsets[j] / 5, at / 8)
      const raised = paving && Math.abs(offsets[j]) > 2.29 ? 0.08 : 0
      positions.push((x - anchor.x) * mx, sample(g, { x, y }) - h + 0.05 + raised, (y - anchor.y) * my)
      const light = j === 0 || j === 4 ? -50 : j === 2 ? 0 : -23
      const noise = (Math.sin(63 * x * mx) * Math.sin(47 * y * my) + Math.sin(28 * y * my)) * 4
      c.push(176 + light + noise, 153 + light + noise, 116 + light + noise)
      const prev = idx - offsets.length
      if (j > 0 && i > 0) tri.push(prev - 1, prev, idx, prev - 1, idx, idx - 1)
    }
  }
  const part: Part = {
    xyz: Float32Array.from(positions),
    faces: Uint32Array.from(tri),
    colors: paving ? undefined : Uint8Array.from(c),
    uv: paving ? Float32Array.from(uv) : undefined,
    tex: paving,
    base: 0xb89165,
  }
  return {
    anchor: { ...geo(g, anchor), lift: 0, scale: 1, zUp: false, yaw: 0, era: '环境' },
    mesh: {
      parts: [part],
      vertices: positions.length / 3,
      faces: tri.length / 3,
      span: [paving ? 5 : 2, 0, b - a],
    },
  }
}
