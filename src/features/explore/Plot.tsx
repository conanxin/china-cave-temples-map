import { useRef, useState, useLayoutEffect } from 'react'
import { caves } from './caveAdapter'
import { type Pin, titleFor } from './evidenceLayers'

export type Camera = { x: number; y: number; z: number }
export const home: Camera = { x: 0, y: 0, z: 1 }
const geo = caves.flatMap((s) => s.points.map((p) => ({ code: p.markerLabel, lng: p.lng, lat: p.lat })))
function coords(points: Pin[]) {
  const mid = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2
  const lon = mid(points.map((p) => p.lng)),
    lat = mid(points.map((p) => p.lat))
  const project = ([x, y]: [number, number]) => [
    (x - lon) * 111195 * Math.cos((lat * Math.PI) / 180),
    (lat - y) * 111195,
  ]
  const local = points.map((p) => {
    const [x, y] = project([p.lng, p.lat])
    return { code: p.code, x, y }
  })
  return {
    project,
    local,
    width: Math.max(1, ...local.map((p) => 2 * Math.abs(p.x))),
    height: Math.max(1, ...local.map((p) => 2 * Math.abs(p.y))),
  }
}
const country = coords(geo)
export function focusSite(code: string, camera: Camera) {
  const bounds = caves.find((c) => c.code === code)?.bounds[0]
  if (bounds) {
    const xy = bounds.path.map(country.project)
    const xs = xy.map((p) => p[0]),
      ys = xy.map((p) => p[1])
    const w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...ys) - Math.min(...ys)
    return {
      x: Math.min(...xs) + w / 2,
      y: Math.min(...ys) + h / 2,
      z: Math.min(16000, 2000000 / Math.max(w, h, 1)),
    }
  }
  const points = country.local.filter((p) => p.code === code || p.code.replace(/[A-Z]$/, '') === code)
  if (!points.length) return camera
  const { x, y } = points.reduce((a, p) => ({ x: a.x + p.x / points.length, y: a.y + p.y / points.length }), {
    x: 0,
    y: 0,
  })
  const spread = Math.max(600, ...points.map((p) => Math.hypot(p.x - x, p.y - y)))
  return { x, y, z: Math.min(2600, 650000 / spread) }
}

