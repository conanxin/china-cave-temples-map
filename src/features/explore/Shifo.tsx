import { useEffect, useRef, useState } from 'react'
import {
  niches,
  firstView,
  type View,
  type Site,
  eras,
  lengths,
  clamp,
  privatePlates,
  frame,
} from './village'
import { stops, nearest, type Stop } from './villageStops'
import { ArchiveScene } from './ArchiveScene'
import { PlateCompare } from './PlateCompare'
import { Plate } from './ReadingDesk'
import { sources } from './reading'
import campus from './xishan/hv20-021.webp'
import gateView from './xishan/hv20-114.webp'
import sheet from './layers/vicinity.webp'
import type { renderVillage } from './villageRender'
import './shifo.css'

const captions: Record<string, string> = {
  wm69: '《门头沟文物志》第 35 页 · 千佛阁旧制与落架',
  wm70: '《门头沟文物志》第 36 页 · 戒坛大殿',
  wm71: '《门头沟文物志》第 37 页 · 戒坛三层尺寸',
  ydb333: '齐鸿浩《戒台寺的石牌坊》·《永定镇》第 327 页',
  ydb1: '《在门头沟的版图上·永定镇》封面 · 造像图，题签未标龛号',
  ...Object.fromEntries(
    [329, 330, 331, 332, 333].map((p) => [
      'ydb' + (p + 6),
      '齐鸿浩《石佛村的摩崖造像》·《永定镇》第 ' + p + ' 页',
    ]),
  ),
  bre: 'E. Bretschneider 京西山地图局部 · 图题署 1875，寺路示意',
  a22b: '北京平原及西北山地全图 · 图题署 1875，档案名标 1900，版本待核',
  a21: '《北京近傍》三家店幅 · 明治二十七年制版，西山留白处不推绘村界',
  plate11: '《门头沟文物志》彩图 4 · 戒台寺全貌',
  plate12: '《门头沟文物志》彩图 5 · 天王殿、大雄宝殿',
  wen13: '《门头沟文物志》彩图 6 · 明王殿、法均塔',
  plate72: '《门头沟文物志》第 38 页 · 戒坛远景与法均塔',
  sheet: '1957 年《北平》局部 · Shih-fo 与山口，1∶25 万',
  campus: '戒台寺远景 · Hedda Morrison，Hv20-021',
  gateView: '牌楼近景 · Hv20-114，具体坊址待核',
  ...Object.fromEntries(
    sources.filter((s) => s.book).map((s) => [s.id, s.title + '第 ' + s.printed + ' 页 · ' + s.ref]),
  ),
}
const mark = (n: number) => String(n + 1).padStart(2, '0')
export function Shifo({
  go,
  draft,
}: {
  go: (id: string) => void
  draft: (id: string, body: string) => void
}) {
  const [site, choose] = useState<Site>('street')
  const [era, setEra] = useState(2),
    [hyp, show] = useState(true)
  const [v, set] = useState(() => firstView('street'))
  const [run, play] = useState(false),
    [speed, pace] = useState(4),
    [large, enlarge] = useState(false)
  const [mode, status] = useState('正在绘制地形…')
  const [early, phase] = useState(false),
    [number, pick] = useState(2)
  const niche = niches[number - 1]
  const [plate, inspect] = useState(''),
    [gate, enter] = useState(false)
  const [images] = useState<Record<string, string>>(() => ({
    sheet,
    campus,
    gateView,
    ...privatePlates(
      JSON.parse(document.getElementById('reading-pages')?.textContent || 'null'),
      location.protocol,
    ),
  }))
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof renderVillage> | null>(null)
  const firstOnly = site === 'street' && era === 0 && early
  const sceneView = useRef({ site, era, hyp, v, firstOnly })
  const drag = useRef<{ x: number; y: number } | null>(null)
  const scene = eras[era],
    street = site === 'street',
    list = stops[site],
    end = lengths[site],
    stop = nearest(site, v.d)
  const angle = frame(site, v.d, 0, v.eye ? 7 : 18).yaw + v.yaw
  const plates = [
    ...new Set([
      ...stop.plates,
      street ? 'sheet' : 'campus',
      street ? 'diagram' : 'gateView',
      'bre',
      'a22b',
      'a21',
    ]),
  ].filter((id) => images[id])
  useEffect(() => {
    let live = true
    const el = canvas.current!
    import('./villageRender')
      .then((mod) => {
        if (!live) return
        const r = mod.renderVillage(el)
        engine.current = r
        status(r.mode)
      })
      .catch(() => {
        if (live) status('绘制失败，请重新加载页面')
      })
    return () => {
      live = false
      engine.current?.dispose()
      engine.current = null
    }
  }, [])
  useEffect(() => {
    sceneView.current = { site, era, hyp, v, firstOnly }
    engine.current?.draw(site, scene.id, hyp, v, firstOnly)
  }, [site, scene, era, hyp, v, mode, firstOnly])
  useEffect(() => {
    const ro = new ResizeObserver(() => {
      const state = sceneView.current
      engine.current?.draw(state.site, eras[state.era].id, state.hyp, state.v, state.firstOnly)
    })
    ro.observe(canvas.current!)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!run) return
    if (v.d >= end) {
      play(false)
      return
    }
    let id = 0,
      prev = performance.now()
    function tick(now: number) {
      if (now - prev < 32) {
        id = requestAnimationFrame(tick)
        return
      }
      const dt = Math.min(0.36, (now - prev) / 1000)
      prev = now
      set((p) => ({ ...p, d: clamp(p.d + dt * speed, 0, end) }))
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [run, speed, end, v.d >= end])
  useEffect(() => {
    if (plate && !dialog.current?.open) dialog.current?.showModal()
  }, [plate])
  function toggle() {
    if (!run && v.d >= end) set({ ...v, d: 0, yaw: 0 })
    play(!run)
  }
  function seek(d: number) {
    play(false)
    set((p) => ({ ...p, d: clamp(d, 0, end) }))
  }
  function jump(s: Stop) {
    play(false)
    set((p) => ({
      ...p,
      d: s.d,
      yaw: s.turn,
      tilt: p.eye ? (street ? -0.08 : -0.22) : street ? 0.52 : 0.63,
      radius: s.turn && street ? 37 : s.name === '戒台殿' ? 58 : firstView(site).radius,
    }))
  }
  function focusNiche(n: number, onlyEarly = firstOnly) {
    play(false)
    const item = niches[n - 1]
    const d = 205.25 - item.z
    const p = frame('street', d, 0, 7)
    set({ ...v, d, eye: true, yaw: Math.atan2(10 - p.x, p.z - item.z) - p.yaw, tilt: 0.11 })
    pick(n)
    if (onlyEarly && item.phase === 2) phase(false)
  }
  function view(eye: boolean) {
    set((p) => ({ ...p, eye, tilt: eye ? -0.08 : 0.49 }))
  }
  function turn(x: number, y: number) {
    set((p) => ({ ...p, yaw: p.yaw + x, tilt: clamp(p.tilt + y, p.eye ? -0.89 : 0.23, p.eye ? 0.91 : 1.43) }))
  }
  function zoom(step: number) {
    set((p) => ({ ...p, radius: clamp(p.radius + step, 22, 180) }))
  }
  function reset() {
    set((p) => ({ ...firstView(site), eye: p.eye, d: p.d, tilt: p.eye ? -0.08 : 0.49 }))
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        gate ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        plate ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as Element)?.tagName)
      )
        return
      switch (e.key.toLowerCase()) {
        case 'escape':
          enlarge(false)
          break
        case 'w':
        case 'arrowup':
          seek(v.d + (e.shiftKey ? 6 : 1.8))
          break
        case 's':
        case 'arrowdown':
          seek(v.d - (e.shiftKey ? 6 : 1.8))
          break
        case 'a':
        case 'arrowleft':
          turn(-0.1, 0)
          break
        case 'd':
        case 'arrowright':
          turn(0.1, 0)
          break
        case ' ':
          if ((e.target as Element)?.tagName === 'BUTTON') return
          toggle()
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const stamp = scene.year + ' · ' + stop.name
  return (
    <>
      {gate && <ArchiveScene back={() => enter(false)} />}
      <section
        style={gate ? { display: 'none' } : undefined}
        className={'ft-shell sf' + (large ? ' sf-wide' : '')}
      >
        <header className="ax-row ax-spread ft-header">
          <div>
            <span className="nr-meta">北京西山　/　芦潭古道</span>
            <h2>石佛村旧景</h2>
          </div>
          <div className="ax-row sf-sites">
            {(['street', 'temple'] as const).map((s, i) => (
              <button
                key={s}
                aria-pressed={site === s}
                onClick={() => {
                  if (s !== site) {
                    play(false)
                    choose(s)
                    set(firstView(s))
                  }
                }}
              >
                {['石佛村', '戒台寺'][i]}
              </button>
            ))}
            <button onClick={() => go('valley')}>2011 影像复原 ↗</button>
            <button onClick={() => go('sources')}>沿途读图 ↗</button>
            <button onClick={() => go('xishan')}>古道全线 ↗</button>
          </div>
        </header>
        <div className="sf-grid">
          <div className="sf-main">
            <div className="sf-epochs">
              {eras.map((a, i) => (
                <button
                  key={a.id}
                  aria-pressed={i === era}
                  onClick={() => {
                    setEra(i)
                    phase(false)
                  }}
                >
                  <strong>{a.year}</strong>
                  <span>{a.label}</span>
                </button>
              ))}
            </div>
            <div className="sf-stage">
              <canvas
                ref={canvas}
                tabIndex={0}
                aria-label="分期三维漫游，拖动环顾，W S 行进，A D 转向"
                data-mode={mode}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  drag.current = { x: e.clientX, y: e.clientY }
                }}
                onLostPointerCapture={() => {
                  drag.current = null
                }}
                onPointerMove={(e) => {
                  const a = drag.current
                  if (a) {
                    turn((a.x - e.clientX) * 0.006, (a.y - e.clientY) * 0.004)
                    drag.current = { x: e.clientX, y: e.clientY }
                  }
                }}
                onWheel={(e) => {
                  if (!v.eye) zoom(Math.sign(e.deltaY) * 6)
                }}
              />
              <div className="sf-badge">
                <i style={{ transform: 'rotate(' + -angle + 'rad)' }} title="北">
                  ↑
                </i>{' '}
                {street ? '石佛村' : '戒台寺'}　/　{stamp}
                {firstOnly ? ' · 一期' : ''}
              </div>
              <button className="sf-expand" onClick={() => enlarge(!large)}>
                {large ? '退出大图' : '展开画面'}
              </button>
              {!engine.current && <div className="sf-wait">{mode}</div>}
              <div className="sf-tools">
                <button aria-pressed={!v.eye} onClick={() => view(false)}>
                  俯瞰
                </button>
                <button aria-pressed={v.eye} onClick={() => view(true)}>
                  步行
                </button>
                <button onClick={reset}>朝前</button>
                {!v.eye && (
                  <>
                    <button aria-label="拉近" onClick={() => zoom(-12)}>
                      ＋
                    </button>
                    <button aria-label="拉远" onClick={() => zoom(12)}>
                      −
                    </button>
                  </>
                )}
              </div>
              <span className="sf-note">空间推演 · 非实测</span>
            </div>
            <div className="sf-console">
              <div className="sf-track">
                <button className="ax-primary" onClick={toggle}>
                  {run ? '暂停' : v.d >= end ? '重走' : '沿路行进'}
                </button>
                <button aria-label="后退" onClick={() => seek(v.d - 3)}>
                  ‹
                </button>
                <input
                  aria-label="场景里程"
                  type="range"
                  min={0}
                  max={end}
                  step="any"
                  value={v.d}
                  onChange={(e) => seek(+e.target.value)}
                />
                <button aria-label="前进" onClick={() => seek(v.d + 3)}>
                  ›
                </button>
                <small>
                  {Math.round(v.d)} / {Math.round(end)} m
                </small>
                <select aria-label="行进速度" value={speed} onChange={(e) => pace(+e.target.value)}>
                  {[1.5, 4, 9].map((n, i) => (
                    <option key={n} value={n}>
                      {['慢走', '快行', '巡览'][i]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sf-stops">
                {list.map((s, i) => (
                  <button key={s.name} aria-pressed={stop === s} onClick={() => jump(s)}>
                    <b>{mark(i)}</b>
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="ax-row ax-spread sf-help">
              <small>箭头指北　拖动环顾　W / S 进退　A / D 转向　空格暂停　·　{mode}</small>
              <small>里程为场景内距离，两段独立展示。</small>
            </div>
          </div>
          <aside className="sf-side">
            <div className="sf-story">
              <span className="nr-meta">沿线札记　/　{mark(list.indexOf(stop))}</span>
              <h3>{stop.title}</h3>
              <p>{stop.body}</p>
              <small>
                {stop.name === '造像崖'
                  ? '齐鸿浩《石佛村的摩崖造像》第 329–333 页，另见《门头沟文物志》第 214–215 页。'
                  : stop.plates
                      .map((id) => captions[id])
                      .filter(Boolean)
                      .join('　／　')}
              </small>
              {street && stop.name === '造像崖' && (
                <section className="sf-niches">
                  <b>从北向南 · 点龛号转向崖面</b>
                  <div>
                    {niches.map((f) => (
                      <button
                        key={f.n}
                        disabled={firstOnly && f.phase === 2}
                        aria-label={'查看第 ' + f.n + ' 龛'}
                        aria-pressed={number === f.n}
                        onClick={() => focusNiche(f.n)}
                      >
                        {f.n}
                      </button>
                    ))}
                  </div>
                  <span>
                    {niche.n} 号 · {niche.label} · {niche.shape}龛
                  </span>
                  <small>
                    第 {niche.phase} 期，像高 {niche.cm.join(' / ')} 厘米。见《永定镇》第 {niche.page} 页。
                  </small>
                  <label>
                    <input
                      type="checkbox"
                      checked={firstOnly}
                      onChange={(e) => {
                        const on = e.target.checked
                        phase(on)
                        if (on) {
                          setEra(0)
                          focusNiche(6, true)
                        }
                      }}
                    />
                    只看明代第一期七龛
                  </label>
                </section>
              )}
              <div className="sf-limit">
                <b>
                  {scene.year} · {scene.label}
                </b>
                <p>{scene[site]}</p>
                <small>{stop.limit}</small>
              </div>
              <label>
                <input type="checkbox" checked={hyp} onChange={(e) => show(e.target.checked)} />
                显示推测建筑和细部
              </label>
            </div>
            <div className="sf-library">
              <div className="ax-row sf-matches">
                <button
                  className="sf-match"
                  onClick={() => {
                    play(false)
                    inspect('compare')
                  }}
                >
                  {images.pair114 ? '老照片叠合 · 三组对照' : '牌楼旧照 · 三个视角'} ↗
                </button>
                <button
                  onClick={() => {
                    play(false)
                    enter(true)
                  }}
                >
                  走进牌楼
                </button>
              </div>
              <div className="ax-row ax-spread">
                <b>对照图版</b>
                <small>点击放大 · {plates.length} 幅</small>
              </div>
              <div className="sf-shelf">
                {plates.map((id) => (
                  <button
                    key={id}
                    title={captions[id]}
                    onClick={() => {
                      play(false)
                      inspect(id)
                    }}
                  >
                    <img alt={captions[id]} src={images[id]} />
                  </button>
                ))}
              </div>
              <details className="sf-atlas">
                <summary>旧图里的两座寺</summary>
                <p>
                  Bretschneider 的京西旧图上，可以沿线对读潭柘寺、戒台寺和灰厂方向。图题署 1875，档案名标
                  1900，刊次待核。再看 1957 年《北平》里的 Shih-fo，辨认聚落与山口的关系。
                </p>
                <small>《北京近傍》三家店幅在西山一带有大片留白。旧图提供区域线索，未用于逐院定位。</small>
              </details>
              <button
                className="sf-draft"
                onClick={() =>
                  draft(
                    'H',
                    [
                      '【石佛村分期漫游】' + stamp,
                      stop.body,
                      stop.name === '造像崖'
                        ? niche.n +
                          ' 号 · ' +
                          niche.label +
                          '，像高 ' +
                          niche.cm.join('/') +
                          ' 厘米，见《永定镇》第 ' +
                          niche.page +
                          ' 页。'
                        : '',
                      scene[site],
                      stop.plates.map((id) => captions[id]).join(' / '),
                      '待核　' + stop.limit,
                    ].join('\n'),
                  )
                }
              >
                把这一处记入手记草稿 →
              </button>
              <small>
                现代地表采用 Copernicus GLO‑30，谷底局部整平。以{' '}
                <a href="https://www.openstreetmap.org/way/896452719" target="_blank" rel="noreferrer">
                  © OpenStreetMap 贡献者
                </a>{' '}
                的道路与建筑为参照。图像来自地方文献、AMS 及{' '}
                <a href="https://www.hpcbristol.sjtu.edu.cn/visual/Hv20-021" target="_blank" rel="noreferrer">
                  Historical Photographs of China
                </a>
                。
              </small>
            </div>
          </aside>
        </div>
        <dialog className="sf-dialog" ref={dialog} onClose={() => inspect('')}>
          {plate && (
            <>
              <div className="ax-row ax-spread">
                <b>{plate === 'compare' ? '戒台寺牌楼 · 影像对读' : captions[plate]}</b>
                <button onClick={() => dialog.current?.close()}>关闭图版</button>
              </div>
              {plate === 'compare' ? (
                <PlateCompare images={images} />
              ) : (
                <>
                  <Plate
                    key={plate}
                    title={captions[plate]}
                    url={images[plate]}
                    rotate={plate === 'diagram'}
                  />
                  <div className="ax-row">
                    {plates.map((id, i) => (
                      <button
                        key={id}
                        aria-pressed={plate === id}
                        aria-label={captions[id]}
                        onClick={() => inspect(id)}
                      >
                        {mark(i)}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </dialog>
      </section>
    </>
  )
}
