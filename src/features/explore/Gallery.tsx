import { useEffect, useState, useRef } from 'react'
import { spherical } from './sphere'
import type { Region } from './terrain'
import type { Position } from './trail'
import type { Pilot } from './evidenceLayers'
import { LocatePhoto } from './LocatePhoto'
import { caves } from './caveAdapter'
import { titleFor, field } from './evidenceLayers'
import { pairStorage, usePhoto } from './PhotoPair'
import { uid } from './walk'
import { library, types, additions, pack, unpack, checkImages, type Photo } from './album'
const subjects = [
  ...field.map(([id]) => id),
  ...caves.flatMap((c) => [c.code, ...c.points.map((p) => p.markerLabel).filter((id) => id !== c.code)]),
]
const subjectName = (id: string) => id + ' · ' + titleFor(id)
function Tile({ photo, slot, onClick }: { photo: Photo; slot: string; onClick: () => void }) {
  const url = usePhoto(photo.file)
  return (
    <button className="nr-thumb" aria-pressed={!!slot} onClick={onClick}>
      {url && <img src={url} loading="lazy" alt={photo.file.name} />}
      <b>
        {photo.position ? '◎ ' : ''}
        {slot && slot + '　'}
        {photo.date || '日期待核'}
      </b>
      <small>{photo.memo || photo.file.name}</small>
    </button>
  )
}
function Editor({
  photo,
  save,
  busy,
}: {
  photo: Photo
  busy: boolean
  save: (photo: Photo, drop?: boolean) => void
}) {
  const [date, time] = useState(photo.date),
    [memo, write] = useState(photo.memo),
    [code, change] = useState(photo.code)
  const url = usePhoto(photo.file)
  return (
    <details className="nr-edit">
      <summary>{photo.file.name}　·　修改归属与说明</summary>
      <div className="ax-row">
        <select aria-label="修改照片归属" value={code} onChange={(ev) => change(ev.target.value)}>
          {subjects.map((id) => (
            <option key={id} value={id}>
              {subjectName(id)}
            </option>
          ))}
        </select>
        <input aria-label="修改拍摄日期" type="date" value={date} onChange={(ev) => time(ev.target.value)} />
        <input
          aria-label="修改说明"
          placeholder="取景方向与参照物"
          value={memo}
          onChange={(ev) => write(ev.target.value)}
        />
        <button disabled={busy} onClick={() => save({ ...photo, code, date, memo })}>
          保存修改
        </button>
        <a href={url} download={photo.file.name}>
          下载原图
        </a>
        <button
          disabled={busy}
          onClick={() => {
            if (confirm('从摄影档案移除这张照片？')) save(photo, true)
          }}
        >
          移除照片
        </button>
      </div>
    </details>
  )
}
export function Gallery({
  tour,
  pilot,
  pose,
  open,
  initial,
  initialId,
  go,
}: {
  tour: (id: string) => void
  pilot?: Pilot
  pose?: Position
  open: (id: string, region: Region) => void
  initial: string
  initialId: string
  go: (s: string) => void
}) {
  const [sphere, identify] = useState('')
  const [code, select] = useState(initial),
    [all, set] = useState<Photo[]>([])
  const [date, time] = useState(''),
    [memo, write] = useState(''),
    [status, note] = useState('正在打开本机图库…'),
    [busy, wait] = useState(true)
  const [ids, choose] = useState<string[]>(initialId ? [initialId] : []),
    [split, slide] = useState(50)
  const upload = useRef<HTMLInputElement>(null),
    restore = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let live = true
    library()
      .then((rows) => {
        if (live) {
          set(rows)
          note('')
          if (initialId)
            requestAnimationFrame(() =>
              document.querySelector('.nr-wipe')?.scrollIntoView({ block: 'center' }),
            )
        }
      })
      .catch(() => {
        if (live) note('本机图库不可用，请允许浏览器存储。')
      })
      .finally(() => {
        if (live) wait(false)
      })
    return () => {
      live = false
    }
  }, [initialId])
  const group = all
    .filter((p) => p.code === code)
    .sort((a, b) => b.date.localeCompare(a.date) || a.file.name.localeCompare(b.file.name))
  const selected = ids.map((id) => group.find((p) => p.id === id)).filter((p): p is Photo => !!p)
  const [a, b] = selected
  const src = usePhoto(a?.file),
    next = usePhoto(b?.file)
  const counts = new Map<string, number>()
  all.forEach((p) => counts.set(p.code, (counts.get(p.code) ?? 0) + 1))
  function jump(id: string) {
    select(id)
    choose([])
    slide(50)
    time('')
    write('')
  }
  async function importPhotos(kind: 'new' | 'old' | 'pack', files: File[] = []) {
    if (kind !== 'old' && !files.length) return
    wait(true)
    note('正在读取照片…')
    try {
      let rows: Photo[] = []
      if (kind === 'old') {
        for (const id of ['A0', 'A1', 'A2', 'A3']) {
          const pair = await pairStorage(id, 'get')
          for (const key of ['old', 'new'] as const) {
            const file = pair?.[key]
            if (file)
              rows.push({
                file,
                id: ['pair', id, key, file.size, file.name, file.lastModified].join('-'),
                code: id,
                date: '',
                memo: key === 'old' ? '2012 旧照' : '复拍',
              })
          }
        }
      } else if (kind === 'pack') rows = await unpack(files[0])
      else rows = files.map((file) => ({ file, id: uid(), code, date, memo: memo.trim() }))
      const fresh = additions(all, rows)
      if (fresh.length) {
        await checkImages(fresh)
        set(await library({ add: fresh }))
        const id = fresh[0].code
        jump(id)
        choose(
          fresh
            .filter((p) => p.code === id)
            .slice(0, 2)
            .map((p) => p.id),
        )
      }
      note(
        rows.length
          ? '已新增 ' + fresh.length + ' 张，跳过 ' + (rows.length - fresh.length) + ' 张同编号照片。'
          : '未找到可导入的照片。',
      )
    } catch (e) {
      note(e instanceof Error && e.name === 'Error' ? e.message : '导入未完成，请检查文件和可用空间。')
    } finally {
      wait(false)
    }
  }
  async function save(photo: Photo, drop = false) {
    wait(true)
    try {
      set(await library(drop ? { drop: photo.id } : { put: [photo] }))
      if (drop || photo.code !== code) choose(ids.filter((i) => i !== photo.id))
      note(drop ? '已移除。' : '已保存修改。')
      return true
    } catch {
      note('修改未保存，请检查浏览器存储。')
      return false
    } finally {
      wait(false)
    }
  }
  function download() {
    const url = URL.createObjectURL(pack(all)),
      a = document.createElement('a')
    a.href = url
    a.download = 'fieldwork.atlasphotos'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  return (
    <section className="ax-book nr-album">
      <div className="ax-row ax-spread">
        <div>
          <span className="nr-meta">
            个人收藏　/　{counts.size} 处 · {all.length} 张
          </span>
          <h2>摄影档案</h2>
        </div>
        <div className="ax-row">
          <button onClick={() => go('roads')}>古道与发现</button>
          <button onClick={() => go('archive')}>田野档案 ↗</button>
        </div>
      </div>
      <p>
        照片留在当前浏览器。请手填拍摄日，可留空。原图保留自带信息，应用不读取照片的
        GPS。可在下方选图后手动标注机位。
      </p>
      <div className="nr-origin">
        <div className="ax-row">
          <select disabled={busy} aria-label="照片归属" value={code} onChange={(ev) => jump(ev.target.value)}>
            {subjects.map((id) => (
              <option value={id} key={id}>
                {subjectName(id)}
                {counts.has(id) ? '　(' + counts.get(id) + ')' : ''}
              </option>
            ))}
          </select>
          <button onClick={() => go(code)}>打开条目 ↗</button>
        </div>
        <div className="ax-row">
          <label>
            拍摄日　
            <input type="date" aria-label="拍摄日" value={date} onChange={(e) => time(e.target.value)} />
          </label>
          <input
            aria-label="拍摄说明"
            placeholder="取景方向、参照物或疑问"
            value={memo}
            onChange={(e) => write(e.target.value)}
          />
          <input
            hidden
            type="file"
            multiple
            ref={upload}
            accept={types.join(',')}
            aria-label="选择摄影原图"
            onChange={(e) => {
              void importPhotos('new', Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
          <button className="ax-primary" disabled={busy} onClick={() => upload.current?.click()}>
            ＋ 添加照片
          </button>
        </div>
        <small>可多选 JPEG、PNG 或 WebP。同批照片共用以上信息，收录后可单独修改。</small>
      </div>
      <div className="ax-row">
        <button disabled={busy} onClick={() => importPhotos('old')}>
          复制旧机位已存照片
        </button>
        <button disabled={busy || !all.length} onClick={download}>
          导出全部摄影包
        </button>
        <input
          hidden
          type="file"
          ref={restore}
          accept=".atlasphotos"
          aria-label="选择摄影包"
          onChange={(e) => {
            void importPhotos('pack', Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <button disabled={busy} onClick={() => restore.current?.click()}>
          合并摄影包
        </button>
      </div>
      <p>
        <small>
          摄影包单独迁移，包含原图、机位和说明。合并时同编号保留本机版本。常规档案 JSON 不含照片。
        </small>
      </p>
      <div className="nr-meta" role="status">
        {status}
      </div>
      <div className="ax-row">
        {[...counts].map(([id, n]) => (
          <button key={id} disabled={busy} aria-pressed={id === code} onClick={() => jump(id)}>
            {subjectName(id)}　{n}
          </button>
        ))}
      </div>
      <h3>
        {subjectName(code)}　/　{group.length} 张
      </h3>
      {group.length ? (
        <p>依次点选两张照片，拖动分界线对照。再次点选可取消。图像按画幅居中，未作几何配准。</p>
      ) : (
        <p>这里还没有照片。可以从一张能辨认路口或崖脚的旧照开始。</p>
      )}
      <div className="nr-strip">
        {group.map((p) => (
          <Tile
            key={p.id}
            photo={p}
            slot={p.id === a?.id ? '甲' : p.id === b?.id ? '乙' : ''}
            onClick={() => {
              choose(ids.includes(p.id) ? ids.filter((id) => id !== p.id) : [...ids.slice(0, 1), p.id])
              slide(50)
            }}
          />
        ))}
      </div>
      {a && src && (
        <>
          {sphere === src && (
            <button className="ax-primary" onClick={() => tour(a.id)}>
              全景漫游 · 甲 ↗
            </button>
          )}
          <div className="nr-wipe">
            <img
              src={src}
              onLoad={(e) => {
                const i = e.currentTarget
                identify(spherical(i.naturalWidth, i.naturalHeight) ? src : '')
              }}
              alt={'甲 ' + a.file.name}
            />
            {b && next && (
              <>
                <img
                  src={next}
                  alt={'乙 ' + b.file.name}
                  style={{ clipPath: 'inset(0 0 0 ' + split + '%)' }}
                />
                <i style={{ left: split + '%' }} />
              </>
            )}
          </div>
          {b && (
            <div className="ax-row">
              <b>甲</b>
              <input
                type="range"
                aria-label="复拍分界线"
                min="0"
                max="100"
                value={split}
                onChange={(e) => slide(+e.target.value)}
              />
              <b>乙</b>
              <button onClick={() => choose([b.id, a.id])}>交换</button>
            </div>
          )}
          <LocatePhoto key={a.id} photo={a} pilot={pilot} pose={pose} busy={busy} save={save} open={open} />
          {selected.map((photo) => (
            <Editor key={photo.id} photo={photo} busy={busy} save={save} />
          ))}
        </>
      )}
    </section>
  )
}
