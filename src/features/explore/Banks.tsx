import { useState } from 'react'
import {
  records,
  entries,
  cuts,
  plotAxes,
  calendar,
  bright13,
  bankFile,
  requestText,
  archives,
  town,
  metadata13,
} from './banks.ts'
import { bridge, photo2016 } from './cliff.ts'
import { ValleyMap } from './ValleyMap.tsx'
import { jsonFile } from './sight.ts'
import type { Pt } from './valley.ts'

const pairs = [
  [0, 1],
  [1, 2],
  [0, 2],
]
const inks = ['#ffc343', '#61e5da', '#ff91d1']
const one = (x: number) => x.toFixed(1)
const labels = ['桥口亮带', '桥南断面', '沿街屋面', '查档线索']
export function Banks({ walk }: { walk: () => void }) {
  const [panel, choose] = useState(0),
    [pair, compare] = useState(0),
    [swipe, slide] = useState(50)
  const [windowNo, sample] = useState(0),
    [cut, select] = useState(1),
    [building, inspect] = useState(4)
  const [ink, mark] = useState(true),
    [offset, shift] = useState(true)
  const [left, right] = pairs[pair],
    row = cuts[cut],
    house = entries[building]
  const atRoof = panel === 2
  const { box, axes } = plotAxes(windowNo)
  const focus = atRoof ? house.center : panel === 1 ? [row.points[0][0] + 6, row.y] : [1084, 654]
  const overlay = (ctx: CanvasRenderingContext2D, z: number) => {
    const path = (pts: Pt[], color: string, dashed = false) => {
      ctx.setLineDash(dashed ? [5 / z, 4 / z] : [])
      ctx.beginPath()
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.strokeStyle = '#201b1b9c'
      ctx.lineWidth = 4.5 / z
      ctx.stroke()
      ctx.strokeStyle = color
      ctx.lineWidth = 2.4 / z
      ctx.stroke()
    }
    if (panel === 1) {
      for (const index of [left, right]) {
        for (let side = 0; side <= 1; side++)
          path(
            cuts.map((r) => [r.points[index][side], r.y]),
            inks[index],
            !!side,
          )
        path(
          row.points[index].map((x) => [x, row.y + (index === left ? -2 : 2) / z]),
          inks[index],
        )
      }
    } else if (!atRoof) {
      if (panel === 0) {
        path([...box, box[0]], '#ffffff', true)
        for (const i of [left, right]) path(axes[i], inks[i])
      } else {
        path(bridge, inks[2])
        path(bright13, inks[1], true)
      }
    }
    ctx.setLineDash([])
  }
  const layers = ink && offset
  return (
    <div className="rv-grid bk">
      <div className="rv-main">
        <div className="bk-top ax-row">
          {pairs.map(([a, b], i) => (
            <button
              key={a + '-' + b}
              aria-pressed={i === pair}
              onClick={() => {
                compare(i)
                slide(50)
                shift(true)
              }}
            >
              {calendar[a].slice(0, 4)} / {calendar[b].slice(0, 4)}
            </button>
          ))}
        </div>
        <ValleyMap
          key={[panel, building, cut].join('-')}
          comparison={{ left, right, shift: offset ? records.offset : [0, 0] }}
          here={focus}
          yaw={0}
          overlay={overlay}
          initialZoom={atRoof ? 9 : panel === 1 ? 8 : panel === 0 ? 12 : 5.5}
          route={0}
          weak
          selected={atRoof ? house.id : ''}
          split={swipe}
          points={false}
          registered
          outlines={layers}
          onPick={(p) => {
            if (atRoof)
              inspect(
                entries.reduce(
                  (a, r, i) =>
                    Math.hypot(r.center[0] - p[0], r.center[1] - p[1]) <
                    Math.hypot(entries[a].center[0] - p[0], entries[a].center[1] - p[1])
                      ? i
                      : a,
                  0,
                ),
              )
          }}
        />
        <div className="rv-control">
          <button onClick={() => slide(0)}>{calendar[left]}</button>
          <input
            aria-label="三期影像卷帘"
            type="range"
            min="0"
            max="100"
            value={swipe}
            onChange={(e) => slide(+e.target.value)}
          />
          <button onClick={() => slide(100)}>{calendar[right]}</button>
        </div>
        <div className="ax-row rv-legend">
          <button onClick={() => slide(50)}>平分</button>
          <button disabled={!offset} onClick={() => mark(!ink)}>
            {layers ? '只看底图' : '叠加判读'}
          </button>
          {pair !== 2 && (
            <button aria-pressed={!offset} onClick={() => shift(!offset)}>
              {offset ? '看 2013 原位' : '恢复配准'}
            </button>
          )}
          <span>{!offset ? '原始坐标，已隐藏标绘' : '金 2011　青 2013　粉 2016'}</span>
        </div>
      </div>
      <aside className="rv-side">
        <article>
          <div className="bk-tabs">
            {labels.map((t, i) => (
              <button
                key={t}
                aria-pressed={i === panel}
                onClick={() => {
                  choose(i)
                  if (i === 3) {
                    compare(1)
                    slide(50)
                  }
                  mark(true)
                  shift(true)
                }}
              >
                {t}
              </button>
            ))}
          </div>
          {panel === 0 && (
            <>
              <h3>桥口的亮带朝哪边？</h3>
              <p>
                按 17
                级影像，在白框内取最亮的一组像素，短线标出它们的长轴。切换窗口和亮度范围，观察方向是否稳定。短线长度不表示桥跨。
              </p>
              <div className="ax-row">
                <select
                  aria-label="分析窗口"
                  value={Math.floor(windowNo / 3)}
                  onChange={(e) => sample(3 * Number(e.target.value) + (windowNo % 3))}
                >
                  {[16, 14, 18].map((w, i) => (
                    <option key={w} value={i}>
                      {w} × {w - 2} 像素
                    </option>
                  ))}
                </select>
                <select
                  aria-label="最亮像素比例"
                  value={windowNo % 3}
                  onChange={(e) => sample(3 * Math.floor(windowNo / 3) + Number(e.target.value))}
                >
                  {[10, 15, 20].map((s, i) => (
                    <option key={s} value={i}>
                      最亮 {s}%
                    </option>
                  ))}
                </select>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>采集年</th>
                    <th>像素</th>
                    <th>轴向</th>
                    <th>长短比</th>
                  </tr>
                </thead>
                <tbody>
                  {records.years.map(({ year, readings }) => {
                    const r = readings[windowNo]
                    return (
                      <tr key={year}>
                        <td>{year}</td>
                        <td>{r.count}</td>
                        <td>{one(r.angle)}°</td>
                        <td>{r.elongation.toFixed(2)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <p>
                0° 为南北，90° 为东西。2011 年偏纵向，2016 年偏横向。2013
                年可辨浅色横段，换个阈值，主轴可能落到相邻路面，不能据此确定原桥台。
              </p>
              <details>
                <summary>2013 年怎样对齐？</summary>
                <p>
                  以两处红顶和一处回弯的图上位移中位数平移，向东 1.5、向北 1.5 个像素。轮流留出一处，偏差为{' '}
                  {records.sensitivity.map(one).join('、')}{' '}
                  米。三点均在桥的西侧或北侧，桥口未参加拟合。点击「看 2013 原位」核看偏移。
                </p>
                <a href={metadata13} target="_blank" rel="noreferrer">
                  桥口采集记录 ↗
                </a>
              </details>
              <button className="bk-action" onClick={walk}>
                沿沟穿过桥洞 ↗
              </button>
            </>
          )}
          {panel === 1 && (
            <>
              <h3>沿街走，沟口怎样展开？</h3>
              <p>
                实线为各期路面中线候选。虚线在 2011 年取浅色带，后两期取崖前铺地边缘。短横线为当前东西断面。
              </p>
              <table>
                <thead>
                  <tr>
                    <th>图行</th>
                    <th>2011</th>
                    <th>2013</th>
                    <th>2016</th>
                  </tr>
                </thead>
                <tbody>
                  {cuts.map((r, i) => (
                    <tr key={r.y}>
                      <td>
                        <button aria-pressed={cut === i} onClick={() => select(i)}>
                          第 {r.y} 行
                        </button>
                      </td>
                      {r.distances.map((d, j) => (
                        <td key={j}>{one(d)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                单位为米。读数包含路面的一部分，也可能包括沟岸或挡土墙，不能当成水沟净宽。不同年份的边界未必是同一构造。
              </p>
              <button onClick={walk}>到沟内观察 ↗</button>
            </>
          )}
          {atRoof && (
            <>
              <h3>旧屋面还看得出吗？</h3>
              <p>点击屋号定位。每列为框内灰度中位数减去外侧两像素环带的中位数。正值表示内部较亮。</p>
              <table>
                <thead>
                  <tr>
                    <th>屋面</th>
                    <th>2011</th>
                    <th>2013</th>
                    <th>2016</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((r, i) => (
                    <tr key={r.id}>
                      <td>
                        <button aria-pressed={i === building} onClick={() => inspect(i)}>
                          {r.id}
                          {r.weak ? '＊' : ''}
                        </button>
                      </td>
                      {r.values.map((q, j) => (
                        <td key={j}>{one(q.delta)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                <b>{house.id}</b>　试移前后左右及斜向各两像素，含原位共九次。三期取值范围依次为{' '}
                {house.values.map((q) => q.low + ' 至 ' + q.high).join('，')}
                。星号为待核，季节、阴影和植被也会改变灰度，不能据此判定拆除日期。
              </p>
            </>
          )}
          {panel === 3 && (
            <>
              <h3>从残碑找工程图</h3>
              <p>青色虚线取 2013 年亮段，粉线取 2016 年过沟段。两者都有定位误差，不能凭错位判桥台迁移。</p>
              <p>
                <a target="_blank" rel="noreferrer" href={photo2016}>
                  2016 年行记 ↗
                </a>{' '}
                的桥边残碑可读重修年份。工程档案、原桥台图、施工平面和竣工照片均待核。游记照片只作修后参照。
              </p>
              <p>
                <a
                  href="https://www.bjmtg.gov.cn/mtg11J008/c102330/202307/76147df142484325aaea77d58884929c.shtml"
                  target="_blank"
                  rel="noreferrer"
                >
                  区文物保护管理机构 ↗
                </a>
                　
                <a href={town} target="_blank" rel="noreferrer">
                  永定镇公开指南 ↗
                </a>
                　
                <a href={archives} target="_blank" rel="noreferrer">
                  北京市城建档案查档 ↗
                </a>
              </p>
              <details>
                <summary>查询草稿 · 未发送</summary>
                <p style={{ whiteSpace: 'pre-line' }}>{requestText}</p>
              </details>
              <a
                download="石佛村石桥查档草稿.txt"
                href={'data:text/plain;charset=utf-8,' + encodeURIComponent(requestText)}
              >
                保存查档文字
              </a>
            </>
          )}
          <div className="bk-foot">
            <button onClick={() => jsonFile('石佛村_三期复核', bankFile())}>导出三期数据</button>　
            <span>Esri · DigitalGlobe</span>
          </div>
        </article>
      </aside>
    </div>
  )
}
