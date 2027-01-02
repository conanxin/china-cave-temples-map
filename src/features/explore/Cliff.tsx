import { useRef, useState, useEffect } from 'react'
import {
  bridge,
  band,
  margin,
  track,
  stations,
  crossD,
  walkFrame,
  streetHeading,
  crossingTurn,
  locate,
  bedFrame,
  bedLength,
  spatialFile,
  samples,
  sections,
  angle,
  span,
  tie,
  bandDist,
  fitError,
  survey,
  photo2016,
  photo2015,
  reports,
} from './cliff.ts'
import { ValleyMap } from './ValleyMap.tsx'
import { worldAt, type Pt } from './valley.ts'
import { clamp } from './village.ts'
import { jsonFile } from './sight.ts'
import { Banks } from './Banks.tsx'
import './cliff.css'

const photos = import.meta.glob('./ravine/*.webp', { eager: true, import: 'default' }) as Record<
  string,
  string
>
const photo = (key: string) => photos['./ravine/' + key + '.webp']
const documents: { key: string; name: string; caption: string; marks: [number, number, string][] }[] = [
  {
    key: 'a15',
    name: '桥洞与沟岸',
    caption: '由沟侧看，拱洞在白栏下方。路在画面左，右侧砌岸与崖壁相接。先辨方向，再看桥洞大小。',
    marks: [
      [31, 73, '拱洞'],
      [37, 53, '亭'],
      [73, 23, '岩壁'],
    ],
  },
  {
    key: 'a11',
    name: '过桥正面',
    caption: '白栏通到院门，圆雕立佛在正前方，左侧有亭。立佛与崖面十六龛分开登记。',
    marks: [
      [39, 84, '桥面'],
      [51, 71, '立佛'],
      [27, 48, '亭'],
      [38, 29, '崖面'],
    ],
  },
  {
    key: 'a10',
    name: '桥旁残碑',
    caption:
      '右起首列可读到“重修于公元二〇一一年”。缺字处不补。碑文没有给出施工月份，2 月影像拍摄时工程进度未知。',
    marks: [[69, 58, '重修纪年']],
  },
  {
    key: 'a12',
    name: '崖壁与立佛',
    caption: '对照上方岩缝、下方并列三龛和崖脚立佛。中间一组可与 2015 年的侧视照片对读。',
    marks: [
      [49, 44, '上层'],
      [47, 52, '并列三龛'],
      [80, 89, '立佛'],
    ],
  },
  {
    key: 'j6',
    name: '第 2 至 5 龛',
    caption:
      '按齐鸿浩报告图三、图四的文字试读。第 2 龛一佛二菩萨，第 3 龛切入上方第 4、5 龛。标号指向候选对应，尚无崖面测点。',
    marks: [
      [32, 77, '2'],
      [61, 65, '3'],
      [71, 51, '4'],
      [51, 49, '5'],
    ],
  },
  {
    key: 'j8',
    name: '转折处',
    caption: '左侧下排三龛与右侧单龛分属不同岩面。中间有巨石与裂隙，不能把整崖校正成一个平面。',
    marks: [
      [22, 50, '三龛'],
      [54, 57, '裂隙'],
      [86, 63, '单龛'],
    ],
  },
  {
    key: 'j5',
    name: '上下叠龛',
    caption: '灌木遮挡下排右端。与 2016 年正面图对照上方圆龛、下方拱形龛口和右侧斜裂隙，保持缺失区域留空。',
    marks: [
      [45, 28, '上层'],
      [46, 64, '下排'],
    ],
  },
]
const tabs = ['沿路漫游', '三期对读', '卫星复核', '照片与报告']
const deg = (n: number) => (((((n * 180) / Math.PI) % 360) + 360) % 360).toFixed(1)
const human = (n: number) => n.toFixed(1)
const make = (d: number) => ({ d, pan: 0, pitch: 0, eye: true, side: false })
type Frame = ReturnType<typeof make>
function pose(state: Frame) {
  const f = state.side ? bedFrame(state.d) : walkFrame(state.d)
  return { ...f, yaw: f.yaw + state.pan, tilt: clamp(f.tilt + state.pitch, -1.23, 1.13) }
}
function drawPlan(ctx: CanvasRenderingContext2D, zoom: number) {
  const line = (pts: Pt[], color: string, dash = false) => {
    ctx.beginPath()
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.setLineDash(dash ? [6 / zoom, 4 / zoom] : [])
    ctx.lineWidth = 5 / zoom
    ctx.strokeStyle = '#2b241b88'
    ctx.stroke()
    ctx.lineWidth = 2.5 / zoom
    ctx.strokeStyle = color
    ctx.stroke()
    ctx.setLineDash([])
  }
  line(band, '#ff905e', true)
  line(margin, '#eae1ff', true)
  line(bridge, '#72ffff')
  for (const pt of bridge) {
    ctx.beginPath()
    ctx.arc(pt[0], pt[1], 4 / zoom, 0, Math.PI * 2)
    ctx.fillStyle = '#72ffff'
    ctx.fill()
  }
}
function plates() {
  return (
    <>
      <p>
        <a href={survey} target="_blank" rel="noreferrer">
          齐鸿浩《石佛村摩崖造像调查报告》 ↗
        </a>{' '}
        按村东崖壁、自北向南十六龛十八尊编号。游记的方向和计数有出入，模型采用调查报告的坐东朝西。
      </p>
      <p>
        <a href={reports[0]} target="_blank" rel="noreferrer">
          2004 年挖桥的后续记述 ↗
        </a>{' '}
        说桥离崖约 3 米。
        <a href={reports[1]} target="_blank" rel="noreferrer">
          当年 9 月报道 ↗
        </a>{' '}
        中离崖约 3 米的是出土石块，该石块距桥十多米。两个距离的起点不同。
      </p>
      <p>
        《京西古道》第 43 页依次记入村小桥、两株古槐和铺石路。桥碑可辨 2011
        年重修。文中小桥、出土旧桥与照片中的桥能否对上，还缺旧桥台或古槐位置。
      </p>
    </>
  )
}
export function Cliff({ go }: { go: (code: string) => void }) {
  const [frame, set] = useState(() => make(crossD)),
    [tab, mode] = useState(0),
    [late, era] = useState(true)
  const [playing, roll] = useState(false),
    [speed, pace] = useState(1.65),
    [split, slide] = useState(50),
    [lines, ink] = useState(true)
  const [index, pick] = useState(1),
    [labels, tags] = useState(true),
    [roof, select] = useState('R086')
  const [loaded, ready] = useState('载入三维…')
  const [wide, expand] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null),
    drag = useRef<Pt | null>(null),
    keys = useRef(new Set<string>())
  const engine = useRef<ReturnType<typeof import('./villageRender.ts').renderVillage> | null>(null)
  const [light, sun] = useState(1),
    [sway, bob] = useState(false)
  const limit = frame.side ? bedLength : track.total
  const current = useRef({ frame, late, light, sway }),
    [moving, move] = useState(false)
  const now = pose(frame),
    station = frame.side
      ? {
          name: frame.d < 5.36 ? '南侧沟底' : frame.d <= 8.64 ? '拱顶下方' : '北侧沟底',
          photo: 0,
          note: '朝北偏西沿沟底看拱圈和两岸。独立的 14 米虚拟剖面，未考证当年通行条件。洞高、沟深和桥宽均为推演。',
        }
      : stations.reduce((a, b) => (Math.abs(a.d - frame.d) < Math.abs(b.d - frame.d) ? a : b)),
    doc = documents[index]
  const stop = () => {
    keys.current.clear()
    move(false)
    roll(false)
  }
  function seek(d: number) {
    stop()
    set(make(clamp(d, 0, track.total)))
  }
  function scrub(d: number) {
    stop()
    set((s) => ({ ...s, d: clamp(d, 0, limit) }))
  }
  function change(n: number) {
    stop()
    expand(false)
    mode(n)
  }
  function draw() {
    const { frame, late } = current.current
    const p = pose(frame)
    engine.current?.draw('street', late ? 'relocated' : 'occupied', true, {
      d: frame.d,
      yaw: p.yaw,
      tilt: frame.eye ? p.tilt : 1.13,
      eye: frame.eye,
      radius: 45,
    })
  }
  useEffect(() => {
    let disposed = false
    const el = canvas.current!,
      observer = new ResizeObserver(() => {
        if (el.clientWidth) draw()
      })
    Promise.all([import('./villageRender.ts'), import('./cliffModel.ts')])
      .then(([{ renderVillage }, m]) => {
        if (disposed) return
        const e = renderVillage(el, {
          model: (era) => m.gorgeModel(era === 'relocated'),
          decorate: (scene) => m.photoFaces(scene, [photo('j6'), photo('a12')], draw),
          marker: () => null,
          walk: () => {
            const s = current.current
            return {
              height: 1.63 + (s.sway ? 0.024 * Math.sin((s.frame.d * Math.PI * 2) / 0.76) : 0),
              fov: 68,
              light: s.light,
            }
          },
          pose: () => ({ ...worldAt(pose(current.current.frame).p), yaw: 0 }),
          elevation: (x, z) => m.eyeLevel(x, z, current.current.late, current.current.frame.side),
        })
        engine.current = e
        observer.observe(el)
        el.dataset.mode = e.mode
        ready(e.mode)
        draw()
      })
      .catch(() => {
        if (!disposed) ready('三维加载失败，可切换卫星与照片页')
      })
    return () => {
      disposed = true
      observer.disconnect()
      engine.current?.dispose()
      engine.current = null
    }
  }, [])
  useEffect(() => {
    current.current = { frame, late, light, sway }
    if (!tab) draw()
  }, [frame, late, tab, light, sway])
  useEffect(() => {
    if (tab) return
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        expand(false)
        stop()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.matches('input,select,textarea'))
        return
      const k = e.key.toLowerCase()
      if (['w', 's', 'a', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault()
        keys.current.add(k)
        move(true)
        roll(false)
      }
    }
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.key.toLowerCase())
      move(keys.current.size > 0)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', stop)
    }
  }, [tab])
  useEffect(() => {
    if (tab || (!moving && !playing)) return
    let raf = 0,
      prev = performance.now()
    function advance(t: number) {
      const dt = Math.min(0.16, (t - prev) / 1000)
      prev = t
      const on = (a: string, b: string) => Number(keys.current.has(a) || keys.current.has(b))
      const direction = playing ? 1 : on('w', 'arrowup') - on('s', 'arrowdown')
      const turn = on('d', 'arrowright') - on('a', 'arrowleft')
      set((s) => ({
        ...s,
        d: clamp(s.d + dt * speed * direction, 0, s.side ? bedLength : track.total),

        pan: s.pan + turn * dt * 1.53,
      }))
      raf = requestAnimationFrame(advance)
    }
    raf = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(raf)
  }, [tab, moving, playing, speed])
  useEffect(() => {
    if (frame.d >= limit && playing) roll(false)
  }, [frame.d, playing, limit])
  const map = (full: boolean) => (
    <ValleyMap
      key={full ? 'whole' : 'small'}
      here={now.p}
      yaw={now.yaw}
      overlay={drawPlan}
      initialZoom={full ? 5.25 : 3.45}
      route={0}
      weak
      selected={full ? roof : ''}
      split={full ? split : late ? 100 : 0}
      points={false}
      registered
      outlines={full ? lines : true}
      onPick={(p) => {
        const hit = locate(track.path, p)
        seek(hit.d)
      }}
    />
  )
  return (
    <section className={'ft-shell rv' + (wide ? ' rv-wide' : '')}>
      <header className="ax-row ax-spread ft-header">
        <div>
          <span className="nr-meta">北京西山　/　石佛村　·　芦潭古道</span>
          <h2>过桥看龛</h2>
        </div>
        <nav className="ax-row">
          {tabs.map((t, i) => (
            <button key={t} aria-pressed={tab === i} onClick={() => change(i)}>
              {t}
            </button>
          ))}
        </nav>
        <div className="ax-row">
          <button onClick={() => go('sight')}>牌坊两面 ↗</button>
          <button onClick={() => go('courts')}>逐屋漫游 ↗</button>
        </div>
      </header>
      <div className="rv-grid" hidden={tab !== 0}>
        <div className="rv-main">
          <div className="vv-scene">
            <canvas
              ref={canvas}
              aria-label="从村街过桥看龛，拖动环视"
              tabIndex={0}
              onPointerDown={(e) => {
                drag.current = [e.clientX, e.clientY, frame.pan, frame.pitch]
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => {
                const a = drag.current
                if (a)
                  set((s) => ({
                    ...s,
                    pan: a[2] + (e.clientX - a[0]) * 0.006,
                    pitch: clamp(a[3] + (e.clientY - a[1]) * 0.005, -1.4, 1.6),
                  }))
              }}
              onLostPointerCapture={() => (drag.current = null)}
            />
            <div className="rv-badge">
              {late ? '2016 · 修后示意' : '2011 · 桥形推测'}　/　{station.name}
            </div>
            <div className="rv-right ax-row">
              <button
                onClick={() => {
                  stop()
                  era(!late)
                }}
              >
                看 {late ? '2011' : '2016'}
              </button>
              <button onClick={() => set((s) => ({ ...s, eye: !s.eye }))}>
                {frame.eye ? '俯瞰' : '人视'}
              </button>
              <button onClick={() => expand(!wide)}>{wide ? '收起' : '大屏'}</button>
            </div>
            <div className="rv-left ax-row">
              <button onClick={() => scrub(frame.d - 2)}>退 2 m</button>
              <button onClick={() => scrub(frame.d + 2)}>进 2 m</button>
              <button onClick={() => set((s) => ({ ...s, pan: 0, pitch: 0, eye: true }))}>回正</button>
            </div>
            <div className="rv-bearing">
              {deg(now.yaw)}°　{human(frame.d) + ' m'}
            </div>
            {loaded.includes('失败') && <div className="rv-fail">{loaded}</div>}
          </div>
          <div className="rv-control">
            <button
              className="ax-primary"
              onClick={() => {
                if (frame.d >= limit) set({ ...make(0), side: frame.side })
                roll(!playing)
              }}
            >
              {playing ? '暂停' : frame.d >= limit ? '重新走' : '自动行进'}
            </button>
            <input
              aria-label="路线进度"
              type="range"
              min="0"
              max={limit}
              step="any"
              value={frame.d}
              onChange={(e) => scrub(+e.target.value)}
            />
            <select aria-label="速度" value={speed} onChange={(e) => pace(+e.target.value)}>
              <option value={1.65}>步行</option>
              <option value={3.4}>快走</option>
              <option value={7}>巡览</option>
            </select>
          </div>
          <div className="ax-row rv-lights">
            <div className="ax-row">
              {['晨光', '正午', '斜阳'].map((l, i) => (
                <button key={l} aria-pressed={light === i} onClick={() => sun(i)}>
                  {l}
                </button>
              ))}
            </div>
            <button aria-pressed={sway} onClick={() => bob(!sway)}>
              步幅起伏
            </button>
            <button
              onClick={() => {
                stop()
                set({ ...make(frame.side ? stations[2].d : 0), side: !frame.side })
              }}
            >
              {frame.side ? '返回街上' : '沟底穿行'}
            </button>
          </div>
        </div>
        <aside className="rv-side">
          {map(false)}
          <article>
            <div className="ax-row ax-spread">
              <h3>{station.name}</h3>
              <button
                onClick={() => {
                  stop()
                  set({ ...make(frame.side ? stations[2].d : 0), side: !frame.side })
                }}
              >
                {frame.side ? '回到沟边' : '看桥洞'}
              </button>
              <button onClick={() => change(2)}>查卫星图 ↗</button>
            </div>
            <p>{station.note}</p>
            <button
              className="rv-photo"
              onClick={() => {
                pick(station.photo)
                change(3)
              }}
            >
              <img src={photo(documents[station.photo].key)} alt="" />
              <span>{documents[station.photo].name}　·　查看照片 ↗</span>
            </button>
          </article>
        </aside>
      </div>
      {tab === 0 && (
        <>
          <div className="rv-stops">
            {stations.map((s) => (
              <button key={s.name} aria-pressed={s === station} onClick={() => seek(s.d)}>
                {s.name}
              </button>
            ))}
          </div>
          <small>
            {loaded}　·　W / S 沿线进退，A / D 或拖动环视。街上 {human(track.total)} m，含过桥往返。另设 14 m
            沟内观察线。桥、崖面和入院线为推演，龛面借用 2015、2016 年照片，未测绘。
            {late ? '搬迁后仍以旧院号定位。' : '保留旧村街巷，省去晚期亭栏。'}
          </small>
        </>
      )}
      {tab === 1 && (
        <Banks
          walk={() => {
            change(0)
            set({ ...make(0), side: true })
          }}
        />
      )}
      {tab === 2 && (
        <div className="rv-grid">
          <div className="rv-main">
            {map(true)}
            <div className="rv-control">
              <button onClick={() => slide(0)}>只看 2011</button>
              <input
                aria-label="两期影像卷帘"
                type="range"
                min="0"
                max="100"
                value={split}
                onChange={(e) => slide(+e.target.value)}
              />
              <button onClick={() => slide(100)}>只看 2016</button>
            </div>
            <div className="ax-row ax-spread rv-legend">
              <span>金 · 原街线　橙 · 浅色带　青 · 跨沟线　白虚线 · 阴影边</span>
              <button onClick={() => ink(!lines)}>{lines ? '隐藏标绘' : '显示标绘'}</button>
              <button
                onClick={() => {
                  slide(50)
                  seek(crossD)
                }}
              >
                回到桥头
              </button>
            </div>
          </div>
          <aside className="rv-side">
            <article>
              <span className="nr-meta">2011.02.01　/　2016.10.31</span>
              <h3>桥口和街线能对上吗？</h3>
              <p>
                青线取自 2016 年疑似过沟段，方向约 {deg(angle)}°，图上折算 {human(span)} m。西端距原街线{' '}
                {human(tie.offset)} m，距 2011 年浅色带 {human(bandDist[0])} m。七点配准均方根误差{' '}
                {human(fitError)} m，不能据此认定原桥台。
              </p>
              <p>
                桥口前后各取 10 米，村街往北的方位角为 {deg(streetHeading)}°。从这条街转向崖壁，需右转约{' '}
                {deg(crossingTurn)}°。漫游按支路处理，古道是否在此过沟仍待核实。
              </p>
              <div className="ax-row">
                <button
                  onClick={() => {
                    seek(crossD)
                    change(0)
                  }}
                >
                  站到桥头
                </button>
                <button onClick={() => jsonFile('石佛村_桥崖复核', { ...spatialFile(), sections })}>
                  导出空间数据
                </button>
              </div>
              <h3>路西屋面与两条线的间距</h3>
              <small>单位为米。点屋号看位置，星号表示原标注待核。</small>
              <table>
                <thead>
                  <tr>
                    <th>屋面</th>
                    <th>原街线</th>
                    <th>浅色带</th>
                  </tr>
                </thead>
                <tbody>
                  {samples.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <button
                          aria-pressed={roof === r.id}
                          onClick={() => {
                            select(r.id)
                            ink(true)
                            seek(locate(track.path, r.ring[0]).d)
                          }}
                        >
                          {r.id}
                          {r.weak ? ' *' : ''}
                        </button>
                      </td>
                      <td>{human(r.road)}</td>
                      <td>{human(r.band)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>两条线都避开六处候选屋面。浅色带也可能来自沟岸或铺装边缘。保留原街线，两侧院界未改动。</p>
              <details>
                <summary>查看 13 条东西向断面</summary>
                <small>
                  正值代表浅色带在原线以东。灰度分别读取两线附近的 2011 年图像，亮度不能确定用途。
                </small>
                <table>
                  <thead>
                    <tr>
                      <th>图上行</th>
                      <th>东偏 m</th>
                      <th>原线灰度</th>
                      <th>带上灰度</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sections.map((s) => (
                      <tr key={s.y}>
                        <td>{s.y}</td>
                        <td>{human(s.shift)}</td>
                        <td>{s.onRoad[0]}</td>
                        <td>{s.onBand[0]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </article>
          </aside>
        </div>
      )}
      {tab === 3 && (
        <div className="rv-grid">
          <div className="rv-main">
            <div className="rv-plate">
              <div key={doc.key}>
                <img src={photo(doc.key)} alt={doc.name} />
                {labels &&
                  doc.marks.map(([x, y, n]) => (
                    <b style={{ top: y + '%', left: x + '%' }} key={n}>
                      {n}
                    </b>
                  ))}
              </div>
            </div>
            <div className="rv-docs">
              {documents.map((d, i) => (
                <button key={d.key} aria-pressed={i === index} onClick={() => pick(i)}>
                  <img src={photo(d.key)} alt="" />
                  {d.name}
                </button>
              ))}
            </div>
          </div>
          <aside className="rv-side">
            <article>
              <a href={doc.key.startsWith('a') ? photo2016 : photo2015} target="_blank" rel="noreferrer">
                {doc.key.startsWith('a') ? '2016 年 3 月行记' : '2015 年 7 月游记'} ↗
              </a>
              <h3>{doc.name}</h3>
              <p>{doc.caption}</p>
              <div className="ax-row">
                <button onClick={() => tags(!labels)}>{labels ? '隐藏标记' : '显示标记'}</button>
                <button
                  onClick={() => {
                    if (!index) set({ ...make(0), side: true })
                    else seek(stations[[2, 3, 4, 5, 5, 5, 5][index]].d)
                    change(0)
                  }}
                >
                  到模型对读
                </button>
              </div>
              {plates()}
            </article>
          </aside>
        </div>
      )}
    </section>
  )
}
