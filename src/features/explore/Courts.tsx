import {
  forCourt,
  approach,
  notes as notesByCourt,
  frames1967,
  framesGeo,
  reviewFeatures,
  type Facade,
} from './courtReview.ts'
import { useRef, useState, useEffect } from 'react'
import { ValleyMap } from './ValleyMap.tsx'
import { azimuth, advance, byPoint, courtFeatures, courts, onLane, openGround, orient } from './courtPlan.ts'
import { inside, distance, worldAt, routes, ll, type Pt } from './valley.ts'
import { clamp } from './village.ts'
import './valley.css'
import './courts.css'
import { camera, priorities, jsonFile, roads } from './sight.ts'
import { groundImage } from './Sight.tsx'
function aimed(t: (typeof priorities)[number]) {
  return { ...station(t.index, t.range), p: t.p, yaw: t.yaw, tilt: -0.065, focus: t.focus }
}
type Sample = {
  v: ReturnType<typeof station>
  late: boolean
  light: number
  source: number
  mix: number
  fov: number
  wipe: boolean
  notes: string
  frame: number[]
  scale: number
}

function station(index: number, d = 0) {
  const c = courts[index]
  return {
    index,
    focus: -1,
    near: false,
    fraction: 0,
    d,
    p: onLane(c, d),
    yaw: orient(c, d),
    free: false,
    running: false,
    tilt: 0.045,
    eye: true,
    steps: 0,
  }
}
function download(kind = 'plan') {
  const payload = kind === 'plan' ? courtFeatures() : kind === 'frames' ? framesGeo() : reviewFeatures()
  const a = document.createElement('a')
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/geo+json' }),
  )
  a.href = url
  a.download =
    kind === 'plan'
      ? '石佛村_候选院地与推演通道_v013.geojson'
      : kind === 'frames'
        ? '石佛村_1967年影像索引.geojson'
        : '石佛村_逐屋复核_v014.geojson'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
