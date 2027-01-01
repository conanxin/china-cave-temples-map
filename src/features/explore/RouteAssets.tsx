import { useState, useEffect, useRef } from 'react'
import { type Pilot, titleFor } from './evidenceLayers'
import type { Walks } from './useWalks'
import { type Position, pointIn, inside } from './trail'
import { type Photo, library, types } from './album'
import { type Layer, type Mesh } from './meshView'
import type { Grid } from './terrain'
import { type Anchor, type ModelPlacement, placements, fromTags } from './fieldRoute'
import { uid } from './walk'
import { usePhoto } from './PhotoPair'
type Incoming = { file: File; position?: Position; date: string; reason: string; code: string }
function Preview({ file }: { file: File }) {
  const src = usePhoto(file)
  return <img className="xr-mini" src={src} alt={file.name} />
}
export function FieldFiles({
  walk,
  g,
  pilot,
  at,
  update,
  selected,
  chooseTrack,
}: {
  walk: Walks
  g: Grid
  pilot?: Pilot
  at: Position
  update: (photos: Photo[]) => void
  selected?: Photo
  chooseTrack: () => void
}) {
  const [queue, set] = useState<Incoming[]>([]),
    [busy, wait] = useState(false),
    [status, note] = useState('')
  const [minutes, adjust] = useState(0)
  const input = useRef<HTMLInputElement>(null),
    track = useRef<HTMLInputElement>(null)
  async function scan(files: File[]) {
    wait(true)
    note('读取拍摄时间和位置…')
    try {
      const exif = await import('exifr')
      const rows: Incoming[] = []
      let skipped = 0
      for (const file of files) {
        if (!types.includes(file.type)) {
          skipped++
          continue
        }
        const url = URL.createObjectURL(file)
        try {
          const image = new Image()
          image.src = url
          await image.decode()
        } catch {
          skipped++
          continue
        } finally {
          URL.revokeObjectURL(url)
        }
        const tags = await exif
          .parse(file, {
            reviveValues: false,
            translateValues: false,
            pick: [
              'GPSLongitude',
              'GPSLatitude',
              'GPSLongitudeRef',
              'GPSLatitudeRef',
              'GPSImgDirection',
              'GPSImgDirectionRef',
              'OffsetTimeOriginal',
              'DateTimeOriginal',
            ],
          })
          .catch(() => null)
        const row = fromTags(tags ?? {}, walk.walks, minutes)
        if (row.position && !inside(pointIn(g, row.position))) {
          skipped++
          continue
        }
        rows.push({ file, ...row, code: 'H' })
      }
      set(rows)
      note('待核 ' + rows.length + ' 张，跳过范围外或不可读照片 ' + skipped + ' 张。')
    } catch (e) {
      note(String(e))
    } finally {
      wait(false)
    }
  }
  async function save() {
    wait(true)
    try {
      const good = queue
        .filter((r) => r.position)
        .map(({ file, position, date, code }) => ({ file, position, date, code, memo: '', id: uid() }))
      const current = await library()
      const fresh = good.filter(
        (p, i) =>
          ![...current, ...good.slice(0, i)].some(
            (q) =>
              q.file.name === p.file.name &&
              q.file.size === p.file.size &&
              q.file.lastModified === p.file.lastModified,
          ),
      )
      update(await library({ add: fresh }))
      set(queue.filter((r) => !r.position))
      note('摄影档案已新增 ' + fresh.length + ' 张，跳过重复 ' + (good.length - fresh.length) + ' 张。')
    } catch {
      note('保存失败，请检查本机存储。')
    } finally {
      wait(false)
    }
  }
  function change(index: number, v: Partial<Incoming>) {
    set((rows) => rows.map((r, i) => (index === i ? { ...r, ...v } : r)))
  }
  return (
    <details className="xr-tools">
      <summary>导入实测轨迹与照片</summary>
      <p>
        先导入 GPX，再选照片或全景。优先读取照片
        GPS。缺失时，按拍摄时间查找唯一匹配的实测轨迹段。无时区时按北京时间。
      </p>
      <div className="ax-row">
        <button disabled={!walk.ready || busy} onClick={() => track.current?.click()}>
          导入路线 GPX
        </button>
        <input
          hidden
          ref={track}
          aria-label="西山轨迹"
          type="file"
          accept=".gpx"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) {
              wait(true)
              try {
                await walk.load(f)
                chooseTrack()
              } finally {
                wait(false)
              }
            }
          }}
        />
        <button disabled={busy} onClick={() => input.current?.click()}>
          选取照片或全景
        </button>
        <input
          hidden
          ref={input}
          aria-label="西山照片"
          type="file"
          accept={types.join(',')}
          multiple
          onChange={(e) => {
            const fs = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (fs.length) void scan(fs)
          }}
        />
      </div>
      <label>
        匹配时为拍摄时间加上（分钟）
        <input
          type="number"
          min="-1440"
          max="1440"
          value={minutes}
          onChange={(e) => adjust(+e.target.value)}
        />
      </label>
      <small>
        {walk.status} {walk.warning} {status}
      </small>
      {!!queue.length && (
        <>
          <div className="ax-row">
            <button onClick={() => scan(queue.map((r) => r.file))} disabled={busy}>
              重新匹配
            </button>
            <button className="ax-primary" disabled={busy || !queue.some((r) => r.position)} onClick={save}>
              保存已定位照片
            </button>
          </div>
          <small>只有点保存后才写入本机。原片保留元数据。重新匹配会重算候选机位。</small>
          {queue.map((q, i) => (
            <div className="xr-candidate" key={i}>
              <Preview file={q.file} />
              <b>{q.file.name}</b>
              <small>
                {q.reason} {q.position && q.position.lat.toFixed(5) + ' / ' + q.position.lon.toFixed(5)}
              </small>
              <input
                type="date"
                aria-label={'拍摄日期 ' + (i + 1)}
                value={q.date}
                onChange={(e) => change(i, { date: e.target.value })}
              />
              <div className="ax-row">
                <button
                  disabled={busy}
                  onClick={() => change(i, { position: at, reason: '手选路上机位', code: 'H' })}
                >
                  用当前站位
                </button>
                {pilot && (
                  <select
                    aria-label={'关联旧机位 ' + (i + 1)}
                    value={q.code}
                    onChange={(e) => {
                      const p = pilot.pins.find((p) => p.code === e.target.value)
                      if (p)
                        change(i, {
                          code: p.code,
                          position: { lon: p.lng, lat: p.lat, method: '旧机位' },
                          reason: '手选旧机位 ' + p.code,
                        })
                    }}
                  >
                    <option disabled value="H">
                      选择旧机位
                    </option>
                    {pilot.pins.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} {titleFor(p.code)}
                      </option>
                    ))}
                  </select>
                )}
                <button onClick={() => set((rows) => rows.filter((_, j) => j !== i))}>跳过</button>
              </div>
            </div>
          ))}
        </>
      )}
      {selected && <small>当前照片 · {selected.file.name}。在摄影档案可校正朝向、时间和位置。</small>}
    </details>
  )
}

