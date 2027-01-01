import { useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react'
import { eras, matchSites, topics, type NodePin } from './epochs'
import {
  type Ground,
  type Scene,
  W,
  H,
  bounded,
  elevation,
  frame,
  homeScene,
  makeGround,
  mercator,
  pan,
  renderGround,
  zoomAt,
} from './panorama'
import { matchCode } from './caveAdapter'
import { titleFor } from './evidenceLayers'
import type { Mark } from './journey'
import a from './relief/00.png'
import b from './relief/01.png'
import c from './relief/10.png'
import d from './relief/11.png'
import e from './relief/20.png'
import f from './relief/21.png'
import g from './relief/30.png'
import h from './relief/31.png'
let cached: Promise<Ground> | undefined
function load() {
  return (cached ??= Promise.all(
    [a, b, c, d, e, f, g, h].map(async (src) => {
      const im = new Image()
      im.src = src
      await im.decode()
      if (im.naturalWidth !== 1024 || im.naturalHeight !== 448) throw Error('地形数据不完整')
      return im
    }),
  ).then((images) => {
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')!
    images.forEach((im, i) => ctx.drawImage(im, (i % 2) * 1024, Math.floor(i / 2) * 448))
    const rgba = ctx.getImageData(0, 0, W, H).data
    const grid = new Uint8Array(W * H)
    for (let i = 0; i < grid.length; i++) grid[i] = rgba[4 * i]
    return makeGround(grid)
  }))
}
type Go = (code: string, mode?: string) => void
export function TerrainAtlas({ go, marks }: { go: Go; marks: Mark[] }) {
  const [terrain, set] = useState<Ground>(),
    [err, warn] = useState('')
  const [last] = useState(() => history.state?.terrainView)
  const [q, search] = useState<string>(last?.q ?? ''),
    [era, time] = useState<number>(last?.era ?? 0),
    [topic, group] = useState<number>(last?.topic ?? 0)
  const [select, pick] = useState<string>(last?.select ?? ''),
    [scene, change] = useState<Scene>(last?.scene ?? homeScene)
  useEffect(() => {
    history.replaceState({ ...history.state, terrainView: { q, era, topic, select, scene } }, '')
  }, [q, era, topic, select, scene])
  const [size, measure] = useState({ w: 0, h: 0 })
  const [moving, drag] = useState(false)
  const sceneRef = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const points = useRef(new Map<number, { x: number; y: number }>())
  const result = useMemo(() => matchSites(era, topic, q), [era, topic, q])
  const pins = useMemo(() => result.flatMap((i) => i.pins), [result])
  const selected = result.find((v) => v.c.code === select || v.pins.some((p) => p.id === select))
  const visits = new Set(marks.filter((m) => m.kind === 'visit').map((m) => m.code))
  const { w, h } = size
  useEffect(() => {
    let live = true
    load()
      .then((v) => {
        if (live) set(v)
      })
      .catch(() => {
        cached = undefined
        if (live) warn('地形未载入，请刷新页面。名录仍可查阅。')
      })
    const el = sceneRef.current!
    const observer = new ResizeObserver(() => measure({ w: el.clientWidth, h: el.clientHeight }))
    observer.observe(el)
    const zoom = (ev: WheelEvent) => {
      ev.preventDefault()
      const box = el.getBoundingClientRect()
      change((s) =>
        zoomAt(
          s,
          box.width,
          box.height,
          Math.exp(-ev.deltaY * 0.0014),
          ev.clientX - box.left,
          ev.clientY - box.top,
        ),
      )
    }
    el.addEventListener('wheel', zoom, { passive: false })
    return () => {
      live = false
      observer.disconnect()
      el.removeEventListener('wheel', zoom)
    }
  }, [])
  useLayoutEffect(() => {
    if (!terrain || !w || !h) return
    const tick = requestAnimationFrame(() => {
      const el = canvas.current
      if (!el) return
      const k = Math.min(moving ? 0.64 : 1.3, (moving ? 600 : 1340) / w)
      el.width = Math.round(w * k)
      el.height = Math.round(h * k)
      renderGround(el.getContext('2d')!, terrain, scene)
    })
    return () => cancelAnimationFrame(tick)
  }, [terrain, w, h, scene, moving])
  function zoom(by: number) {
    change((s) => zoomAt(s, w, h, by, w / 2, h * 0.52))
  }
  function focus(p: NodePin) {
    pick(p.id)
    change((s) => bounded({ ...s, ...mercator(p.lon, p.lat), zoom: Math.max(s.zoom, 3.8) }))
  }
  function lift(ev: React.PointerEvent) {
    points.current.delete(ev.pointerId)
    if (!points.current.size) drag(false)
  }
  function move(ev: React.PointerEvent) {
    const all = points.current,
      old = all.get(ev.pointerId)
    if (!old) return
    const x = ev.clientX,
      y = ev.clientY
    const second = [...all].find(([id]) => id !== ev.pointerId)?.[1]
    all.set(ev.pointerId, { x, y })
    if (second) {
      const k =
        Math.hypot(x - second.x, y - second.y) / Math.max(1, Math.hypot(old.x - second.x, old.y - second.y))
      const r = sceneRef.current!.getBoundingClientRect()
      change((s) => zoomAt(s, w, h, k, (second.x + x) / 2 - r.left, (second.y + y) / 2 - r.top))
    } else change((s) => pan(s, w, h, x - old.x, y - old.y))
  }
  const pr = frame(scene, w || 1, h || 1)
  const labels: { x: number; y: number }[] = []
  const screen = pins
    .slice()
    .sort((a, b) => Number(b.id === select) - Number(a.id === select))
    .map((p) => {
      const u = mercator(p.lon, p.lat)
      const pos = pr.project(u.x, u.y, terrain ? elevation(terrain, u.x, u.y) : 0)
      const active = select === p.id
      const inside = pos.x > 0 && pos.x < w && pos.y > 0 && pos.y < h
      const show =
        inside &&
        (active ||
          ((scene.zoom > 1.6 ||
            ['01', '02', '08', '04', '17', '20', '23', '47', '19', '44', '12'].includes(p.id)) &&
            !labels.some((t) => Math.abs(t.x - pos.x) < (w < 520 ? 85 : 99) && Math.abs(t.y - pos.y) < 35)))
      if (show) labels.push(pos)
      return { ...p, ...pos, active, inside, show }
    })
  return (
    <div className="nr-atlas">
      <section className="nr-main">
        <div className="nr-toolbar ax-row ax-spread">
          <div>
            <span className="nr-meta">中国石窟寺　/　地形图</span>
            <h2>{topics[topic].name}山河</h2>
          </div>
          <div className="ax-row">
            <button onClick={() => go('roads')}>古道与发现 ↗</button>
            <button onClick={() => go('photos')}>摄影档案</button>
          </div>
        </div>
        <div className="nr-view" ref={sceneRef}>
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label="连续山地地形，拖动平移，滚轮缩放"
            onPointerDown={(ev) => {
              ev.currentTarget.setPointerCapture(ev.pointerId)
              points.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
              drag(true)
            }}
            onPointerMove={move}
            onLostPointerCapture={lift}
            onPointerUp={lift}
            onPointerCancel={lift}
            onKeyDown={(ev) => {
              const step: Record<string, number[]> = {
                ArrowLeft: [60, 0],
                ArrowRight: [-60, 0],
                ArrowUp: [0, 60],
                ArrowDown: [0, -60],
              }
              if (step[ev.key]) {
                ev.preventDefault()
                const [dx, dy] = step[ev.key]
                change((s) => pan(s, w, h, dx, dy))
              }
              if (ev.key === '+') zoom(1.4)
              if (ev.key === '-') zoom(0.72)
            }}
          />
          {!terrain && <span className="nr-load">{err || '正在拼合地形…'}</span>}
          {terrain &&
            screen
              .filter((p) => p.inside)
              .map((p) => (
                <button
                  key={p.id}
                  className={
                    'nr-pin' +
                    (p.active ? ' nr-selected' : '') +
                    (visits.has(p.id) || visits.has(p.code) ? ' nr-visited' : '')
                  }
                  aria-label={'定位 ' + p.id + ' ' + p.name}
                  title={p.name}
                  style={{ left: p.x, top: p.y, zIndex: p.active ? 4 : p.show ? 2 : 1 }}
                  onClick={() => focus(p)}
                >
                  {p.show && (
                    <span style={{ left: p.x > w - 80 ? 'auto' : 17, right: p.x > w - 80 ? 17 : 'auto' }}>
                      {p.name.replace('摩崖造像', '').replace('千佛洞', '').replace('石窟', '') || p.name}
                    </span>
                  )}
                </button>
              ))}
          <div className="nr-nav">
            <button onClick={() => zoom(1.5)} aria-label="放大地形">
              ＋
            </button>
            <button onClick={() => zoom(1 / 1.5)} aria-label="缩小地形">
              −
            </button>
            <button
              aria-label="恢复全景"
              onClick={() => {
                change(homeScene)
                pick('')
              }}
            >
              ⌂
            </button>
          </div>
          <div
            className="nr-compass"
            aria-label="北向"
            style={{ transform: 'rotate(' + -scene.angle + 'deg)' }}
          >
            N<br />▲
          </div>
          <div className="nr-tuning">
            <label>
              转向
              <input
                aria-label="全国地形转向"
                type="range"
                min="-180"
                max="180"
                value={scene.angle}
                onChange={(ev) => change({ ...scene, angle: +ev.target.value })}
              />
            </label>
            <label>
              倾角
              <input
                aria-label="全国地形倾角"
                type="range"
                min={0}
                max={63}
                value={scene.tilt}
                onChange={(ev) => change({ ...scene, tilt: +ev.target.value })}
              />
            </label>
            <button onClick={() => change({ ...scene, angle: 0, tilt: scene.tilt ? 0 : 40 })}>
              {scene.tilt ? '俯视' : '立体'}
            </button>
          </div>
        </div>
        <div className="nr-timeline">
          <div className="ax-row ax-spread">
            <strong>
              {eras[era]}　·　{result.length} 处
            </strong>
            <small>
              {pins.length} 个核验点　{result.filter((i) => !i.pins.length).length} 处待定位
            </small>
          </div>
          <input
            type="range"
            min={0}
            max={eras.length - 1}
            value={era}
            aria-label="历史年代"
            aria-valuetext={eras[era]}
            onChange={(ev) => {
              time(+ev.target.value)
              pick('')
            }}
          />
          <div className="nr-ticks">
            {eras.map((v, i) => (
              <button
                aria-pressed={era === i}
                key={v}
                onClick={() => {
                  time(i)
                  pick('')
                }}
              >
                {i === 2 ? '魏晋南北朝' : v}
              </button>
            ))}
          </div>
          <small>按名录时段筛选。跨朝代的范围不表示逐年营建。现代地形有纵向夸张，仅供区域观察。</small>
        </div>
      </section>
      <aside className="nr-side">
        <div className="nr-tabs">
          {topics.map((t, i) => (
            <button
              key={t.name}
              aria-pressed={i === topic}
              onClick={() => {
                group(i)
                search('')
                pick('')
                change(homeScene)
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
        <p>{topics[topic].question}</p>
        <input
          type="search"
          aria-label="检索全国地形"
          placeholder="地名、编号、年代"
          value={q}
          onChange={(ev) => {
            search(ev.target.value)
            pick('')
          }}
        />
        {selected && (
          <article className="nr-selected-site">
            <small>
              {selected.c.province}　/　{selected.label}
            </small>
            <h3>{titleFor(select)}</h3>
            {selected.url ? (
              <a target="_blank" rel="noreferrer" href={selected.url}>
                {selected.source} ↗
              </a>
            ) : (
              <small>{selected.source}</small>
            )}
            {!selected.pins.length && <p>缺少核验坐标，视角保持不变。</p>}
            {selected.pins.length > 1 && (
              <div className="ax-row">
                {selected.pins.map((p) => (
                  <button key={p.id} onClick={() => focus(p)}>
                    {p.id}
                  </button>
                ))}
              </div>
            )}
            <div className="ax-row">
              <button className="ax-primary" onClick={() => go(select)}>
                打开条目
              </button>
              {['07A', '07B', '20'].includes(select) && (
                <button onClick={() => go(select, '3d')}>局部三维</button>
              )}
              <button onClick={() => pick('')}>收起</button>
            </div>
          </article>
        )}
        <div className="nr-catalog">
          {result.map(({ c, pins, label }) => (
            <button
              key={c.code}
              aria-current={selected?.c === c}
              onClick={() => {
                const pin = pins.find((p) => p.id === matchCode(c, q)) ?? pins[0]
                if (pin) focus(pin)
                else pick(c.code)
                if (window.innerWidth <= 920) sceneRef.current?.scrollIntoView({ block: 'start' })
              }}
            >
              <b>{c.code}</b>
              <span>
                {c.name}
                <small>
                  {c.province} · {label}
                </small>
              </span>
              <i>{pins.length ? '⌖' : '待定位'}</i>
            </button>
          ))}
          {!result.length && (
            <button
              onClick={() => {
                time(0)
                group(0)
                search('')
              }}
            >
              未匹配，清除筛选
            </button>
          )}
        </div>
        <details>
          <summary>读图说明与来源</summary>
          <p>
            橙点为名录位置，蓝绿点为手动登记到访的对象或所属遗址群。点名录可移到对应区域。局部重叠时请放大或从清单选择。转向和倾角适合比较地貌，俯视可恢复北向。
          </p>
          <p>
            以展览名录年代为主，空缺按历次国保公布表补录。阿尔寨采用地方资料的始凿及兴盛时期。标注为区域代表点，单独的符号不表示遗址范围或道路。
          </p>
          <small>
            地形约 3–5 km 级。蓝色包括海平面及以下的低地，不能用来判定水域。Mapzen ·{' '}
            <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">
              Terrain Tiles
            </a>{' '}
            · USGS / NOAA ·{' '}
            <a
              target="_blank"
              rel="noreferrer"
              href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md"
            >
              数据署名
            </a>
          </small>
        </details>
      </aside>
    </div>
  )
}
