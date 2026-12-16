import { useRef, useState, useEffect, useLayoutEffect, useMemo } from 'react'
import type { Paint, PlayPath } from './AtlasLayers'
import { sample, type XY, type Grid } from './terrain'
import { along, paintRelief, steer, startCamera, clamp, type Camera } from './flight'
type Props = {
  draw: Paint
  path?: PlayPath
  layerName: string
  pathLabel?: string
  grid: Grid
  pts: XY[]
  markers: (XY & { code: string })[]
  add: (s: string) => void
  report: () => void
}
export function Roam({ draw: paint, path, pathLabel, layerName, grid, pts, markers, add, report }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [camera, change] = useState(startCamera)
  const [size, resize] = useState(0)
  const [play, setPlay] = useState(false),
    [t, seek] = useState(0)
  const [large, expand] = useState(false)
  const [speed, rate] = useState(1)
  const [edge, lines] = useState(false)
  const drag = useRef<{ x: number; y: number; c: Camera } | null>(null)
  const custom = pts.length === 2 && Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) > 0.003
  const [from, to] = custom
    ? pts
    : [
        { x: 0.12, y: 0.72 },
        { x: 0.88, y: 0.29 },
      ]
  const texture = useMemo(() => {
    if (typeof CanvasRenderingContext2D === 'undefined') return
    const c = document.createElement('canvas')
    paint(c, edge)
    return c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
  }, [grid, edge, paint])
  const step = (forward: number, right: number) => {
    setPlay(false)
    change((c) => steer(grid, c, forward * c.range * 0.08, right * c.range * 0.08))
    report()
  }
  const set = (p: Partial<Camera>) => {
    setPlay(false)
    change((c) => ({ ...c, ...p }))
    report()
  }
  const pose = (c: Camera, t: number) => (path ? path.at(c, t) : along(grid, c, from, to, t))
  function move(value: number) {
    seek(value)
    change((c) => pose({ ...c, range: Math.min(c.range, 980) }, value))
    report()
  }
  useEffect(() => {
    if (!play) return
    let start = performance.now(),
      now = t,
      frame = 0
    const tick = (time: number) => {
      if (time - start >= 40) {
        now = Math.min(1, now + (Math.min(140, time - start) * speed) / 24000)
        start = time
        seek(now)
        change((c) => pose(c, now))
      }
      if (now >= 1) {
        setPlay(false)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [play, speed, path])
  useEffect(() => {
    const el = ref.current!
    const zoom = (e: WheelEvent) => {
      e.preventDefault()
      setPlay(false)
      change((c) => ({ ...c, range: clamp(c.range * Math.exp(e.deltaY * 0.0015), 260, 5300) }))
      report()
    }
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false)
    }
    el.addEventListener('wheel', zoom, { passive: false })
    window.addEventListener('keydown', close)
    return () => {
      el.removeEventListener('wheel', zoom)
      window.removeEventListener('keydown', close)
    }
  }, [report])
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      if (!entries[0].contentRect.width) setPlay(false)
      else resize((old) => old + 1)
    })
    observer.observe(ref.current!.parentElement!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = ref.current!
    if (!texture) return
    const draw = () => {
      const rect = el.getBoundingClientRect()
      if (!rect.width) return
      el.width = play || drag.current ? 560 : Math.min(1100, Math.round(rect.width * 1.6))
      el.height = Math.round((el.width * rect.height) / rect.width)
      const ctx = el.getContext('2d')!
      const { project, visible } = paintRelief(ctx, grid, texture, camera)
      const k = el.width / rect.width
      for (const p of markers) {
        if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) continue
        const s = project(p.x, p.y, sample(grid, p))
        if (!visible(s)) continue
        const side = p.code === 'A2' ? -1 : 1
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 1.5 * k
        ctx.beginPath()
        ctx.moveTo(s.x, s.y)
        ctx.lineTo(s.x + side * 16 * k, s.y - 22 * k)
        ctx.stroke()
        ctx.fillStyle = '#934421'
        ctx.beginPath()
        ctx.arc(s.x, s.y, 4 * k, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#123c34'
        ctx.fillRect(s.x + (side * 16 - 15) * k, s.y - 38 * k, 30 * k, 18 * k)
        ctx.font = 'bold ' + 11 * k + 'px system-ui'
        ctx.textAlign = 'center'
        ctx.fillStyle = '#fff'
        ctx.fillText(p.code, s.x + side * 16 * k, s.y - 25 * k)
      }
    }
    draw()
  }, [camera, texture, large, play, markers, size])
  const heading = Math.round(((camera.yaw % 360) + 360) % 360) % 360
  const altitude = Math.round(sample(grid, camera))
  return (
    <div className={'xa-roam' + (large ? ' xa-large' : '')}>
      <div className="xa-stage">
        <canvas
          ref={ref}
          tabIndex={0}
          aria-label={grid.label + ' 三维地形，拖动转向，方向键移动'}
          onKeyDown={(e) => {
            const dir: Record<string, [number, number]> = {
              w: [1, 0],
              a: [0, -1],
              s: [-1, 0],
              d: [0, 1],
              arrowup: [1, 0],
              arrowdown: [-1, 0],
              arrowleft: [0, -1],
              arrowright: [0, 1],
            }
            const v = dir[e.key.toLowerCase()]
            if (v) {
              e.preventDefault()
              step(...v)
            }
          }}
          onPointerDown={(e) => {
            setPlay(false)
            e.currentTarget.focus({ preventScroll: true })
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { x: e.clientX, y: e.clientY, c: camera }
          }}
          onPointerMove={(e) => {
            const a = drag.current
            if (!a) return
            set({
              yaw: a.c.yaw - (e.clientX - a.x) * 0.39,
              pitch: clamp(a.c.pitch + (e.clientY - a.y) * 0.26, 7, 81),
            })
          }}
          onLostPointerCapture={() => {
            drag.current = null
            change((c) => ({ ...c }))
          }}
        />
        <div className="xa-compass">
          <b style={{ transform: 'rotate(' + -heading + 'deg)' }}>↑</b> {heading}°
        </div>
        <div className="xa-cross" />
        <span className="xa-readout">
          {grid.label}　·　中心地表约 {altitude} m
        </span>
        <button className="xa-expand" onClick={() => expand(!large)}>
          {large ? '收起' : '放大视窗'}
        </button>
      </div>
      <div className="ax-row ax-spread xa-pilot">
        <div className="ax-row">
          {(
            [
              ['←', 0, -1, '左移'],
              ['↑', 1, 0, '前进'],
              ['↓', -1, 0, '后退'],
              ['→', 0, 1, '右移'],
            ] as const
          ).map(([s, f, r, label]) => (
            <button key={s} aria-label={label} onClick={() => step(f, r)}>
              {s}
            </button>
          ))}
        </div>
        <div className="ax-row">
          <button aria-label="拉近" onClick={() => set({ range: Math.max(260, camera.range / 1.32) })}>
            ＋
          </button>
          <button aria-label="拉远" onClick={() => set({ range: Math.min(5300, camera.range * 1.32) })}>
            −
          </button>
          <button
            onClick={() => {
              setPlay(false)
              seek(0)
              change(startCamera)
            }}
          >
            复位
          </button>
        </div>
      </div>
      <div className="ax-row ax-spread xa-ribbon">
        <button
          className="ax-primary"
          onClick={() => {
            if (!play) move(t >= 1 ? 0 : t)
            setPlay(!play)
          }}
        >
          {play ? '暂停漫游' : t > 0 && t < 1 ? '继续漫游' : '开始漫游'}
        </button>
        <input
          aria-label="漫游进度"
          type="range"
          min="0"
          max="1000"
          value={Math.round(1000 * t)}
          onChange={(e) => {
            setPlay(false)
            move(+e.target.value / 1000)
          }}
        />
        <select aria-label="漫游速度" value={speed} onChange={(e) => rate(+e.target.value)}>
          {[0.5, 1, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </div>
      <div className="ax-row ax-spread">
        <label>
          高度倍率{' '}
          <select
            aria-label="高度倍率"
            value={camera.exaggeration}
            onChange={(e) => set({ exaggeration: +e.target.value })}
          >
            {[1, 1.5, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={edge} onChange={(e) => lines(e.target.checked)} /> 等高线
        </label>
        <button
          onClick={() => {
            expand(false)
            setPlay(false)
            add(
              grid.label +
                ' · ' +
                layerName +
                (path ? ' · ' + pathLabel + '回放' : '') +
                ' · 三维观察中心 WGS84 ' +
                (grid.west + (camera.x * (grid.w - 1)) / 3600).toFixed(5) +
                ' E，' +
                (grid.north - (camera.y * (grid.h - 1)) / 3600).toFixed(5) +
                ' N，地表约 ' +
                altitude +
                ' m，朝向 ' +
                heading +
                '°，高度倍率 ' +
                camera.exaggeration +
                '。',
            )
          }}
        >
          记录视点
        </button>
      </div>
      <small>
        {path
          ? pathLabel + ' · 沿选定分段回放，按距离匀速，非实时时速。'
          : custom
            ? '沿本次剖面飞行。'
            : '当前为示例航线。在地形剖面上选两点可自定航线。'}
        拖动转向，滚轮调远近，方向键或 WASD 平移。1× 表示原比例。地表模型仅用于桌面观察。
      </small>
    </div>
  )
}
