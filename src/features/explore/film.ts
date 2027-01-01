import data from './film/registration.json' with { type: 'json' }

export const film = data
export const width = 1480,
  height = 115
export function project(x: number, y: number, coeff = data.quadratic) {
  const a = (x - 740) / 740,
    b = (y - 57.5) / 57.5
  const t = [1, a, b, a * b, a * a, b * b]
  let u = x,
    v = y
  for (let i = 0; i < coeff.length; i++) {
    u += t[i] * coeff[i][0]
    v += t[i] * coeff[i][1]
  }
  return [u, v]
}
export const pairs = data.pairs.map(([x, y, u, v], i) => {
  const diff = (c: number[][]) => {
    const [s, t] = project(x, y, c)
    return Math.hypot(s - u, t - v)
  }
  return {
    id: i + 1,
    x,
    y,
    u,
    v,
    check: (Math.floor(x / 50) + 2 * Math.floor(y / 26)) % 4 === 1,
    err: diff(data.quadratic),
    baseline: diff(data.affine),
  }
})
export const checks = pairs.filter((t) => t.check)
export function accuracy(values: number[]) {
  const v = values.slice().sort((a, b) => a - b)
  const q = (p: number) => {
    const r = (v.length - 1) * p,
      i = Math.floor(r)
    return v[i] + (v[Math.ceil(r)] - v[i]) * (r - i)
  }
  return { median: q(0.5), p90: q(0.9), rms: Math.sqrt(v.reduce((n, x) => n + x * x, 0) / v.length) }
}
export const errors = accuracy(checks.map((t) => t.err)),
  baseline = accuracy(checks.map((t) => t.baseline))
export const [cx, cy] = film.local[0].transform
export const [mx, my] = film.local[0].catalogue
const [u, v] = project(cx, cy)
export const gap = Math.hypot(cx - mx, cy - my),
  closure = Math.hypot(u - film.local[1].transform[0], v - film.local[1].transform[1])
export function pairsCsv() {
  return (
    [
      'id,role,fx,fy,ax,ay,affine_px,quadratic_px',
      ...pairs.map((p) =>
        [p.id, p.check ? 'check' : 'fit', p.x, p.y, p.u, p.v, p.baseline.toFixed(5), p.err.toFixed(5)].join(
          ',',
        ),
      ),
    ].join('\r\n') + '\r\n'
  )
}

// Resample the aft preview once on the forward pixel grid. Keep absent samples transparent.
export function warp(raw: Uint8ClampedArray) {
  const out = new Uint8ClampedArray(width * height * 4)
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const [u, v] = project(col + 0.5, row + 0.5)
      const x = u - 0.5,
        y = v - 0.5,
        i = Math.floor(x),
        j = Math.floor(y)
      if (i < 0 || j < 0 || i + 1 >= width || j + 1 >= height) continue
      const a = x - i,
        b = y - j,
        k = (j * width + i) * 4,
        l = k + 4 * width,
        t = (row * width + col) * 4
      out[t] =
        out[t + 1] =
        out[t + 2] =
          (raw[k] * (1 - a) + raw[k + 4] * a) * (1 - b) + (raw[l] * (1 - a) + raw[l + 4] * a) * b
      out[t + 3] = 255
    }
  }
  return out
}
