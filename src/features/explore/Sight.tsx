import { useState } from 'react'
import { jsonFile, plates, pairs, residual, target, size, type Plate } from './sight.ts'
import './sight.css'

const images = import.meta.glob('./ground/*.webp', { eager: true, import: 'default' }) as Record<
  string,
  string
>
export const groundImage = (id: string) => images['./ground/' + id + '.webp']
const faces = [
  {
    id: 'west',
    title: '西面 · 祇园真境',
    count: '五像',
    end: 'a6',
    description: '对照中间三尊坐像和两侧立像。旧照有树影，近照有斜撑，题字和两端花饰比明暗边界更可靠。',
  },
  {
    id: 'east',
    title: '东面 · 永镇皇图',
    count: '七像',
    end: 'l1',
    description: '沿上排数七尊造像，再看下方题额。木撑和阴影会遮住外缘，不宜当作石构件的分界。',
  },
]
const colors = ['#ffd273', '#75edeb']
export function Sight({ go }: { go: (page: string) => void }) {
  const [a, left] = useState(plates[0]),
    [b, right] = useState(plates[2])
  const [split, slide] = useState(49),
    [marks, mark] = useState(false),
    [fade, blend] = useState(false)
  const face = faces.find((f) => f.id === a.face)!
  const rows = plates.filter((p) => p.face === a.face)
  const stats = residual(a, b)
  function select(p: Plate, i: number) {
    if (i === 0) {
      if (p === b) right(a)
      left(p)
    } else {
      if (p === a) left(b)
      right(p)
    }
  }
  function choose(id: string, end: string) {
    left(plates.find((p) => p.face === id)!)
    right(plates.find((p) => p.id === end)!)
    slide(50)
  }
  return (
    <section className="ft-shell sg">
      <header className="ax-row ax-spread ft-header">
        <div>
          <span className="nr-meta">北京西山　/　石佛村　·　地面影像 01</span>
          <h2>石牌坊的两面</h2>
        </div>
        <div className="ax-row">
          <button onClick={()=>go('cliff')}>过桥看龛 ↗</button>
          <button onClick={() => go('corona')}>1967 双片</button>
          <button onClick={() => go('courts')}>由街入院</button>
          <button className="ax-primary" onClick={() => go('rephoto')}>
            旧村机位对照 ↗
          </button>
        </div>
      </header>
      <div className="sg-layout">
        <div className="sg-desk">
          <div className="ax-row ax-spread sg-tabs">
            <div className="ax-row">
              {faces.map((f) => (
                <button key={f.id} aria-pressed={f === face} onClick={() => choose(f.id, f.end)}>
                  {f.title}
                </button>
              ))}
            </div>
            <span>
              {face.count}　/　{rows.length} 张影像
            </span>
          </div>
          <div className="sg-picture">
            <img src={groundImage(b.id)} alt={b.credit + ' ' + face.title} />
            <img
              src={groundImage(a.id)}
              alt={a.credit + ' ' + face.title}
              style={fade ? { opacity: split / 100 } : { clipPath: 'inset(0 ' + (100 - split) + '% 0 0)' }}
            />
            {marks && (
              <svg viewBox="0 0 1100 496" aria-label="四角控制点与两组独立检查点">
                <polygon
                  points={target.map((p) => p.join(',')).join(' ')}
                  fill="none"
                  stroke="white"
                  strokeWidth="2"
                  strokeDasharray="7 6"
                />
                {target.map(([x, y]) => (
                  <path
                    key={x + '-' + y}
                    d={'M' + (x - 12) + ' ' + y + 'h24M' + x + ' ' + (y - 12) + 'v24'}
                    stroke="white"
                    strokeWidth="3"
                  />
                ))}
                {[a, b].map((p, i) => (
                  <g key={p.id} stroke={colors[i]} strokeWidth="3" fill="none">
                    {p.projected.map(([x, y]) => (
                      <circle key={x} cx={x} cy={y} r={i ? 7 : 13} />
                    ))}
                  </g>
                ))}
              </svg>
            )}
            {!fade && <i style={{ left: split + '%' }} />}
            <input
              aria-label="照片分界"
              type="range"
              min="0"
              max="100"
              value={split}
              onChange={(e) => slide(+e.target.value)}
            />
          </div>
          <div className="sg-tools ax-row ax-spread">
            <div className="ax-row">
              <button aria-pressed={!fade} onClick={() => blend(false)}>
                卷帘
              </button>
              <button aria-pressed={fade} onClick={() => blend(true)}>
                叠化
              </button>
              <button aria-pressed={marks} onClick={() => mark(!marks)}>
                检查点
              </button>
            </div>
            <div className="ax-row">
              <button onClick={() => slide(100)}>只看甲</button>
              <button onClick={() => slide(50)}>各半</button>
              <button onClick={() => slide(0)}>只看乙</button>
            </div>
          </div>
          <div className="sg-caption">
            {fade ? '拖动图面改变甲图透明度' : '左右拖动图面移动分界线'}。{face.description}
          </div>
        </div>
        <aside className="sg-panel">
          <div className="ax-row ax-spread">
            <h3>同面比对</h3>
            <button onClick={() => select(b, 0)}>甲乙互换 ⇄</button>
          </div>
          {[a, b].map((p, i) => (
            <div key={i} className="sg-card">
              <img src={groundImage(p.id)} alt="" />
              <div>
                <label>
                  <b style={{ background: colors[i] }}>{i ? '乙' : '甲'}</b>
                  <select
                    aria-label={i ? '乙图' : '甲图'}
                    value={p.id}
                    onChange={(e) =>
                      select(
                        rows.find((q) => q.id === e.target.value)!,
                        i,
                      )
                    }
                  >
                    {rows.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.label}
                      </option>
                    ))}
                  </select>
                </label>
                <a href={p.source} target="_blank" rel="noreferrer">
                  {p.credit} ↗
                </a>
              </div>
            </div>
          ))}
          <div className="sg-measure">
            <span>两点均方根偏差</span>
            <strong>
              {stats.rms.toFixed(1)} <small>px</small>
            </strong>
          </div>
          {stats.checks.map((m, i) => (
            <div key={i} className="sg-check">
              <span>{i ? '右' : '左'}端花饰</span>
              <span>
                横 {m.dx.toFixed(1)}　纵 {m.dy.toFixed(1)}
              </span>
              <b>{m.length.toFixed(1)} px</b>
            </div>
          ))}
          <p>白框四角用于校正。黄圈为甲，青圈为乙。偏差按乙减甲计算，向右、向下为正。两处花饰未参与拟合。</p>
          <button
            onClick={() =>
              jsonFile('石佛村_牌坊对照_' + a.id + '_' + b.id, {
                size,
                target,
                unit: 'template pixels',
                a,
                b,
                ...stats,
              })
            }
          >
            导出本组标点与偏差 ↓
          </button>
        </aside>
      </div>
      <details className="sg-more">
        <summary>全部 {pairs.length} 组结果与判读依据</summary>
        <p>
          1933–1946 年为馆藏估年范围，后续年份取自行记或发布日期。按
          <a target="_blank" rel="noreferrer" href={plates[6].source}>
            两面题额与造像记述
          </a>
          分组，方向仍待现场核对。旧照中暗部的花饰中心为估读，展示的是局部单应变换，统一框宽 900 像素、高 330
          像素。这个比例只方便阅读，不能量取实物尺寸、推算形变或迁用到住宅。
        </p>
        <div className="ax-row">
          {pairs.map((pair) => (
            <button
              key={pair.a.id + pair.b.id}
              onClick={() => {
                left(pair.a)
                right(pair.b)
                slide(50)
                mark(true)
                document.querySelector('.sg-picture')?.scrollIntoView({ block: 'center' })
              }}
            >
              {pair.a.label} × {pair.b.label}　{pair.rms.toFixed(1)} px
            </button>
          ))}
        </div>
      </details>
    </section>
  )
}
