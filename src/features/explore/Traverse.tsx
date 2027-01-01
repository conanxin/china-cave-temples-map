import { useState, useRef, useMemo, useEffect, useLayoutEffect } from 'react'
import { type Grid, type XY, type Region, sample } from './terrain'
import { library, type Photo } from './album'
import type { Pilot } from './evidenceLayers'
import { type Entry } from './journal'
import { usePhoto } from './PhotoPair'
import { zones, km, meters } from './walk'
import type { Walks } from './useWalks'
import {
  type Line,
  type Pose,
  type Position,
  alongRoad,
  asPose,
  geo,
  heading,
  inside,
  linesFor,
  names,
  nearest,
  pointIn,
  regionOf,
  spots,
  stride,
} from './trail'
import { clamp } from './flight'
import { ViewMap } from './ViewMap'
import { SceneBar, ScenePanel, useScenes } from './SceneLayers'
import './scenes.css'
import { drawEye } from './footView'
import { NearTasks, useArrivals } from './NearTasks'

type Props = {
  start: Region
  initialId: string
  pilot?: Pilot
  walk: Walks
  items: Entry[]
  append: (e: Entry) => void
  photo: (code: string, id: string, at: Position) => void
  go: (code: string) => void
}
type Frame = {
  pose: Pose
  d: number
  locked: boolean
  reverse: boolean
  playing: boolean
  yaw: number
  pitch: number
}
function follow(g: Grid, line: Line, f: Frame, d: number): Frame {
  const length = line.path.length
  d = clamp(d, 0, length)
  const c = alongRoad(g, line, d, f.reverse)
  return {
    ...f,
    locked: true,
    d,
    playing: f.playing && (f.reverse ? d > 0 : d < length),
    pose: { ...c, yaw: heading(c.yaw + f.yaw), pitch: clamp(c.pitch + f.pitch, -48, 44) },
  }
}
const fresh = (pose: Pose): Frame => ({
  pose,
  d: 0,
  locked: false,
  reverse: false,
  playing: false,
  yaw: 0,
  pitch: 0,
})
const startLine = (g: Grid, l: Line) => follow(g, l, fresh(alongRoad(g, l, 0, false)), 0)
const dir = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
const controls = [
  ['w', '向前', '↑'],
  ['a', '左移', '←'],
  ['s', '后退', '↓'],
  ['d', '右移', '→'],
]
const keys: Record<string, string> = {
  arrowup: 'w',
  arrowdown: 's',
  arrowleft: 'q',
  arrowright: 'e',
  w: 'w',
  s: 's',
  a: 'a',
  d: 'd',
  q: 'q',
  e: 'e',
}
export function Traverse(props: Props) {
  const [region, change] = useState<Region>(props.start),
    [photos, set] = useState<Photo[]>([])
  const [error, say] = useState('')
  const all = useMemo(() => spots(props.pilot, photos), [props.pilot, photos])
  const listener = useArrivals(all)
  const [focus, pick] = useState(props.initialId)
  useEffect(() => {
    let live = true
    library()
      .then((rows) => {
        if (live) set(rows)
      })
      .catch(() => {
        if (live) say('无法读取本机摄影档案。')
      })
    return () => {
      live = false
    }
  }, [])
  const g = zones.find((z) => z.id === region)!.g
  const placed = useMemo(
    () => photos.filter((p) => p.position && regionOf(p.position) === region),
    [photos, region],
  )
  const selected = placed.find((p) => p.id === focus)
  return (
    <div className="ft-shell">
      <div className="ft-header ax-row ax-spread">
        <div>
          <span className="nr-meta">中国田野图志　/　{names[region]}</span>
          <h2>第一人称漫游</h2>
        </div>
        <div className="ax-row">
          <select
            aria-label="漫游区域"
            value={region}
            onChange={(e) => {
              pick('')
              change(e.target.value as Region)
            }}
          >
            {(['west', '07A', '07B', '20'] as const).map((id) => (
              <option key={id} value={id}>
                {names[id]}
              </option>
            ))}
          </select>
          <button className="ax-primary" onClick={() => props.go('xishan')}>
            西山实景 ↗
          </button>
          <button onClick={() => props.go('pano')}>全景漫游 ↗</button>
          <button onClick={() => props.go('roads')}>古道史料</button>
          <button onClick={() => props.go('archive')}>导入 GPX</button>
        </div>
      </div>
      <Ground
        key={region}
        {...props}
        region={region}
        g={g}
        listener={listener}
        placed={placed}
        pick={pick}
        selected={selected}
        error={error}
        all={all}
      />
    </div>
  )
}
type Detail = Props & {
  region: Region
  g: Grid
  listener: ReturnType<typeof useArrivals>
  placed: Photo[]
  selected?: Photo
  pick: (s: string) => void
  error: string
  all: ReturnType<typeof spots>
}
function Ground({
  g: base,
  region,
  walk,
  placed,
  selected,
  pick,
  listener,
  photo,
  all,
  error,
  items,
  append,
}: Detail) {
  const [height, rise] = useState(1.7),
    [speed, pace] = useState(6),
    [style, layer] = useState('影像')
  const surface = useScenes(base, region, style)
  const { g, texture } = surface
  const paths = useMemo(() => linesFor(g, region, walk.walks), [g, region, walk.walks])
  const [choice, choose] = useState('')
  const line = paths.find((l) => l.id === choice) ?? paths[0]
  const targets = useMemo(() => all.filter((s) => !s.photo && inside(pointIn(g, s))), [all, g])
  const [view, set] = useState<Frame>(() =>
    line
      ? startLine(g, line)
      : fresh({
          x: targets[0] ? pointIn(g, targets[0]).x : 0.5,
          y: targets[0] ? pointIn(g, targets[0]).y : 0.5,
          yaw: 45,
          pitch: -5,
        }),
  )

  const [veil, opacity] = useState(0),
    [guide, trace] = useState(true)
  const [moving, active] = useState(false)
  const [wide, expand] = useState(false)
  const padStarted = useRef(0)

  const scene = useRef<HTMLCanvasElement>(null),
    drag = useRef<{ x: number; y: number } | undefined>(undefined)
  const held = useRef(new Set<string>())
  const { pose, playing, reverse, locked, d } = view
  const src = usePhoto(selected?.file)
  const position = { ...geo(g, pose), yaw: heading(Math.round(pose.yaw)), method: '漫游估位' as const }
  const close = placed
    .map((p) => ({ p, dist: meters(position, p.position!) }))
    .sort((a, b) => a.dist - b.dist)
  const current = selected ?? close[0]?.p
  const nearPhoto = usePhoto(current?.file)
  const [aspect, resize] = useState(1.85)
  const focus = (p: XY, yaw = pose.yaw, pitch = 0) => set(fresh({ ...p, yaw, pitch }))
  useEffect(() => {
    opacity(selected ? 38 : 0)
    if (selected?.position) set(fresh(asPose(base, selected.position)))
  }, [selected, base])
  useEffect(() => {
    const el = scene.current!
    const observer = new ResizeObserver(() => {
      if (el.clientHeight) resize(el.clientWidth / el.clientHeight)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = scene.current
    if (!el || !texture) return
    const fast = playing || moving
    const w = Math.round(Math.min(fast ? 662 : 1190, (fast ? 448 : 800) * aspect))
    el.width = w
    el.height = Math.max(1, Math.round(w / aspect))
    const ctx = el.getContext('2d')!
    const project = drawEye(ctx, g, texture, pose, height, guide ? line : undefined, surface.scenery)
    if (guide) {
      const marks = [
        ...targets.map((t) => ({ p: pointIn(g, t), label: t.code === 'H2a' ? '◇' : t.code })),
        ...placed.map((s, i) => ({ p: pointIn(g, s.position!), label: '◎' + (i + 1) })),
      ]
      const seen: { x: number; y: number }[] = []
      for (const mark of marks.reverse()) {
        const v = project(mark.p, height + 1)
        if (!v || v.d > 750 || seen.some((q) => Math.abs(q.x - v.x) < 50 && Math.abs(q.y - v.y) < 36))
          continue
        seen.push(v)
        ctx.fillStyle = '#14352de0'
        ctx.fillRect(v.x - 22, v.y - 30, 44, 22)
        ctx.fillStyle = '#fff7ce'
        ctx.font = 'bold 14px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(mark.label, v.x, v.y - 14)
        ctx.fillRect(v.x - 1, v.y - 8, 2, 10)
      }
    }
  }, [pose, texture, aspect, playing, moving, g, line, height, guide, placed, targets, surface.scenery])
  const look = (dx: number, dy: number) =>
    set((f) => ({
      ...f,
      yaw: f.yaw + dx,
      pitch: clamp(f.pitch + dy, -48, 44),
      pose: { ...f.pose, yaw: heading(f.pose.yaw + dx), pitch: clamp(f.pose.pitch + dy, -48, 44) },
    }))
  const clear = () => {
    held.current.clear()
    drag.current = undefined
    active(false)
  }
  function hold(k: string) {
    held.current.add(k)
    active(true)
    set((f) => ({ ...f, playing: false }))
  }
  function release(k: string) {
    held.current.delete(k)
    if (!held.current.size) active(false)
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false)
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName)
      )
        return
      const key = keys[e.key.toLowerCase()]
      if (key) {
        e.preventDefault()
        hold(key)
      }
    }
    const up = (e: KeyboardEvent) => release(keys[e.key.toLowerCase()])
    const stop = () => {
      clear()
      set((f) => ({ ...f, playing: false }))
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [])
  useEffect(() => {
    if (!playing && !moving) return
    let id = 0,
      last = performance.now()
    const tick = (now: number) => {
      const dt = clamp((now - last) / 1000, 0, 0.15)
      last = now
      const pressed = (k: string) => Number(held.current.has(k))
      const front = pressed('w') - pressed('s'),
        right = pressed('d') - pressed('a'),
        turn = (pressed('e') - pressed('q')) * dt * 82
      if (playing || front || right || turn)
        set((f) => {
          if (f.playing && line) return follow(g, line, f, f.d + dt * speed * (f.reverse ? -1 : 1))
          const v = (dt * speed) / Math.max(1, Math.hypot(front, right))
          const next = stride(g, { ...f.pose, yaw: heading(f.pose.yaw + turn) }, front * v, right * v)
          return { ...fresh(next), d: f.d, reverse: f.reverse }
        })
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [g, line, speed, moving, playing])
  function play() {
    if (!line) return
    if (playing) {
      set({ ...view, playing: false })
      return
    }
    let from = locked ? d : nearest(g, line, pose)
    if (reverse ? from < 0.01 : from >= line.path.length - 0.01) from = reverse ? line.path.length : 0
    set(follow(g, line, { ...view, playing: true, yaw: 0, pitch: 0 }, from))
  }
  const photos = (p?: Photo) => photo(p?.code ?? (region === 'west' ? 'A1' : region), p?.id ?? '', position)
  const mapTargets = targets.map((m) => ({
    p: pointIn(g, m),
    label: m.id.startsWith('lt-') ? ['东', '中', '西'][Number(m.id.slice(-1))] : m.code,
  }))
  const live = listener.fix
  const location = live && pointIn(g, live)
  const headingText = dir[Math.round(pose.yaw / 45) % 8] + ' ' + heading(Math.round(pose.yaw)) + '°'
  return (
    <div className="ft-columns">
      <section className="ft-main">
        <SceneBar s={surface} />
        <div className={'ft-eye' + (wide ? ' ft-wide' : '')}>
          <canvas
            ref={scene}
            tabIndex={0}
            aria-label="第一人称地形，拖动转向与抬头，WASD 行走"
            onPointerDown={(ev) => {
              ev.currentTarget.setPointerCapture(ev.pointerId)
              drag.current = { x: ev.clientX, y: ev.clientY }
              active(true)
            }}
            onPointerMove={(ev) => {
              if (!drag.current) return
              look((ev.clientX - drag.current.x) * 0.32, (drag.current.y - ev.clientY) * 0.23)
              drag.current = { x: ev.clientX, y: ev.clientY }
            }}
            onPointerUp={clear}
            onPointerCancel={clear}
            onLostPointerCapture={clear}
          />
          {src && surface.modern && veil > 0 && (
            <img className="ft-old" src={src} style={{ opacity: veil / 100 }} alt="旧照叠看" />
          )}
          <div className="ft-hud">
            <span>
              {!surface.modern
                ? surface.year + ' · 现代地形'
                : locked
                  ? playing
                    ? '沿线行进'
                    : '沿线停留'
                  : '自由步行'}
            </span>
            <b>{headingText}</b>
            <span>
              {g.fine?.(pose) != null ? '本地' : '高程'} {sample(g, pose).toFixed(1)} m
            </span>
          </div>
          <div className="ft-tools">
            <button onClick={() => expand(!wide)}>{wide ? '退出沉浸' : '沉浸视图'}</button>
            {wide && line && (
              <button onClick={play}>
                {playing ? '暂停' : '沿线前行'} · {km(locked ? d : nearest(g, line, pose))}
              </button>
            )}
          </div>
          <i className="ft-cross" aria-hidden>
            ＋
          </i>
          <div className="ft-pad">
            {controls.map(([key, name, icon]) => (
              <button
                key={key}
                aria-label={name}
                onPointerDown={(e) => {
                  padStarted.current = performance.now()
                  e.currentTarget.setPointerCapture(e.pointerId)
                  hold(key)
                }}
                onLostPointerCapture={() => release(key)}
                onPointerCancel={() => release(key)}
                onPointerUp={() => release(key)}
                onClick={(e) => {
                  if (e.detail === 0 || performance.now() - padStarted.current < 155)
                    set((f) =>
                      fresh(
                        stride(
                          g,
                          f.pose,
                          key === 'w' ? 1 : key === 's' ? -1 : 0,
                          key === 'a' ? -1 : key === 'd' ? 1 : 0,
                        ),
                      ),
                    )
                }}
              >
                {icon}
              </button>
            ))}
          </div>
          <div className="ft-orient">
            <button aria-label="左转" onClick={() => look(-18, 0)}>
              ↶
            </button>
            <button
              onClick={() => {
                if (locked && line) set(follow(g, line, { ...view, yaw: 0, pitch: 0 }, d))
                else set({ ...view, pose: { ...pose, pitch: 0, yaw: 0 } })
              }}
            >
              {locked ? '看向前方' : '面北'}
            </button>
            <button aria-label="右转" onClick={() => look(18, 0)}>
              ↷
            </button>
          </div>
        </div>
        <div className="ft-strip">
          <div className="ax-row ax-spread">
            {paths.length ? (
              <select
                value={line.id}
                aria-label="行进路线"
                onChange={(e) => {
                  const chosen = paths.find((l) => l.id === e.target.value)!
                  choose(chosen.id)
                  set(startLine(g, chosen))
                  opacity(0)
                }}
              >
                {paths.map((l) => (
                  <option value={l.id} key={l.id}>
                    {l.name} · {km(l.path.length)}
                  </option>
                ))}
              </select>
            ) : (
              <b>自由步行 · 可从档案导入本区轨迹</b>
            )}
            <div className="ax-row">
              <label>
                视高{' '}
                <select aria-label="离地视高" value={height} onChange={(e) => rise(+e.target.value)}>
                  {[1.7, 5, 18, 45].map((n) => (
                    <option value={n} key={n}>
                      {n} m
                    </option>
                  ))}
                </select>
              </label>
              <label>
                速度{' '}
                <select aria-label="行进速度" value={speed} onChange={(e) => pace(+e.target.value)}>
                  {[1.4, 3, 6, 15, 35].map((n) => (
                    <option value={n} key={n}>
                      {n} m/s
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          {line && (
            <>
              <div className="ft-altitude" aria-hidden="true">
                <Profile line={line} g={g} d={locked ? d : nearest(g, line, pose)} />
              </div>
              <div className="ft-scrub">
                <small>{locked ? km(d) : '自由'}</small>
                <input
                  aria-label="沿线里程"
                  type="range"
                  min="0"
                  max={line.path.length}
                  step="any"
                  value={locked ? d : nearest(g, line, pose)}
                  onChange={(e) =>
                    set(follow(g, line, { ...view, playing: false, yaw: 0, pitch: 0 }, +e.target.value))
                  }
                />
                <small>{km(line.path.length)}</small>
              </div>
              <div className="ax-row ax-spread">
                <div className="ax-row">
                  <button className="ax-primary" onClick={play}>
                    {playing ? '暂停行进' : locked ? '沿线行进' : '就近入线'}
                  </button>
                  <button
                    onClick={() =>
                      set(
                        follow(
                          g,
                          line,
                          { ...view, reverse: !reverse, yaw: 0, pitch: 0 },
                          locked ? d : nearest(g, line, pose),
                        ),
                      )
                    }
                  >
                    {reverse ? '改为正向' : '改为反向'}
                  </button>
                  <button
                    onClick={() =>
                      set(
                        follow(
                          g,
                          line,
                          { ...view, playing: false, yaw: 0, pitch: 0 },
                          reverse ? line.path.length : 0,
                        ),
                      )
                    }
                  >
                    回起点
                  </button>
                </div>
                <div className="ax-row">
                  <button aria-pressed={guide} onClick={() => trace(!guide)}>
                    引导线
                  </button>
                  <button hidden={!surface.modern} onClick={() => layer(style === '影像' ? '地形' : '影像')}>
                    {style === '影像' ? '地形着色' : '卫星着色'}
                  </button>
                </div>
              </div>
            </>
          )}
          {!line && (
            <div className="ax-row">
              <button aria-pressed={guide} onClick={() => trace(!guide)}>
                标记
              </button>
              <button hidden={!surface.modern} onClick={() => layer(style === '影像' ? '地形' : '影像')}>
                {style === '影像' ? '地形着色' : '卫星着色'}
              </button>
            </div>
          )}
        </div>
        <small>拖动环视，按住方向键或 WASD 步行。金线为路线提示，近景细节请结合现场资料核对。</small>
        {line?.way ? (
          <small>
            <a href={'https://www.openstreetmap.org/way/' + line.way} target="_blank" rel="noreferrer">
              查看路线来源 ↗
            </a>
            　
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              © OpenStreetMap contributors · ODbL
            </a>
            　当代标绘，不能据此推定古道保存范围。
          </small>
        ) : null}
      </section>
      <aside className="ft-side">
        <div className="ax-row ax-spread">
          <h3>方位图</h3>
          <small>
            {position.lat.toFixed(5)}° N　{position.lon.toFixed(5)}° E
          </small>
        </div>
        <ViewMap
          texture={texture}
          g={g}
          line={line}
          pose={pose}
          targets={mapTargets}
          photos={placed}
          fix={live}
          onPhoto={(p) => {
            pick(p.id)
            if (p.position) focus(pointIn(g, p.position), p.position.yaw ?? 0)
          }}
          label="漫游站位与路线"
          onTap={(p) => {
            focus(p)
            opacity(0)
          }}
        />
        <div className="ax-row ft-points">
          {targets.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                focus(pointIn(g, t))
                opacity(0)
              }}
            >
              {t.id.startsWith('lt-') ? t.name.replace('古道', '').replace('观察点', '') : t.code}
            </button>
          ))}
          {location && inside(location) && <button onClick={() => focus(location)}>到我的位置</button>}
        </div>
        {listener.notice && (
          <button
            className="ft-pop"
            onClick={() => {
              expand(false)
              listener.dismiss()
              requestAnimationFrame(() =>
                document.querySelector('.ft-alerts')?.scrollIntoView({ block: 'center' }),
              )
            }}
          >
            附近有任务 · {listener.notice}　查看 ↗
          </button>
        )}
        <ScenePanel
          s={surface}
          pose={pose}
          eye={height}
          focus={(p, yaw, pitch) => {
            focus(p, yaw, pitch)
            opacity(0)
          }}
        />
        <NearTasks listener={listener} items={items} append={append} count={all.length} />
        <div className="ax-row ax-spread">
          <h3>照片机位 · {placed.length}</h3>
          <button onClick={() => photos()}>摄影档案 ↗</button>
        </div>
        {current ? (
          <div className="ft-preview">
            <div className="ax-row">
              {nearPhoto && <img src={nearPhoto} alt="机位照片" />}
              <div>
                <b>
                  {current.date || '日期待核'} · {current.code}
                </b>
                <div>{current.memo || current.file.name}</div>
                <small>
                  距机位 {km(meters(position, current.position!))} ·{' '}
                  {current.position!.yaw == null ? '朝向待核' : current.position!.yaw + '°'}
                </small>
              </div>
            </div>
            <div className="ax-row">
              <select aria-label="查看照片机位" value={current.id} onChange={(e) => pick(e.target.value)}>
                {placed.map((p, i) => (
                  <option key={p.id} value={p.id}>
                    {i + 1} · {p.memo || p.file.name}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  pick(current.id)
                  set(fresh(asPose(g, current.position!)))
                  opacity(40)
                }}
              >
                回机位
              </button>
              <button onClick={() => photos(current)}>编辑</button>
            </div>
            {selected && (
              <label>
                旧照叠看 {veil}%
                <input
                  type="range"
                  aria-label="旧照叠看"
                  value={veil}
                  min="0"
                  max="100"
                  onChange={(e) => opacity(+e.target.value)}
                />
              </label>
            )}
          </div>
        ) : (
          <small>{error || '在摄影档案选中原图，设置位置和方向，就能回到机位叠看。'}</small>
        )}
      </aside>
    </div>
  )
}
function Profile({ line, g, d }: { line: Line; g: Grid; d: number }) {
  const shape = useMemo(() => {
    const values = Array.from({ length: 161 }, (_, i) =>
      sample(g, line.path.at({ x: 0, y: 0, yaw: 0, pitch: 0, range: 0, exaggeration: 1 }, i / 160)),
    )
    const low = Math.min(...values),
      high = Math.max(...values)
    const y = values.map((v) => 33 - (30 * (v - low)) / Math.max(1, high - low))
    return { points: y.map((v, i) => i * 5 + ',' + v).join(' '), low, high }
  }, [g, line])
  const x = (d / line.path.length) * 800
  return (
    <>
      <small>{Math.round(shape.low)} m</small>
      <svg viewBox="0 0 800 36" preserveAspectRatio="none">
        <polygon points={'0,36 ' + shape.points + ' 800,36'} fill="#d2dfcc" />
        <polyline
          points={shape.points}
          fill="none"
          stroke="#387361"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
        <path d={'M' + x + ' 0V36'} stroke="#ae4a28" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <small>{Math.round(shape.high)} m</small>
    </>
  )
}