export function Models({
  at,
  g,
  change,
  year,
  onYear,
}: {
  at: Position
  g: Grid
  change: (l?: Layer) => void
  year: string
  onYear: (y: string) => void
}) {
  const [items, list] = useState<ModelPlacement[]>([]),
    [current, set] = useState<ModelPlacement>()
  const [mesh, loaded] = useState<Mesh>(),
    [error, note] = useState(''),
    [busy, wait] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    placements()
      .then(list)
      .catch(() => note('浏览器不支持保存模型，仅可临时预览。'))
  }, [])
  useEffect(() => {
    change(current && mesh && current.era === year ? { anchor: current, mesh } : undefined)
  }, [mesh, current, change, year])
  async function load(v: ModelPlacement) {
    wait(true)
    note('读取模型…')
    try {
      const { readMesh } = await import('./readMesh')
      const model = await readMesh(v.file, v.zUp)
      set(v)
      loaded(model)
      note('已载入。以包围盒底面中心定位，预览后请保存。')
    } catch (e) {
      note('无法读取模型。' + (e instanceof Error ? e.message : ''))
    } finally {
      wait(false)
    }
  }
  function patch(p: Partial<Anchor>) {
    if (current) set({ ...current, ...p })
  }
  async function persist(remove: boolean) {
    if (!current) return
    try {
      const rows = await placements(remove ? undefined : current, remove ? current.id : undefined)
      list(rows)
      if (remove) {
        set(undefined)
        loaded(undefined)
      }
      note(remove ? '本机模型已移除。' : '模型和放置参数已存入本机。')
    } catch {
      note('保存失败，请检查可用空间。')
    }
  }
  return (
    <details className="xr-tools">
      <summary>摄影测量模型 · {items.length} 件</summary>
      <p>
        选择自包含 GLB、单文件 OBJ 或
        PLY。模型中心先放在当前站位，后退几米即可观察。每次显示一件，按对应年代切换。
      </p>
      <input
        hidden
        ref={input}
        type="file"
        aria-label="本地三维模型"
        accept=".glb,.ply,.obj"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (f)
            void load({
              file: f,
              id: uid(),
              lat: at.lat,
              lon: at.lon,
              yaw: 0,
              scale: 1,
              lift: 0,
              zUp: /\.ply$/i.test(f.name),
              era: year,
            })
        }}
      />
      <div className="ax-row">
        <button onClick={() => input.current?.click()} disabled={busy}>
          选择模型
        </button>
        {current && (
          <button
            disabled={busy}
            onClick={() => {
              set(undefined)
              loaded(undefined)
              note('')
            }}
          >
            关闭预览
          </button>
        )}
      </div>
      {items.map((i) => (
        <button
          key={i.id}
          disabled={busy}
          onClick={() => {
            onYear(i.era)
            void load(i)
          }}
        >
          {i.era} · {i.file.name}
        </button>
      ))}
      <p role="status">{error}</p>
      {current && mesh && (
        <>
          <strong>{current.file.name}</strong>
          <small>
            {mesh.vertices} 顶点 · {mesh.faces} 三角面 · 宽 / 高 / 深{' '}
            {mesh.span.map((x) => (x * current.scale).toFixed(2)).join(' / ')} m
          </small>
          <div className="xr-fields">
            {(
              [
                ['lon', '经度'],
                ['lat', '纬度'],
                ['yaw', '顺时针旋转 °'],
                ['scale', '米 / 单位'],
                ['lift', '离地 m'],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  aria-label={'模型' + label}
                  type="number"
                  step={key === 'yaw' ? 5 : key === 'lat' || key === 'lon' ? 0.00001 : 0.1}
                  value={current[key]}
                  onChange={(e) => patch({ [key]: +e.target.value })}
                />
              </label>
            ))}
            <label>
              对应场景
              <select value={current.era} onChange={(e) => patch({ era: e.target.value })}>
                {['环境', '1957', '1989', '2017', '2024'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              checked={current.zUp}
              disabled={busy}
              onChange={() => void load({ ...current, zUp: !current.zUp })}
            />{' '}
            Z 轴向上
          </label>
          {year !== current.era && (
            <button onClick={() => onYear(current.era)}>切至 {current.era} 查看</button>
          )}
          <div className="ax-row">
            <button onClick={() => patch({ lat: at.lat, lon: at.lon })}>放在当前站位</button>
            <button
              disabled={busy || !(current.scale > 0) || !inside(pointIn(g, current))}
              onClick={() => persist(false)}
            >
              保存模型
            </button>
            {items.some((i) => i.id === current.id) && (
              <button onClick={() => persist(true)}>移除本机模型</button>
            )}
          </div>
        </>
      )}
    </details>
  )
}
