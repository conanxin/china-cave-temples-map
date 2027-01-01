import { useState, useMemo, useRef, useEffect } from 'react'
import { images, useImage } from './AtlasLayers'
import { drawTerrain, type Grid, type XY, type Region } from './terrain'
import { footprints, stand, structures, observe } from './landscape'
import { type Survey } from './survey'
import { pointIn, type Pose } from './trail'
import { clamp } from './flight'
import old from './layers/peiping.webp'

const files = import.meta.glob<string>('./scenes/*-*.{png,webp}', {
  query: '?url',
  import: 'default',
  eager: true,
})
const get = (k: Region, name: string) => files['./scenes/' + k + '-' + name]
const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d', { willReadFrequently: true })!
}
function pixels(im: HTMLImageElement) {
  const ctx = canvas(im.naturalWidth, im.naturalHeight)
  ctx.drawImage(im, 0, 0)
  return ctx.getImageData(0, 0, im.naturalWidth, im.naturalHeight)
}
function path(ctx: CanvasRenderingContext2D, g: Grid, region: Region) {
  ctx.beginPath()
  for (const b of footprints[region]) {
    b.outline.forEach(([lon, lat], i) => {
      const p = pointIn(g, { lon, lat }),
        x = p.x * ctx.canvas.width,
        y = p.y * ctx.canvas.height
      if (!i) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.closePath()
  }
}
export const dates: Record<string, string[]> = {
  west: ['10.17', '10.30', '10.28'],
  '07A': ['10.24', '10.30', '10.03'],
  '07B': ['10.24', '10.30', '10.03'],
  '20': ['10.28', '10.24', '10.02'],
}
export function useScenes(base: Grid, k: Region, style: string) {
  const [year, select] = useState('环境'),
    [wood, forest] = useState(true),
    [built, build] = useState(true)
  const [survey, set] = useState<Survey>(),
    [loading, wait] = useState(false),
    [error, note] = useState('')
  const [blend, swipe] = useState(100)
  const years = k === 'west' ? ['1957', '1989', '2017', '2024', '环境'] : ['1989', '2017', '2024', '环境']
  const modern = year === '环境'
  const surf = useImage(get(k, 'surface.png')),
    chm = useImage(get(k, 'canopy.png'))
  const now = useImage(images[k])
  const historical = useImage(year === '1957' ? old : modern || year === '2024' ? '' : get(k, year + '.webp'))
  const g = useMemo<Grid>(() => {
    const frame = { ...base, fine: survey?.read }
    if (!surf) return frame
    const colors = pixels(surf).data
    if (colors.length !== base.w * base.h * 4) return frame
    frame.z = base.z.map((_, i) => (colors[i * 4] * 256 + colors[i * 4 + 1] - 1000) / 10)
    return frame
  }, [base, survey, surf])
  const canopy = useMemo(() => chm && pixels(chm), [chm])
  const env = useMemo(() => {
    if (!canopy) return
    const ctx = canvas(canopy.width, canopy.height)
    path(ctx, g, k)
    ctx.fill()
    return {
      trees: stand(g, canopy, ctx.getImageData(0, 0, canopy.width, canopy.height).data),
      houses: structures(g, k),
    }
  }, [k, g, canopy])
  const scenery = useMemo(
    () => (env && modern ? { ...env, wood, built } : undefined),
    [env, modern, wood, built],
  )
  const baseMap = useMemo(() => {
    if (typeof CanvasRenderingContext2D === 'undefined') return
    const el = document.createElement('canvas')
    drawTerrain(el, g, false)
    return el
  }, [g])
  const tex = useMemo(() => {
    if (!baseMap) return
    const w = baseMap.width,
      h = baseMap.height,
      ctx = canvas(w, h)
    ctx.drawImage(baseMap, 0, 0)
    if (now && (modern ? style === '影像' : year === '2024' || blend < 100)) {
      ctx.save()
      if (!modern && year !== '2024') {
        ctx.beginPath()
        ctx.rect((w * blend) / 100, 0, w, h)
        ctx.clip()
      }
      ctx.globalAlpha = modern ? 0.7 : 0.9
      ctx.drawImage(now, 0, 0, w, h)
      ctx.restore()
    }
    if (!modern && historical) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, (w * blend) / 100, h)
      ctx.clip()
      ctx.globalAlpha = 0.95
      ctx.drawImage(historical, 0, 0, w, h)
      ctx.restore()
    }
    ctx.globalAlpha = 1
    if (modern && wood && canopy) {
      const src = canvas(canopy.width, canopy.height)
      const tint = src.createImageData(canopy.width, canopy.height)
      for (let i = 0; i < tint.data.length; i += 4) {
        const val = canopy.data[i],
          tree = val & 63,
          cover = val >> 6
        tint.data[i] = cover === 2 ? 145 : 44
        tint.data[i + 1] = cover === 2 ? 151 : 92
        tint.data[i + 2] = cover === 2 ? 75 : 53
        tint.data[i + 3] = clamp(tree * 9 + (cover === 1 ? 49 : cover === 2 ? 39 : 0), 0, 152)
      }
      src.putImageData(tint, 0, 0)
      ctx.drawImage(src.canvas, 0, 0, w, h)
    }
    if (modern && built) {
      path(ctx, g, k)
      ctx.fillStyle = '#ead6b1'
      ctx.fill()
      ctx.strokeStyle = '#5b3f2c'
      ctx.lineWidth = 0.8
      ctx.stroke()
    }
    return ctx.getImageData(0, 0, w, h)
  }, [baseMap, style, now, year, historical, blend, k, g, modern, wood, canopy, built])
  const file = useRef<HTMLInputElement>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  async function load(f: File) {
    wait(true)
    note('')
    try {
      if (f.size > 300 * 1024 * 1024) throw Error('请先裁到试区范围，单个文件不超过 300 MB。')
      const { readSurvey } = await import('./survey')
      const data = await readSurvey(await f.arrayBuffer(), base, f.name)
      if (mounted.current) set(data)
    } catch (err) {
      if (mounted.current) note((err as Error).message || '未读到高程文件。')
    } finally {
      if (mounted.current) wait(false)
    }
  }
  return {
    year,
    years,
    modern,
    wood,
    built,
    forest,
    build,
    select: (y: string) => {
      select(y)
      swipe(100)
    },
    blend,
    swipe,
    texture: tex,
    g,
    scenery,
    survey,
    set,
    file,
    load,
    error,
    loading,
    k,
    ready: !!surf,
    loaded: modern || year === '2024' ? !!now : !!historical && (blend === 100 || !!now),
  }
}
type Scenes = ReturnType<typeof useScenes>
export function SceneBar({ s }: { s: Scenes }) {
  return (
    <div className="sv-periods" aria-label="年代场景">
      {s.years.map((year) => (
        <button key={year} aria-pressed={s.year === year} onClick={() => s.select(year)}>
          {year}
        </button>
      ))}
    </div>
  )
}
export function ScenePanel({
  s,
  focus,
  pose,
  eye,
}: {
  s: Scenes
  eye: number
  focus: (p: XY, yaw: number, pitch?: number) => void
  pose: Pose
}) {
  const { k, g, year, survey } = s
  const title =
    year === '1989' ? 'Landsat 5 · 30 m' : year === '1957' ? '《北平》图 · 粗配准' : 'Sentinel-2 · 10 m'
  const datesAt = dates[k][['1989', '2017', '2024'].indexOf(year)]
  const list = footprints[k]
  const choices = list
    .map((b, i) => ({ id: b.id, i, name: b.name || '建筑 ' + (i + 1) }))
    .sort((a, b) => Number(!!list[b.i].name) - Number(!!list[a.i].name))
  const [id, pick] = useState(choices[0].id)
  function inspect() {
    if (!s.scenery) return
    const best = observe(
      g,
      s.scenery,
      list.findIndex((t) => t.id === id),
      eye,
    )
    focus(best, best.yaw, best.pitch)
  }
  return (
    <section className="sv-panel">
      {s.modern ? (
        <>
          <div className="ax-row">
            <button aria-pressed={s.wood} onClick={() => s.forest(!s.wood)}>
              植被
            </button>
            <button aria-pressed={s.built} onClick={() => s.build(!s.built)}>
              建筑 · {list.length}
            </button>
          </div>
          {s.built && (
            <div className="ax-row">
              <select aria-label="观察建筑" value={id} onChange={(e) => pick(+e.target.value)}>
                {choices.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <button disabled={!s.scenery} onClick={inspect}>
                看建筑
              </button>
            </div>
          )}
          <small>
            树冠高度来自遥感估计。建筑按{' '}
            <a href={'https://www.openstreetmap.org/way/' + id} target="_blank" rel="noreferrer">
              OSM 轮廓
            </a>
            示意拉高，未实测楼高。
          </small>
        </>
      ) : (
        <>
          <b>
            {year}
            {datesAt ? '.' + datesAt : ''} · {title}
          </b>
          {year !== '2024' && (
            <label className="sv-divider">
              {year} ← 分界 {s.blend}% → 2024
              <input
                type="range"
                min={0}
                max={100}
                aria-label="今昔分界"
                value={s.blend}
                onChange={(e) => s.swipe(+e.target.value)}
              />
            </label>
          )}
          <small>
            底图按年代替换，地形与引导线仍用现代资料。现代建筑和树木已隐藏。
            {year === '1957' ? '只能对读聚落方位。' : ''}
          </small>
        </>
      )}
      {!s.loaded && <small>年份图层尚未载入。</small>}
      <details className="sv-dem">
        <summary>
          {survey ? '本地高程 · ' + survey.spacing.toFixed(1) + ' m' : '高程数据 · 导入精细地形'}
        </summary>
        <p>
          底层为 Copernicus GLO-30，约 30 米格网，
          {s.ready ? '数值保留一位小数，精度仍受原始格网限制。' : '正在读取小数高程。'}可加载单波段
          GeoTIFF，以米为单位，仅本次使用。支持正北朝上的 WGS84、CGCS2000 经纬度及 WGS84 北半球 UTM。
        </p>
        <input
          ref={s.file}
          hidden
          type="file"
          aria-label="本地高程 GeoTIFF"
          accept=".tif,.tiff"
          onChange={(ev) => {
            const f = ev.target.files?.[0]
            if (f) void s.load(f)
            ev.target.value = ''
          }}
        />
        <div className="ax-row">
          <button disabled={s.loading} onClick={() => s.file.current?.click()}>
            {s.loading ? '读取中…' : '加载 GeoTIFF'}
          </button>
          {survey && (
            <>
              <button onClick={() => focus(survey.center, pose.yaw)}>到覆盖区</button>
              <button onClick={() => s.set(undefined)}>移除高程</button>
            </>
          )}
        </div>
        {s.error && <p role="alert">{s.error}</p>}
        {survey && (
          <p>
            {survey.file} · EPSG {survey.epsg} · 约覆盖 {survey.ratio}% ·{' '}
            {survey.read(pose) != null ? '当前使用导入高程' : '此处沿用底层地形'}
            。切换试区或离开时释放。请核对垂直基准。
          </p>
        )}
      </details>
      <details>
        <summary>资料与读图限制</summary>
        <p>
          综合环境使用 2024 影像、ESA WorldCover 2021、
          <a href="https://registry.opendata.aws/dataforgood-fb-forestsv2/" target="_blank" rel="noreferrer">
            WRI / Meta 树冠 V2
          </a>{' '}
          与 © OpenStreetMap contributors。林冠聚合到约 5 米，再按局部峰值布置树簇，树形和建筑立面为示意。
        </p>
        <p>
          历史分界线沿经度切分，在方位图中左西右东。跨年图像的季节、传感器与处理方式不同。
          <a
            href="https://github.com/conanxin/china-cave-temples-map/blob/main/docs/explore-v08.md"
            target="_blank"
            rel="noreferrer"
          >
            来源与方法 ↗
          </a>
        </p>
      </details>
    </section>
  )
}
