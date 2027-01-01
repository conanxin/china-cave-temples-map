import { useEffect, useMemo, useState } from 'react'
import { drawTerrain, type Region, type Grid } from './terrain'
import { windowLegs, covered, ink, example, rows, cols, flightPath, km } from './walk'
import type { Walks } from './useWalks'
import west from './layers/west.webp'
import n from './layers/07A.webp'
import s from './layers/07B.webp'
import east from './layers/20.webp'
import old from './layers/peiping.webp'
import large from './layers/vicinity.webp'
export const images = { west, '07A': n, '07B': s, '20': east }
const dates = { west: '10 月 28 日', '07A': '10 月 3 日', '07B': '10 月 3 日', '20': '10 月 2 日' }
const names = ['地形', '卫星', '1957 北平'] as const
const sheet = 'https://maps.lib.utexas.edu/maps/ams/china/txu-oclc-10552568-nj50-2.jpg'
export function useImage(url: string) {
  const [img, set] = useState<HTMLImageElement>()
  useEffect(() => {
    if (!url) return
    let keep = true
    const image = new Image()
    image.onload = () => {
      if (keep) set(image)
    }
    image.src = url
    return () => {
      keep = false
    }
  }, [url])
  return url && img?.getAttribute('src') === url ? img : undefined
}
export function useLayers(g: Grid, region: Region, mode: string, walk: Walks) {
  const [base, choose] = useState(
    mode === '1957' && region === 'west' ? 2 : mode === 'sat' || mode === 'replay' || walk.chosen ? 1 : 0,
  )
  const [mix, setMix] = useState(80)
  const [fog, setFog] = useState(!!walk.chosen || mode === 'replay')
  const [leg, pickLeg] = useState(0)
  const [selected, pick] = useState(mode === 'replay' ? 'demo' : walk.chosen)
  useEffect(() => {
    if (mode === 'replay') {
      choose(1)
      pick('demo')
      setFog(true)
    }
    if (mode === 'sat') choose(1)
    if (mode === '1957' && region === 'west') choose(2)
  }, [mode, region])
  const satellite = useImage(base ? images[region] : '')
  const map = useImage(base === 2 ? old : '')
  const demo = useMemo(() => example(g), [g])
  const options = useMemo(
    () =>
      [...walk.walks, ...(walk.draft ? [walk.draft] : []), demo]
        .map((w) => ({ w, lines: windowLegs(w, g) }))
        .filter((a) => a.lines.length),
    [walk.walks, walk.draft, demo, g],
  )
  const chosen = options.find((a) => a.w.id === selected)
  const plan = chosen?.w.source === '计划'
  const all = selected === 'all'
  const paths = useMemo(
    () =>
      all
        ? options.filter((a) => !['计划', '演示'].includes(a.w.source)).flatMap((a) => a.lines)
        : (chosen?.lines ?? []),
    [all, options, chosen],
  )
  const cells = useMemo(() => covered(paths), [paths])
  const flights = useMemo(
    () =>
      paths
        .map((p) => flightPath(g, p))
        .filter((r) => r.length > 2)
        .sort((a, b) => b.length - a.length),
    [g, paths],
  )
  const flight = flights[leg] ?? flights[0]
  const cache = useMemo(() => new Map<boolean, HTMLCanvasElement>(), [g])
  const draw = useMemo(() => {
    return (canvas: HTMLCanvasElement, edge: boolean, clean = false) => {
      let terrain = cache.get(edge)
      if (!terrain) {
        terrain = document.createElement('canvas')
        drawTerrain(terrain, g, edge)
        cache.set(edge, terrain)
      }
      const w = (canvas.width = terrain.width),
        h = (canvas.height = terrain.height)
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(terrain, 0, 0)
      if (satellite) {
        ctx.globalAlpha = 1
        ctx.drawImage(satellite, 0, 0, w, h)
        if (map && !clean) {
          ctx.globalAlpha = mix / 100
          ctx.drawImage(map, 0, 0, w, h)
        }
        if (edge || !clean) {
          ctx.globalAlpha = edge ? 0.23 : 0.075
          ctx.drawImage(terrain, 0, 0)
        }
        ctx.globalAlpha = 1
      }
      if (!clean && paths.length) ink(canvas, paths, cells, fog && !plan, !!plan)
    }
  }, [g, satellite, map, mix, paths, cells, fog, plan, cache])
  const label =
    base === 2
      ? '1957 北平图粗配 · 现代地表'
      : base === 1
        ? 'Sentinel-2 · 2024 年 ' + dates[region]
        : 'GLO-30 地表'
  return {
    base,
    choose,
    mix,
    setMix,
    fog,
    setFog,
    leg,
    pickLeg,
    options,
    chosen,
    plan,
    all,
    paths,
    cells,
    flight,
    flights,
    draw,
    label,
    region,
    selected,
    pick,
    map,
    satellite,
  }
}
export type Layers = ReturnType<typeof useLayers>
export function LayerBar({ layer: L, mode, open }: { layer: Layers; mode: string; open: () => void }) {
  const is3d = mode === '3d' || mode === 'replay',
    align = mode === 'align'
  return (
    <div className="af-layers">
      <div className="ax-row ax-spread">
        <div className="af-switch ax-row">
          {names.slice(0, L.region === 'west' && !align ? 3 : 2).map((n, i) => (
            <button
              key={n}
              aria-pressed={i === (align && L.base === 2 ? 1 : L.base)}
              onClick={() => L.choose(i)}
            >
              {n}
            </button>
          ))}
        </div>
        {!align && (
          <div className="ax-row">
            <select
              aria-label="轨迹图层"
              value={L.all ? 'all' : (L.chosen?.w.id ?? '')}
              onChange={(e) => {
                L.pick(e.target.value)
                L.setFog(true)
                L.pickLeg(0)
              }}
            >
              <option value="">显示轨迹…</option>
              {L.options.some((a) => !['计划', '演示'].includes(a.w.source)) && (
                <option value="all">所有已记录轨迹</option>
              )}
              {L.options.map(({ w }) => (
                <option key={w.id} value={w.id}>
                  {w.source} · {w.name}
                </option>
              ))}
            </select>
            <button onClick={open}>轨迹档案 ↗</button>
          </div>
        )}
      </div>
      {L.base > 0 && (
        <small>
          {L.satellite ? 'Sentinel-2 · 2024 年 ' + dates[L.region] + ' · 10 m 真彩色' : '正在加载卫星影像…'}
        </small>
      )}
      {L.base === 2 && !align && (
        <>
          <label className="af-mix">
            卫星
            <input
              type="range"
              min={0}
              max={100}
              value={L.mix}
              aria-label="北平图占比"
              onChange={(e) => L.setMix(+e.target.value)}
            />
            旧图 {L.mix}%
          </label>
          <details className="af-hist">
            <summary>1957《北平》· 图网粗配，仅供区域对读</summary>
            <div>
              <img src={large} alt="北平图石佛至卢沟桥一带，框示现图大致范围" />
              <i />
            </div>
            <p>图上 Shih-fo 附近的小圈表示聚落。对照今地形，哪些山口、村镇与干道关系还能辨认？</p>
            <small>
              AMS L500，NJ 50-2，1954 年编绘，1957 年 9 月初印，1∶25
              万。依据印刷网格近似定位，未校准地方基准差，不能据此落定旧机位。山体为现代地表。
              <a target="_blank" rel="noreferrer" href={sheet}>
                查看馆藏整幅 ↗
              </a>
            </small>
          </details>
        </>
      )}
      {!align && L.paths.length > 0 && (
        <div className="ax-row af-fog">
          {L.plan ? (
            <small>虚线为计划路线，不计入探索。</small>
          ) : (
            <>
              <label>
                <input type="checkbox" checked={L.fog} onChange={(e) => L.setFog(e.target.checked)} />{' '}
                探索迷雾
              </label>
              <small>
                {L.chosen?.w.source === '演示' ? '模拟 · 不保存　' : ''}采样覆盖 {L.cells.size} /{' '}
                {rows * cols} 格
              </small>
            </>
          )}
          {is3d && L.flights.length > 1 && (
            <select value={L.leg} aria-label="回放分段" onChange={(e) => L.pickLeg(+e.target.value)}>
              {L.flights.map((a, i) => (
                <option key={i} value={i}>
                  第 {i + 1} 段 · {km(a.length)}
                </option>
              ))}
            </select>
          )}
          {is3d && !L.flight && <small>无连续点可回放，改用剖面或示例。</small>}
        </div>
      )}
    </div>
  )
}
export type Paint = (canvas: HTMLCanvasElement, edge: boolean, clean?: boolean) => void
export type PlayPath = ReturnType<typeof flightPath>
