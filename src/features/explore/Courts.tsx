import { useRef, useState, useEffect } from 'react'
import { ValleyMap } from './ValleyMap.tsx'
import { advance, byPoint, courtFeatures, courts, onLane, openGround, orient } from './courtPlan.ts'
import { distance, worldAt, routes, ll, type Pt } from './valley.ts'
import { clamp } from './village.ts'
import './valley.css'
import './courts.css'

function station(index: number, d = 0) {
  const c = courts[index]
  return {
    index,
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
function download() {
  const a = document.createElement('a')
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(courtFeatures(), null, 2)], { type: 'application/geo+json' }),
  )
  a.href = url
  a.download = '石佛村_候选院地与推演通道_v013.geojson'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
const movement = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']
export function Courts({
  go,
  draft,
}: {
  go: (code: string) => void
  draft: (code: string, text: string) => void
}) {
  const [v, set] = useState(() => station(7))
  const c = courts[v.index]
  const [details, toggle] = useState(true),
    [lines, trace] = useState(true),
    [wide, expand] = useState(false)
  const [mode, status] = useState('载入三维…')
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof import('./villageRender.ts').renderVillage> | null>(null)
  const current = useRef({ v, details }),
    drag = useRef<Pt | null>(null)
  const held = useRef(new Set<string>()),
    [active, move] = useState(false)
  const names = c.houses.map((r) => r.id + (r.weak ? '?' : '')).join(' · ')
  function paint() {
    const { v, details } = current.current
    engine.current?.draw(
      'street',
      'occupied',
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
          model: () => valleyModel(false, true, current.current.details),
          pose: () => ({ ...worldAt(current.current.v.p), yaw: 0 }),
          marker: () => null,
          elevation: (x, z) => (current.current.details ? gradedTerrain(x, z) : terrain(x, z)),
          walk: () => ({ height: 1.63 + 0.025 * Math.sin(current.current.v.steps * 8.25), fov: 72 }),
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
    current.current = { v, details }
    paint()
  }, [v, details])
  function press(key: string) {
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
    if (!v.running && !active) return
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
        if (s.running) {
          const c = courts[s.index],
            d = Math.min(c.total, s.d + dt * 2.15)
          return { ...s, p: onLane(c, d), d, steps: d, yaw: orient(c, d), running: d < c.total }
        }
        if (!forward && !side && !turn) return s
        const yaw = s.yaw + turn
        const p = forward || side ? advance(s.p, yaw + Math.atan2(side, forward), stride, details) : s.p
        return { ...s, p, yaw, free: s.free || p !== s.p, steps: s.steps + distance(p, s.p) }
      })
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [active, v.running, details])
  function choose(i: number) {
    set(station((i + courts.length) % courts.length))
  }
  function seek(d: number) {
    set({ ...station(c.index, d), eye: v.eye })
  }
  function play() {
    const reset = v.free || v.d >= c.total
    set({ ...(reset ? station(c.index) : v), running: !v.running, eye: true, tilt: 0.045 })
  }
  const allowed = !!c.total && details
  return (
    <section className={'ft-shell vv ct' + (wide ? ' vv-wide' : '')}>
      <header className="ax-row ax-spread ft-header">
        <div>
          <span className="nr-meta">北京西山　/　石佛村　·　2011 年 2 月</span>
          <h2>
            由街入院　<span>旧村步行</span>
          </h2>
        </div>
        <div className="ax-row">
          <button onClick={() => go('valley')}>全村与分期 ↗</button>
          <button onClick={() => go('shifo')}>旧志与戒台寺 ↗</button>
        </div>
      </header>
      <div className="vv-layout">
        <div className="vv-scene">
          <canvas
            ref={canvas}
            aria-label="第一人称院落漫游，拖动观察，WASD 步行"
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
          <div className="vv-badge">
            <b>{c.id}</b>　
            {v.free ? '自由步行' : !c.total || v.d >= c.total ? '院心' : v.d === 0 ? '巷口' : '入院途中'}　·　
            {details ? '推演' : '体量'}
          </div>
          <div className="ax-row vv-full">
            <button onClick={() => set({ ...v, eye: !v.eye, tilt: 0.035 })}>{v.eye ? '俯瞰' : '人视'}</button>
            <button onClick={() => expand(!wide)}>{wide ? '收起' : '大屏'}</button>
          </div>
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
          <ValleyMap
            key={c.id}
            here={v.p}
            yaw={v.yaw}
            route={c.street.index}
            weak
            selected={c.id}
            split={0}
            points={false}
            registered
            outlines={lines}
            court={c}
            detail={details}
            onPick={(p) => choose(byPoint(p).index)}
          />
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
                    set(!details && !openGround(v.p) ? station(c.index) : { ...v, running: false })
                  }}
                />
                推演细节
              </label>
              <span>第 {c.index + 1} / 34 院</span>
            </div>
            <div className="ct-key">
              {lines
                ? details
                  ? '黄 · 邻近屋面　绿 · 院地　橙 · 墙　红 · 门　青 · 路线'
                  : '黄 · 邻近屋面　绿 · 候选院地'
                : '2011 年 2 月 1 日　·　WorldView-2'}
            </div>
            <div className="vv-note">
              <b>
                {c.id}　候选空地约 {Math.round(c.area)} m²
              </b>
              　{names}
              {c.houses.some((r) => r.weak) && '（? 待核）'}
              <br />
              {!c.total
                ? '屋面围合，入口不明。仅提供院心观察点。'
                : !details
                  ? '已隐藏墙、门窗和模拟路线，可自由步行。'
                  : '模拟 ' +
                    c.walls.length +
                    ' 段墙 · ' +
                    (c.gate.length ? '设一处示意门洞' : '入口留空') +
                    '。点击影像切换附近院落。'}
            </div>
          </div>
        </aside>
      </div>
      <div className="vv-transit ct-transit">
        <button className="ct-play" disabled={!allowed} onClick={play}>
          {v.running ? '暂停步行' : v.free || (v.d >= c.total && c.total) ? '重新入院' : '由街入院'}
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
      <footer className="ax-row ax-spread">
        <small>
          {mode}　·　拖动环视，W / S 进退，A / D 平移，方向键转向，按住 Shift 快走。手机可长按箭头。
        </small>
        <div className="ax-row">
          <button onClick={download}>导出院落 GeoJSON</button>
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
                  '待核　院墙、门向与门窗位置',
                ].join('\n'),
              )
            }
          >
            记录疑点
          </button>
        </div>
      </footer>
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
