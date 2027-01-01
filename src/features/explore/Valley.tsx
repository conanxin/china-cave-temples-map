import { useEffect, useRef, useState } from 'react'
import { type View, clamp } from './village.ts'
import { ValleyMap } from './ValleyMap.tsx'
import {
  at,
  checks,
  dated,
  fit,
  gap,
  geojson,
  inside,
  ll,
  metadata,
  nearestRoad,
  pose,
  rmse,
  roofs,
  routes,
  scale,
  stops,
  uncertain,
  worldAt,
  yards,
  type Pt,
} from './valley.ts'
import './valley.css'

function download(show: boolean) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(geojson(show))], { type: 'application/geo+json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = '石佛村_20110201_影像判读.geojson'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
const base: View = { d: 406, eye: false, yaw: 0.55, tilt: 0.64, radius: 111 }
const starting = (eye: boolean) => ({ ...base, eye, tilt: eye ? 0.015 : base.tilt, yaw: 0 })
const score = (pts: Pt[]) => rmse(pts).toFixed(2)
const colors: Record<string, string> = { s: '灰色', r: '红褐色', p: '浅色', t: '土褐色' }

export function Valley({
  go,
  draft,
}: {
  go: (code: string) => void
  draft: (code: string, text: string) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof import('./villageRender.ts').renderVillage> | null>(null)
  const [mode, status] = useState('准备地形…')
  const [v, set] = useState(base),
    [running, play] = useState(false),
    [speed, rate] = useState(6)
  const [index, switchTo] = useState(0),
    [late, era] = useState(false),
    [weak, include] = useState(true),
    [large, grow] = useState(false)
  const [outlines, trace] = useState(true),
    [split, slide] = useState(0),
    [points, mark] = useState(false),
    [registered, align] = useState(true)
  const [selected, select] = useState(''),
    [wide, expand] = useState(false)
  const route = routes[index],
    here = at(index, v.d),
    cursor = pose(index, v.d, v.eye)
  const roof = roofs.find((r) => r.id === selected)
  const yard = selected.startsWith('Y') ? yards[Number(selected.slice(1)) - 1] : null
  const drag = useRef<Pt | null>(null)
  const pin = useRef<HTMLSpanElement>(null)
  const current = useRef({ index, v, late, weak, roof, yard })
  function paint() {
    const { late, weak, v } = current.current
    engine.current?.draw('street', late ? 'relocated' : 'occupied', weak, v)
  }
  useEffect(() => {
    let disposed = false
    const ro = new ResizeObserver(paint)
    Promise.all([import('./villageRender.ts'), import('./valleyModel.ts')])
      .then(([{ renderVillage }, { valleyModel, terrain }]) => {
        if (disposed) return
        const el = canvas.current!
        const e = renderVillage(el, {
          model: (ep, hyp) => valleyModel(ep === 'relocated', hyp),
          pose: (view) => pose(current.current.index, view.d, view.eye),
          elevation: terrain,
          marker: () => {
            const { roof, yard } = current.current
            const p =
              roof?.center ??
              (yard ? [0, 1].map((j) => yard.reduce((n, q) => n + q[j], 0) / yard.length) : null)
            return pin.current && p ? { ...worldAt(p), lift: roof ? 5 : 1, label: pin.current } : null
          },
        })
        engine.current = e
        ro.observe(el)
        el.dataset.mode = e.mode
        status(e.mode)
        paint()
      })
      .catch(() => {
        if (!disposed) status('三维载入失败，请刷新。影像仍可使用。')
      })
    return () => {
      disposed = true
      ro.disconnect()
      engine.current?.dispose()
      engine.current = null
    }
  }, [])
  useEffect(() => {
    current.current = { index, v, late, weak, roof, yard }
    paint()
  }, [index, v, late, weak, roof, yard])
  useEffect(() => {
    if (!running) return
    let start = performance.now(),
      id = 0
    function step(t: number) {
      const dt = Math.min(0.35, Math.max(0, (t - start) / 1000))
      start = t
      set((p) => ({ ...p, d: Math.min(route.total, p.d + speed * dt) }))
      id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [running, route, speed])
  useEffect(() => {
    if (running && v.d >= route.total) play(false)
  }, [v.d, route, running])
  function turn(dx: number, dy: number) {
    set((p) => ({
      ...p,
      yaw: p.yaw + dx,
      tilt: clamp(p.tilt + dy, p.eye ? -0.87 : 0.14, p.eye ? 1.05 : 1.48),
    }))
  }
  function seek(d: number, i = index, reset = false) {
    play(false)
    select('')
    switchTo(i)
    set((p) => ({ ...(reset ? starting(p.eye) : p), d: clamp(d, 0, routes[i].total) }))
  }
  function changeEpoch(value: boolean) {
    era(value)
    slide(value ? 100 : 0)
  }
  function pick(p: Pt) {
    const r = outlines ? roofs.find((r) => (weak || !r.weak) && inside(p, r.ring)) : null
    const y = !r && outlines ? yards.findIndex((r) => inside(p, r)) : -1
    const target = r?.center ?? p
    const hit = nearestRoad(target),
      f = pose(hit.index, hit.d, v.eye),
      q = at(hit.index, hit.d)
    play(false)
    switchTo(hit.index)
    select(r?.id ?? (y >= 0 ? 'Y' + (y + 1) : ''))
    const aim = r || y >= 0
    set({
      ...starting(v.eye),
      d: hit.d,
      yaw: aim ? Math.atan2(target[0] - q[0], q[1] - target[1]) - f.yaw : 0,
      radius: aim ? clamp(hit.offset * 2.5 + 45, 60, 225) : v.radius,
    })
  }
  function camera(eye: boolean) {
    set((p) => ({
      ...starting(eye),
      d: p.d,
      radius: p.radius,
      yaw: selected ? p.yaw + cursor.yaw - pose(index, p.d, eye).yaw : 0,
    }))
  }
  function zoom(mult: number) {
    set((p) => ({ ...p, radius: clamp(mult * p.radius, 26, 360) }))
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || /INPUT|SELECT|TEXTAREA/.test((e.target as Element)?.tagName))
        return
      let k = e.key.toLowerCase()
      if (k === 'escape') {
        expand(false)
        return
      }
      if (['w', 'arrowup', 's', 'arrowdown'].includes(k))
        seek(v.d + (['w', 'arrowup'].includes(k) ? 1 : -1) * (e.shiftKey ? 8 : 1.8))
      else if (['a', 'arrowleft', 'd', 'arrowright'].includes(k))
        turn(['a', 'arrowleft'].includes(k) ? -0.11 : 0.11, 0)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const stamp = route.name + ' · ' + Math.round(v.d) + ' m'
  const note = roof
    ? roof.id +
      '　' +
      colors[roof.ink] +
      '屋面 · 约 ' +
      Math.round(roof.w) +
      ' × ' +
      Math.round(roof.h) +
      ' 米 · ' +
      (roof.weak ? '待核' : '较清楚')
    : yard
      ? selected + '　疑似院内空地，院界未定'
      : '点屋面或院内空地查看，点其他位置移到最近的路。'
  const map = (
    <ValleyMap
      here={here}
      yaw={cursor.yaw + v.yaw}
      route={index}
      selected={selected}
      weak={weak}
      split={split}
      points={points}
      registered={registered}
      outlines={outlines}
      onPick={pick}
    />
  )
  return (
    <section className={'ft-shell vv' + (large ? ' vv-map-first' : '') + (wide ? ' vv-wide' : '')}>
      <header className="ax-row ax-spread ft-header">
        <div>
          <span className="nr-meta">北京西山　/　芦潭古道　·　卫星影像判读</span>
          <h2>
            石佛村　<span>穿过旧村</span>
          </h2>
        </div>
        <div className="ax-row">
          <button onClick={() => go('shifo')}>旧志与戒台寺 ↗</button>
          <button aria-pressed={!late} onClick={() => changeEpoch(false)}>
            2011　拆迁前
          </button>
          <button aria-pressed={late} onClick={() => changeEpoch(true)}>
            2016　拆迁后
          </button>
          <button onClick={() => grow(!large)}>{large ? '三维为主' : '放大图幅'}</button>
          <button onClick={() => go('courts')}>逐院步行 ↗</button>
        </div>
      </header>
      <div className="vv-layout">
        <div className="vv-scene">
          <canvas
            ref={canvas}
            aria-label="石佛村三维漫游"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = [e.clientX, e.clientY]
            }}
            onPointerMove={(e) => {
              const p = drag.current
              if (!p) return
              turn((p[0] - e.clientX) * 0.006, (p[1] - e.clientY) * 0.004)
              drag.current = [e.clientX, e.clientY]
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onWheel={(e) => (v.eye ? seek(v.d + (e.deltaY > 0 ? -3 : 3)) : zoom(e.deltaY > 0 ? 1.14 : 0.87))}
          />
          {selected && (
            <span className="vv-pin" ref={pin}>
              {late ? '旧址 · ' : ''}
              {selected}
            </span>
          )}
          <div className="vv-badge">
            <b>{late ? '2016' : '2011'}</b>　{stamp}
          </div>
          <button className="vv-full" onClick={() => expand(!wide)}>
            {wide ? '退出大屏' : '大屏'}
          </button>
          <div className="vv-actions ax-row">
            <button aria-pressed={!v.eye} onClick={() => camera(false)}>
              俯瞰
            </button>
            <button aria-pressed={v.eye} onClick={() => camera(true)}>
              步行
            </button>
            {v.eye ? (
              <>
                <button onClick={() => seek(v.d - 3)}>后退</button>
                <button onClick={() => seek(v.d + 3)}>前进</button>
              </>
            ) : (
              <>
                <button aria-label="拉近" onClick={() => zoom(0.78)}>
                  ＋
                </button>
                <button aria-label="拉远" onClick={() => zoom(1.28)}>
                  −
                </button>
              </>
            )}
            <button onClick={() => set({ ...starting(v.eye), d: v.d })}>朝前</button>
          </div>
          <div className="vv-caption">
            {late
              ? '2016 对照示意 · 淡色线沿用旧路，空白处未逐栋核实'
              : '2011 屋面投影 · 高度、立面与植被为示意'}
          </div>
        </div>
        <div className="vv-inspect">
          {map}
          <div className="vv-sheet">
            <div className="vv-slide">
              <button onClick={() => slide(0)}>2011</button>
              <input
                type="range"
                aria-label="影像卷帘"
                value={split}
                onChange={(e) => slide(+e.target.value)}
              />
              <button onClick={() => slide(100)}>2016</button>
            </div>
            <div className="ax-row vv-layers">
              <label>
                <input type="checkbox" checked={outlines} onChange={() => trace(!outlines)} />
                旧村轮廓
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={weak}
                  onChange={() => {
                    if (roof?.weak) select('')
                    include(!weak)
                  }}
                />
                含待核 {uncertain}
              </label>
              <label>
                <input type="checkbox" checked={points} onChange={() => mark(!points)} />
                配准点
              </label>
              <label>
                <input type="checkbox" checked={registered} onChange={() => align(!registered)} />
                校正后图
              </label>
            </div>
            <div className="vv-key">
              <span>屋面 {roofs.length - (weak ? 0 : uncertain)}</span>
              <span>院内空地 {yards.length}</span>
              <span>道路 {routes.length}</span>
            </div>
            <div aria-live="polite" className="vv-note">
              {note}
            </div>
          </div>
        </div>
      </div>
      <div className="vv-control">
        <div className="vv-transit">
          <select aria-label="选择路线" value={index} onChange={(e) => seek(0, +e.target.value, true)}>
            {routes.map((r, i) => (
              <option key={i} value={i}>
                {i ? '支线 ' + i : '主线'} · {r.name}
              </option>
            ))}
          </select>
          <button
            className="ax-primary"
            onClick={() => {
              if (!running) {
                select('')
                if (v.d >= route.total) set((p) => ({ ...p, d: 0 }))
              }
              play(!running)
            }}
          >
            {running ? '暂停' : '自动行进'}
          </button>
          <select aria-label="行进速度" value={speed} onChange={(e) => rate(+e.target.value)}>
            {[1.6, 6, 16, 32].map((s) => (
              <option key={s} value={s}>
                {s} m/s
              </option>
            ))}
          </select>
          <input
            aria-label="路线里程"
            type="range"
            min={0}
            max={route.total}
            step="any"
            value={v.d}
            onChange={(e) => seek(+e.target.value)}
          />
          <span>
            {Math.round(v.d)} / {Math.round(route.total)} m
          </span>
        </div>
        <div className="vv-stops">
          {stops.map((s, i) => (
            <button
              key={i}
              aria-pressed={!index && Math.abs(v.d - s.d) < 0.1}
              onClick={() => seek(s.d, 0, true)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <footer className="ax-row ax-spread">
        <small>{mode}　·　拖动转向，滚轮缩放或行进，W / S 进退，A / D 转向。卷帘只改变卫星影像。</small>
        <div className="ax-row">
          <button onClick={() => download(weak)}>导出 GeoJSON</button>
          <button
            onClick={() =>
              draft(
                'H',
                [
                  '【石佛村影像判读】' + stamp,
                  dated[late ? 1 : 0].date +
                    ' 对照机位 ' +
                    ll(here)
                      .map((v) => v.toFixed(6))
                      .join(', '),
                  selected ? note : '',
                  '待核　',
                ].join('\n'),
              )
            }
          >
            记入手记
          </button>
        </div>
      </footer>
      <details className="vv-source">
        <summary>图源与配准　·　检查点误差 {score(checks)} 米　·　如何读这张图</summary>
        <p>
          在同一机位切换场景。2011 年画出候选屋面包围框与院内空地，细虚线为待核。2016
          年只保留两处可辨的大屋面作参照。两期使用同一现代 Copernicus GLO-30
          地表与导览线。地表按影像明暗分四级着色，不代表土地用途。路宽、立面、树木和高度由程序示意，不能据此推断户数、产权或实际通行情况。
        </p>
        <p>
          两期影像取自{' '}
          <a
            href="https://livingatlas.arcgis.com/wayback/#active=10&mapCenter=116.0900%2C39.8710%2C17"
            target="_blank"
            rel="noreferrer"
          >
            Esri World Imagery Wayback
          </a>
          。DigitalGlobe 源分辨率与图面像素不同。本图使用第 17 级瓦片，村中每像素约 {scale.toFixed(3)} 米。
        </p>
        {dated.map((r, i) => (
          <div key={r.id}>
            <a href={metadata(i)} target="_blank" rel="noreferrer">
              {r.date} 采集 · {r.sensor} · {r.source} 米
            </a>
            　存档于 {r.release}，编号 {r.id}
          </div>
        ))}
        <p>
          以 2011 年为底图。9 个同名点拟合仿射变换，另留 7 点检查。训练残差 {score(fit)}{' '}
          米，检查点平面均方根误差从 {rmse(checks, false).toFixed(2)} 降至 {score(checks)}{' '}
          米。误差描述两张图的相对偏移，未使用实测地面控制点。点击全图并开启配准点，绿点 G 用于拟合，橙点 K
          只用于检查。2016 年白圈表示后期同名点。
        </p>
        <div className="vv-errors">
          {checks.map((p, i) => (
            <span key={i}>
              K{i + 1}　{gap(p, false).toFixed(1)} → {gap(p).toFixed(1)} m
            </span>
          ))}
        </div>
        <p>
          导出包含 2011 年三类要素，按“含待核”筛选屋面，采用 WGS84
          经纬度。未取得可验真的拆前村级规划图或独立航摄正射片。
        </p>
      </details>
    </section>
  )
}
