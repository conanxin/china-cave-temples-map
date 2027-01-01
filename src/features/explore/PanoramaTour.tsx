import { useEffect, useRef, useState } from 'react'
import { library, types, type Photo } from './album'
import { usePhoto } from './PhotoPair'
import { regionOf } from './trail'
import { km, meters } from './walk'
import type { Region } from './terrain'
import { clamp } from './flight'
import { spherical, projectSphere, type Lens } from './sphere'
import wall from './scenes/mutianyu.webp'
import garden from './scenes/xiequ_yuan.webp'
import gate from './scenes/zhengyang_gate.webp'

type Site = { id: string; title: string; yaw: number; src?: string; file?: File; photo?: Photo }
const examples: Site[] = [
  { id: 'xiequ_yuan', title: '颐和园 · 谐趣园', src: garden, yaw: 79 },
  { id: 'mutianyu', title: '慕田峪长城', src: wall, yaw: 10 },
  { id: 'zhengyang_gate', title: '正阳门', src: gate, yaw: 104 },
]
async function detect(files: Site[]) {
  const result: Site[] = []
  for (const site of files) {
    if (!site.file || !types.includes(site.file.type)) continue
    const img = new Image(),
      src = URL.createObjectURL(site.file)
    img.src = src
    try {
      await img.decode()
      if (spherical(img.naturalWidth, img.naturalHeight)) result.push(site)
    } catch {
      continue
    } finally {
      URL.revokeObjectURL(src)
      img.removeAttribute('src')
    }
  }
  return result
}
export function Sphere({
  site,
  prev,
  next,
  canStep,
  full,
  expand,
}: {
  full: boolean
  expand: (f: boolean) => void
  site: Site
  prev: () => void
  next: () => void
  canStep: boolean
}) {
  const src = usePhoto(site.file) || site.src
  const initial = { yaw: site.yaw, pitch: site.id === 'zhengyang_gate' ? 13 : 0, fov: 96 }
  const [lens, set] = useState<Lens>(initial)

  const [error, note] = useState('正在展开全景…')
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const update = useRef<() => void>(() => {})
  const view = useRef(lens)
  function change(dx = 0, dy = 0, zoom = 1) {
    set((l) => ({
      yaw: (l.yaw + dx + 360) % 360,
      pitch: clamp(l.pitch + dy, -88, 88),
      fov: clamp(l.fov * zoom, 30, 116),
    }))
  }
  useEffect(() => {
    view.current = lens
    update.current()
  }, [lens])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false)
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  useEffect(() => {
    if (!src) return
    const el = canvas.current!,
      img = new Image()
    let source: ImageData | undefined,
      frame = 0,
      timeout = 0
    function render(preview: boolean) {
      if (!source || !el.clientWidth || !el.clientHeight) return
      const scale = Math.min(1, (preview ? 620 : 1500) / Math.max(el.clientWidth, el.clientHeight))
      const w = Math.max(1, Math.round(el.clientWidth * scale)),
        h = Math.max(1, Math.round(el.clientHeight * scale))
      if (el.width !== w || el.height !== h) {
        el.width = w
        el.height = h
      }
      const ctx = el.getContext('2d')!,
        buf = ctx.createImageData(w, h)
      projectSphere(source, buf, view.current)
      ctx.putImageData(buf, 0, 0)
    }
    function draw() {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0
          render(true)
        })
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => render(false), 145)
    }
    update.current = draw
    const watcher = new ResizeObserver(draw)
    watcher.observe(el)
    img.onerror = () => note('图片加载失败，请换一个机位。')
    img.onload = () => {
      const buf = document.createElement('canvas')
      buf.width = Math.min(img.naturalWidth, 4096)
      buf.height = Math.round(buf.width / 2)
      const ctx = buf.getContext('2d')!
      ctx.drawImage(img, 0, 0, buf.width, buf.height)
      source = ctx.getImageData(0, 0, buf.width, buf.height)
      note('')
      draw()
    }
    img.src = src
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault()
      change(0, 0, ev.deltaY > 0 ? 1.09 : 0.91)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      watcher.disconnect()
      update.current = () => {}
      img.onload = img.onerror = null
      cancelAnimationFrame(frame)
      window.clearTimeout(timeout)
      el.removeEventListener('wheel', wheel)
    }
  }, [src])
  return (
    <div className={'sv-sphere' + (full ? ' sv-full' : '')}>
      <canvas
        aria-label={'360° 全景 · ' + site.title}
        ref={canvas}
        tabIndex={0}
        onKeyDown={(e) => {
          const key = e.key
          if (!['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', '+', '-', '='].includes(key)) return
          e.preventDefault()
          change(
            key === 'ArrowRight' ? 6 : key === 'ArrowLeft' ? -6 : 0,
            key === 'ArrowUp' ? 5 : key === 'ArrowDown' ? -5 : 0,
            key === '-' ? 1.15 : ['+', '='].includes(key) ? 0.85 : 1,
          )
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        }}
        onPointerMove={(e) => {
          const p = pointers.current.get(e.pointerId)
          if (!p) return
          const other = [...pointers.current.values()].find((x) => x !== p)
          const factor = lens.fov / Math.max(e.currentTarget.clientWidth, e.currentTarget.clientHeight)
          if (other) {
            const ratio =
              Math.hypot(p.x - other.x, p.y - other.y) /
              Math.max(1, Math.hypot(e.clientX - other.x, e.clientY - other.y))
            change(0, 0, clamp(ratio, 0.7, 1.3))
          } else change((p.x - e.clientX) * factor, (e.clientY - p.y) * factor)
          p.x = e.clientX
          p.y = e.clientY
        }}
        onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
        onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      />
      {error && <p role="status">{error}</p>}
      <div className="sv-caption">
        <strong>{site.title}</strong>
        <span>视角 {Math.round(lens.fov)}°</span>
      </div>
      {canStep && (
        <>
          <button className="sv-prev" onClick={prev} aria-label="上一机位">
            ‹
          </button>
          <button className="sv-next" onClick={next} aria-label="下一机位">
            ›
          </button>
        </>
      )}
      <div className="sv-zoom">
        <button aria-label="缩小全景" onClick={() => change(0, 0, 1.2)}>
          −
        </button>
        <button onClick={() => set(initial)}>复位</button>
        <button aria-label="放大全景" onClick={() => change(0, 0, 0.82)}>
          ＋
        </button>
        <button onClick={() => expand(!full)}>{full ? '退出沉浸' : '沉浸视图'}</button>
      </div>
    </div>
  )
}
type Props = {
  initial: string
  go: (code: string) => void
  open: (id: string, r: Region) => void
  archive: (p: Photo) => void
}
export function PanoramaTour({ initial, go, open, archive }: Props) {
  const [full, expand] = useState(false)
  const [files, set] = useState<Site[]>([]),
    [album, store] = useState<Site[]>([])
  const [busy, wait] = useState(false),
    [status, msg] = useState('')
  const [group, choose] = useState(initial ? '档案' : '北京')
  const [index, pick] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const collection = group === '北京' ? examples : group === '档案' ? album : files
  const site = collection[index],
    photo = site?.photo,
    position = photo?.position
  const region = position && regionOf(position)
  const near = position
    ? collection
        .flatMap((s, i) =>
          s !== site && s.photo?.position ? [{ s, i, d: meters(position, s.photo.position) }] : [],
        )
        .sort((a, b) => a.d - b.d)[0]
    : undefined
  async function read(session?: File[], id = '') {
    wait(true)
    msg('')
    try {
      const rows: Site[] = session
        ? session.map((file, i) => ({
            id: 'local' + i + file.lastModified + file.name,
            title: file.name,
            file,
            yaw: 0,
          }))
        : (await library()).map((p) => ({
            id: p.id,
            title: (p.date ? p.date + ' · ' : '') + (p.memo || p.file.name),
            file: p.file,
            photo: p,
            yaw: 0,
          }))
      const valid = await detect(rows)
      if (!valid.length) {
        if (id) choose('北京')
        msg('未找到约 2∶1 的球面照片，请使用 JPG、PNG 或 WebP。')
        return
      }
      if (session) set(valid)
      else store(valid)
      choose(session ? '临时' : '档案')
      pick(
        Math.max(
          0,
          valid.findIndex((s) => s.id === id),
        ),
      )
      msg('按比例筛选出 ' + valid.length + ' 张候选全景。请确认原图是完整球面展开图。')
    } catch {
      msg('读取失败，请检查本机相册或文件。')
      if (id) choose('北京')
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (initial) void read(undefined, initial)
  }, [initial])
  return (
    <section className="ft-shell sv-tour">
      <div className="ft-header ax-row ax-spread">
        <div>
          <span className="nr-meta">中国田野图志　/　360° 影像</span>
          <h2>全景漫游</h2>
        </div>
        <div className="ax-row">
          <button onClick={() => go('walk')}>地形漫游</button>
          <button onClick={() => go('photos')}>摄影档案</button>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={types.join(',')}
            aria-label="选择本地全景"
            onChange={(e) => {
              const list = Array.from(e.target.files ?? [])
              if (list.length) void read(list)
              e.target.value = ''
            }}
          />
          <button className="ax-primary" disabled={busy} onClick={() => input.current?.click()}>
            打开全景照片
          </button>
        </div>
      </div>
      <div className="ax-row sv-catalog">
        <button
          disabled={busy}
          aria-pressed={group === '北京'}
          onClick={() => {
            choose('北京')
            pick(0)
            msg('')
          }}
        >
          北京选集
        </button>
        <button disabled={busy} aria-pressed={group === '档案'} onClick={() => read()}>
          本机相册
        </button>
        {!!files.length && (
          <button
            disabled={busy}
            aria-pressed={group === '临时'}
            onClick={() => {
              choose('临时')
              pick(0)
              msg('')
            }}
          >
            临时照片
          </button>
        )}
        {!!site && (
          <select aria-label="全景机位" disabled={busy} value={index} onChange={(e) => pick(+e.target.value)}>
            {collection.map((s, i) => (
              <option key={s.id} value={i}>
                {i + 1} / {collection.length}　{s.title}
              </option>
            ))}
          </select>
        )}
        {near && <button onClick={() => pick(near.i)}>最近机位 · 直距 {km(near.d)}</button>}
        {photo && <button onClick={() => archive(photo)}>编辑机位</button>}
        {photo && region && <button onClick={() => open(photo.id, region)}>返回机位地形</button>}
      </div>
      {(busy || status) && <small role="status">{busy ? '正在筛选本地照片…' : status}</small>}
      {site && (
        <Sphere
          key={group + site.id}
          site={site}
          full={full}
          expand={expand}
          prev={() => pick((index + collection.length - 1) % collection.length)}
          next={() => pick((index + 1) % collection.length)}
          canStep={collection.length > 1}
        />
      )}
      <div className="ax-row ax-spread">
        <small>拖动或方向键环视，双指或滚轮缩放。左右箭头跳转机位。</small>
        <small>
          {site?.src ? (
            <>
              独立实景样例，非试区沿线。Greg Zaal /{' '}
              <a href={'https://polyhaven.com/a/' + site.id} target="_blank" rel="noreferrer">
                Poly Haven ↗
              </a>
            </>
          ) : group === '档案' ? (
            '本机摄影档案 · 视角相对原图中心，未校正北向。'
          ) : (
            '临时照片仅在本页显示。需要保存机位时请先导入摄影档案。'
          )}
        </small>
      </div>
    </section>
  )
}
