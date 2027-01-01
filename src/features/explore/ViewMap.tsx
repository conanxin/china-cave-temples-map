import { useEffect, useMemo, useRef, useState } from 'react'
import { images, useImage } from './AtlasLayers'
import { type Region, type Grid, type XY, drawTerrain } from './terrain'
import { type Line, type Pose, inside, rad, pointIn } from './trail'
import type { Fix } from './walk'
import { clamp } from './flight'
import type { Photo } from './album'

export function useSurface(g: Grid, region: Region, style = '影像') {
  const photo = useImage(images[region])
  return useMemo(() => {
    if (typeof CanvasRenderingContext2D === 'undefined') return
    const canvas = document.createElement('canvas')
    drawTerrain(canvas, g, false)
    const ctx = canvas.getContext('2d')!
    if (photo && style === '影像') {
      ctx.globalAlpha = 0.68
      ctx.drawImage(photo, 0, 0, canvas.width, canvas.height)
      ctx.globalAlpha = 1
    }
    return ctx.getImageData(0, 0, canvas.width, canvas.height)
  }, [g, photo, style])
}

type Props = {
  texture?: ImageData
  g: Grid
  pose?: Pose
  line?: Line
  targets?: { p: XY; label: string }[]
  photos?: Photo[]
  fix?: Fix
  onTap: (p: XY) => void
  onPhoto?: (p: Photo) => void
  label: string
}
export function ViewMap({
  texture,
  g,
  pose,
  line,
  targets = [],
  photos = [],
  fix,
  onTap,
  onPhoto,
  label,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [zoom, adjust] = useState(1)
  const scale = 1 / zoom
  const x = clamp((pose?.x ?? 0.5) - scale / 2, 0, 1 - scale),
    y = clamp((pose?.y ?? 0.5) - scale / 2, 0, 1 - scale)
  const w = 850,
    h = Math.round((w * g.dy * (g.h - 1)) / (g.dx * (g.w - 1)))
  const screen = (p: XY) => ({ x: (p.x - x) * zoom * w, y: (p.y - y) * zoom * h })
  const key = pose && screen(pose),
    here = fix && screen(pointIn(g, fix))
  useEffect(() => {
    if (!texture || !canvas.current) return
    const el = canvas.current
    el.width = texture.width
    el.height = texture.height
    el.getContext('2d')!.putImageData(texture, 0, 0)
  }, [texture])
  const lens = (angle: number) => Math.sin(angle * rad) * 90 + ' ' + -Math.cos(angle * rad) * 90
  return (
    <div className="ft-map" style={{ aspectRatio: w + '/' + h }}>
      <canvas
        ref={canvas}
        style={{
          width: 100 * zoom + '%',
          height: 100 * zoom + '%',
          left: -x * zoom * 100 + '%',
          top: -y * zoom * 100 + '%',
        }}
      />
      <svg
        viewBox={'0 0 ' + w + ' ' + h}
        role="img"
        aria-label={label}
        onClick={(ev) => {
          const box = ev.currentTarget.getBoundingClientRect()
          onTap({
            x: x + (ev.clientX - box.left) / box.width / zoom,
            y: y + (ev.clientY - box.top) / box.height / zoom,
          })
        }}
      >
        {line &&
          [0, 1].map((i) => (
            <polyline
              key={i}
              points={line.line
                .map((p) => {
                  const q = screen(p)
                  return q.x + ',' + q.y
                })
                .join(' ')}
              fill="none"
              strokeWidth={i ? 6 : 11}
              strokeLinejoin="round"
              stroke={i ? '#ffd374' : '#26392e'}
            />
          ))}
        {targets.map(({ p, label }) => {
          const q = screen(p)
          return (
            <g key={label} transform={'translate(' + q.x + ',' + q.y + ')'}>
              <circle r="9" fill="#f6eee0" stroke="#914322" strokeWidth={4} />
              <text x={12} y={-12}>
                {label}
              </text>
            </g>
          )
        })}
        {key && pose && inside(pose) && (
          <g transform={'translate(' + key.x + ',' + key.y + ') rotate(' + pose.yaw + ')'}>
            <path
              d={'M0 0 L' + lens(-35) + ' A90 90 0 0 1 ' + lens(35) + ' Z'}
              fill="#fff7c275"
              stroke="#fffbeb"
              strokeWidth={3}
            />
            <path d="M0 -32 L18 16 L0 9 L-18 16Z" fill="#bd4525" stroke="white" strokeWidth="5" />
          </g>
        )}
        {here && <circle cx={here.x} cy={here.y} r={14} stroke="white" strokeWidth={5} fill="#1786ea" />}
      </svg>
      {photos.map((photo, i) => {
        const pos = screen(pointIn(g, photo.position!))
        return (
          <button
            key={photo.id}
            className="ft-mark"
            style={{ left: (pos.x / w) * 100 + '%', top: (pos.y / h) * 100 + '%' }}
            aria-label={'查看机位 ' + (i + 1)}
            onClick={() => onPhoto?.(photo)}
          >
            ◎{i + 1}
          </button>
        )
      })}
      <div className="ft-north">▲ 北</div>
      <div className="ft-zoom">
        {[1, 3, 8].map((z) => (
          <button key={z} onClick={() => adjust(z)} aria-pressed={zoom === z}>
            {z}×
          </button>
        ))}
      </div>
    </div>
  )
}
