import { useEffect, useRef, useState } from 'react'
import front from './film/DS1101-1069DF097.jpg'
import aft from './film/DS1101-1069DA103.jpg'
import slope from './film/slope.png'
import {
  baseline,
  checks,
  closure,
  cx,
  cy,
  errors,
  film,
  gap,
  height,
  mx,
  my,
  pairs,
  pairsCsv,
  warp,
  width,
} from './film.ts'
import { frames1967 } from './courtReview.ts'
import { clamp } from './village.ts'
import './film.css'

const modes = ['双片卷帘', '红青叠色', '山脊比对']
const initial = { x: cx, y: cy - 7, z: 1 }
function surface(w = width, h = height) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}
async function makeLayers() {
  const [f, a, s] = await Promise.all(
    [front, aft, slope].map(async (src) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const c = surface()
      c.drawImage(img, src === slope ? 640 : 0, 0)
      return c
    }),
  )
  const adjusted = surface()
  const raw = warp(a.getImageData(0, 0, width, height).data)
  adjusted.putImageData(new ImageData(raw, width, height), 0, 0)
  const red = surface()
  const rgba = f.getImageData(0, 0, width, height).data
  for (let i = 0; i < raw.length; i += 4) raw[i] = rgba[i]
  red.putImageData(new ImageData(raw, width, height), 0, 0)
  return { f, a, s, adjusted, red }
}
function saveCsv() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([pairsCsv()], { type: 'text/csv;charset=utf-8' }))
  a.download = '19670920-DF097-DA103.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
}
export function Corona({ go }: { go: (s: string) => void }) {
  const layer = useRef<Awaited<ReturnType<typeof makeLayers>> | null>(null)
  const screen = useRef<HTMLCanvasElement>(null)
  const [ready, status] = useState('载入胶片…')
  const [w, resize] = useState(960)
  const [mode, switchMode] = useState(0)
  const [mix, slide] = useState(48)
  const [aligned, align] = useState(true)
  const [marked, mark] = useState(true)
  const [dots, show] = useState(false)
  const [selected, pick] = useState<(typeof pairs)[number]>()
  const [focus, move] = useState(initial)
  const drag = useRef<number[] | null>(null)
  const scale = Math.max(w / 186, 3.52) * focus.z
  const h = Math.round(Math.min(456, Math.max(272, w * 0.425)))
  const ww = w / scale,
    hh = h / scale
  const left = clamp(focus.x - ww / 2, 0, width - ww)
  const top = clamp(focus.y - hh / 2, 0, height - hh)
  function home() {
    move(initial)
    pick(undefined)
  }
  useEffect(() => {
    let alive = true
    const el = screen.current!
    const ro = new ResizeObserver(() => resize(el.clientWidth || 960))
    ro.observe(el)
    makeLayers()
      .then((l) => {
        if (alive) {
          layer.current = l
          status('')
        }
      })
      .catch(() => {
        if (alive) status('胶片载入失败，请刷新重试。')
      })
    return () => {
      ro.disconnect()
      alive = false
    }
  }, [])
  useEffect(() => {
    const el = screen.current!,
      l = layer.current
    if (!l) return
    const d = Math.min(2, window.devicePixelRatio || 1)
    el.width = Math.round(w * d)
    el.height = Math.round(h * d)
    const ctx = el.getContext('2d')!
    ctx.scale(d, d)
    ctx.fillStyle = '#152e2c'
    ctx.fillRect(0, 0, w, h)
    function draw(c: CanvasRenderingContext2D) {
      ctx.drawImage(c.canvas, left, top, ww, hh, 0, 0, w, h)
    }
    const cut = (w * mix) / 100
    if (mode === 1) draw(l.red)
    else {
      draw(l.f)
      ctx.save()
      ctx.beginPath()
      ctx.rect(cut, 0, w - cut, h)
      ctx.clip()
      ctx.fillRect(0, 0, w, h)
      draw(mode === 2 ? l.s : aligned ? l.adjusted : l.a)
      ctx.restore()
      ctx.fillStyle = '#fff8d6'
      ctx.fillRect(cut - 1, 0, 2, h)
    }
    if (dots) {
      for (const p of pairs) {
        const x = (p.x - left) * scale,
          y = (p.y - top) * scale
        if (x < 0 || x > w || y < 0 || y > h) continue
        ctx.strokeStyle = '#112d2d'
        ctx.fillStyle = p.check ? '#ffc178' : '#8bfff0'
        ctx.beginPath()
        ctx.arc(x, y, p.check ? 4.2 : 3.2, 0, 7)
        ctx.fill()
        ctx.stroke()
        if (selected === p) {
          ctx.beginPath()
          ctx.arc(x, y, 10, 0, 7)
          ctx.strokeStyle = 'white'
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.lineWidth = 1
        }
      }
    }
    if (marked) {
      const x = (cx - left) * scale,
        y = (cy - top) * scale
      const a = (mx - left) * scale,
        b = (my - top) * scale
      ctx.save()
      ctx.lineWidth = 1.6
      ctx.shadowColor = '#000'
      ctx.shadowBlur = 3
      ctx.strokeStyle = '#ffcf94'
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(a, b)
      ctx.lineTo(x, y)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.strokeRect(a - 6, b - 6, 12, 12)
      ctx.strokeStyle = '#a4ffef'
      ctx.beginPath()
      ctx.arc(x, y, 13, 0, 7)
      ctx.stroke()
      ctx.font = '600 13px system-ui'
      ctx.fillStyle = '#ffdcad'
      ctx.textAlign = 'right'
      ctx.fillText('目录', a - 10, b - 10)
      ctx.fillStyle = '#acffef'
      ctx.textAlign = x > w - 113 ? 'right' : 'left'
      ctx.fillText('石佛村附近', x + (x > w - 113 ? -14 : 14), y + 24)
      ctx.restore()
    }
    el.dataset.ready = 'yes'
  }, [left, top, ww, hh, ready, w, h, scale, mix, mode, aligned, marked, dots, selected])
  function jump(x: number, y: number) {
    move({ x, y, z: focus.z })
  }
  const label = mode === 2 ? '现代地形' : aligned ? '后视 · 已配准' : '后视 · 原位'
  return (
    <section className="ft-shell film">
      <header className="ft-header ax-row ax-spread">
        <div>
          <span className="nr-meta">北京西山　/　1967.09.20　·　CORONA</span>
          <h2>从山脊找回石佛村</h2>
        </div>
        <div className="ax-row">
          <button onClick={() => go('sight')}>牌坊两面 ↗</button>
          <button onClick={() => go('valley')}>全村影像 ↗</button>
          <button className="fl-primary" onClick={() => go('courts')}>
            进入院落漫游 ↗
          </button>
        </div>
      </header>
      <div className="fl-body">
        <div className="fl-table">
          <div className="fl-strip">
            <button
              aria-label="在前视全片上定位"
              onClick={(e) => {
                if (!e.detail) return home()
                const b = e.currentTarget.getBoundingClientRect()
                jump(((e.clientX - b.left) * width) / b.width, ((e.clientY - b.top) * height) / b.height)
              }}
            >
              <img src={front} alt="1967 年前视整条浏览图" draggable={false} />
              <i
                style={{
                  left: (100 * left) / width + '%',
                  top: (100 * top) / height + '%',
                  width: (100 * ww) / width + '%',
                  height: (100 * hh) / height + '%',
                }}
              />
            </button>
            <div>
              <span>DF097　/　1,480 × 115 px</span>
              <span>点击全片定位　·　拖动画面平移</span>
            </div>
          </div>
          <div className="fl-menu ax-row ax-spread">
            <div className="ax-row">
              {modes.map((m, i) => (
                <button
                  key={m}
                  aria-pressed={mode === i}
                  onClick={() => {
                    switchMode(i)
                    if (i === 2) home()
                    slide(48)
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="ax-row">
              <button
                aria-label="缩小胶片"
                disabled={focus.z <= 1}
                onClick={() => move({ ...focus, z: focus.z / 1.5 })}
              >
                −
              </button>
              <button onClick={home}>回到石佛村</button>
              <button
                aria-label="放大胶片"
                disabled={focus.z >= 5}
                onClick={() => move({ ...focus, z: focus.z * 1.5 })}
              >
                ＋
              </button>
            </div>
          </div>
          <div className="fl-box">
            <canvas
              ref={screen}
              aria-label="前后视影像比较，可用方向键平移"
              tabIndex={0}
              style={{ height: h }}
              onKeyDown={(e) => {
                if (!e.key.startsWith('Arrow')) return
                e.preventDefault()
                jump(
                  left +
                    ww / 2 +
                    ww * 0.18 * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')),
                  top + hh / 2 + hh * 0.18 * (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')),
                )
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = [e.clientX, e.clientY, left + ww / 2, top + hh / 2]
              }}
              onPointerMove={(e) => {
                const a = drag.current
                if (!a) return
                jump(a[2] - (e.clientX - a[0]) / scale, a[3] - (e.clientY - a[1]) / scale)
              }}
              onLostPointerCapture={() => (drag.current = null)}
              onPointerUp={(e) => {
                const a = drag.current
                if (!dots || !a || Math.hypot(e.clientX - a[0], e.clientY - a[1]) > 5) return
                const b = e.currentTarget.getBoundingClientRect()
                const dist = (p: (typeof pairs)[number]) =>
                  Math.hypot(
                    (p.x - left) * scale + b.left - e.clientX,
                    (p.y - top) * scale + b.top - e.clientY,
                  )
                const t = pairs.reduce((a, p) => (dist(p) < dist(a) ? p : a))
                pick(dist(t) < 18 ? t : undefined)
              }}
            />
            {ready ? (
              <span>{ready}</span>
            ) : mode === 1 ? (
              <span>红 · 前视　青 · 后视</span>
            ) : (
              <>
                <span>前视 · DF097</span>
                <span>{label}</span>
              </>
            )}
          </div>
          {mode !== 1 && (
            <div className="fl-slide">
              <button onClick={() => slide(100)}>前视</button>
              <input
                aria-label="卷帘位置"
                type="range"
                min={0}
                max={100}
                value={mix}
                onChange={(e) => slide(+e.target.value)}
              />
              <button onClick={() => slide(0)}>{mode === 2 ? '地形' : '后视'}</button>
            </div>
          )}
          <div className="ax-row fl-opt">
            {mode === 0 && (
              <label>
                <input type="checkbox" checked={aligned} onChange={() => align(!aligned)} />
                校正后视
              </label>
            )}
            <label>
              <input type="checkbox" checked={marked} onChange={() => mark(!marked)} />
              参考位置
            </label>
            <label>
              <input type="checkbox" checked={dots} onChange={() => show(!dots)} />
              同名点
            </label>
          </div>
          <div className="fl-hint" aria-live="polite">
            {dots ? (
              selected ? (
                <span>
                  #{selected.id}　{selected.check ? '检查' : '拟合'}点　前视 ({selected.x.toFixed(1)},{' '}
                  {selected.y.toFixed(1)}) → 后视 ({selected.u.toFixed(1)}, {selected.v.toFixed(1)})　偏差{' '}
                  {selected.err.toFixed(2)} px
                </span>
              ) : (
                '点选标记读坐标和残差。青点参与拟合，橙点留作检查。坐标始终参照前视图。'
              )
            ) : mode === 2 ? (
              '右侧为现代地形坡向模拟，仅在前视横坐标 640–860 有值。比较山脊与谷地，留意道路和采石场的变化。'
            ) : mode === 1 ? (
              '灰白表示两片亮度接近。彩边可能来自视差、亮度或配准误差，不能直接换算成高度。'
            ) : aligned ? (
              '拖动滑块比对同一日的两种视角。深绿区域缺少对应影像。'
            ) : (
              '后视保持原始像素位置。参考标志仍在前视坐标上，打开校正可对齐两片。'
            )}
          </div>
        </div>
        <aside className="fl-notes">
          <div className="fl-chap">01　/　区域定位</div>
          <h3>为什么有两个位置？</h3>
          <p>
            <b>橙方框</b>按目录的四角内插。<b>青圆圈</b>由现代西山地形与胶片明暗匹配得到。两处相差{' '}
            <strong>{gap.toFixed(1)} px</strong>。标志仅用于找片，大小不表示村界或误差范围。
          </p>
          <p>
            这里约 150 米才占一个浏览图像素。这里可以比较山谷走向。2011 年影像可查屋面，院墙与门窗仍待核实。
          </p>
          <div className="fl-chap">02　/　前后视配准</div>
          <h3>同一处山脊能否重合？</h3>
          <div className="fl-stats">
            {[
              [pairs.length - checks.length, '拟合点'],
              [checks.length, '留出点'],
              [errors.median.toFixed(2), '中位偏差 / px'],
            ].map(([v, t]) => (
              <div key={t}>
                <strong>{v}</strong>
                <small>{t}</small>
              </div>
            ))}
          </div>
          <p>
            留出点均方根误差从仿射的 {baseline.rms.toFixed(2)} 降至二次变换的 {errors.rms.toFixed(2)}{' '}
            px。这只衡量两片相对吻合程度，地面定位精度未知。
          </p>
          <button onClick={saveCsv}>导出 {pairs.length} 对同名点 CSV ↓</button>
          <details>
            <summary>片号与复核方法</summary>
            <p>
              用 Copernicus GLO-30 模拟坡向，两片分别估计参考位置。把前视估计点变换到后视，与后视估计相差{' '}
              {closure.toFixed(2)} px。两片共用现代地形，误差可能相关。
            </p>
            {film.ids.map((id, i) => {
              const record = frames1967.find((f) => f.id === id)!
              return (
                <p key={id}>
                  <a href={record.url} target="_blank" rel="noreferrer">
                    {id}
                  </a>{' '}
                  ·{' '}
                  <a href={record.browse} target="_blank" rel="noreferrer">
                    浏览图
                  </a>{' '}
                  ·{' '}
                  <a
                    href={'https://earthexplorer.usgs.gov/download/options/corona2/' + id}
                    target="_blank"
                    rel="noreferrer"
                  >
                    下载选项（登录）
                  </a>
                  <br />
                  片内参考点 (
                  {film.local[i].transform
                    .slice(0, 2)
                    .map((v) => v.toFixed(1))
                    .join(', ')}
                  )
                </p>
              )
            })}
            <a
              href="https://github.com/conanxin/china-cave-temples-map/blob/main/docs/explore-v15.md"
              target="_blank"
              rel="noreferrer"
            >
              查档记录、算法与数据说明 ↗
            </a>
          </details>
        </aside>
      </div>
      <footer>
        <small>
          U.S. Geological Survey · CORONA 1101-1　/　Terrain comparison produced using Copernicus WorldDEM-30
          © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the
          European Union and ESA; all rights reserved.
        </small>
      </footer>
    </section>
  )
}
