import { edgeLimit, type Facade } from './courtReview.ts'
import type { Court } from './courtPlan.ts'
import { useEffect, useRef, useState } from 'react'
import { clamp, privatePlates } from './village.ts'
import { dated, fit, checks, imageURL, matrix, roads, roofs, scale, tile, yards, type Pt } from './valley.ts'

type Props = {
  comparison?: { left: number; right: number; shift: Pt }
  overlay?: (ctx: CanvasRenderingContext2D, zoom: number) => void
  centre?: Pt
  initialZoom?: number
  oldRing?: Facade
  focus?: Facade
  court?: Court
  detail?: boolean
  here: Pt
  yaw: number
  route: number
  weak: boolean
  selected: string
  split: number
  points: boolean
  registered: boolean
  outlines: boolean
  onPick: (p: Pt) => void
}
const paper = '#36413c'
function drawPath(c: CanvasRenderingContext2D, path: Pt[], ink: string, width: number, fill = '') {
  c.beginPath()
  path.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  if (fill) {
    c.closePath()
    c.fillStyle = fill
    c.fill()
  }
  c.strokeStyle = ink
  c.lineWidth = width
  c.stroke()
}
export function ValleyMap({
  overlay,
  comparison,
  centre,
  initialZoom,
  oldRing,
  focus,
  court,
  detail,
  here,
  yaw,
  route,
  weak,
  selected,
  split,
  points,
  registered,
  outlines,
  onPick,
}: Props) {
  const el = useRef<HTMLCanvasElement>(null),
    [zoom, change] = useState(initialZoom ?? (court ? 5 : 1.84)),
    [fix, pan] = useState<Pt | null>(null)
  const [tick, update] = useState(0),
    [size, resize] = useState(0)
  const [images] = useState(() =>
    privatePlates(
      JSON.parse(document.getElementById('reading-pages')?.textContent || 'null'),
      location.protocol,
    ),
  )
  const tiles = useRef(new Map<string, HTMLImageElement>())
  const drag = useRef<Pt | null>(null)
  const [cx, cy] = fix ?? centre ?? here
  useEffect(() => {
    const ro = new ResizeObserver(() => resize((n) => n + 1))
    ro.observe(el.current!)
    const cache = tiles.current
    return () => {
      ro.disconnect()
      for (const img of cache.values()) img.onload = img.onerror = null
      cache.clear()
    }
  }, [])
  useEffect(() => {
    const canvas = el.current!,
      ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, window.devicePixelRatio || 1)
    if (!w || !h) return
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, w, h)
    const offset = () => {
      ctx.translate(w / 2, h / 2)
      ctx.scale(zoom, zoom)
      ctx.translate(-cx, -cy)
    }
    const cut = w * (1 - split / 100)
    let loaded = 0,
      total = 0,
      failed = 0
    function get(src: string) {
      total++
      let img = tiles.current.get(src)
      if (!img) {
        img = new Image()
        tiles.current.set(src, img)
        img.onload = img.onerror = () => update((n) => n + 1)
        img.src = src
      }
      if (!img.complete) return
      if (!img.naturalWidth) {
        failed++
        return
      }
      loaded++
      return img
    }
    for (const i of [0, 1]) {
      if (i === 0 ? split === 100 : split === 0) continue
      ctx.save()
      ctx.beginPath()
      ctx.rect(i ? cut : 0, 0, i ? w - cut : cut, h)
      ctx.clip()
      offset()
      const slot = comparison ? (i ? comparison.right : comparison.left) : i ? 2 : 0
      const middle = slot === 1
      const end = slot === 2
      if (middle) ctx.translate(comparison!.shift[0], comparison!.shift[1])
      if (end && registered) ctx.transform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5])
      const src = images['mos' + (middle ? 18358 : dated[end ? 1 : 0].id)]
      if (src) {
        const img = get(src)
        if (img) {
          if (middle) ctx.drawImage(img, 768, 256, 768, 768)
          else ctx.drawImage(img, 0, 0, 2048, 1536)
        }
      } else {
        const rx = w / zoom / 2 + 10,
          ry = h / zoom / 2 + 10
        for (let row = 0; row < tile.rows; row++)
          for (let col = 0; col < tile.columns; col++) {
            const x = col * 256,
              y = row * 256
            if (x > cx + rx || x + 256 < cx - rx || y > cy + ry || y + 256 < cy - ry) continue
            if (middle && (col < 3 || col > 5 || row < 1 || row > 3)) continue
            const img = get(
              middle
                ? imageURL(0, col, row).replace('/tile/10/', '/tile/18358/')
                : imageURL(end ? 1 : 0, col, row),
            )
            if (img) ctx.drawImage(img, x, y, 256 + 0.38 / zoom, 256 + 0.38 / zoom)
          }
      }
      // Same 2016 release, shown at native z19 over the crossing. Retain the
      // z17 overview wherever a detail tile is missing.
      if (overlay && end && zoom >= 2.5) {
        if (images.crossing19) {
          const img = get(images.crossing19)
          if (img) ctx.drawImage(img, 1024, 576, 192, 192)
        } else if (!src) {
          for (let dy = 0; dy < 3; dy++)
            for (let dx = 0; dx < 3; dx++) {
              const x = 1024 + 64 * dx,
                y = 576 + 64 * dy
              if (Math.abs(cx - x - 32) > w / zoom / 2 + 36 || Math.abs(cy - y - 32) > h / zoom / 2 + 36)
                continue
              const img = get(
                imageURL(1, 0, 0).split('/tile/')[0] + '/tile/7072/19/' + (198729 + dy) + '/' + (431212 + dx),
              )
              if (img) ctx.drawImage(img, x, y, 64, 64)
            }
        }
      }
      ctx.restore()
    }
    canvas.dataset.tiles = loaded + '/' + total
    ctx.save()
    offset()
    ctx.lineJoin = 'round'
    if (outlines) {
      roads.forEach((r, i) =>
        drawPath(ctx, r, i === route ? '#ffd879' : '#e1be85b5', (i === route ? 2.4 : 1.4) / zoom),
      )
      for (const r of roofs) {
        if (!weak && r.weak) continue
        const on = selected === r.id || court?.houses.some((h) => h.id === r.id)
        ctx.setLineDash(r.weak && !on ? [3 / zoom, 2 / zoom] : [])
        drawPath(
          ctx,
          r.ring,
          on ? '#ffd761' : r.weak ? '#ffc19a' : '#fcf2dc',
          (on ? 2.4 : 1) / zoom,
          on ? '#e29626a8' : r.weak ? '#ff9c661c' : '#fef2c41d',
        )
      }
      ctx.setLineDash([])
      yards.forEach((p, i) =>
        drawPath(ctx, p, '#8afad9', (selected === 'Y' + (i + 1) ? 3 : 1.2) / zoom, '#319c8b73'),
      )
      if (court && detail) {
        for (const line of court.walls) drawPath(ctx, line, '#ff9b62', 3 / zoom)
        if (court.gate.length) drawPath(ctx, court.gate, '#f65547', 4 / zoom)
        ctx.setLineDash([5 / zoom, 3 / zoom])
        drawPath(ctx, court.path, '#73f5ff', 2.4 / zoom)
        ctx.setLineDash([])
      }
    }
    if (focus && court && outlines) {
      const { r, door, windows, edges } = focus
      r.ring.forEach((a, i) => {
        ctx.setLineDash(edges[i][0] < edgeLimit ? [3 / zoom, 3 / zoom] : [])
        drawPath(ctx, [a, r.ring[(i + 1) % 4]], '#fff', 3.1 / zoom)
      })
      ctx.setLineDash([])
      if (door && detail) {
        ctx.setLineDash([4 / zoom, 3 / zoom])
        drawPath(ctx, [court.center, door.stand, door.p], '#fff', 1.5 / zoom)
        ctx.setLineDash([])
        for (const b of [door, ...windows]) {
          ctx.beginPath()
          ctx.arc(b.p[0], b.p[1], (b === door ? 4.8 : 3.3) / zoom, 0, 2 * Math.PI)
          ctx.fillStyle = b === door ? '#f9552c' : '#76e9ff'
          ctx.fill()
          ctx.lineWidth = 1.5 / zoom
          ctx.strokeStyle = '#143530'
          ctx.stroke()
        }
      }
      const p = r.center
      ctx.save()
      ctx.translate(p[0], p[1])
      ctx.scale(1 / zoom, 1 / zoom)
      ctx.font = 'bold 11px monospace'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#0d2823d9'
      ctx.fillRect(-17, -8, 34, 15)
      ctx.fillStyle = 'white'
      ctx.fillText(r.id, 0, 3)
      ctx.restore()
    }
    if (oldRing) {
      const ring = oldRing.r.ring
      ctx.setLineDash([4 / zoom, 3 / zoom])
      drawPath(ctx, [...ring, ring[0]], '#ffe488', 2 / zoom)
      ctx.setLineDash([])
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % 4]
        ctx.save()
        ctx.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        ctx.scale(1 / zoom, 1 / zoom)
        ctx.fillStyle = '#14332f'
        ctx.beginPath()
        ctx.arc(0, 0, 7.5, 0, 2 * Math.PI)
        ctx.fill()
        ctx.fillStyle = '#ffe488'
        ctx.font = 'bold 11px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(String(i + 1), 0, 4)
        ctx.restore()
      })
    }
    if (points) {
      for (const [j, set] of [fit, checks].entries())
        set.forEach(([x, y, u, v], i) => {
          ctx.save()
          ctx.translate(x, y)
          ctx.scale(1 / zoom, 1 / zoom)
          ctx.fillStyle = j ? '#ffbf61' : '#8cf9e1'
          ctx.strokeStyle = '#213c36'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(0, 0, 4, 0, 7)
          ctx.fill()
          ctx.stroke()
          ctx.font = 'bold 12px monospace'
          ctx.strokeText((j ? 'K' : 'G') + (i + 1), 6, -5)
          ctx.fillText((j ? 'K' : 'G') + (i + 1), 6, -5)
          ctx.restore()
          if (split > 0) {
            const [a, b, c, d, e, f] = matrix,
              tx = registered ? a * u + c * v + e : u,
              ty = registered ? b * u + d * v + f : v
            ctx.beginPath()
            ctx.arc(tx, ty, 6 / zoom, 0, 7)
            ctx.strokeStyle = '#fff'
            ctx.lineWidth = 1.4 / zoom
            ctx.stroke()
          }
        })
    }
    if (outlines) overlay?.(ctx, zoom)
    if (!comparison) {
      ctx.translate(...(here as [number, number]))
      ctx.scale(1 / zoom, 1 / zoom)
      ctx.rotate(yaw)
      drawPath(
        ctx,
        [
          [0, -16],
          [-9, 10],
          [0, 5],
          [9, 10],
        ],
        '#fff',
        2.1,
        '#be4c28',
      )
    }
    ctx.restore()
    if (split > 0 && split < 100) {
      ctx.fillStyle = 'white'
      ctx.fillRect(cut - 1, 0, 2, h)
    }
    ctx.font = '12px system-ui'
    ctx.fillStyle = '#122b26cb'
    const m = zoom < 0.7 ? 100 : zoom > 3 ? 10 : 30
    const px = (m * zoom) / scale
    ctx.fillRect(8, h - 34, px + 19, 28)
    ctx.fillStyle = 'white'
    ctx.fillText(m + ' m', 16, h - 19)
    ctx.fillRect(16, h - 14, px, 1.6)
    const caption = failed
      ? '部分影像未载入 · 可重试'
      : loaded < total
        ? '载入影像…'
        : !total
          ? '已移出图幅'
          : ''
    if (caption) {
      ctx.fillStyle = paper
      ctx.fillRect(0, 0, w, 27)
      ctx.fillStyle = 'white'
      ctx.fillText(caption, 10, 18)
    }
  }, [
    overlay,
    comparison,
    oldRing,
    focus,
    court,
    detail,
    zoom,
    cx,
    cy,
    here,
    yaw,
    tick,
    images,
    size,
    route,
    weak,
    selected,
    split,
    registered,
    outlines,
    points,
  ])
  function magnify(z: number) {
    change(clamp(z, 0.16, overlay ? 15 : 7))
  }
  return (
    <div className="vv-aerial">
      <canvas
        ref={el}
        aria-label="卫星影像，拖动平移，点击定位"
        onWheel={(e) => magnify(zoom * (e.deltaY > 0 ? 0.8 : 1.25))}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = [e.clientX, e.clientY, cx, cy]
        }}
        onPointerMove={(e) => {
          const p = drag.current
          if (!p) return
          if (Math.hypot(p[0] - e.clientX, p[1] - e.clientY) > 4)
            pan([
              clamp(p[2] + (p[0] - e.clientX) / zoom, 0, 2048),
              clamp(p[3] + (p[1] - e.clientY) / zoom, 0, 1536),
            ])
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerUp={(e) => {
          const p = drag.current
          drag.current = null
          if (!p || Math.hypot(p[0] - e.clientX, p[1] - e.clientY) > 5) return
          const box = e.currentTarget.getBoundingClientRect()
          onPick([
            cx + (e.clientX - box.left - box.width / 2) / zoom,
            cy + (e.clientY - box.top - box.height / 2) / zoom,
          ])
          pan(null)
        }}
      />
      <div className="vv-zoom">
        <button aria-label="放大影像" onClick={() => magnify(zoom * 1.5)}>
          ＋
        </button>
        <button aria-label="缩小影像" onClick={() => magnify(zoom / 1.5)}>
          −
        </button>
        <button
          onClick={() => {
            pan(comparison ? [1152, 640] : [1024, 768])
            const e = el.current!
            magnify(
              comparison
                ? Math.min(e.clientWidth, e.clientHeight) / 768
                : Math.min(e.clientWidth / 2048, e.clientHeight / 1536),
            )
          }}
        >
          全图
        </button>
        <button
          onClick={() => {
            pan(null)
            change(initialZoom ?? (court ? 5 : 1.84))
            for (const [key, img] of tiles.current)
              if (img.complete && !img.naturalWidth) tiles.current.delete(key)
            update((n) => n + 1)
          }}
        >
          跟随
        </button>
      </div>
      <span className="vv-credit">↑ 北　Esri · DigitalGlobe</span>
    </div>
  )
}
