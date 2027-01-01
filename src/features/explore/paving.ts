// Interpretive pattern only. The book describes overall width and material order,
// not individual dimensions, stone colours, heights or the extent of a surveyed surface.
export function pavingTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  let seed = 236
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  ctx.fillStyle = '#756a56'
  ctx.fillRect(0, 0, 640, 1024)
  function stone(x: number, y: number, w: number, h: number, small: boolean) {
    const light = small ? 95 + 80 * rnd() : 138 + 50 * rnd(),
      r = small ? 0.37 : 0.095
    const path = new Path2D()
    const dx = w * 0.045,
      dy = h * 0.06
    path.moveTo(x + r * w, y + dy * rnd())
    path.lineTo(x + w * (1 - r), y + dy * rnd())
    path.quadraticCurveTo(x + w, y, x + w - dx * rnd(), y + r * h)
    path.lineTo(x + w - dx * rnd(), y + (1 - r) * h)
    path.quadraticCurveTo(x + w, y + h, x + w * (1 - r), y + h - dy * rnd())
    path.lineTo(x + r * w, y + h - dy * rnd())
    path.quadraticCurveTo(x, y + h, x + dx * rnd(), y + (1 - r) * h)
    path.lineTo(x + dx * rnd(), y + r * h)
    path.quadraticCurveTo(x, y, x + r * w, y)
    const gradient = ctx.createLinearGradient(x, y, x + w * 0.35, y + h)
    gradient.addColorStop(0, 'rgb(' + (light + 38) + ',' + (light + 30) + ',' + (light + 14) + ')')
    gradient.addColorStop(0.22, 'rgb(' + light + ',' + (light - 6) + ',' + (light - 18) + ')')
    gradient.addColorStop(0.86, 'rgb(' + (light - 12) + ',' + (light - 20) + ',' + (light - 30) + ')')
    gradient.addColorStop(1, '#595449')
    ctx.fillStyle = gradient
    ctx.fill(path)
    ctx.strokeStyle = '#524839'
    ctx.lineWidth = 1.35
    ctx.stroke(path)
  }
  for (const edge of [0, 613]) for (let y = 0; y < 1024; y += 64) stone(edge, y, 27, 64, false)
  for (const x of [27, 438])
    for (let i = 0; i < 8; i++) {
      const h = 1024 / (36 + Math.floor(rnd() * 11))
      for (let y = 0; y < 1024 - 1; y += h) stone(x + 21.875 * i, y, 21.875, h, true)
    }
  for (let i = 0; i < 12; i++) {
    const y = (i * 1024) / 12,
      h = 1024 / 12
    const cut = i % 3 === 0 ? 236 : 93 + Math.floor(56 * rnd())
    stone(202, y, cut, h, false)
    if (cut < 236) stone(202 + cut, y, 236 - cut, h, false)
  }
  const img = ctx.getImageData(0, 0, 640, 1024)
  for (let j = 0; j < img.data.length; j += 4) {
    const noise = (rnd() - 0.5) * 31
    for (let i = 0; i < 3; i++) img.data[j + i] += noise
  }
  return img
}