const movement = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']
export function Courts({
  go,
  draft,
  photo = false,
}: {
  photo?: boolean
  go: (code: string) => void
  draft: (code: string, text: string) => void
}) {
  const [v, set] = useState(() => (photo ? aimed(priorities[1]) : station(7)))
  const [fov, lens] = useState(69),
    [mix, opacity] = useState(44),
    [wipe, changeWipe] = useState(false)
  const [source, selectSource] = useState(0),
    [scale, magnify] = useState(1)
  const [local, storeLocal] = useState<string[]>([]),
    urls = useRef<string[]>([])
  const [notes, annotate] = useState(''),
    [samples, record] = useState<Sample[]>([])
  const [failure, failed] = useState(-1)
  useEffect(
    () => () => {
      urls.current.forEach((url) => URL.revokeObjectURL(url))
    },
    [],
  )
  const road = roads[source]
  function stopKeys() {
    held.current.clear()
    move(false)
  }
  function snap() {
    const el = canvas.current!
    const still = { ...v, running: false }
    stopKeys()
    set(still)
    record([
      ...samples,
      {
        v: still,
        late,
        light,
        source,
        mix,
        fov,
        wipe,
        notes,
        scale,
        frame: [el.clientWidth, el.clientHeight],
      },
    ])
    annotate('')
  }
  function restoreSample(entry: Sample) {
    stopKeys()
    set(entry.v)
    compare(entry.late)
    illuminate(entry.light)
    selectSource(entry.source)
    opacity(entry.mix)
    lens(entry.fov)
    changeWipe(entry.wipe)
    magnify(entry.scale)
    annotate(entry.notes)
  }
  function exportSamples() {
    jsonFile('石佛村_虚拟机位记录', {
      schema: 'shifo-observations/1',
      warning: '模拟站位，原片坐标未知。院号和屋号仅供检索。',
      observations: samples.map(({ v, late, light, source, mix, fov, wipe, notes, frame, scale }) => ({
        ...camera(v, fov, late),
        image: roads[source]?.label ?? '本机图 ' + (source - roads.length + 1),
        url: roads[source]?.source ?? null,
        light,
        frame,
        scale,
        mode: wipe ? 'wipe' : 'opacity',
        mix,
        notes,
      })),
    })
  }
  const c = courts[v.index]
  const [details, toggle] = useState(true),
    [lines, trace] = useState(true),
    [wide, expand] = useState(false)
  const [mode, status] = useState('载入三维…')
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof import('./villageRender.ts').renderVillage> | null>(null)
  const [late, compare] = useState(false)
  const view = photo ? camera(v, fov, late) : null
  const [compareIndex, selectRoof] = useState(0)
  const [ring, showRing] = useState(false)
  const [light, illuminate] = useState(0)
  const group = forCourt(c),
    focus = group[v.focus],
    target = group[compareIndex] ?? group[0]
  const current = useRef({ v, details, light, late, fov }),
    drag = useRef<Pt | null>(null)
  const held = useRef(new Set<string>()),
    [active, move] = useState(false)
  const names = c.houses.map((r) => r.id + (r.weak ? '?' : '')).join(' · ')
  function paint() {
    const { v, details, late } = current.current
    engine.current?.draw(
      'street',
      late ? 'relocated' : 'occupied',
      true,
      { d: v.d, eye: v.eye, yaw: v.yaw, tilt: v.eye ? v.tilt : clamp(1.03 + v.tilt, 0.35, 1.5), radius: 32 },
      details,
    )
  }
  useEffect(() => {
    let disposed = false
    const ro = new ResizeObserver(paint)
    Promise.all([import('./villageRender.ts'), import('./valleyModel.ts')])
      .then(([{ renderVillage }, { valleyModel, terrain, gradedTerrain }]) => {
        if (disposed) return
        const el = canvas.current!
        const e = renderVillage(el, {
          model: (era) =>
            era === 'relocated'
              ? valleyModel(true, true, false, false)
              : valleyModel(false, true, current.current.details),
          pose: () => ({ ...worldAt(current.current.v.p), yaw: 0 }),
          marker: () => null,
          elevation: (x, z) =>
            !current.current.late && current.current.details ? gradedTerrain(x, z) : terrain(x, z),
          walk: () => ({
            height: photo ? 1.63 : 1.63 + 0.025 * Math.sin(current.current.v.steps * 8.25),
            fov: current.current.fov,
            light: current.current.light,
          }),
        })
        engine.current = e
        ro.observe(el)
        el.dataset.mode = e.mode
        status(e.mode)
        paint()
      })
      .catch(() => {
        if (!disposed) status('三维加载失败，请刷新。影像仍可查看。')
      })
    return () => {
      disposed = true
      ro.disconnect()
      engine.current?.dispose()
      engine.current = null
    }
  }, [])
  useEffect(() => {
    current.current = { v, details, light, late, fov }
    paint()
  }, [v, details, light, late, fov])
  function press(key: string) {
    if (current.current.late) return
    held.current.add(key)
    if (key !== 'shift') {
      move(true)
      set((s) => ({ ...s, running: false }))
    }
  }
  function release(key: string) {
    held.current.delete(key)
    if (![...held.current].some((x) => x !== 'shift')) move(false)
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        expand(false)
        set((s) => ({ ...s, running: false }))
        return
      }
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as HTMLElement)?.matches('input,select,textarea,[contenteditable]')
      )
        return
      const key = e.key.toLowerCase()
      if (movement.includes(key)) {
        if (key !== 'shift') e.preventDefault()
        if (!e.repeat) press(key)
      }
    }
    const up = (e: KeyboardEvent) => release(e.key.toLowerCase())
    const stop = () => {
      held.current.clear()
      move(false)
      set((s) => ({ ...s, running: false }))
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', stop)
    }
  }, [])
  useEffect(() => {
    if (late || (!v.running && !active)) return
    let frame = 0,
      prev = performance.now()
    function step(t: number) {
      const dt = clamp((t - prev) * 0.001, 0, 0.24)
      prev = t
      const key = (k: string) => Number(held.current.has(k))
      const forward = Number(key('w') || key('arrowup')) - Number(key('s') || key('arrowdown')),
        side = key('d') - key('a')
      const turn = (key('arrowright') - key('arrowleft')) * dt * 1.68
      const stride = (key('shift') ? 3.9 : 1.88) * dt
      set((s) => {
        if (s.running && s.near) {
          const c = courts[s.index],
            f = forCourt(c)[s.focus]
          if (!f?.door) return { ...s, running: false, near: false }
          const length = distance(f.door.stand, c.center)
          const fraction = Math.min(1, s.fraction + (dt * 1.32) / length)
          return {
            ...s,
            ...approach(c, f, fraction),
            fraction,
            steps: s.steps + (fraction - s.fraction) * length,
            running: fraction < 1,
          }
        }
        if (s.running) {
          const c = courts[s.index],
            d = Math.min(c.total, s.d + dt * 2.15)
          return { ...s, p: onLane(c, d), d, steps: d, yaw: orient(c, d), running: d < c.total }
        }
        if (!forward && !side && !turn) return s
        const yaw = s.yaw + turn
        const p = forward || side ? advance(s.p, yaw + Math.atan2(side, forward), stride, details) : s.p
        return { ...s, p, yaw, near: false, free: s.free || p !== s.p, steps: s.steps + distance(p, s.p) }
      })
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [active, v.running, details, late])
  function choose(i: number) {
    selectRoof(0)
    set(station((i + courts.length) % courts.length))
  }
  function seek(d: number) {
    set({ ...station(c.index, d), eye: v.eye })
  }
  function inspect(f: Facade, go = false) {
    const base = station(c.index, c.total)
    const pose = f.door && details ? approach(c, f, 0) : { p: c.center, yaw: azimuth(c.center, f.r.center) }
    set({ ...base, ...pose, focus: group.indexOf(f), near: go, running: go, tilt: -0.025 })
  }
  function closeUp() {
    if (!focus?.door || !details) return
    if (v.near && v.fraction < 1) set({ ...v, running: !v.running })
    else inspect(focus, true)
  }
  function play() {
    const reset = v.near || v.free || v.d >= c.total
    set({ ...(reset ? station(c.index) : v), running: !v.running, eye: true, tilt: 0.045 })
  }
  function toggleYear() {
    held.current.clear()
    move(false)
    set((s) => ({ ...s, running: false }))
    selectRoof(Math.max(v.focus, 0))
    showRing(false)
    compare(!late)
  }
  const allowed = !!c.total && details && !late
  return (
    <section className={'ft-shell vv ct' + (wide ? ' vv-wide' : '')}>
      <header className="ax-row ax-spread ft-header">
        <div>
          <span className="nr-meta">北京西山　/　石佛村　·　{late ? '2016 年 10 月' : '2011 年 2 月'}</span>
          <h2>
            {photo ? '旧村机位对照' : late ? '原地回望' : '由街入院'}　
            <span>{late ? '搬迁后示意' : '旧村步行'}</span>
          </h2>
        </div>
        <div className="ax-row">
          <div className="ct-hours" role="group" aria-label="冬日模拟光照">
            {['上午', '正午', '傍晚'].map((n, i) => (
              <button
                key={n}
                aria-pressed={light === i}
                disabled={mode === '简化三维'}
                onClick={() => illuminate(i)}
              >
                {n}
              </button>
            ))}
          </div>
          <button className="ax-primary" onClick={() => go(photo ? 'courts' : 'rephoto')}>
            {photo ? '逐屋漫游' : '地面照对照'} ↗
          </button>
          <button onClick={() => go('cliff')}>过桥看龛 ↗</button>
          <button onClick={() => go('sight')}>牌坊两面 ↗</button>
          <button onClick={() => go('corona')}>1967 双片 ↗</button>
          <button onClick={() => go('valley')}>全村与分期 ↗</button>
          <button onClick={() => go('shifo')}>旧志与戒台寺 ↗</button>
        </div>
      </header>
      <div className="vv-layout">
        <div className="vv-scene">
          <canvas
            ref={canvas}
            data-year={late ? '2016' : '2011'}
            aria-label={late ? '搬迁后同机位对照，拖动环视' : '第一人称院落漫游，拖动观察，WASD 步行'}
            tabIndex={0}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = [e.clientX, e.clientY, v.yaw, v.tilt]
              set((s) => ({ ...s, running: false }))
            }}
            onPointerMove={(e) => {
              const a = drag.current
              if (!a) return
              const yaw = a[2] + (e.clientX - a[0]) * 0.006,
                tilt = clamp(a[3] + (e.clientY - a[1]) * 0.005, -1.04, 1.12)
              set((s) => ({ ...s, yaw, tilt }))
            }}
            onLostPointerCapture={() => (drag.current = null)}
          />
          {photo && (
            <div
              className="sg-overlay"
              style={wipe ? { clipPath: 'inset(0 ' + (100 - mix) + '% 0 0)' } : { opacity: mix / 100 }}
            >
              <img
                key={source}
                alt={road?.label ?? '本机照片'}
                src={road ? groundImage(road.id) : local[source - roads.length]}
                style={{ transform: 'scale(' + scale + ')' }}
                onError={() => failed(source)}
              />
            </div>
          )}
          {photo && wipe && <i className="sg-rule" style={{ left: mix + '%' }} />}
          {photo && <i className="sg-bearing" aria-hidden="true" />}
          <div className="vv-badge">
            <b>{c.id}</b>　
            {late ? (
              '搬迁后示意'
            ) : (
              <>
                {v.near
                  ? v.fraction === 1
                    ? '房门前'
                    : '走近房门'
                  : v.free
                    ? '自由步行'
                    : !c.total || v.d >= c.total
                      ? '院心'
                      : v.d === 0
                        ? '巷口'
                        : '入院途中'}
                　·　
                {details ? '推演' : '体量'}
              </>
            )}
          </div>
          <div className="ax-row vv-full">
            {photo ? (
              <button onClick={() => opacity(mix ? 0 : 50)}>{mix ? '隐藏照片' : '叠加照片'}</button>
            ) : (
              <button onClick={() => set({ ...v, eye: !v.eye, tilt: 0.035 })}>
                {v.eye ? '俯瞰' : '人视'}
              </button>
            )}
            <button aria-pressed={late} onClick={toggleYear}>
              {late ? '回 2011' : '看 2016'}
            </button>
            <button onClick={() => expand(!wide)}>{wide ? '收起' : '大屏'}</button>
          </div>
          {!late && (
            <div className="ct-pad">
              {[
                ['arrowleft', '↶', '左转'],
                ['w', '↑', '向前走'],
                ['s', '↓', '后退'],
                ['arrowright', '↷', '右转'],
              ].map(([k, t, label]) => (
                <button
                  key={k}
                  aria-label={label}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId)
                    press(k)
                  }}
                  onLostPointerCapture={() => release(k)}
                  onClick={(e) => {
                    if (e.detail === 0) {
                      press(k)
                      window.setTimeout(() => release(k), 200)
                    }
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          {photo && (
            <div className="ct-target">
              {mix > 0 ? (
                <>
                  {road?.label ?? '本机照片'} · 机位未定
                  <br />
                </>
              ) : null}
              {view?.plan2011 ? (
                <>
                  2011 平面　{view.plan2011.roof} · 第 {view.plan2011.edge} 边　
                  {view.plan2011.rangeM.toFixed(1)} m
                </>
              ) : (
                '2011 平面　前方 100 m 无候选屋面'
              )}
            </div>
          )}
          {!photo && !late && focus && (
            <div className="ct-target">
              {focus.r.id}　{details ? focus.reason || '门窗为模拟位置' : '仅看体量'}
            </div>
          )}
          {mode.includes('失败') && <span className="vv-caption">{mode}</span>}
        </div>
        <aside className="vv-inspect">
          <div className="ct-switch">
            <button aria-label="上一院" onClick={() => choose(c.index - 1)}>
              ‹
            </button>
            <select
              aria-label="选择院落"
              value={c.index}
              onChange={(e) => {
                choose(Number(e.target.value))
                e.target.blur()
              }}
            >
              {courts.map((y) => (
                <option value={y.index} key={y.id}>
                  {y.id}　{y.total ? routes[y.street.index].name : '院内观察点'}　·　{y.houses.length} 处屋面
                </option>
              ))}
            </select>
            <button aria-label="下一院" onClick={() => choose(c.index + 1)}>
              ›
            </button>
          </div>
          {photo && (
            <div className="sg-photo">
              <div className="ax-row">
                {priorities.map((t) => (
                  <button
                    key={t.yard}
                    aria-pressed={c.index === t.index && v.focus === t.focus}
                    onClick={() => {
                      stopKeys()
                      set(aimed(t))
                    }}
                  >
                    {t.yard} · {t.roof}
                  </button>
                ))}
              </div>
              <div className="sg-pick">
                <select aria-label="地面照片" value={source} onChange={(e) => selectSource(+e.target.value)}>
                  {roads.map((r, i) => (
                    <option value={i} key={r.id}>
                      {r.label}
                    </option>
                  ))}
                  {local.map((u, i) => (
                    <option value={roads.length + i} key={u}>
                      本机图 {i + 1}
                    </option>
                  ))}
                </select>
                <label className="sg-upload">
                  选本机图
                  <input
                    aria-label="载入本机照片"
                    type="file"
                    accept="image/jpeg,image/webp,image/png"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (!file) return
                      const url = URL.createObjectURL(file)
                      urls.current.push(url)
                      storeLocal([...local, url])
                      selectSource(roads.length + local.length)
                      opacity(50)
                    }}
                  />
                </label>
              </div>
              {failure === source && <strong role="alert">无法读取此图，请另选 JPG、PNG 或 WebP。</strong>}
              <div className="ax-row ax-spread">
                <div className="ax-row">
                  <button aria-pressed={!wipe} onClick={() => changeWipe(false)}>
                    叠化
                  </button>
                  <button aria-pressed={wipe} onClick={() => changeWipe(true)}>
                    卷帘
                  </button>
                </div>
                <small>
                  朝向 {view!.bearing.toFixed(1)}°　俯仰 {view!.pitch.toFixed(1)}°
                </small>
              </div>
              <small className="sg-hit">
                沿十字线朝向查找 2011 年平面上最近的屋面边，忽略高差和遮挡。
                {view?.plan2011?.contrast && (
                  <>
                    该边灰度差从 {view.plan2011.contrast.before.toFixed(1)} 变为{' '}
                    {view.plan2011.contrast.same.toFixed(1)}，2016 年邻近峰值{' '}
                    {view.plan2011.contrast.peak.toFixed(1)}。
                  </>
                )}
              </small>
              <label className="sg-range">
                {wipe ? '分界' : '照片'}
                <input
                  type="range"
                  aria-label="照片占比"
                  min="0"
                  max="100"
                  value={mix}
                  onChange={(e) => opacity(+e.target.value)}
                />
                <span>{mix}%</span>
              </label>
              <label className="sg-range">
                视场
                <input
                  type="range"
                  aria-label="垂直视场"
                  min="35"
                  max="92"
                  value={fov}
                  onChange={(e) => lens(+e.target.value)}
                />
                <span>{fov}°</span>
              </label>
              <label className="sg-range">
                缩放
                <input
                  type="range"
                  aria-label="照片缩放"
                  min=".6"
                  max="2.4"
                  step=".05"
                  value={scale}
                  onChange={(e) => magnify(+e.target.value)}
                />
                <span>{scale.toFixed(2)}×</span>
              </label>
              <small>
                {road ? (
                  <>
                    <a href={road.source} target="_blank" rel="noreferrer">
                      原文 ↗
                    </a>
                    　{road.note}
                  </>
                ) : (
                  '照片仅在本页使用，导出不含图像和文件名。'
                )}{' '}
                模型站位仅供试比。
              </small>
              <input
                aria-label="观察笔记"
                placeholder="记下能对上和有疑问的地物…"
                value={notes}
                onChange={(e) => annotate(e.target.value)}
              />
              <div className="ax-row">
                <button
                  className="ax-primary"
                  onClick={snap}
                  disabled={mode.includes('失败') || mode.includes('载入') || failure === source}
                >
                  记下机位
                </button>
                <button disabled={!samples.length} onClick={exportSamples}>
                  导出记录 ({samples.length})
                </button>
                <button
                  onClick={() => {
                    lens(69)
                    magnify(1)
                    opacity(44)
                    changeWipe(false)
                  }}
                >
                  重置镜头
                </button>
              </div>
              {samples.length > 0 && (
                <>
                  <small>点编号回看。离开本页前请导出记录。</small>
                  <div className="ax-row">
                    {samples.map((s, i) => (
                      <button key={i} title={s.notes} onClick={() => restoreSample(s)}>
                        #{i + 1} {courts[s.v.index].id} · {s.late ? '2016' : '2011'}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          <ValleyMap
            key={c.id}
            here={v.p}
            yaw={v.yaw}
            route={c.street.index}
            weak
            selected={c.id}
            split={late ? 100 : 0}
            points={false}
            registered
            outlines={lines && !late}
            court={c}
            oldRing={late && ring ? target : undefined}
            focus={focus}
            detail={details}
            onPick={(p) => {
              const hit = group.find((f) => inside(p, f.r.ring))
              if (late) {
                if (hit) {
                  selectRoof(group.indexOf(hit))
                  showRing(true)
                }
                return
              }
              if (hit) inspect(hit)
              else choose(byPoint(p).index)
            }}
          />
          {photo ? (
            <small className="sg-foot">{notesByCourt[c.index]} 选院或点击上方屋面调整机位。</small>
          ) : late ? (
            <div className="ct-after">
              <h3>同一站位 · 2016 年 10 月</h3>
              <p>底图为配准后的 WorldView-3 影像。三维地表、树木与建筑为示意。旧院号只作索引，步行已暂停。</p>
              <div className="ct-chips">
                {group.map((f, i) => (
                  <button
                    key={f.r.id}
                    aria-pressed={target === f}
                    onClick={() => {
                      selectRoof(i)
                      showRing(true)
                    }}
                  >
                    {f.r.id}
                  </button>
                ))}
              </div>
              <label>
                <input type="checkbox" checked={ring} onChange={() => showRing(!ring)} /> 对照 {target.r.id}{' '}
                的 2011 年屋面框
              </label>
              <table aria-label="两期边缘灰度差">
                <thead>
                  <tr>
                    <th>边号</th>
                    <th>2011</th>
                    <th>2016</th>
                    <th>±2 px 峰值</th>
                  </tr>
                </thead>
                <tbody>
                  {target.revisit.map((e, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>{e.before.toFixed(1)}</td>
                      <td>{e.same.toFixed(1)}</td>
                      <td>{e.peak.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                表中为跨边灰度差。旧边原位与平移约 11 米的对照区都能见到高反差，无法单凭峰值判断房屋存废。
              </p>
              <button className="ct-return" onClick={toggleYear}>
                返回旧村继续步行
              </button>
            </div>
          ) : (
            <div className="vv-sheet">
              <div className="ax-row vv-layers">
                <label>
                  <input type="checkbox" checked={lines} onChange={() => trace(!lines)} />
                  影像标绘
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={details}
                    onChange={() => {
                      toggle(!details)
                      set(
                        !details && !openGround(v.p)
                          ? station(c.index)
                          : { ...v, running: false, near: false, free: v.free || v.near },
                      )
                    }}
                  />
                  推演细节
                </label>
                <span>第 {c.index + 1} / 34 院</span>
              </div>
              <div className="ct-chips">
                <span>院心看房</span>
                {group.map((f) => (
                  <button key={f.r.id} aria-pressed={f === focus} onClick={() => inspect(f)}>
                    {f.r.id}
                    {f.r.weak ? '?' : ''}
                  </button>
                ))}
              </div>
              {!focus ? (
                <div className="ct-key">
                  {lines
                    ? details
                      ? '黄 · 屋面　绿 · 空地　橙 · 墙　红 · 院门　青 · 路线'
                      : '黄 · 屋面　绿 · 空地'
                    : '2011 年 2 月 1 日 · WorldView-2'}
                </div>
              ) : (
                <div className="ct-readout">
                  <span>
                    强对比边 {focus.signal}/4　
                    {!details ? '仅显示体量' : focus.reason || '橙点 · 拟门　蓝点 · 拟窗'}
                  </span>
                  {details && focus.door && (
                    <button onClick={closeUp}>
                      {v.near && v.running
                        ? '暂停靠近'
                        : v.near && v.fraction === 1
                          ? '重新走近'
                          : v.near
                            ? '继续靠近'
                            : '走近房门'}
                    </button>
                  )}
                </div>
              )}
              <div className="vv-note">
                <b>
                  {c.id} · 约 {Math.round(c.area)} m²　
                </b>
                {notesByCourt[c.index]}
                {focus ? (
                  <div className="ct-review">
                    <b>{focus.r.id}　</b>屋面约 {focus.r.w.toFixed(1)} × {focus.r.h.toFixed(1)} m　
                    {focus.adjacent.map((q) => q.id).join(' / ')}
                    <br />
                    四边灰度差 {focus.edges.map((row) => row[0].toFixed(1)).join(' · ')}。
                    {focus.reason
                      ? '暂不放置门窗。'
                      : details
                        ? '拟设一门、' + focus.windows.length + ' 扇窗。'
                        : '门窗推演已关闭。'}
                  </div>
                ) : (
                  <div className="ct-review">
                    {!c.total
                      ? '入口未定，仅提供院内观察。'
                      : !details
                        ? '已隐藏推演，保留候选体量。'
                        : '模拟 ' +
                          c.walls.length +
                          ' 段墙 · ' +
                          (c.gate.length ? '设示意门洞' : '入口留空') +
                          '。点上方屋号查看立面。'}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
      {!late && (
        <div className="vv-transit ct-transit">
          <button className="ct-play" disabled={!allowed} onClick={play}>
            {v.near
              ? '由街入院'
              : v.running
                ? '暂停步行'
                : v.free || (v.d >= c.total && c.total)
                  ? '重新入院'
                  : '由街入院'}
          </button>
          <button onClick={() => seek(0)} disabled={!c.total}>
            巷口
          </button>
          <input
            aria-label="入院进度"
            type="range"
            min={0}
            max={c.total || 1}
            step="any"
            disabled={!allowed}
            value={v.d}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <span>
            {!allowed ? '自由观察' : v.free ? '自由步行' : v.d.toFixed(1) + ' / ' + c.total.toFixed(1) + ' m'}
          </span>
          <button onClick={() => seek(c.total)}>院心</button>
        </div>
      )}
      <footer className="ax-row ax-spread">
        <small>
          {mode}　·　
          {late
            ? '搬迁后对照，按旧院号切换机位。'
            : '拖动环视，W / S 进退，A / D 平移，方向键转向，按住 Shift 快走。手机可长按箭头。'}
        </small>
        <div className="ax-row">
          <button onClick={() => download('review')}>导出逐屋复核</button>
          <button onClick={() => download()}>导出院落 GeoJSON</button>
          <button
            onClick={() =>
              draft(
                'H',
                [
                  '【石佛村院落核对】' + c.id + '　' + names,
                  '2011-02-01　模拟机位 ' +
                    ll(v.p)
                      .map((x) => x.toFixed(6))
                      .join(', ') +
                    '　朝向 ' +
                    (((Math.round((v.yaw * 180) / Math.PI) % 360) + 360) % 360) +
                    '°',
                  notesByCourt[c.index],
                  focus
                    ? focus.r.id +
                      '　' +
                      (focus.reason || '开口为模拟位置') +
                      '　四边灰度差 ' +
                      focus.edges.map((r) => r[0]).join(' / ')
                    : '',
                  '待核　院墙、门向与门窗位置',
                ].join('\n'),
              )
            }
          >
            记录疑点
          </button>
        </div>
      </footer>
      <details className="vv-source ct-archive">
        <summary>历史影像与逐屋复核　·　1967 年前后视片、2011 年屋面与三村项目档案</summary>
        <div className="ct-register">
          <div>
            <b>1967 年 9 月 20 日 · CORONA 卫星摄影</b>
            <p>
              筛查相邻 6 张目录片，以下两片按四角范围均覆盖 34
              个院心。浏览图无法逐屋定位，仅用于选片。未取得可配准的全幅扫描或旧村航测原片。
            </p>
            {frames1967
              .filter((f) => f.hit)
              .map((f) => (
                <p key={f.id}>
                  <a target="_blank" rel="noreferrer" href={f.url}>
                    {f.id} · {f.id.includes('DF') ? '前视' : '后视'}
                  </a>
                  　
                  <a href={f.browse} target="_blank" rel="noreferrer">
                    USGS 浏览图 ↗
                  </a>
                </p>
              ))}
            <button onClick={() => download('frames')}>下载 6 片范围索引</button>
          </div>
          <div>
            <b>2011 年 2 月 1 日 · 如何读白色轮廓</b>
            <p>
              点击屋号回到院心朝向该屋。沿屋面框四边比较内外各 1
              像素的灰度，取绝对差的中位数。实线代表差值达到 12，虚线代表低于
              12。阴影也能产生强对比。灰度差只能提示复查位置，不能证实屋面或门窗。
            </p>
            <p>
              多院相邻、原有疑点、强对比边不足两条、朝向不明或通道不足时留空。仅在有模拟门的立面显示推演窗。点击「走近房门」从院心步行至门前。光照为冬日示意。
            </p>
          </div>
          <div>
            <b>项目档案与旧址</b>
            <p>
              <a
                href="https://fgw.beijing.gov.cn/fgwzwgk/ysqzzdgk/202004/t20200417_1811576.htm"
                target="_blank"
                rel="noreferrer"
              >
                京发改〔2015〕2131 号
              </a>
              记录 B 地块开发范围。
              <a
                href="https://ghzrzyw.beijing.gov.cn/zhengwuxinxi/zxzt/mtgfjzlcjwmcs/gztd/201912/t20191225_1470774.html"
                target="_blank"
                rel="noreferrer"
              >
                2019 年资金监管记录
              </a>
              列出三村开发补偿费。
              <a
                target="_blank"
                rel="noreferrer"
                href="https://www.bjmtg.gov.cn/mtg11J006/jggs52/202010/b272478266d14d13bcc3c99d84e8187e.shtml"
              >
                安置房清单
              </a>
              中的 601 套不用于推算石佛村旧宅户数。
            </p>
            <p>院墙、院门与房屋开口均未获分户调查图核实。导出文件区分影像轮廓和推演位置。</p>
          </div>
        </div>
      </details>
      <details className="vv-source">
        <summary>复原依据　·　34 处候选空地不代表户数，墙、门窗和通道均为推演</summary>
        <p>
          2011
          年卫星影像支持屋面位置、街巷走向和空地判读。点击“全村与分期”核对配准和原图。同一屋面可邻接多处空地。尚无逐户测绘、房屋附图、地籍界址或覆盖旧村的历史正射航片。为避免将整片山坡的坡度直接带入院内，推演模式在候选院地周围局部缓坡。院心、地坪、檐高和入院方向仅供观察。
        </p>
        <p>
          <a href="https://dp.pconline.com.cn/photo/list_2217209.html" target="_blank" rel="noreferrer">
            2011 年相册文字
          </a>
          提及青石路。主线铺装参考
          <a href="https://you.yaochufa.com/funny/v_2139" target="_blank" rel="noreferrer">
            2015 年发表的石佛村路面照片
          </a>
          ，材料范围与尺寸暂拟。门楼、石墙参考潘明率《京西古道聚落之建筑营造》第 103–105
          页的区域实例。关闭“推演细节”可查看简化体量。
        </p>
      </details>
    </section>
  )
}