type Props = {
  pins?: Pin[]
  code: string
  cam: Camera
  move: (v: Camera) => void
  go: (s: string) => void
  visible?: string[]
}
export function Plot({ pins, code, cam, move, go, visible }: Props) {
  const [drag, setDrag] = useState<Camera | null>(null)
  cam = drag ?? cam
  const svg = useRef<SVGSVGElement>(null)
  const start = useRef<{ x: number; y: number; cam: Camera } | null>(null)
  const [w, setW] = useState(550)
  useLayoutEffect(() => {
    if (!svg.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => setW(Math.max(232, entries[0].contentRect.width)))
    observer.observe(svg.current)
    return () => observer.disconnect()
  }, [])
  const h = w < 440 ? 285 : 342
  const { project, local, width, height } = pins ? coords(pins) : country
  const s = Math.min((w - 102) / width, (h - 108) / height) * cam.z
  const sx = (x: number) => w / 2 + (x - cam.x) * s,
    sy = (y: number) => h / 2 + (y - cam.y) * s
  const cap = pins ? 12 : 16384
  const zoom = (factor: number, x = cam.x, y = cam.y) =>
    move({ x, y, z: Math.max(1, Math.min(cap, cam.z * factor)) })
  const nice =
    [
      1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000,
      1000000,
    ]
      .filter((v) => v * s < 90)
      .at(-1) ?? 1
  const groups: { x: number; y: number; codes: string[] }[] = []
  const isOn = (id: string) => id === code || id.replace(/[A-Z]$/, '') === code
  for (const p of local) {
    if (visible && !visible.includes(p.code)) continue
    const x = sx(p.x),
      y = sy(p.y)
    if (x < 0 || x > w || y < 0 || y > h) continue
    const g = !pins && cam.z < cap && groups.find((a) => Math.hypot(a.x - x, a.y - y) < 30)
    if (g) g.codes.push(p.code)
    else groups.push({ x, y, codes: [p.code] })
  }
  const a = local.find((p) => p.code === 'A1'),
    b = local.find((p) => p.code === 'A2')
  const separate = a && b && Math.hypot(a.x - b.x, a.y - b.y) * s < 36
  return (
    <div className="ax-plot">
      <div className="ax-tools">
        <button aria-label="放大" disabled={cam.z >= cap} onClick={() => zoom(2)}>
          ＋
        </button>
        <button aria-label="缩小" disabled={cam.z <= 1} onClick={() => zoom(0.5)}>
          −
        </button>
        <button onClick={() => move(home)}>全览</button>
      </div>
      <svg
        ref={svg}
        aria-label={pins ? '旧照机位分布图' : '石窟寺核验点分布图'}
        width="100%"
        height={h}
        viewBox={'0 0 ' + w + ' ' + h}
        onPointerDown={(e) => {
          if ((e.target as Element).closest('[role=button]')) return
          start.current = { x: e.clientX, y: e.clientY, cam }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const a = start.current
          if (!a) return
          const limit = (value: number, max: number) => Math.min(max, Math.max(-max, value))
          setDrag({
            x: limit(a.cam.x - (e.clientX - a.x) / s, width / 2 + 30 / s),
            y: limit(a.cam.y - (e.clientY - a.y) / s, height / 2 + 30 / s),
            z: cam.z,
          })
        }}
        onLostPointerCapture={() => {
          start.current = null
          if (drag) move(drag)
          setDrag(null)
        }}
      >
        <defs>
          <pattern
            id="ax-grid"
            x={sx(0) % 40}
            y={sy(0) % 40}
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
          >
            <path d="M0 40V0H40" fill="none" stroke="#3a7065" opacity=".18" />
            <path d="M0 3V0H3" stroke="#477164" opacity=".55" fill="none" />
          </pattern>
          <pattern id="ax-hatch" width="7" height="7" patternUnits="userSpaceOnUse">
            <path d="M0 7L7 0" stroke="#b05635" opacity=".5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#ax-grid)" />
        {!pins &&
          caves
            .filter(
              (c) => c.code === code && (!visible || c.points.some((p) => visible.includes(p.markerLabel))),
            )
            .flatMap((c) =>
              c.bounds.map((b) => (
                <polygon
                  key={b.extentId}
                  data-testid="research-bound"
                  points={b.path
                    .map((p) => {
                      const [x, y] = project(p)
                      return sx(x) + ',' + sy(y)
                    })
                    .join(' ')}
                  fill="url(#ax-hatch)"
                  stroke="#a54525"
                  strokeDasharray="5 3"
                />
              )),
            )}
        <g transform={'translate(' + (w - 27) + ' 26)'} fill="#24554d">
          <text y="0" fontSize="11" textAnchor="middle">
            N
          </text>
          <path d="M0 5L-6 25L0 20L6 25Z" />
        </g>
        {groups.map(({ x, y, codes }) => {
          const multi = codes.length > 1,
            id = codes[0],
            on = codes.some(isOn)
          const label = multi ? '聚合 ' + codes.length + ' 处' : id + ' ' + titleFor(id)
          const click = () => (multi ? zoom(4, cam.x + (x - w / 2) / s, cam.y + (y - h / 2) / s) : go(id))
          const shift = separate && x > 48 && x < w - 48 ? (id === 'A1' ? 30 : id === 'A2' ? -30 : 0) : 0
          const upper = id === 'A2' || (id === 'A0' && w > 440)
          return (
            <g key={id} transform={'translate(' + x + ' ' + y + ')'} color={on ? '#ac4225' : '#1c5d51'}>
              {shift !== 0 && (
                <>
                  <path d={'M0 0H' + shift} stroke="currentColor" />
                  <circle r="3" fill="currentColor" />
                </>
              )}
              <g
                role="button"
                tabIndex={0}
                aria-label={label}
                transform={'translate(' + shift + ' 0)'}
                className={'ax-pin' + (on ? ' is-on' : '')}
                onClick={click}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    click()
                  }
                }}
              >
                <title>{label}</title>
                {pins && <circle r={separate ? 19 : 15} fill="transparent" />}
                {on && <circle r={pins ? 21 : 20} fill="none" stroke="currentColor" opacity=".48" />}
                {multi ? (
                  <rect
                    x="-14"
                    y="-10"
                    width="28"
                    height="20"
                    rx="10"
                    fill="#faf9e8"
                    stroke="currentColor"
                    strokeWidth={on ? 2 : 1.3}
                  />
                ) : (
                  <circle r={pins ? 13 : 10} fill="currentColor" stroke="#fffff9" strokeWidth="1.7" />
                )}
                {pins ? (
                  <>
                    <path d="M-7-4H-3L-2-6H2L3-4H7V5H-7Z" fill="none" stroke="white" strokeWidth="1.35" />
                    <circle r="3" stroke="white" fill="none" />
                    <text y={upper ? -22 : 32} textAnchor="middle" className="ax-svglabel">
                      {id}
                      {w > 490 ? '  ' + ['东端', '造像', '穿村', '文保碑'][+id[1]] : ''}
                    </text>
                  </>
                ) : (
                  <text
                    y="3.5"
                    textAnchor="middle"
                    fill={multi ? 'currentColor' : 'white'}
                    fontSize={multi ? 12 : id.length > 2 ? 8 : 10}
                  >
                    {multi ? codes.length : id}
                  </text>
                )}
              </g>
            </g>
          )
        })}
        <g transform={'translate(17 ' + (h - 17) + ')'} fill="#244d47">
          <path d={'M0 -5V0H' + nice * s + 'V-5'} stroke="#244d47" strokeWidth="1.6" fill="none" />
          <text y="-9" fontSize="11">
            {nice >= 1000 ? nice / 1000 + ' km' : nice + ' m'}
          </text>
        </g>
        <text x={w - 13} y={h - 15} textAnchor="end" fill="#46655d" fontSize="11">
          {pins ? 'WGS84 · 机位示意' : 'GCJ-02 · 分布示意'}
        </text>
      </svg>
    </div>
  )
}
