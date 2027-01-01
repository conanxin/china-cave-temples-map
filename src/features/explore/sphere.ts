export const spherical = (w: number, h: number) => h > 0 && Math.abs(w / h - 2) <= 0.04
export type Lens = { yaw: number; pitch: number; fov: number }
// Perspective ray -> longitude and latitude in an equirectangular photograph.
// The last column wraps to the first one, even during bilinear interpolation.
export function projectSphere(src: ImageData, out: ImageData, view: Lens) {
  const { width: w, height: h, data } = out,
    { width: sw, height: sh, data: image } = src
  const rad = Math.PI / 180
  const focal = (Math.max(w, h) * 0.5) / Math.tan((view.fov * rad) / 2)
  const sin = Math.sin(view.pitch * rad),
    cos = Math.cos(view.pitch * rad),
    offset = 0.5 + view.yaw / 360
  for (let row = 0; row < h; row++) {
    const y = (h * 0.5 - row - 0.5) / focal,
      up = sin + y * cos,
      forward = cos - y * sin
    for (let col = 0; col < w; col++) {
      const x = (col + 0.5 - w * 0.5) / focal,
        u = offset + Math.atan2(x, forward) / (Math.PI * 2)
      const v = 0.5 - Math.atan2(up, Math.sqrt(x * x + forward * forward)) / Math.PI
      const a = (u - Math.floor(u)) * sw,
        b = Math.min(sh - 1, Math.max(0, v * (sh - 1)))
      const i = Math.min(sw - 1, Math.floor(a)),
        j = Math.floor(b),
        s = a - i,
        t = b - j
      const l = (j * sw + i) * 4,
        r = i === sw - 1 ? j * sw * 4 : l + 4,
        step = j === sh - 1 ? 0 : sw * 4
      const dest = (row * w + col) * 4
      for (let k = 0; k < 3; k++) {
        data[dest + k] =
          (1 - t) * ((1 - s) * image[l + k] + s * image[r + k]) +
          t * ((1 - s) * image[l + step + k] + s * image[r + step + k])
      }
      data[dest + 3] = 255
    }
  }
}
