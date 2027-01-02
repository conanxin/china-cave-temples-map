import { useCallback, useState, useLayoutEffect, useEffect, useRef } from 'react'
import { caveFor, caves, markerCount, boundCount, filters, lookup, matchCode } from './caveAdapter'
import {
  type Pilot,
  field,
  keyFor,
  pilotFrom,
  readRoute,
  routeFor,
  routeMode,
  board,
  titleFor,
} from './evidenceLayers'
import { home, focusSite, Plot } from './Plot'
import { type Entry, storage, mergeBook, download, digest, exportBook } from './journal'
import { type Draft, Composer, Cards, blank } from './Notebook'
import { Reading, Evidence } from './Materials'
import { Terrain } from './Terrain'
import type { Region } from './terrain'
import './explore.css'
import './terrain.css'
import { Guide, PinActions, RouteList, Tracks } from './Journey'
import { record, place, type Step, type Kind, type Mark } from './journey'
import './expedition.css'
import { useWalks } from './useWalks'
import { Archive } from './Archive'
import './atlas-field.css'
import { TerrainAtlas } from './TerrainAtlas'
import { Roads } from './Roads'
import { Gallery } from './Gallery'
import { discoveries } from './epochs'
import './horizon.css'
import { Xishan } from './Xishan'
import { Shifo } from './Shifo'
import { Cliff } from './Cliff.tsx'
import { Sight } from './Sight.tsx'
import { Corona } from './Corona.tsx'
import { Courts } from './Courts.tsx'
import { Valley } from './Valley.tsx'
import { PanoramaTour } from './PanoramaTour'
import { Traverse } from './Traverse'
import type { Position } from './trail'
import './traverse.css'

