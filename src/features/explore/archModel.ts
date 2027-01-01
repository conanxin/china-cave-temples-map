import { type Mesh, type Part, raster } from './meshView.ts'
// Local coordinates only. Normalize the opening in Hv20-114 to 4 display units.
// No survey dimensions or geographic station are implied by the reference images.
export function archModel() {
  const parts: Part[] = []
  const add = (base: number, xyz: number[], indices: number[]) =>
    parts.push({ base, xyz: new Float32Array(xyz), faces: new Uint32Array(indices) })
  function box(x: number, y: number, z: number, w: number, h: number, d: number, base: number) {
    const xyz: number[] = []
    for (const b of [-1, 1])
      for (const a of [-1, 1])
        for (const c of [-1, 1]) xyz.push(x + (c * w) / 2, y + (b * h) / 2, z + (a * d) / 2)
    add(
      base,
      xyz,
      [
        0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 2, 3, 7, 2, 7, 6, 0, 4, 5, 0, 5, 1, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1,
        7, 3,
      ],
    )
  }
  const stone = 0xb3a48b,
    trim = 0x766855,
    slate = 0x595954
  // Sunken joins in the stonework and projecting feet are represented separately.
  for (const side of [-1, 1]) {
    const x = side * 2.22
    box(x, 2.59, 0, 0.44, 5.18, 0.54, stone)
    for (const dir of [-1, 1]) {
      box(x, 0.14, dir * 0.63, 0.62, 0.28, 0.84, trim)
      box(x, 0.48, dir * 0.54, 0.55, 0.55, 0.69, stone)
      for (let j = 0; j < 9; j++)
        box(x, 0.79 + j * 0.07, dir * (0.38 - j * 0.009), 0.48, 0.08, 0.52 - j * 0.04, stone)
    }
    box(x, 1.46, 0, 0.53, 0.13, 0.7, trim)
    box(x, 3.74, 0, 0.48, 0.11, 0.62, trim)
    box(x, 4.97, 0, 0.63, 0.24, 0.88, stone)
    box(x, 5.17, 0, 0.82, 0.22, 1.07, trim)
    for (let k = 0; k < 8; k++) {
      const ax = side * (2.92 + k * 0.89)
      box(ax, 1.29, -0.6, 0.885, 2.58, 0.42, 0xb9aa92)
      box(ax, 2.63, -0.6, 0.89, 0.12, 0.59, slate)
      box(ax, 0.21, -0.6, 0.89, 0.4, 0.48, trim)
    }
  }
  box(0, 3.35, 0, 4.06, 0.43, 0.46, 0xb8ab92)
  box(0, 3.82, 0, 4.04, 0.48, 0.43, trim)
  box(0, 4.48, 0, 4.97, 0.71, 0.64, stone)
  for (const y of [3.14, 3.56, 4.07, 4.86]) box(0, y, 0, 5.04, 0.08, 0.76, trim)
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      box(i * 0.484, 3.82, side * 0.23, 0.425, 0.35, 0.045, 0x92836c)
      box(i * 0.484, 3.82, side * 0.26, 0.34, 0.24, 0.025, 0x716451)
    }
    box(0, 4.46, side * 0.335, 3.85, 0.54, 0.045, 0x837561)
    box(0, 4.46, side * 0.374, 3.69, 0.455, 0.035, 0xac9e82)
  }
  for (let k = -6; k <= 6; k++) {
    const x = k * 0.407
    box(x, 5.03, 0, 0.19, 0.3, 0.98, 0x785b43)
    box(x, 5.22, 0, 0.33, 0.12, 1.28, 0x927458)
    box(x, 5.37, 0, 0.19, 0.21, 1.5, 0x765c43)
    box(x, 5.49, 0, 0.44, 0.11, 1.64, 0x4c433b)
  }
  // Layered eaves taper towards the ridge. The profile away from the facade is conjectural.
  for (const dir of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      const t = j / 9
      for (let i = -22; i <= 22; i++) {
        const u = i / 22,
          edge = 1.0 - t
        box(
          u * (3.57 - 0.9 * t),
          5.64 + 0.69 * t * t + 0.39 * Math.abs(u) ** 6 * edge,
          dir * edge * 1.1,
          0.17,
          0.155,
          0.19,
          i % 2 ? 0x51514b : 0x78776b,
        )
      }
    }
  }
  box(0, 6.28, 0, 5.21, 0.23, 0.3, slate)
  box(0, 6.43, 0, 5.29, 0.085, 0.38, 0x858478)
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      box(s * (2.35 + i * 0.062), 6.4 + i * 0.09, 0, 0.31 - i * 0.039, 0.16, 0.36, slate)
  // Reference plane for viewing the portal only. No paving pattern is dated.
  for (let k = -9; k < 26; k++)
    for (let j = -3; j <= 3; j++) {
      box(j * 1.25, -0.048, k * 0.94, 1.24, 0.08, 0.93, 0xb6a587 + 0x030302 * ((k + j + 7) % 5))
    }
  return { parts, vertices: parts.length * 8, faces: parts.length * 12, span: [7.3, 6.8, 2.4] }
}
export function archView(ctx: CanvasRenderingContext2D, model: Mesh, distance: number, angle: number) {
  const { width: w, height: h } = ctx.canvas,
    fx = Math.min(w * 0.54, h * 0.72),
    eye = 1.64
  const horizon = h * 0.5 + fx * (distance > 0 ? Math.min(0.18, distance * 0.02) : 0)
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#7b8f91')
  sky.addColorStop(0.54, '#efe7d4')
  sky.addColorStop(0.64, '#8a8270')
  sky.addColorStop(1, '#514e41')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  const buf = ctx.getImageData(0, 0, w, h)
  raster(buf, new Float32Array(w * h), model, fx, horizon, -0.65, -eye, distance, 1, (-angle * Math.PI) / 180)
  ctx.putImageData(buf, 0, 0)
}
