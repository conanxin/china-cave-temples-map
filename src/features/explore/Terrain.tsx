import { useCallback, useState, useEffect, useRef, useMemo } from 'react'
import { decode, localPoint, reliefs, sample, transect, type Region, type XY } from './terrain'
import { caveFor } from './caveAdapter'
import { gcj02ToWgs84 } from '../../geo/gcj02ToWgs84'
import { type Pilot, titleFor } from './evidenceLayers'

import { LayerBar, useLayers } from './AtlasLayers'
import type { Walks } from './useWalks'
import { Roam } from './Roam'
import { RegisterPanel } from './RegisterPanel'
import type { Kind } from './journey'
type Props = {
  mode: string
  walk: Walks
  archive: () => void
  noteAction: (kind: Kind) => void
  region: Region
  code: string
  pilot?: Pilot
  go: (s: string) => void
  add: (s: string) => void
}
const initial = { opacity: 45, scale: 100, x: 0, y: 0, angle: 0 }
const adjust = [
  ['opacity', '透明度', 0, 100],
  ['scale', '尺寸', 20, 350],
  ['x', '水平', -100, 100],
  ['y', '垂直', -100, 100],
  ['angle', '旋转', -180, 180],
] as const
type Layer = { url: string; name: string }
const pct = (n: number) => n * 100 + '%'
export function Terrain({ walk, archive, mode, noteAction, region, code, pilot, go, add }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const roam = useCallback(() => noteAction('roam'), [noteAction])
  const align = useCallback(
    (real: boolean) => {
      if (mode === 'align') noteAction(real ? 'align' : 'demo')
    },
    [mode, noteAction],
  )
  const [registration, openRegistration] = useState(mode === 'align')
  useEffect(() => {
    if (mode === 'align') openRegistration(true)
  }, [mode])
  const grid = useMemo(() => decode(reliefs[region]), [region])
  const layer = useLayers(grid, region, mode, walk)
  const [contours, setContours] = useState(true)
  const [pts, setPts] = useState<XY[]>([])
  const [overlay, change] = useState<Layer>()
  const [settings, set] = useState(initial)
  const [error, warn] = useState('')
  const { x, y, scale, angle, opacity } = settings
  useEffect(() => {
    if (ref.current && typeof CanvasRenderingContext2D !== 'undefined') layer.draw(ref.current, contours)
  }, [grid, contours, mode, layer.draw])
  useEffect(
    () => () => {
      if (overlay) URL.revokeObjectURL(overlay.url)
    },
    [overlay],
  )
  const pin = caveFor(region)?.points.find((p) => p.markerLabel === region)
  const markers =
    region === 'west'
      ? (pilot?.pins ?? []).map((p) => ({ ...localPoint(grid, p.lng, p.lat), code: p.code }))
      : pin
        ? [{ ...localPoint(grid, ...gcj02ToWgs84(pin.lng, pin.lat)), code: region }]
        : []
  const section = pts.length === 2 ? transect(grid, pts[0], pts[1]) : null
  const summary = section
    ? grid.label +
      ' · Copernicus GLO-30 地表剖面，直线约 ' +
      section.length +
      ' m，起终高差 ' +
      (section.delta > 0 ? '+' : '') +
      section.delta +
      ' m，范围 ' +
      section.low +
      '–' +
      section.high +
      ' m。栅格列行（西北角为零）' +
      pts
        .map((p) => '(' + (p.x * (grid.w - 1)).toFixed(2) + ',' + (p.y * (grid.h - 1)).toFixed(2) + ')')
        .join(' → ') +
      '。'
    : ''
  const mark = (pt: XY) => setPts((a) => (a.length === 1 ? [...a, pt] : [pt]))
  const ratio = ((grid.w - 1) * grid.dx) / ((grid.h - 1) * grid.dy)
  return (
    <div className="ax-terrain">
      <LayerBar layer={layer} mode={mode} open={archive} />
      {(registration || mode === 'align') && (
        <div hidden={mode !== 'align'}>
          <RegisterPanel
            draw={layer.draw}
            satellite={!!layer.satellite}
            grid={grid}
            region={region}
            add={add}
            report={align}
          />
        </div>
      )}
      {mode === '3d' || mode === 'replay' ? (
        <Roam
          key={layer.selected + '-' + layer.leg}
          draw={layer.draw}
          path={layer.flight}
          pathLabel={layer.all ? '合并轨迹' : layer.chosen?.w.source}
          layerName={layer.label}
          grid={grid}
          pts={pts}
          markers={markers}
          add={add}
          report={roam}
        />
      ) : mode === 'align' ? null : (
        <>
          <div className="ax-surface" style={{ aspectRatio: String(ratio) }}>
            <canvas
              ref={ref}
              aria-label={grid.label + ' 地形晕渲图'}
              onClick={(e) => {
                const box = e.currentTarget.getBoundingClientRect()
                mark({ x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height })
              }}
            />
            {overlay && (
              <img
                alt="本地历史图试叠"
                src={overlay.url}
                onError={() => {
                  change(undefined)
                  warn('图片无法解码，请改用 JPG 或 PNG。')
                }}
                style={{
                  transform:
                    'translate(' + x + '%,' + y + '%) rotate(' + angle + 'deg) scale(' + scale / 100 + ')',
                  opacity: 1 - opacity / 100,
                }}
              />
            )}
            <svg width="100%" height="100%" className="ax-sectionline" aria-hidden>
              {pts.length === 2 && (
                <line
                  x1={pct(pts[0].x)}
                  y1={pct(pts[0].y)}
                  x2={pct(pts[1].x)}
                  y2={pct(pts[1].y)}
                  stroke="#722e1b"
                  strokeDasharray="6 3"
                  strokeWidth={2}
                />
              )}
              {pts.map((p, i) => (
                <g key={i}>
                  <circle r="7" cx={pct(p.x)} cy={pct(p.y)} fill="#b4492a" stroke="white" strokeWidth={2} />
                  <text
                    x={pct(p.x)}
                    y={pct(p.y)}
                    dy={p.y < 0.12 ? 20 : -13}
                    textAnchor="middle"
                    className="ax-svglabel"
                  >
                    {i === 0 ? '起' : '终'}
                  </text>
                </g>
              ))}
            </svg>
            {markers
              .filter((p) => p.x >= 0 && p.y >= 0 && p.x <= 1 && p.y <= 1)
              .map((p) => (
                <div key={p.code} className="ax-terrain-pin" style={{ left: pct(p.x), top: pct(p.y) }}>
                  <button
                    className={'ax-terrain-badge ax-' + p.code}
                    aria-label={'查看 ' + p.code + ' ' + titleFor(p.code)}
                    aria-pressed={code === p.code}
                    onClick={() => go(p.code)}
                  >
                    {p.code}
                  </button>
                </div>
              ))}
            <span className="ax-arrow">
              ▲<br />N
            </span>
            <span className="ax-ruler" style={{ width: pct(500 / ((grid.w - 1) * grid.dx)) }}>
              500 m
            </span>
            <span className="ax-area">{grid.label}</span>
            {overlay && <span className="ax-trial">试叠 · 未配准</span>}
          </div>
          <div className="ax-row ax-spread ax-levels">
            <small>
              {grid.min} m　
              {layer.base === 0 ? <i /> : '–'}　{grid.max} m
            </small>
            <label>
              <input type="checkbox" checked={contours} onChange={(e) => setContours(e.target.checked)} /> 25
              m 等高线
            </label>
          </div>
          <div className="ax-row ax-spread ax-sample">
            <span>
              {!pts.length
                ? '点选地形任意两处，查看地表剖面。'
                : !section
                  ? '起点约 ' + Math.round(sample(grid, pts[0])) + ' m，请点选终点。'
                  : section.length < 30
                    ? '两点不足 30 m，难以分辨高差。'
                    : '直线 ' +
                      section.length +
                      ' m　·　高差 ' +
                      (section.delta > 0 ? '+' : '') +
                      section.delta +
                      ' m'}
            </span>
            {pts.length ? (
              <button onClick={() => setPts([])}>清除</button>
            ) : (
              <button
                onClick={() =>
                  setPts([
                    { x: 0.1, y: 0.5 },
                    { x: 0.9, y: 0.5 },
                  ])
                }
              >
                示例剖面
              </button>
            )}
          </div>
          {section && section.length >= 30 && (
            <div className="ax-profile">
              <svg
                width="100%"
                height="80"
                viewBox="0 0 400 80"
                preserveAspectRatio="none"
                aria-label="地表剖面"
              >
                <path
                  fill="#c8decb"
                  stroke="#266556"
                  strokeWidth="1.7"
                  vectorEffect="non-scaling-stroke"
                  d={
                    'M0 82 ' +
                    section.values
                      .map(
                        (v, i) =>
                          'L' +
                          (400 * i) / (section.values.length - 1) +
                          ' ' +
                          (72 - (63 * (v - section.low)) / Math.max(10, section.high - section.low)),
                      )
                      .join(' ') +
                    ' L400 82'
                  }
                />
              </svg>
              <div className="ax-row ax-spread">
                <small>
                  起 {section.values[0]} m　·　最高 {section.high} m　·　终 {section.values.at(-1)} m
                </small>
                <button onClick={() => add(summary)}>添入草稿</button>
              </div>
              <small>直线采样，纵轴已放大。植被与建筑可能影响数值。</small>
            </div>
          )}
          <details className="ax-overlay">
            <summary>叠加本地历史地图{overlay ? ' · ' + overlay.name : ''}</summary>
            <p>
              选择本地扫描图，按已知地貌调整位置。仅作目视对读，不能据此确定古道。切换区域或关闭地形后释放图片。
            </p>
            <input
              type="file"
              aria-label="选择历史图"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) {
                  warn('')
                  set(initial)
                  change({ url: URL.createObjectURL(f), name: f.name })
                }
              }}
            />
            {error && <p role="alert">{error}</p>}
            {overlay && (
              <>
                {adjust.map(([key, label, min, max]) => (
                  <label key={key}>
                    <span>{label}</span>
                    <input
                      aria-label={label}
                      type="range"
                      min={min}
                      max={max}
                      value={settings[key]}
                      onChange={(e) => set({ ...settings, [key]: Number(e.target.value) })}
                    />
                    <output>
                      {settings[key]}
                      {key === 'angle' ? '°' : '%'}
                    </output>
                  </label>
                ))}
                <div className="ax-row">
                  <button onClick={() => set(initial)}>重置位置</button>
                  <button onClick={() => change(undefined)}>移除图层</button>
                </div>
              </>
            )}
          </details>
        </>
      )}
      <details>
        <summary>地形来源与精度 · Copernicus GLO-30</summary>
        <small>
          WGS84，约 30 米格网。显示的是现代地表，无法精确分辨路面、洞口或古代坡度。色带按本图范围拉伸。
          <a
            href="https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM"
            target="_blank"
            rel="noreferrer"
          >
            数据说明 ↗
          </a>
          　{grid.tile}
          <br />
          produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
          2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
        </small>
      </details>
    </div>
  )
}
