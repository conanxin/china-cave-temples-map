import { useEffect, useMemo, useRef, useState } from 'react'
import {
  figures,
  chapters,
  chapterAt,
  sources,
  readList,
  startOf,
  parseShelf,
  citation,
  matches,
  pageUrl,
  sourceNote,
  type Source,
} from './reading'
import type { Grid } from './terrain'
import type { Line } from './trail'
import { sample } from './terrain'
import { km } from './walk'
import { pointAt } from './fieldRoute'
import { usePhoto } from './PhotoPair'
import historic from './layers/vicinity.webp'
import campus from './xishan/hv20-021.webp'
import gateway from './xishan/hv20-114.webp'
import './reading.css'

type Props = {
  topic: number
  read: (n: number) => void
  line: Line
  g: Grid
  at?: number
  go: (code: string) => void
  gate: () => void
  walkAt: (d?: number, paving?: boolean) => void
  draft: (code: string, body: string) => void
}
function Profile({ line, g, d, seek }: { line: Line; g: Grid; d: number; seek: (n: number) => void }) {
  const length = line.path.length
  const { profile, low, high } = useMemo(() => {
    const z = Array.from({ length: 161 }, (_, i) => sample(g, pointAt(line, (length * i) / 160)))
    const low = Math.floor(Math.min(...z)),
      high = Math.ceil(Math.max(...z))
    return {
      profile: z.map((h, i) => [i * 5, 65 - (56 * (h - low)) / Math.max(1, high - low)].join(',')).join(' '),
      low,
      high,
    }
  }, [g, line, length])
  return (
    <div className="rd-profile">
      <div className="ax-row ax-spread">
        <b>
          东 → 西　·　{km(d)} / {km(length)}
        </b>
        <small>
          当代地表剖面　{low}–{high} m
        </small>
      </div>
      <div>
        <svg viewBox="0 0 800 72" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={'0,72 ' + profile + ' 800,72'} fill="#d1dfce" />
          <polyline points={profile} stroke="#327162" fill="none" strokeWidth="2" />
          {chapters.slice(1).map((c, i) => (
            <line
              key={c.name}
              x1={(800 * (i + 1)) / chapters.length}
              x2={(800 * (i + 1)) / chapters.length}
              y1="0"
              y2="72"
              stroke="#7e9286"
              strokeDasharray="3 5"
            />
          ))}
          <line
            x1={(800 * d) / length}
            x2={(800 * d) / length}
            y1="0"
            y2="72"
            stroke="#ae4725"
            strokeWidth="3"
          />
        </svg>
        <input
          type="range"
          aria-label="阅读里程"
          min="0"
          max={length}
          step="any"
          value={d}
          onChange={(e) => seek(+e.target.value)}
        />
      </div>
    </div>
  )
}

