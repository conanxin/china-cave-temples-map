import { useMemo, useState, useEffect, useRef } from 'react'
import { archModel, archView } from './archModel'
import far from './xishan/hv20-108.webp'
import middle from './xishan/hv20-113.webp'
import near from './xishan/hv20-114.webp'
import campus from './xishan/hv20-021.webp'

const photos = [
  {
    id: '108',
    name: '远望',
    url: far,
    d: 22,
    yaw: 0,
    note: '从两侧树干与围墙之间看门洞，观察远处山坡显露的位置。',
  },
  {
    id: '113',
    name: '侧望',
    url: middle,
    d: 14,
    yaw: 14,
    note: '以侧方围墙与柱脚比对进深。相机位置、焦距和拍摄顺序都待核。',
  },
  {
    id: '114',
    name: '近观',
    url: near,
    d: 9,
    yaw: 0,
    note: '以两柱内缘为尺度，比较门洞净高、柱宽和屋檐出挑。',
  },
  {
    id: '021',
    name: '寺院全景',
    url: campus,
    d: 0,
    yaw: 0,
    note: '本次下载的 Hv20-020 与 021 图像相同，只作一帧。远景不能独立定位牌楼。',
  },
]
export function ArchiveScene({ back }: { back: () => void }) {
  const [index, pick] = useState(2),
    ref = photos[index]
  const [d, move] = useState(9),
    [yaw, turn] = useState(0),
    [show, compare] = useState(0),
    [playing, play] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const model = useMemo(archModel, [])
  useEffect(() => {
    if (!canvas.current) return
    const el = canvas.current,
      ctx = el.getContext('2d')!
    const draw = () => {
      if (!el.clientWidth || !el.clientHeight) return
      const size = Math.min(playing ? 650 : 1130, Math.round(el.clientWidth))
      el.width = size
      el.height = Math.max(1, Math.round((size * el.clientHeight) / el.clientWidth))
      archView(ctx, model, d, yaw)
    }
    draw()
    const o = new ResizeObserver(draw)
    o.observe(el)
    return () => o.disconnect()
  }, [d, yaw, model, playing, index])
  useEffect(() => {
    if (!playing) return
    let raf = 0,
      start = performance.now()
    const step = (time: number) => {
      const delta = Math.max(0, Math.min(0.2, (time - start) / 1000))
      start = time
      move((last) => Math.max(-1.8, last - delta * 2.6))
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [playing])
  useEffect(() => {
    if (d <= -1.8) play(false)
  }, [d])
  function select(i: number) {
    const shot = photos[i]
    play(false)
    move(shot.d)
    turn(shot.yaw)
    pick(i)
    compare(0)
  }
  return (
    <section className="ft-shell xr-page">
      <div className="ft-header ax-row ax-spread">
        <div>
          <span className="nr-meta">戒台寺　/　约 1933–1946 年　·　历史照片研究</span>
          <h2>从老照片穿过牌楼</h2>
        </div>
        <button className="ax-primary" onClick={back}>
          返回古道原里程
        </button>
      </div>
      <div className="ft-columns">
        <section className="ft-main">
          <div className="sv-periods">
            {photos.map((p, i) => (
              <button aria-pressed={i === index} key={p.id} onClick={() => select(i)}>
                {p.name}
              </button>
            ))}
          </div>
          <div className="xr-gate">
            {index !== 3 && <canvas ref={canvas} aria-label="牌楼假设复原" />}
            <img
              src={ref.url}
              alt={'历史照片 Hv20-' + ref.id}
              style={{ opacity: index === 3 ? 1 : show / 100 }}
            />
            <b>{index === 3 ? '寺院全景 · 馆藏原图' : show === 100 ? '历史照片' : '比例复原 · 未测绘'}</b>
          </div>
          {index !== 3 && (
            <div className="xr-strip">
              <div className="ax-row">
                <button
                  className="ax-primary"
                  onClick={() => {
                    if (d <= -1.8) move(22)
                    compare(0)
                    turn(0)
                    play(!playing)
                  }}
                >
                  {playing ? '暂停穿行' : '穿过牌楼'}
                </button>
                <button onClick={() => select(index)}>复位</button>
                <button
                  onClick={() => {
                    play(false)
                    compare(show === 100 ? 0 : 100)
                  }}
                >
                  {show === 100 ? '看复原' : '看原照'}
                </button>
              </div>
              <label>
                远近
                <input
                  type="range"
                  aria-label="牌楼远近"
                  min="-1.8"
                  max="26"
                  step=".1"
                  value={d}
                  onChange={(e) => {
                    play(false)
                    move(+e.target.value)
                  }}
                />
              </label>
              <label>
                旋转
                <input
                  type="range"
                  aria-label="牌楼旋转"
                  min="-180"
                  max="180"
                  step="1"
                  value={yaw}
                  onChange={(e) => turn(+e.target.value)}
                />
                {yaw}°
              </label>
              <label>
                叠照
                <input
                  type="range"
                  aria-label="牌楼叠照"
                  min="0"
                  max="100"
                  value={show}
                  onChange={(e) => compare(+e.target.value)}
                />
                {show}%
              </label>
            </div>
          )}
        </section>
        <aside className="ft-side">
          <div className="ax-row ax-spread">
            <h3>底片对读</h3>
            <a
              href={'https://www.hpcbristol.sjtu.edu.cn/visual/Hv20-' + ref.id}
              target="_blank"
              rel="noreferrer"
            >
              Hv20-{ref.id} ↗
            </a>
          </div>
          <img className="xr-ref" src={ref.url} alt={ref.name} />
          <p>{ref.note}</p>
          <small>
            Hedda Morrison · Historical Photographs of China
            <br />© President and Fellows of Harvard College
          </small>
          <h3>哪些部分有依据？</h3>
          <p>
            三张照片可见单开间、两柱、分层横枋、起翘屋檐和两侧围墙。近照中门洞宽约 182 像素，净高约 140
            像素。模型取门洞宽为 4 个相对单位，按正面比例搭建。
          </p>
          <p>
            进深、背面、路宽、色彩和不可见构件均为示意。未解算相机参数，叠照只供对读。牌楼与今天石牌坊的对应关系待核，模型独立展示，未填入
            A4 坐标。
          </p>
        </aside>
      </div>
    </section>
  )
}
