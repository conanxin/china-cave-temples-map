import { exportArchive, mergeArchive } from './archivePack'
import { library, type Photo } from './album'
import { useEffect, useState, useRef, useMemo } from 'react'
import type { Walks } from './useWalks'
import { km, summary, windowLegs, covered, flightPath, zones, gpx, type Walk } from './walk'
import { type Mark, today, missions } from './journey'
import { codeOf, download, type Entry } from './journal'
import { titleFor } from './evidenceLayers'
import view from './layers/west.webp'

type Go = (code: string, mode?: string) => void
function Trace({ walk: w }: { walk: Walk }) {
  const legs = useMemo(() => {
    const flat = w.legs.flat()
    const lat = flat[0].lat,
      lon = flat[0].lon
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity
    const lines = w.legs.map((leg) =>
      leg.map((p) => {
        const x = (p.lon - lon) * Math.cos((lat * Math.PI) / 180),
          y = lat - p.lat
        l = Math.min(l, x)
        t = Math.min(t, y)
        r = Math.max(r, x)
        b = Math.max(b, y)
        return { x, y }
      }),
    )
    const m = Math.min(452 / (r - l || 1e-9), 146 / (b - t || 1e-9))
    return lines.map((line) =>
      line.map(({ x, y }) => [240 + (x - (l + r) / 2) * m, 88 + (y - (t + b) / 2) * m]),
    )
  }, [w])
  return (
    <svg viewBox="0 0 480 176" className="af-sketch" role="img" aria-label="轨迹分段示意，北向上">
      <text x={14} y={23} fill="#adcac0" fontSize={12}>
        ↑ N
      </text>
      <path
        d={legs.map((leg) => 'M' + leg.map((q) => q.join(',')).join(' L')).join(' ')}
        fill="none"
        stroke="#ffcb7a"
        strokeWidth={2.6}
        strokeDasharray={w.source === '计划' ? '6 5' : ''}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {legs.map((l, i) => (
        <circle key={i} cx={l[0][0]} cy={l[0][1]} r="3" fill="#fff8d8" />
      ))}
    </svg>
  )
}
function exportWalk(w: Walk) {
  download(gpx(w), w.name.replace(/[^\p{L}\p{N}._ -]/gu, '_') + '.gpx', 'application/gpx+xml')
}
function RouteCard({ w, api, go }: { w: Walk; api: Walks; go: Go }) {
  const [edit, set] = useState(false),
    [name, rename] = useState(w.name)
  const [confirm, ask] = useState(false)
  const info = summary(w)
  const hits = useMemo(
    () =>
      zones.flatMap(({ g, code }) => {
        const paths = windowLegs(w, g)
        return paths.length
          ? [
              {
                code,
                label: g.label,
                cells: covered(paths).size,
                play: paths.some((p) => flightPath(g, p).length > 2),
              },
            ]
          : []
      }),
    [w],
  )
  const show = (code: string, mode: string) => {
    api.pick(w.id)
    go(code, mode)
  }
  return (
    <section className="af-card">
      <div className="ax-row ax-spread">
        <b className="ax-meta">
          {w.source}　{w.legs[0][0].time ? '首点日期' : '收录日期'} {info.day}
        </b>
        <button onClick={() => exportWalk(w)}>导出 GPX</button>
      </div>
      {edit ? (
        <form
          className="ax-row"
          onSubmit={async (e) => {
            e.preventDefault()
            if (name.trim()) {
              await api.keep({ ...w, name: name.trim() })
              set(false)
            }
          }}
        >
          <input
            aria-label="轨迹名称"
            value={name}
            maxLength={100}
            onChange={(e) => rename(e.target.value)}
          />
          <button disabled={!name.trim()}>保存名称</button>
        </form>
      ) : (
        <h3>{w.name}</h3>
      )}
      <Trace walk={w} />
      <div className="af-measures">
        <span>
          <b>{km(info.distance)}</b>分段总长
        </span>
        <span>
          <b>{info.count}</b>轨迹点
        </span>
        <span>
          <b>{w.legs.length}</b>独立片段
        </span>
        {info.seconds > 0 && (
          <span>
            <b>{Math.round(info.seconds / 60)} 分</b>段内时间
          </span>
        )}
      </div>
      <small>
        北向上，白点为各段起点。
        {isFinite(info.lo) ? '记录高程 ' + Math.round(info.lo) + ' 至 ' + Math.round(info.hi) + ' m。' : ''}
        {w.source === '计划' ? '计划路线不点亮探索格。' : '分段间不补线，不自动登记到访。'}
      </small>
      {hits.map((h) => (
        <div key={h.code} className="ax-row ax-spread af-place">
          <div>
            <b>{h.label}</b>
            <br />
            <small>{w.source === '计划' ? '路线经过试区' : '覆盖 ' + h.cells + ' 格'}</small>
          </div>
          <div className="ax-row">
            <button onClick={() => show(h.code, 'sat')}>在图上看</button>
            {h.play && (
              <button className="ax-primary" onClick={() => show(h.code, '3d')}>
                三维回放
              </button>
            )}
          </div>
        </div>
      ))}
      {!hits.length && <p>当前轨迹没有落在四个地形窗口内的采样点。可保留在档案，或导出到其他地图中。</p>}
      <div className="ax-row ax-spread af-place">
        <button onClick={() => set(!edit)}>{edit ? '取消修改' : '修改名称'}</button>
        {confirm ? (
          <div className="ax-row">
            <button onClick={() => ask(false)}>取消</button>
            <button onClick={() => api.drop(w.id)}>确认删除本机轨迹</button>
          </div>
        ) : (
          <button onClick={() => ask(true)}>删除轨迹</button>
        )}
      </div>
    </section>
  )
}
function Recorder({ api: a }: { api: Walks }) {
  const input = useRef<HTMLInputElement>(null)
  const [confirm, set] = useState(false)
  const info = a.draft && summary(a.draft)
  return (
    <section className="af-rec">
      <div className="ax-row ax-spread">
        <h3>{a.running ? '● 正在定位' : a.draft ? '有一段记录待收录' : '记录行程'}</h3>
        <div className="ax-row">
          <input
            hidden
            aria-label="选择 GPX 文件"
            type="file"
            ref={input}
            accept=".gpx,application/gpx+xml"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) a.load(f)
            }}
          />
          <button disabled={!a.ready} onClick={() => input.current?.click()}>
            导入 GPX
          </button>
          {a.running ? (
            <button onClick={a.pause}>暂停记录</button>
          ) : (
            <button disabled={!a.ready} className="ax-primary" onClick={a.start}>
              {a.draft ? '继续记录' : '开始 GPS 记录'}
            </button>
          )}
        </div>
      </div>
      <p>
        点击开始后才请求定位。请保持页面在前台，锁屏或切到后台可能中断。轨迹只保存在此浏览器，清理前请导出。
      </p>
      {a.status && (
        <p className="af-msg" role="status">
          {a.status}
          {a.accuracy != null ? '　精度约 ±' + a.accuracy + ' m' : ''}
        </p>
      )}
      {a.warning && <p role="alert">{a.warning}</p>}
      {a.draft && info && (
        <div className="ax-row ax-spread af-place">
          <b>
            {km(info.distance)}　{info.count} 点 · {a.draft.legs.length} 段
          </b>
          <div className="ax-row">
            <button onClick={() => exportWalk(a.draft!)}>导出当前 GPX</button>
            <button
              className="ax-primary"
              onClick={() => {
                a.finish(true)
                set(false)
              }}
            >
              结束并收录
            </button>
            {confirm ? (
              <>
                <button onClick={() => set(false)}>取消</button>
                <button
                  onClick={() => {
                    a.finish(false)
                    set(false)
                  }}
                >
                  确认放弃
                </button>
              </>
            ) : (
              <button onClick={() => set(true)}>放弃</button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
export function Archive({
  openPhoto,
  merge,
  walk,
  items,
  marks,
  go,
}: {
  openPhoto: (code: string, id: string) => void
  merge: (i: Entry[], m: Mark[]) => void
  walk: Walks
  items: Entry[]
  marks: Mark[]
  go: Go
}) {
  const [q, query] = useState(''),
    [which, filter] = useState('全部')
  const file = useRef<HTMLInputElement>(null)
  const [msg, say] = useState('')
  const [photos, show] = useState<Photo[]>([])
  const [albumError, warn] = useState(false)
  useEffect(() => {
    let live = true
    library()
      .then((v) => {
        if (live) show(v)
      })
      .catch(() => {
        if (live) warn(true)
      })
    return () => {
      live = false
    }
  }, [])
  const visits = marks.filter((m) => m.kind === 'visit')
  const records = walk.walks.filter((w) => w.source !== '计划')
  const taskCount = missions(marks, items).filter((r) => r.steps.every((s) => s.done)).length
  const current = walk.walks.find((w) => w.id === walk.chosen) ?? walk.walks[0]
  const rows = [
    ...photos.map((p) => ({
      day: p.date,
      code: p.code,
      kind: '照片',
      title: titleFor(p.code),
      info: p.memo || p.file.name,
      id: p.id,
    })),
    ...walk.walks.map((w) => ({
      day: summary(w).day,
      code: '',
      kind: '轨迹',
      title: w.name,
      info: w.source + ' · ' + km(summary(w).distance),
      id: w.id,
    })),
    ...visits.map((m) => ({
      day: m.date,
      code: m.code,
      kind: '到访',
      title: titleFor(m.code),
      info: m.memo || '手动登记',
      id: m.code + m.date,
    })),
    ...items.map((n) => ({
      day: n.fields['观察日期'] || today(new Date(n.updatedAt)),
      code: codeOf(n),
      kind: '手记',
      title: titleFor(codeOf(n)),
      info: n.mode + ' · ' + n.body,
      id: n.id,
    })),
  ]
    .sort((a, b) => b.day.localeCompare(a.day))
    .filter(
      (r) =>
        (which === '全部' || which === r.kind) &&
        (r.title + r.info + r.day + r.code).toLowerCase().includes(q.trim().toLowerCase()),
    )
  return (
    <section className="ax-book af-book">
      <div
        className="af-hero"
        style={{
          backgroundImage: 'linear-gradient(90deg,#103831fa 0%,#103831e8 45%,#10383133),url(' + view + ')',
        }}
      >
        <div>中国田野图志　/　个人收藏</div>
        <h2>田野档案</h2>
        <div className="af-totals">
          <span>
            <b>{new Set(visits.map((m) => m.code)).size}</b>到访地点
          </span>
          <span>
            <b>{km(records.reduce((a, w) => a + summary(w).distance, 0))}</b>轨迹累计
          </span>
          <span>
            <b>{items.length}</b>已存手记
          </span>
          <span>
            <b>{taskCount} / 4</b>任务进度
          </span>
        </div>
      </div>
      <Recorder api={walk} />
      <div className="af-columns">
        <section className="af-log">
          <div className="ax-row ax-spread">
            <h3>按日回顾</h3>
            <button onClick={() => go('photos')}>摄影档案 ↗</button>
            <button onClick={() => go('tracks')}>管理足迹 ↗</button>
          </div>
          <input
            type="search"
            value={q}
            onChange={(e) => query(e.target.value)}
            aria-label="检索档案"
            placeholder="搜日期、地点、路线或手记"
          />
          <div className="ax-row">
            {['全部', '轨迹', '到访', '手记', '照片'].map((v) => (
              <button key={v} aria-pressed={which === v} onClick={() => filter(v)}>
                {v}
              </button>
            ))}
          </div>
          {albumError && <small>本机图库未能读取，照片暂不显示。</small>}
          <div className="af-list">
            {rows.map((r) => (
              <button
                key={r.kind + r.id}
                className="af-row"
                aria-pressed={r.kind === '轨迹' && r.id === current?.id}
                onClick={() => {
                  if (r.kind === '轨迹') {
                    walk.pick(r.id)
                    document.querySelector('.af-card')?.scrollIntoView({ block: 'nearest' })
                  } else if (r.kind === '照片') openPhoto(r.code, r.id)
                  else go(r.code)
                }}
              >
                <small>
                  {r.day || '日期待核'}　·　{r.kind}　{r.code}
                </small>
                <b>{r.title}</b>
                <span>{r.info}</span>
              </button>
            ))}
          </div>
          {!rows.length && <p>暂无匹配记录。可在地点详情中保存手记或登记到访。</p>}
        </section>
        {current ? (
          <RouteCard key={current.id} w={current} api={walk} go={go} />
        ) : (
          <section className="af-card af-welcome">
            <div className="ax-meta">从西山出发</div>
            <h3>把旧图放回山谷</h3>
            <p>对读 1957 年《北平》与 2024 年卫星影像。找到 Shih-fo 后，试着从山地与平原的交界辨认聚落。</p>
            <div className="ax-row">
              <button className="ax-primary" onClick={() => go('A1', '1957')}>
                古今对照
              </button>
              <button
                onClick={() => {
                  go('A1', 'replay')
                }}
              >
                体验轨迹回放
              </button>
            </div>
            <small>
              示例为模拟曲线，不计入档案。导入或记录后可查看轨迹全貌，在试区内的连续片段还能回放。
            </small>
          </section>
        )}
      </div>
      <div className="af-transfer">
        <h3>迁移个人档案</h3>
        <p>
          合并已保存的手记、足迹和已收录的轨迹。文件可能包含精确位置和日期。请到摄影档案单独导出摄影包。配准图与点对、草稿及未结束的行程需另存。
        </p>
        <div className="ax-row">
          <button
            disabled={!walk.ready}
            onClick={() =>
              download(
                exportArchive(items, marks, walk.walks),
                'atlas-fieldbook-' + today() + '.json',
                'application/json',
              )
            }
          >
            导出档案
          </button>
          <button disabled={!walk.ready || walk.running} onClick={() => file.current?.click()}>
            合并档案
          </button>
          <input
            hidden
            ref={file}
            aria-label="选择档案文件"
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const pack = mergeArchive(await f.text(), items, marks, walk.walks)
                await walk.include(pack.added)
                merge(pack.items, pack.marks)
                say(
                  '已合并，新增 ' +
                    (pack.items.length - items.length) +
                    ' 条手记、' +
                    (pack.marks.length - marks.length) +
                    ' 条足迹、' +
                    pack.added.length +
                    ' 条轨迹。',
                )
              } catch (err) {
                say(err instanceof SyntaxError ? '文件不是有效的 JSON。' : (err as Error).message)
              }
            }}
          />
          {msg && <small role="status">{msg}</small>}
        </div>
      </div>
      <details>
        <summary>档案如何计算与迁移？</summary>
        <p>
          有时间的轨迹按首点本地日期归档，否则用收录日。照片按手填拍摄日，未填的排在末尾。到访按实际日期，手记按观察日或保存日。日期相同不代表材料属于同一次调查。点击到访或手记可返回对应对象。
        </p>
        <p>
          记录采用 WGS84，经纬度折线距离不计垂直起伏。GPX
          文件以轨迹段优先，只有路线时记为计划。计划和模拟曲线均不累计距离。一次可导入 16 MB 以内、最多 5
          万个点的 GPX。
        </p>
        <p>
          换设备可一次导出和合并档案，也可以分别导出
          GPX、足迹和手记。重复内容会跳过，同一轨迹的改名以本机为准。含有位置的文件请妥善保管，公开站不接收这些记录。
        </p>
      </details>
    </section>
  )
}