export function Plate({ url, title, rotate }: { url: string; title: string; rotate: boolean }) {
  const [zoom, z] = useState(1)
  const frame = useRef<HTMLDivElement>(null)
  const pan = useRef<{ x: number; y: number } | null>(null)
  function scale(v: number) {
    const box = frame.current!
    const x = (box.scrollLeft + box.clientWidth / 2) / zoom,
      y = (box.scrollTop + box.clientHeight / 2) / zoom
    z(v)
    requestAnimationFrame(() => {
      box.scrollTo(x * v - box.clientWidth / 2, y * v - box.clientHeight / 2)
    })
  }
  return (
    <div className="rd-plate">
      <div
        ref={frame}
        className="rd-frame"
        style={{ touchAction: zoom > 1 ? 'none' : 'auto', cursor: zoom > 1 ? 'grab' : 'auto' }}
        onPointerDown={(e) => {
          if (zoom > 1) {
            e.currentTarget.setPointerCapture(e.pointerId)
            pan.current = { x: e.clientX, y: e.clientY }
          }
        }}
        onPointerMove={(e) => {
          if (pan.current) {
            e.currentTarget.scrollBy(pan.current.x - e.clientX, pan.current.y - e.clientY)
            pan.current = { x: e.clientX, y: e.clientY }
          }
        }}
        onLostPointerCapture={() => (pan.current = null)}
      >
        <div
          className={'rd-fit' + (rotate ? ' rd-rotate' : '')}
          style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}
        >
          <img draggable={false} src={url} alt={title} />
        </div>
      </div>
      <div className="rd-zoom">
        <button aria-label="缩小图版" disabled={zoom <= 1} onClick={() => scale(zoom - 0.5)}>
          −
        </button>
        <button aria-label="图版复位" onClick={() => scale(1)}>
          {zoom * 100}%
        </button>
        <button aria-label="放大图版" disabled={zoom >= 4} onClick={() => scale(zoom + 0.5)}>
          ＋
        </button>
      </div>
    </div>
  )
}
const visuals = [
  { url: historic, title: '《北平》局部 · 1957　石佛至卢沟桥一带' },
  { url: campus, title: '寺院全景 · Hv20-021' },
  { url: gateway, title: '牌楼近景 · Hv20-114' },
]
export function ReadingDesk({ topic, read, at, g, line, go, walkAt, draft, gate }: Props) {
  const [shelf] = useState(() =>
    parseShelf(
      JSON.parse(document.getElementById('reading-pages')?.textContent || 'null'),
      location.protocol,
    ),
  )
  const [id, pick] = useState(''),
    [query, search] = useState(''),
    [mode, show] = useState('auto')
  const chapter = chapters[topic],
    list = readList(topic),
    s = list.find((x) => x.id === id) ?? list[0]
  const results = query.trim() ? sources.filter((x) => matches(x, query)) : list
  const [files, load] = useState<Record<string, File>>({}),
    [error, warn] = useState('')
  const [notes, write] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('atlas-reading-notes-v1') || '{}') || {}
    } catch {
      return {}
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('atlas-reading-notes-v1', JSON.stringify(notes))
    } catch {
      warn('浏览器暂时不能保留对读笔记，请转入手记草稿。')
    }
  }, [notes])
  const [number, inspect] = useState(6)
  const figure = figures[number - 1]
  const [position, move] = useState<number>()
  const [pages, turn] = useState<Record<string, number>>({})
  const length = line.path.length,
    d = position ?? (at != null && chapterAt(at, length) === topic ? at : startOf(topic, length))
  const current = s.book || s.id
  const bound = files[current],
    blob = usePhoto(bound)
  const pdf = bound ? blob : undefined
  const n = pages[s.id] ?? s.page ?? 1
  const scan = shelf.images[s.id]
  const wall = s.id === 'niches' || s.id === 'dates'
  const visual =
    mode === 'auto'
      ? bound
        ? 'pdf'
        : scan
          ? 'scan'
          : wall
            ? 'wall'
            : topic === chapters.length - 1
              ? '2'
              : '0'
      : mode
  const fig = visuals[Number(visual)] ?? visuals[0]
  const input = useRef<HTMLInputElement>(null)
  const side = useRef<HTMLElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  function choose(i: number, v?: Source) {
    read(i)
    pick(v?.id || '')
    search('')
    show('auto')
    move(undefined)
    warn('')
    if (side.current) side.current.scrollTop = 0
  }
  function select(v: Source) {
    const j = chapter.ids.includes(v.id) ? topic : chapters.findIndex((c) => c.ids.includes(v.id))
    if (j !== topic) choose(j, v)
    else {
      pick(v.id)
      show('auto')
      search('')
      warn('')
    }
  }
  function bind(file?: File) {
    if (!file) return
    if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== 'application/pdf')) {
      warn('请选 PDF 文件。')
      return
    }
    load({ ...files, [current]: file })
    turn({ ...pages, [s.id]: s.page ?? 1 })
    show('pdf')
    warn('')
  }
  useEffect(() => {
    if (visual === 'pdf' && pdf && paper.current && window.innerWidth <= 920)
      paper.current.scrollIntoView({ block: 'start' })
  }, [visual, pdf])
  const citationText = citation(s)
  function send() {
    const supplement =
      bound && visual === 'pdf'
        ? '另查本机文件《' + bound.name + '》PDF 第 ' + n + ' 页，版本与页码须单独核对。'
        : ''
    draft(
      chapter.code,
      sourceNote(
        s,
        chapter,
        [
          supplement,
          wall && visual === 'wall'
            ? '第 ' +
              number +
              ' 龛 · ' +
              figure.label +
              ' · 文物志第 ' +
              figure.phase +
              ' 期，见该志第 214–215 页。'
            : '',
          notes[s.id] || '',
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    )
  }
  const comparisons =
    topic === 1
      ? [
          ['villageEntry', '1993 地名志 · 126 页', '22 尊保存完好'],
          ['niches', '2001 文物志 · 214 页', '16 龛 18 尊，另有 2 尊圆雕'],
          ['village', '2015 京西古道 · 43 页', '18 龛 20 尊'],
        ]
      : [
          ['route', '石佛村至戒台寺 · 42 页', '近 2 公里保存较好'],
          ['paving', '村至石牌坊 · 43 页', '铺石路近 1.5 公里，宽约 5 米'],
          ['gate', '石牌坊方位 · 44 页', '石佛村西 1 公里'],
          ['villageEntry', '地名志 · 126 页', '村内南北街长 2 公里，宽 3 米'],
        ]
  return (
    <section className="rd-desk ft-shell">
      <header className="ax-row ax-spread ft-header">
        <div>
          <span className="nr-meta">北京西山　/　石佛村至戒台寺</span>
          <h2>沿古道读地方志</h2>
        </div>
        <div className="ax-row">
          <button onClick={() => walkAt()}>返回漫游{at != null ? ' · ' + km(at) : ''}</button>
          <button onClick={() => go('valley')}>石佛村影像复原</button>
          <button onClick={gate}>牌楼复原 ↗</button>
          <button className="ax-primary" onClick={() => walkAt(d)}>
            从 {km(d)} 行进 →
          </button>
        </div>
      </header>
      <div className="rd-chapters">
        {chapters.map((c, i) => (
          <button key={c.name} aria-pressed={topic === i} onClick={() => choose(i)}>
            <span>0{i + 1}</span>
            {c.name}
          </button>
        ))}
      </div>
      <div className="rd-columns">
        <section className="rd-left">
          <div className="rd-board" ref={paper}>
            <div className="ax-row rd-bar">
              {wall && (
                <button aria-pressed={visual === 'wall'} onClick={() => show('wall')}>
                  龛号表
                </button>
              )}
              {scan && (
                <button aria-pressed={visual === 'scan'} onClick={() => show('scan')}>
                  书页
                </button>
              )}
              {['旧地图', '寺院全景图', '牌楼近景'].map((name, j) => (
                <button key={name} aria-pressed={visual === String(j)} onClick={() => show(String(j))}>
                  {name}
                </button>
              ))}
              {bound && (
                <button aria-pressed={visual === 'pdf'} onClick={() => show('pdf')}>
                  本机 PDF
                </button>
              )}
              <button onClick={() => input.current?.click()}>＋ 选 PDF</button>
              <input
                hidden
                type="file"
                aria-label="选择本机 PDF"
                ref={input}
                accept="application/pdf,.pdf"
                onChange={(e) => {
                  bind(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
            {visual === 'wall' ? (
              <div className="rd-wall">
                <small>石佛村　/　按书中编号自北向南</small>
                <h3>十六龛，十八尊</h3>
                <div>
                  {figures.map((f) => (
                    <button
                      key={f.n}
                      data-phase={f.phase}
                      aria-label={'第 ' + f.n + ' 龛'}
                      aria-pressed={f.n === number}
                      onClick={() => inspect(f.n)}
                    >
                      {String(f.n).padStart(2, '0')}
                    </button>
                  ))}
                </div>
                <span>青色为第一期　·　赭色为第二期</span>
                <h4>
                  第 {number} 龛　{figure.label} · {figure.count} 尊
                </h4>
                <p>
                  第{figure.phase === 1 ? '一' : '二'}期{figure.example ? '代表龛' : ''}　
                  {figure.phase === 1
                    ? '以 6 号龛题刻推断天顺年间。'
                    : '结合 7、8 号龛之间的残题，志书将年代下限定为嘉靖八年。'}
                </p>
              </div>
            ) : visual === 'pdf' && bound && blob ? (
              <iframe key={blob + n} title="本机文献" src={pageUrl(blob, n)} />
            ) : (
              <Plate
                rotate={s.id === 'diagram' && visual === 'scan'}
                key={visual + s.id}
                title={visual === 'scan' ? citationText : fig.title}
                url={visual === 'scan' ? scan : fig.url}
              />
            )}
            <div className="rd-caption">
              {visual === 'wall' ? (
                <span>据《门头沟文物志》214–215 页 · 编号示意，不表示龛位间距和高低</span>
              ) : visual === 'pdf' && bound ? (
                <>
                  <span>{bound.name} · 请核对版次与页码</span>
                  <button disabled={n <= 1} onClick={() => turn({ ...pages, [s.id]: n - 1 })}>
                    上页
                  </button>
                  <input
                    aria-label="PDF 页序"
                    type="number"
                    min="1"
                    max="99999"
                    value={n}
                    onChange={(e) =>
                      turn({ ...pages, [s.id]: Math.min(99999, Math.max(1, Math.trunc(+e.target.value))) })
                    }
                  />
                  <button onClick={() => turn({ ...pages, [s.id]: n + 1 })}>下页</button>
                  {blob && (
                    <a href={pageUrl(blob, n)} target="_blank" rel="noreferrer">
                      单独打开 ↗
                    </a>
                  )}
                  <button
                    onClick={() => {
                      const next = { ...files }
                      delete next[current]
                      load(next)
                      show('auto')
                    }}
                  >
                    移除
                  </button>
                </>
              ) : (
                <span>
                  {visual === 'scan'
                    ? citationText
                    : fig.title +
                      (visual === '0' ? '　·　AMS L500，1∶25 万' : '　·　Hedda Morrison / HPC © Harvard')}
                </span>
              )}
            </div>
          </div>
          <Profile
            line={line}
            g={g}
            d={d}
            seek={(v) => {
              const j = chapterAt(v, length)
              if (j !== topic) choose(j)
              move(v)
            }}
          />
          <small>
            拖动剖面按阅读进度换章。
            <a href="https://www.openstreetmap.org/way/896452719" rel="noreferrer" target="_blank">
              © OpenStreetMap contributors
            </a>{' '}
            当代线位等分为四章，章界不代表古迹位置。
          </small>
        </section>
        <aside ref={side} className="rd-side">
          <div className="ax-row ax-spread">
            <small>
              卷 {topic + 1}　/　{list.length} 则材料
            </small>
            <button onClick={() => go(chapter.code)}>课题卡 ↗</button>
          </div>
          <h3>{chapter.title}</h3>
          <input
            type="search"
            aria-label="检索西山文献"
            placeholder="搜地名、异名、书名或页码"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="rd-list">
            {results.map((x) => (
              <button
                key={x.id}
                aria-pressed={s === x}
                onClick={() => {
                  select(x)
                  if (window.innerWidth <= 920) paper.current?.scrollIntoView({ block: 'start' })
                }}
              >
                <em>{x.kind}</em>
                <span>{x.ref}</span>
                <small>{x.page ? 'PDF ' + x.page : '↗'}</small>
              </button>
            ))}
            {!results.length && <small>没有匹配的条目。试试“戒坛”或“芦潭”。</small>}
          </div>
          {query && <button onClick={() => search('')}>清除检索 · {results.length} 条</button>}
          <article>
            <h4>{s.title}</h4>
            <small>
              {s.edition}
              {s.printed ? '　·　书页 ' + s.printed : ''}
              {s.page ? '　·　PDF 第 ' + s.page + ' 页' : ''}
            </small>
            <p>{s.finding}</p>
            <details className="rd-compare">
              <summary>{topic === 1 ? '三本书的造像数为何不同？' : '对照里程、路宽与起算点'}</summary>
              <small>选择一行查看出处。各书统计的对象和范围不完全一致。</small>
              {comparisons.map(([key, name, value]) => (
                <button key={key} onClick={() => select(sources.find((item) => item.id === key)!)}>
                  <span>{name}</span>
                  <b>{value} ↗</b>
                </button>
              ))}
            </details>
            {s.id === 'paving' && (
              <button className="ax-primary" onClick={() => walkAt(d, true)}>
                在路上看铺装推演 →
              </button>
            )}
            {wall && visual !== 'wall' && <button onClick={() => show('wall')}>按龛号查看分期</button>}
            <div className="rd-limit">
              <b>证据边界</b>　{s.limit}
            </div>
            <div className="ax-row">
              {s.url && (
                <a target="_blank" rel="noreferrer" href={s.url}>
                  查看来源 ↗
                </a>
              )}
              {s.book && shelf.files[s.book] && (
                <a
                  className="rd-file"
                  href={pageUrl(shelf.files[s.book], s.page ?? 1)}
                  target="_blank"
                  rel="noreferrer"
                >
                  家中电脑打开原书 · 第 {s.page} 页 ↗
                </a>
              )}
              {s.book && (
                <button onClick={() => (bound ? show('pdf') : input.current?.click())}>
                  {bound ? '查看本机 PDF' : '选择此书定位页码'}
                </button>
              )}
            </div>
            {error && <p role="alert">{error}</p>}
            <small>PDF 仅在当前读图页打开，离开后需重选。页序从封面起算，请核对版本。</small>
          </article>
          <div className="rd-ask">
            <b>{chapter.question}</b>
            <textarea
              value={notes[s.id] ?? ''}
              aria-label="对读笔记"
              placeholder="补充观察，连同出处转到手记草稿…"
              onChange={(e) => write({ ...notes, [s.id]: e.target.value })}
            />
            <button onClick={send}>将此条写入手记草稿 →</button>
          </div>
        </aside>
      </div>
    </section>
  )
}
