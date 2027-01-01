import { useRef, useState } from 'react'
import { caveFor } from './caveAdapter'
import { titleFor, type Pilot } from './evidenceLayers'
import { download, type Entry } from './journal'
import { type Mark, type Step, stamp, mergeMarks, missions, record, today } from './journey'
import { Plot, home } from './Plot'

type Trail = { marks: Mark[]; update: (marks: Mark[]) => void }
type Progress = {
  marks: Mark[]
  items: Entry[]
  active: number
  select: (n: number) => void
  jump: (s: Step) => void
}
export function RouteList({
  marks,
  items,
  active,
  select,
  jump,
  nearby,
}: Progress & { nearby?: () => void }) {
  const routes = missions(marks, items)
  return (
    <section className="ax-book xa-missions">
      <div className="ax-meta">
        田野练习　/　{routes.filter((r) => r.steps.every((s) => s.done)).length} 组完成
      </div>
      <h2>探索任务</h2>
      {nearby && (
        <button className="ax-primary" onClick={nearby}>
          第一人称漫游与附近任务 ↗
        </button>
      )}
      <p>从感兴趣的问题开始。完成对应操作后，进度会自动更新。删除关联足迹会重新计算进度。</p>
      <div className="xa-route-grid">
        {routes.map(({ name, why, steps }, i) => {
          const next = steps.find((s) => !s.done)
          return (
            <article key={name} className={active === i ? 'is-active' : ''}>
              <div className="ax-row ax-spread">
                <b className="ax-meta">
                  0{i + 1}　{active === i ? '正在跟随' : ''}
                </b>
                <small>
                  {steps.filter((s) => s.done).length} / {steps.length}
                </small>
              </div>
              <h3>{name}</h3>
              <small>{why}</small>
              {steps.map((s) => (
                <button
                  className="xa-step"
                  key={s.label}
                  onClick={() => {
                    select(i)
                    jump(s)
                  }}
                >
                  <b>{s.done ? '✓' : '○'}</b> {s.label} ↗
                </button>
              ))}
              <div className="ax-row">
                {next ? (
                  <button
                    className="ax-primary"
                    onClick={() => {
                      select(i)
                      jump(next)
                    }}
                  >
                    {steps.some((s) => s.done) ? '继续任务' : '开始任务'}
                  </button>
                ) : (
                  <b>本组已完成</b>
                )}
                {i === active && <button onClick={() => select(-1)}>停止跟随</button>}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
export function Guide({ marks, items, active, select, jump }: Progress) {
  const m = missions(marks, items)[active]
  if (!m) return null
  const next = m.steps.find((s) => !s.done)
  return (
    <div className="xa-guide ax-row ax-spread">
      <strong>
        {m.name}　{m.steps.filter((s) => s.done).length}/{m.steps.length}
      </strong>
      {next ? <button onClick={() => jump(next)}>{next.label} →</button> : <b>已完成</b>}
      <button aria-label="收起任务" onClick={() => select(-1)}>
        ×
      </button>
    </div>
  )
}
export function PinActions({ marks, code, update }: { code: string } & Trail) {
  const [show, set] = useState(false),
    [day, date] = useState(today()),
    [memo, write] = useState('')
  const wish = marks.find((m) => m.code === code && m.kind === 'wish')
  const visits = marks.filter((m) => m.code === code && m.kind === 'visit')
  const dup = visits.some((m) => m.date === day)
  return (
    <div className="xa-log">
      <div className="ax-row">
        <button
          aria-pressed={!!wish}
          onClick={() => update(wish ? marks.filter((m) => m !== wish) : record(marks, 'wish', code))}
        >
          {wish ? '★ 已想去' : '☆ 想去'}
        </button>
        <button onClick={() => set(!show)} aria-expanded={show}>
          登记到访
        </button>
        {visits.length > 0 && <small>已到访 {visits.length} 天</small>}
      </div>
      {show && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (dup || !day || day > today()) return
            update(record(marks, 'visit', code, day, memo.trim()))
            set(false)
            write('')
          }}
        >
          <label>
            实际到访日{' '}
            <input type="date" value={day} required max={today()} onChange={(e) => date(e.target.value)} />
          </label>
          <input
            aria-label="到访备注"
            placeholder="同行、可见范围或现场限制（选填）"
            value={memo}
            onChange={(e) => write(e.target.value)}
          />
          <small>
            {dup ? '当天已登记。可在足迹中移除后重新填写。' : '仅记录你实际去过的地方，不读取设备定位。'}
          </small>
          <button className="ax-primary" disabled={dup || !day || day > today()}>
            确认到访
          </button>
        </form>
      )}
    </div>
  )
}
export function Tracks({ marks, update, go, pilot }: { go: (code: string) => void; pilot?: Pilot } & Trail) {
  const [tab, pick] = useState<'visit' | 'wish' | 'view'>('visit')
  const [q, query] = useState('')
  const [cam, move] = useState(home)
  const [msg, say] = useState('')
  const [area, where] = useState('全国')
  const [removed, undo] = useState<Mark>()
  const file = useRef<HTMLInputElement>(null)
  const groups = ['visit', 'wish', 'view'] as const
  const results = marks
    .filter(
      (m) =>
        m.kind === tab &&
        (m.code + titleFor(m.code) + m.date + m.memo).toLowerCase().includes(q.toLowerCase().trim()),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at))
  const labels = new Set(results.map((m) => m.code))
  const visible = [
    ...new Set(
      results.flatMap(
        (m) =>
          caveFor(m.code)
            ?.points.filter((p) => caveFor(m.code)?.code === m.code || p.markerLabel === m.code)
            .map((p) => p.markerLabel) ?? [],
      ),
    ),
  ]
  const pins = area === '西山' ? pilot?.pins : undefined
  const layer = area === '全国' ? visible : (pins ?? []).filter((p) => labels.has(p.code)).map((p) => p.code)
  return (
    <section className="ax-book xa-tracks">
      <div className="ax-row ax-spread">
        <h2>个人足迹</h2>
        <button onClick={() => go('archive')}>GPS 与轨迹档案 ↗</button>
        <div className="ax-row">
          <button
            onClick={() =>
              download(
                JSON.stringify({ schema: 'atlas-trail/1', visibility: 'private', marks }, null, 2),
                'atlas-trail.json',
                'application/json',
              )
            }
          >
            导出足迹
          </button>
          <input
            hidden
            type="file"
            aria-label="选择足迹文件"
            ref={file}
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const next = mergeMarks(marks, await f.text())
                update(next)
                undo(undefined)
                say('已合并，新增 ' + (next.length - marks.length) + ' 条。')
              } catch (e) {
                say((e as Error).message)
              }
            }}
          />
          <button onClick={() => file.current?.click()}>导入足迹</button>
        </div>
      </div>
      <p>
        足迹只在当前浏览器中保存。浏览按对象保留最近一次，到访按地点和日期登记。任务操作随足迹迁移，手记另行导出。
      </p>
      {msg && <p role="status">{msg}</p>}
      <div className="ax-row">
        {groups.map((kind, i) => (
          <button
            key={kind}
            aria-pressed={tab === kind}
            onClick={() => {
              pick(kind)
              move(home)
              query('')
            }}
          >
            {['去过', '想去', '浏览'][i]} {marks.filter((m) => m.kind === kind).length}
          </button>
        ))}
        <input
          type="search"
          aria-label="查找足迹"
          placeholder="地点、日期、备注"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
      </div>
      <div className="xa-track-grid">
        <article>
          <div className="ax-row ax-spread">
            <div className="ax-row">
              {['全国', '西山'].map((s) => (
                <button
                  key={s}
                  aria-pressed={s === area}
                  onClick={() => {
                    where(s)
                    move(home)
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            <small>{layer.length} 个位置可绘制</small>
          </div>
          {layer.length ? (
            <Plot pins={pins} visible={layer} code="" cam={cam} move={move} go={go} />
          ) : (
            <p>
              {area === '西山' && !pilot
                ? '需在地图中载入私人试区资料才能显示西山旧机位。'
                : '当前分类没有可绘制位置。未核验地点仍保留在清单中。'}
            </p>
          )}
          <small>图面只显示所选区域的可用位置，清单包含所有区域。点位之间不推算行走路线。</small>
        </article>
        <article>
          <div className="ax-row ax-spread">
            <h3>
              {labels.size} 个对象 · {results.length} 条
            </h3>
            {removed && (
              <button
                onClick={() => {
                  update([...marks, removed])
                  undo(undefined)
                }}
              >
                撤销移除
              </button>
            )}
          </div>
          {!results.length && <p>还没有匹配记录。到地点详情中标记「想去」或按真实日期登记到访。</p>}
          {results.map((m) => (
            <div key={stamp(m)} className="xa-visit ax-row ax-spread">
              <button onClick={() => go(m.code)}>
                <small>{m.date}</small>
                <br />
                {m.code}　{titleFor(m.code)} ↗
              </button>
              <button
                aria-label={'移除 ' + m.code + ' ' + m.date}
                onClick={() => {
                  update(marks.filter((a) => a !== m))
                  undo(m)
                }}
              >
                移除
              </button>
              {m.memo && <p>{m.memo}</p>}
            </div>
          ))}
        </article>
      </div>
    </section>
  )
}
