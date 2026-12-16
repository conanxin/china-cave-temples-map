import { useEffect, useRef, useState } from 'react'
import { drawTerrain, type Grid, type Region, type XY } from './terrain'
import { download } from './journal'
import { register, exercisePairs, worldFile, importTies, type Tie, type Sheet } from './registration'

function Board({
  label,
  url,
  points,
  click,
  pending,
  zoom,
}: {
  label: string
  url: string
  points: { p: XY; check: boolean }[]
  click: (p: XY) => void
  pending?: XY
  zoom: number
}) {
  return (
    <div className="xa-board">
      <b>{label}</b>
      <div>
        <div
          style={{ width: zoom * 100 + '%' }}
          onClick={(e) => {
            const b = e.currentTarget.getBoundingClientRect()
            click({ x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height })
          }}
        >
          <img alt={label} src={url} draggable={false} />
          {points.map(({ p, check }, i) => (
            <span
              key={i}
              className={check ? 'is-check' : ''}
              style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }}
            >
              {i + 1}
            </span>
          ))}
          {pending && (
            <span className="is-next" style={{ left: pending.x * 100 + '%', top: pending.y * 100 + '%' }}>
              ＋
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
type Props = {
  draw: import('./AtlasLayers').Paint
  satellite: boolean
  grid: Grid
  region: Region
  report: (real: boolean) => void
  add: (s: string) => void
}
export function RegisterPanel({ draw, satellite, grid, region, report, add }: Props) {
  const [map, setMap] = useState('')
  const [sheet, setSheet] = useState<Sheet>()
  const [src, setSrc] = useState('')
  const [pairs, put] = useState<Tie[]>([])
  const [pending, pick] = useState<XY>()
  const [role, choose] = useState<Tie['role']>('fit')
  const [opacity, fade] = useState(55)
  const [zoom, scale] = useState(1)
  const [error, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = useRef<HTMLCanvasElement>(null)
  const base = useRef<HTMLCanvasElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const up = useRef<HTMLInputElement>(null),
    restore = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (typeof CanvasRenderingContext2D === 'undefined') return
    const c = document.createElement('canvas')
    draw(c, !satellite, true)
    base.current = c
    setMap(c.toDataURL())
  }, [grid, draw, satellite])
  useEffect(
    () => () => {
      if (src.startsWith('blob:')) URL.revokeObjectURL(src)
    },
    [src],
  )
  let result: ReturnType<typeof register> | undefined,
    reason = ''
  if (pairs.length >= 3)
    try {
      result = register(grid, pairs)
    } catch (e) {
      reason = (e as Error).message
    }
  const ready = result?.check != null
  useEffect(() => {
    if (ready && sheet && !result?.mirrored) report(!sheet.exercise)
  }, [ready, sheet, result?.mirrored, report])
  function render() {
    const c = preview.current,
      b = base.current,
      im = image.current
    if (!c || !b || !result || !im?.naturalWidth) return
    c.width = b.width
    c.height = b.height
    const ctx = c.getContext('2d')!
    ctx.drawImage(b, 0, 0)
    const [a, x, t, y, d, u] = result.model.params
    ctx.setTransform(a * c.width, y * c.height, x * c.width, d * c.height, t * c.width, u * c.height)
    ctx.globalAlpha = opacity / 100
    ctx.drawImage(im, 0, 0, 1, 1)
  }
  useEffect(render, [pairs, opacity, src, map])
  function reset(url: string, s: Sheet, arr: Tie[]) {
    setSrc(url)
    setSheet(s)
    put(arr)
    pick(undefined)
    warn('')
    scale(1)
    choose('fit')
  }
  function demo() {
    const c = document.createElement('canvas'),
      b = document.createElement('canvas')
    drawTerrain(b, grid, true)
    c.width = 896
    c.height = Math.round(b.height * 0.8)
    const ctx = c.getContext('2d')!
    ctx.filter = 'sepia(0.92) contrast(1.3)'
    ctx.drawImage(b, b.width * 0.1, b.height * 0.1, b.width * 0.8, b.height * 0.8, 0, 0, c.width, c.height)
    reset(
      c.toDataURL(),
      {
        name: '现代地形裁片 · 配准练习',
        width: c.width,
        height: c.height,
        fingerprint: 'demo-v1-' + region,
        exercise: true,
      },
      exercisePairs,
    )
  }
  async function open(f?: File) {
    if (!f) return
    const url = URL.createObjectURL(f)
    setBusy(true)
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type))
        throw Error('请选择 PNG、JPEG 或 WebP。')
      const im = new Image()
      im.src = url
      await im.decode()
      const hash = await crypto.subtle.digest('SHA-256', await f.arrayBuffer())
      reset(
        url,
        {
          name: f.name,
          width: im.naturalWidth,
          height: im.naturalHeight,
          fingerprint: Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join(''),
          exercise: false,
        },
        [],
      )
    } catch {
      URL.revokeObjectURL(url)
      warn('无法读取图片，请在安全网页中选择 PNG、JPG 或 WebP。')
    } finally {
      setBusy(false)
    }
  }
  const controls = pairs.filter((p) => p.role === 'fit').length
  const info = result
    ? '控制点 RMSE ' +
      result.fit.toFixed(1) +
      ' m，独立检查 ' +
      (result.check == null ? '未做' : result.check.toFixed(1) + ' m')
    : ''
  return (
    <div className="xa-register">
      <div className="ax-row">
        <button className="ax-primary" disabled={busy} onClick={() => up.current?.click()}>
          选择原图
        </button>
        <button onClick={demo} disabled={busy || !map}>
          载入配准练习
        </button>
        <input
          hidden
          ref={up}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="配准原图"
          onChange={(e) => {
            open(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {!sheet ? (
        <>
          <p>在原图和现代地形上依次点选同一地物。至少选三对分布较开的控制点，再预留一对独立检查点。</p>
          {map && <img className="xa-intro" src={map} alt={grid.label + ' 配准参考地形'} />}
          <small>
            练习使用现代地形裁片，演示一次有意偏移的独立检查。自己的历史图只在本机读取。离开工作台或刷新前请导出点对。
          </small>
        </>
      ) : (
        <>
          <p>
            <b>{sheet.name}</b>　{sheet.width} × {sheet.height} px
          </p>
          {sheet.exercise && <small>练习图由当前现代地形裁出，第 5 对故意偏移。练习不作为历史证据。</small>}
          <div className="ax-row ax-spread">
            <select
              aria-label="新点对用途"
              value={role}
              onChange={(e) => choose(e.target.value as Tie['role'])}
            >
              <option value="fit">控制点</option>
              <option value="check">独立检查点</option>
            </select>
            <button disabled={!pending} onClick={() => pick(undefined)}>
              取消选点
            </button>
            <select aria-label="配准放大" value={zoom} onChange={(e) => scale(+e.target.value)}>
              {[1, 2, 4, 8].map((n) => (
                <option key={n} value={n}>
                  {n} ×
                </option>
              ))}
            </select>
          </div>
          <div className="xa-boards">
            <Board
              url={src}
              label="① 原图"
              zoom={zoom}
              pending={pending}
              points={pairs.map((p) => ({ p: p.image, check: p.role === 'check' }))}
              click={(p) => {
                pick(p)
                warn('')
              }}
            />
            <Board
              url={map}
              label={satellite ? '② 卫星影像' : '② 现代地形'}
              zoom={zoom}
              points={pairs.map((p) => ({ p: p.map, check: p.role === 'check' }))}
              click={(p) => {
                if (!pending) return warn('请先在原图上点选。')
                if (pairs.length >= 100) return warn('本次已满 100 对。')
                put([...pairs, { role, image: pending, map: p }])
                pick(undefined)
                warn('')
              }}
            />
          </div>
          <small>
            {pending ? '请在现代地形中点击同一地物。' : '先点原图，再点现代地形。'}　{controls} 个控制点 ·{' '}
            {pairs.length - controls} 个检查点。离开前请导出点对，原图另存。
          </small>
          {reason && <p role="alert">{reason}</p>}
          <img hidden alt="" src={src} ref={image} onLoad={render} />
          {result && (
            <>
              <div className="xa-stat">
                <b>{info}</b>
                {result.mirrored ? (
                  <p>拟合出现镜像，请复核点序和原图朝向。暂不输出坐标文件。</p>
                ) : !ready ? (
                  <p>拟合误差不能代替独立检查。三点恰好拟合也可能严重错位。</p>
                ) : (
                  <small>检查点不参与拟合。请结合底图分辨率和地物稳定性判断误差。</small>
                )}
              </div>
              <canvas ref={preview} aria-label="仿射配准叠图" />
              <label className="xa-fade">
                原图占比
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={opacity}
                  onChange={(e) => fade(+e.target.value)}
                />
                {opacity}%
              </label>
            </>
          )}
          <div className="xa-pairs">
            {pairs.map((p, i) => (
              <div className="ax-row ax-spread" key={i}>
                <b>{i + 1}</b>
                <select
                  aria-label={'点对用途 ' + (i + 1)}
                  value={p.role}
                  onChange={(e) =>
                    put(pairs.map((t, j) => (j === i ? { ...t, role: e.target.value as Tie['role'] } : t)))
                  }
                >
                  <option value="fit">控制</option>
                  <option value="check">检查</option>
                </select>
                <small>{result ? result.residuals[i].toFixed(1) + ' m' : '待计算'}</small>
                <button
                  aria-label={'删除点对 ' + (i + 1)}
                  onClick={() => put(pairs.filter((_, j) => j !== i))}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
          <div className="ax-row">
            <button
              onClick={() =>
                download(
                  JSON.stringify(
                    {
                      schema: 'atlas-registration/1',
                      region,
                      source: sheet,
                      pairs,
                      crs: 'WGS84',
                      normalized: true,
                      result,
                    },
                    null,
                    2,
                  ),
                  'registration-' + region + '.json',
                  'application/json',
                )
              }
            >
              导出点对
            </button>
            <button onClick={() => restore.current?.click()}>恢复点对</button>
            <input
              hidden
              ref={restore}
              aria-label="选择配准点对"
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  put(importTies(await file.text(), region, sheet))
                  pick(undefined)
                  warn('')
                } catch (e) {
                  warn((e as Error).message)
                }
              }}
            />
            {result && (
              <button
                onClick={() =>
                  add(
                    (sheet.exercise ? '【配准练习】' : '【仿射试配】') +
                      sheet.name +
                      '，' +
                      grid.label +
                      '，' +
                      info +
                      (result!.mirrored ? '，镜像待核。' : '。'),
                  )
                }
              >
                记录误差
              </button>
            )}
            {result && !sheet.exercise && !result.mirrored && (
              <button
                onClick={() =>
                  download(
                    worldFile(grid, sheet, result!),
                    sheet.name.replace(/\.[^.]+$/, '') + '.wld',
                    'text/plain',
                  )
                }
              >
                导出 WLD
              </button>
            )}
          </div>
          <small>
            更换原图或区域前，导出点对并保留原始文件。WLD 使用 WGS84
            经纬度，配合相同方向和尺寸的原图使用。像素位置按图像左上角为原点。
          </small>
        </>
      )}
    </div>
  )
}
