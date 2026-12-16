import { continuity, keyFor, paving, titleFor } from './evidenceLayers'
import { type Entry, type Fields, type Mode, codeOf, modes } from './journal'

export type Draft = { mode: Mode; body: string; fields: Fields }
export function blank(code: string): Draft {
  return { mode: code.startsWith('H2') ? '判断' : '问题', body: '', fields: {} }
}
export function Composer({
  code,
  draft,
  change,
  append,
}: {
  code: string
  draft: Draft
  change: (d: Draft) => void
  append: (n: Entry) => void
}) {
  const { mode, body, fields } = draft
  const claim = code.startsWith('H2')
  const survey = /^A\d$|^[HM]$/.test(code)
  const set = (k: string, v: string) => change({ ...draft, fields: { ...fields, [k]: v } })
  function line(k: string, type = 'text', placeholder = '') {
    return (
      <label key={k}>
        {k}
        <input
          value={fields[k] ?? ''}
          type={type}
          placeholder={placeholder}
          min={type === 'number' ? 0 : undefined}
          max={k === '方位角 °' ? 360 : undefined}
          step="any"
          onChange={(e) => set(k, e.target.value)}
        />
      </label>
    )
  }
  function select(k: string, options: string[]) {
    return (
      <label>
        {k}
        <select value={fields[k] ?? ''} onChange={(e) => set(k, e.target.value)}>
          <option value="">未填</option>
          {options.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
    )
  }
  const recording = mode === '现场' || mode === '练习'
  return (
    <form
      className="ax-compose"
      onSubmit={(e) => {
        e.preventDefault()
        if (!body.trim()) return
        const saved: Fields = {}
        for (const [key, v] of Object.entries(fields)) {
          if (!v || (!recording && mode !== '判断')) continue
          if (mode === '判断' && !['结论', '支持材料', '反证', '缺口'].includes(key)) continue
          if (recording && ['结论', '支持材料', '反证', '缺口'].includes(key)) continue
          if (key === '连续性' && !fields['观察区间']?.trim()) continue
          saved[key] = v
        }
        append({
          id: crypto.randomUUID?.() ?? Date.now() + '-' + Math.random(),
          mode,
          body: body.trim(),
          fields: saved,
          target: keyFor(code),
          updatedAt: new Date().toISOString(),
        })
      }}
    >
      <div className="ax-row ax-spread">
        <h3>
          {claim ? '记录判断' : '留一笔'} <small>· {code}</small>
        </h3>
        <select
          aria-label="记录类型"
          value={mode}
          onChange={(e) => change({ ...draft, mode: e.target.value as Mode })}
        >
          {modes
            .filter((x) => (claim ? x !== '现场' : x !== '判断'))
            .map((m) => (
              <option key={m}>{m}</option>
            ))}
        </select>
      </div>
      {recording && (
        <>
          <div className="ax-fields">
            <label>
              观察日期
              <input
                type="date"
                required={mode === '现场'}
                value={fields['观察日期'] ?? ''}
                onChange={(e) => set('观察日期', e.target.value)}
              />
            </label>
            {line('行进方向')}
            {line('方位角 °', 'number')}
            {line('机高 cm', 'number')}
            {line('焦段 mm', 'number')}
            {line('固定参照与构图')}
            {line('旧照编号')}
            {line('复拍编号')}
            {line('现场限制')}
            {line('观察位置')}
          </div>
          {survey && (
            <>
              <div className="ax-fields">
                {select(
                  '当前铺装',
                  paving.map((s, i) => 'P' + i + ' ' + s),
                )}
                {line('观察区间', 'text', '填写实际起讫参照物')}
                {fields['观察区间'] &&
                  select(
                    '连续性',
                    continuity.map((s, i) => 'C' + i + ' ' + s),
                  )}
                {select('照片类型', [
                  ...(!['A4', 'A5', 'M'].includes(code) ? ['F1 复现旧景'] : []),
                  'F2 正面环境',
                  'F3 反向',
                  'F4 铺装与尺度',
                  'F5 新旧交接',
                ])}
              </div>
              <small>未测留空。C0 表示不可通，连续性必须关联实测区间。</small>
            </>
          )}
        </>
      )}
      {mode === '判断' && (
        <div className="ax-fields">
          {select('结论', ['未决', '支持', '部分支持', '无法判断', '削弱', '反驳'])}
          {line('支持材料')}
          {line('反证')}
          {line('缺口')}
        </div>
      )}
      <textarea
        required
        rows={3}
        aria-label="手记正文"
        value={body}
        onChange={(e) => change({ ...draft, body: e.target.value })}
        placeholder={
          mode === '问题'
            ? '下次要核对的细节…'
            : mode === '判断'
              ? '哪些证据改变了你的判断？'
              : '看到什么？什么仍看不清？'
        }
      />
      <div className="ax-row ax-spread">
        <small>{mode === '练习' ? '练习不计作到访' : '仅存本机 · 不改原资料'}</small>
        <button className="ax-primary" disabled={!body.trim()}>
          保存手记
        </button>
      </div>
    </form>
  )
}

export function Cards({ items, go }: { items: Entry[]; go?: (s: string) => void }) {
  return (
    <>
      {items.map((n) => (
        <article className="ax-entry" key={n.id}>
          <div className="ax-row ax-spread">
            <b>
              {n.mode} · {codeOf(n)} {titleFor(codeOf(n))}
            </b>
            <small>{new Date(n.updatedAt).toLocaleString('zh-CN', { hour12: false })}</small>
          </div>
          <p>{n.body}</p>
          {Object.entries(n.fields).map(([k, v]) => (
            <div key={k}>
              <small>{k}　</small>
              {v}
            </div>
          ))}
          {go && <button onClick={() => go(codeOf(n))}>回到材料 ↗</button>}
        </article>
      ))}
    </>
  )
}