const initialView = {
  query: '',
  filter: '全部',
  camera: home,
  country: home,
  field: 'A1',
  cave: '07',
  pane: '图面',
  questions: false,
  surface: 'auto',
}
type View = typeof initialView
type State = {
  marks?: Mark[]
  active?: number
  view: View
  code: string
  items: Entry[]
  drafts: Record<string, Draft>
}
function restore(): State {
  const defaults = { view: initialView, code: 'A1', items: [], drafts: {} }
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(storage) ?? '{}') }
  } catch {
    return defaults
  }
}
type Props = { onClose?: () => void; pilot?: Pilot; onPilot?: (pilot: Pilot) => void }
export default function ExploreWorkspace({ onClose, pilot, onPilot }: Props) {
  const [base] = useState(restore)
  const walk = useWalks()
  const [code, setCode] = useState(() =>
    readRoute(location.hash.startsWith('#/explore/') ? location.hash : routeFor(base.code)),
  )
  const [v, setV] = useState<View>(() =>
    history.state?.atlas?.code === code
      ? history.state.atlas.view
      : {
          ...base.view,
          ...(caveFor(code) ? { cave: code } : board(code) ? {} : { field: code }),
          ...(location.hash.startsWith('#/explore/')
            ? { surface: routeMode(location.hash) || 'auto', pane: '图面' }
            : {}),
          ...(caveFor(code) && base.code !== code
            ? { query: '', filter: '全部', country: focusSite(code, home) }
            : {}),
        },
  )
  const [marks, setMarks] = useState<Mark[]>(base.marks ?? [])
  const [subject, setSubject] = useState('A1')
  const [tourId, tour] = useState('')
  const [photoId, setPhotoId] = useState('')
  const [start, from] = useState<Region>('west')
  const [fromPhoto, refPhoto] = useState('')
  const [sight, snap] = useState<Position>()
  const [active, select] = useState(base.active ?? -1)
  const noteAction = useCallback(
    (kind: Kind) => {
      if (board(code)) return
      setMarks((prev) =>
        kind !== 'view' && prev.some((m) => m.kind === kind && m.code === code)
          ? prev
          : record(prev, kind, code),
      )
    },
    [code],
  )
  useEffect(() => noteAction('view'), [noteAction])
  const [items, setItems] = useState<Entry[]>(base.items)
  const [drafts, setDrafts] = useState(base.drafts)
  const [msg, message] = useState('')
  const [failed, fail] = useState(false)
  const [only, setOnly] = useState('全部')
  const file = useRef<HTMLInputElement>(null)
  const packs = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const side = useRef<HTMLElement>(null)
  const mapPanel = useRef<HTMLElement>(null)
  const cave = caveFor(code),
    journal = code === 'journal'
  const found = lookup(v.query, v.filter)
  const notes = items.filter((n) => n.target === keyFor(code))
  const patch = (p: Partial<View>) => setV((old) => ({ ...old, ...p }))
  const draft = drafts[keyFor(code)] ?? blank(code)
  const change = (d: Draft) => setDrafts((old) => ({ ...old, [keyFor(code)]: d }))
  const go = (target: string, pane = '图面', resume = false, terrain = false, mode = '') => {
    if (target === 'pano') tour('')
    if (target === 'walk') {
      from('west')
      refPhoto('')
    }
    if (target === 'photos') {
      snap(undefined)
      setPhotoId('')
      if (!board(code)) setSubject(code)
    }
    const hit = caveFor(target)
    const reset = !resume && hit && !found.includes(hit)
    const view = {
      ...v,
      ...(terrain || mode
        ? { surface: mode || 'terrain', query: '', filter: '全部' }
        : hit?.code !== cave?.code
          ? { surface: 'auto' }
          : {}),
      pane,
      ...(reset ? { query: '', filter: '全部' } : {}),
      ...(hit
        ? { cave: target, country: resume ? v.country : focusSite(target, v.country) }
        : board(target)
          ? {}
          : { field: target }),
    }
    if (target !== code || view.surface !== v.surface)
      history.pushState({ atlas: { view, code: target } }, '', routeFor(target, view.surface))
    setV(view)
    setCode(target)
    message('')
    window.scrollTo(0, 0)
  }
  useLayoutEffect(() => {
    history.replaceState({ ...history.state, atlas: { code, view: v } }, '', routeFor(code, v.surface))
  }, [v, code])
  useEffect(() => {
    const back = () => {
      if (onClose && !location.hash.startsWith('#/explore')) return
      const next = readRoute(location.hash)
      const state = history.state?.atlas
      setCode(next)
      if (state?.code === next) setV(state.view)
      else
        setV((old) => ({
          ...old,
          pane: '图面',
          surface: routeMode(location.hash) || 'auto',
          ...(board(next)
            ? {}
            : caveFor(next)
              ? { query: '', filter: '全部', country: focusSite(next, old.country), cave: next }
              : { field: next }),
        }))
      message('')
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [onClose])
  useEffect(() => {
    try {
      localStorage.setItem(storage, JSON.stringify({ code, view: v, items, drafts, marks, active }))
      fail(false)
    } catch {
      fail(true)
    }
  }, [code, v, items, drafts, marks, active])
  useLayoutEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('[aria-current=true]')
    if (list.current && el) list.current.scrollTop = Math.max(0, el.offsetTop - list.current.offsetTop - 60)
    if (side.current) side.current.scrollTop = 0
    if (mapPanel.current) mapPanel.current.scrollTop = 0
  }, [code, v.pane, v.surface])
  useEffect(() => {
    if (!msg) return
    const timeout = setTimeout(() => message(''), 5200)
    return () => clearTimeout(timeout)
  }, [msg])
  async function importFile(input: HTMLInputElement, pack: boolean) {
    const f = input.files?.[0]
    input.value = ''
    if (!f) return
    try {
      const text = await f.text()
      if (pack) {
        onPilot?.(pilotFrom(JSON.parse(text)))
        message('已载入本地资料，刷新需重新选择。')
      } else {
        const result = mergeBook(items, text)
        setItems(result.items)
        setOnly('全部')
        message('新增 ' + result.added + ' 条，跳过重复 ' + result.skipped + ' 条。')
      }
    } catch (e) {
      message(e instanceof SyntaxError ? '无法读取 JSON，未作修改。' : (e as Error).message)
    }
  }
  const nav = (s: string, label: string, on: boolean) => (
    <button onClick={() => go(s, '图面', true)} aria-pressed={on}>
      {label}
    </button>
  )
  const row = (s: string, sub: string, current: boolean) => (
    <button key={s} className="ax-rowbtn" aria-current={current} onClick={() => go(s)}>
      <span className="ax-num">{s}</span>
      <span>
        <b>{titleFor(s)}</b>
        <small>{sub}</small>
      </span>
      {items.some((n) => n.target === keyFor(s)) && <i title="有手记">●</i>}
    </button>
  )
  const region: Region | undefined = !cave
    ? 'west'
    : code === '20' || code === '07A' || code === '07B'
      ? code
      : undefined
  const relief =
    region && (['3d', 'align', 'terrain', 'sat', '1957', 'replay'].includes(v.surface) || (!cave && !pilot))
  const progress = {
    marks,
    items,
    active,
    select,
    jump: (step: Step) =>
      go(
        step.code,
        step.mode === 'detail' ? '详情' : '图面',
        false,
        false,
        step.mode === 'detail' ? 'auto' : step.mode,
      ),
  }
  const chooseSurface = (mode: string) => {
    if (mode !== v.surface) {
      const view = { ...v, surface: mode }
      history.pushState({ atlas: { view, code } }, '', routeFor(code, mode))
      setV(view)
    }
  }
  const addSection = (summary: string) => {
    if (summary.includes('GLO-30 地表剖面')) noteAction('section')
    change({
      ...draft,
      ...(summary.startsWith('【配准练习】') && !draft.body.trim() ? { mode: '练习' as const } : {}),
      body: [draft.body, summary].filter(Boolean).join('\n'),
    })
    patch({ pane: '详情' })
    message('内容已添入当前草稿，尚未保存。')
    requestAnimationFrame(() => side.current?.querySelector('textarea')?.focus())
  }
  const visit = (c: string, mode?: string) =>
    go(c, mode || board(c) ? '图面' : '详情', false, false, mode || 'auto')
  const draftQuestion = (target: string, question: string) => {
    const key = keyFor(target)
    setDrafts((old) => {
      const entry = old[key] ?? blank(target)
      if (entry.body.includes(question)) return old
      return { ...old, [key]: { ...entry, body: [entry.body, question].filter(Boolean).join('\n') } }
    })
    visit(target)
    message('问题已放入草稿，原有文字保留。')
    requestAnimationFrame(() => side.current?.querySelector('textarea')?.focus())
  }
  const find = discoveries(marks, items).find((f) => f.open && f.pair.includes(code))
  const showCurrent = !cave || found.includes(cave)
  const collection = items.filter((n) => only === '全部' || only === n.mode)
  return (
    <main className="ax" data-pane={v.pane}>
      <header className="ax-head">
        <div className="ax-logo">
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <rect width="44" height="44" rx="3" fill="#ac5033" />
            <path
              d="M6 32L16 12L23 24L30 10L38 32ZM12 32L17 23L23 32M24 32L30 21L34 32"
              fill="none"
              stroke="#fff9e9"
              strokeWidth="1.7"
            />
          </svg>
          <div>
            <h1>历史地理探索地图</h1>
            <small>中国田野图志　/　探索版 0.18</small>
          </div>
        </div>
        <nav>
          {nav('walk', '漫游', code === 'walk' || code === 'pano' || code === 'xishan')}
          {nav(
            'courts',
            '旧村',
            code === 'cliff' ||
              code === 'sight' ||
              code === 'rephoto' ||
              code === 'courts' ||
              code === 'corona' ||
              code === 'valley' ||
              code === 'shifo',
          )}
          {nav('sources', '读图', code === 'sources')}
          {nav('atlas', '山河', ['atlas', 'roads'].includes(code))}
          {nav(v.field, '西山田野', !board(code) && !cave)}
          {nav(v.cave, '全国石窟寺', !!cave)}
          {nav('tasks', '任务', code === 'tasks')}
          {nav('tracks', '足迹', code === 'tracks')}
          {nav('archive', '档案', code === 'archive' || code === 'photos')}
          {nav('journal', '手记 ' + items.length, journal)}
        </nav>
        <div className="ax-actions">
          {onPilot && (
            <>
              <input
                type="file"
                hidden
                accept=".json"
                ref={packs}
                aria-label="西山资料包"
                onChange={(e) => importFile(e.target, true)}
              />
              <button onClick={() => packs.current?.click()}>{pilot ? '更换资料' : '载入资料'}</button>
            </>
          )}
          {onClose ? <button onClick={onClose}>返回工作台 ↗</button> : <small>●　离线个人版</small>}
        </div>
      </header>
      {(msg || failed) && (
        <div className="ax-toast" role="status">
          {failed ? '存储不可用，离开前请导出手记。 ' : ''}
          {msg}
        </div>
      )}
      {walk.running && code !== 'archive' && (
        <div className="af-live ax-row">
          <b>GPS 记录中</b>
          <button onClick={walk.pause}>暂停记录</button>
          <button onClick={() => go('archive')}>轨迹档案</button>
        </div>
      )}
      {code === 'cliff' ? (
        <Cliff go={visit} />
      ) : code === 'sight' ? (
        <Sight go={visit} />
      ) : code === 'rephoto' ? (
        <Courts key="rephoto" photo go={visit} draft={draftQuestion} />
      ) : code === 'corona' ? (
        <Corona go={visit} />
      ) : code === 'courts' ? (
        <Courts go={visit} draft={draftQuestion} />
      ) : code === 'valley' ? (
        <Valley go={visit} draft={draftQuestion} />
      ) : code === 'shifo' ? (
        <Shifo go={visit} draft={draftQuestion} />
      ) : code === 'xishan' || code === 'sources' ? (
        <Xishan
          reading={code === 'sources'}
          draft={draftQuestion}
          walk={walk}
          pilot={pilot}
          go={visit}
          edit={(p) => {
            visit('photos')
            setPhotoId(p.id)
            setSubject(p.code)
          }}
        />
      ) : code === 'pano' ? (
        <PanoramaTour
          initial={tourId}
          go={visit}
          open={(id, region) => {
            visit('walk')
            from(region)
            refPhoto(id)
          }}
          archive={(p) => {
            visit('photos')
            setPhotoId(p.id)
            setSubject(p.code)
          }}
        />
      ) : code === 'walk' ? (
        <Traverse
          walk={walk}
          start={start}
          initialId={fromPhoto}
          pilot={pilot}
          items={items}
          append={(n) => {
            setItems((old) => [n, ...old])
            message('现场手记已加入档案。')
          }}
          go={visit}
          photo={(s, id, at) => {
            visit('photos')
            setSubject(s)
            setPhotoId(id)
            snap(at)
          }}
        />
      ) : code === 'atlas' ? (
        <TerrainAtlas go={visit} marks={marks} />
      ) : code === 'roads' ? (
        <Roads draft={draftQuestion} go={visit} marks={marks} items={items} />
      ) : code === 'photos' ? (
        <Gallery
          tour={(id) => {
            visit('pano')
            tour(id)
          }}
          pilot={pilot}
          pose={sight}
          open={(id, region) => {
            visit('walk')
            from(region)
            refPhoto(id)
          }}
          go={visit}
          initial={subject}
          initialId={photoId}
        />
      ) : code === 'archive' ? (
        <Archive
          openPhoto={(code, id) => {
            visit('photos')
            setSubject(code)
            setPhotoId(id)
          }}
          merge={(i, m) => {
            setItems(i)
            setMarks(m)
          }}
          walk={walk}
          items={items}
          marks={marks}
          go={(c, mode) => go(c, mode ? '图面' : '详情', false, false, mode ?? 'auto')}
        />
      ) : code === 'tasks' ? (
        <RouteList {...progress} nearby={() => visit('walk')} />
      ) : code === 'tracks' ? (
        <Tracks marks={marks} update={setMarks} go={(s) => go(s, '详情')} pilot={pilot} />
      ) : journal ? (
        <div className="ax-book">
          <div className="ax-row ax-spread">
            <h2>田野手记</h2>
            <div className="ax-row">
              <input
                type="file"
                hidden
                ref={file}
                aria-label="选择手记文件"
                accept=".json"
                onChange={(e) => importFile(e.target, false)}
              />
              <button onClick={() => file.current?.click()}>导入手记</button>
              <button
                className="ax-primary"
                onClick={() => download(exportBook(items), 'atlas-notes.json', 'application/json')}
              >
                导出 JSON
              </button>
              <button onClick={() => download(digest(collection), 'atlas-notes.md', 'text/markdown')}>
                导出当前 Markdown
              </button>
            </div>
          </div>
          <p>手记保存在当前浏览器。JSON 带走所有已保存记录，兼容上一版导入。草稿和原图不随文件迁移。</p>
          <div className="ax-row">
            {['全部', '问题', '现场', '练习', '判断'].map((m) => (
              <button aria-pressed={m === only} key={m} onClick={() => setOnly(m)}>
                {m} {items.filter((n) => m === '全部' || n.mode === m).length}
              </button>
            ))}
          </div>
          {!collection.length && (
            <p>
              这里还没有记录。试着从 <button onClick={() => go('A1', '详情')}>A1 旧机位</button>{' '}
              留下一个问题。
            </p>
          )}
          <Cards items={collection} go={(s) => go(s, '详情')} />
        </div>
      ) : (
        <>
          <Guide {...progress} />
          <div className="ax-mobile">
            {['索引', '图面', '详情'].map((m) => (
              <button key={m} aria-pressed={v.pane === m} onClick={() => patch({ pane: m })}>
                {m === '详情' ? '详情与记录' : m}
              </button>
            ))}
          </div>
          <div className="ax-body">
            <aside className="ax-index">
              {cave ? (
                <>
                  <div className="ax-search">
                    <input
                      type="search"
                      aria-label="检索名录"
                      placeholder="编号、遗址名或地名"
                      value={v.query}
                      onChange={(e) => patch({ query: e.target.value })}
                    />
                    <div className="ax-row ax-spread">
                      <select
                        value={v.filter}
                        aria-label="筛选名录"
                        onChange={(e) => patch({ filter: e.target.value })}
                      >
                        {filters.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                      <small>
                        {found.length} / {caves.length} 条
                      </small>
                    </div>
                  </div>
                  <div ref={list} className="ax-list">
                    {found.map((c) =>
                      row(
                        matchCode(c, v.query),
                        c.province + ' · ' + (c.points.length ? c.points.length + ' 个点' : '待定位'),
                        c === cave,
                      ),
                    )}
                    {!found.length && (
                      <p>
                        无匹配条目。
                        <button onClick={() => patch({ query: '', filter: '全部' })}>清空筛选</button>
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="ax-switch">
                    {['地点', '问题'].map((x, i) => (
                      <button
                        aria-pressed={v.questions === !!i}
                        key={x}
                        onClick={() => patch({ questions: !!i })}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                  <div className="ax-list" ref={list}>
                    {field.map(([s, , q], i) => (
                      <div key={s}>
                        {[0, 6, 11].includes(i) && (
                          <div className="ax-sub">
                            {i === 0 ? '观察序列 · 06' : i === 6 ? '对照材料 · 05' : '待验证 · 02'}
                          </div>
                        )}
                        {v.questions ? (
                          <button className="ax-q" aria-current={s === code} onClick={() => go(s)}>
                            <b>{s}</b>　{q}
                          </button>
                        ) : (
                          row(
                            s,
                            i < 4
                              ? '2012 · 旧机位'
                              : i < 6
                                ? '拟设 · 暂无位置'
                                : i > 10
                                  ? '独立判断'
                                  : '来源与缺口',
                            s === code,
                          )
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </aside>
            <section className="ax-map" ref={mapPanel}>
              <div className="ax-meta">{cave ? '全国　/　国博展墙名录' : '北京　/　门头沟　/　西山'}</div>
              <h2>{cave ? '中国代表性石窟寺' : '石佛村与芦潭古道'}</h2>
              <div className="ax-row ax-dates">
                {cave ? (
                  <small>
                    {caves.length} 个条目　·　{markerCount} 个核验点　·　{boundCount} 个研究范围
                  </small>
                ) : (
                  [
                    ['1921', '1921 题记'],
                    ['1923', '1923 图册'],
                    ['A1', '2012 旧照'],
                    ['2026', '2026 复函'],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      aria-pressed={id === 'A1' ? /^A[0-3]$/.test(code) : id === code}
                      onClick={() => go(id)}
                    >
                      {label}
                    </button>
                  ))
                )}
              </div>
              {region && (
                <div className="ax-row ax-spread ax-surface-controls">
                  <div className="ax-row">
                    <button
                      aria-pressed={!!relief && !['3d', 'align', 'replay'].includes(v.surface)}
                      onClick={() => chooseSurface('terrain')}
                    >
                      地形剖面
                    </button>
                    <button
                      aria-pressed={v.surface === '3d' || v.surface === 'replay'}
                      onClick={() => chooseSurface('3d')}
                    >
                      三维漫游
                    </button>
                    <button
                      onClick={() => {
                        visit('walk')
                        from(region)
                      }}
                    >
                      第一人称
                    </button>
                    <button aria-pressed={v.surface === 'align'} onClick={() => chooseSurface('align')}>
                      历史图配准
                    </button>
                    {cave || pilot ? (
                      <button aria-pressed={!relief} onClick={() => chooseSurface('grid')}>
                        {cave ? '全国图' : '机位图'}
                      </button>
                    ) : (
                      <button onClick={() => packs.current?.click()}>选择试区资料</button>
                    )}
                  </div>
                  {!cave && !pilot && <small>载入本地资料后显示旧机位</small>}
                </div>
              )}
              {relief && region ? (
                <Terrain
                  walk={walk}
                  archive={() => go('archive')}
                  mode={v.surface}
                  noteAction={noteAction}
                  key={region}
                  region={region}
                  code={code}
                  go={go}
                  pilot={pilot}
                  add={addSection}
                />
              ) : (
                <>
                  <Plot
                    code={showCurrent ? code : ''}
                    pins={cave ? undefined : pilot?.pins}
                    cam={cave ? v.country : v.camera}
                    go={go}
                    move={(cam) => patch(cave ? { country: cam } : { camera: cam })}
                    visible={cave ? found.flatMap((s) => s.points.map((p) => p.markerLabel)) : undefined}
                  />
                  <div className="ax-legend">
                    {cave
                      ? !showCurrent
                        ? '当前卡片在筛选范围外，请从索引选择匹配项。'
                        : !cave.points.length
                          ? '本条暂无核验位置 · 未移动视野'
                          : cave.bounds.length
                            ? '斜纹框为研究范围，无法据此确定法定边界。'
                            : '编号为核验点，聚合数字可点击放大。'
                      : pilot
                        ? '相机代表旧照机位 · 可拖动缩放 · 无道路推定'
                        : ''}
                  </div>
                </>
              )}
              <button className="ax-peek" onClick={() => patch({ pane: '详情' })}>
                {code}　{titleFor(code)}　·　记录 →
              </button>
              <Evidence {...{ code, cave, pilot, go }} />
              <div className="ax-row ax-atlas-jumps">
                <small>切换地形</small>
                {[
                  ['A1', '西山'],
                  ['20', '孔望山'],
                  ['07A', '北响堂'],
                  ['07B', '南响堂'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => {
                      go(id, '图面', false, true)
                      if (mapPanel.current) mapPanel.current.scrollTop = 0
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>
            <aside className="ax-side" ref={side}>
              <div className="ax-row nr-quick">
                <button onClick={() => visit('photos')}>摄影档案</button>
                <button onClick={() => visit('roads')}>古道与发现</button>
              </div>
              {find && (
                <div className="nr-hint">
                  <b>沿途发现 · {find.name}</b>
                  <p>{find.text}</p>
                  <button onClick={() => draftQuestion(find.target, '【' + find.name + '】' + find.text)}>
                    把问题带入草稿
                  </button>
                </div>
              )}
              {place(code) && <PinActions key={code} code={code} marks={marks} update={setMarks} />}
              <Reading {...{ code, cave, pilot, go }} />
              <Composer
                {...{ code, draft, change }}
                append={(n) => {
                  setItems((old) => [n, ...old])
                  change(blank(code))
                  message('已添加一条' + n.mode + '记录。')
                }}
              />
              <Cards items={notes} />
            </aside>
          </div>
        </>
      )}
    </main>
  )
}
