import { validCode } from './evidenceLayers.ts'
import { codeOf, type Entry } from './journal.ts'
import { caveFor } from './caveAdapter.ts'

export const eventTypes = ['view', 'wish', 'visit', 'roam', 'align', 'demo', 'section'] as const
export type Kind = (typeof eventTypes)[number]
export type Mark = { kind: Kind; code: string; at: string; date: string; memo: string }
export const stamp = (m: Mark) => [m.kind, m.code, m.kind === 'visit' ? m.date : ''].join('|')
export const place = (c: string) => !!caveFor(c) || /^A[0-5]$|^[HM]$/.test(c)
export function today(now = new Date()) {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function record(marks: Mark[], kind: Kind, code: string, date = today(), memo = '') {
  if (!validCode(code) || ((kind === 'visit' || kind === 'wish') && !place(code))) return marks
  const next = { kind, code, date, at: new Date().toISOString(), memo }
  return [next, ...marks.filter((m) => stamp(m) !== stamp(next))]
}
export function mergeMarks(marks: Mark[], json: string) {
  const d = JSON.parse(json)
  if (d?.schema !== 'atlas-trail/1' || d?.visibility !== 'private' || !Array.isArray(d.marks))
    throw Error('请选择足迹 JSON。')
  const unique = new Map(marks.map((m) => [stamp(m), m]))
  for (const m of d.marks as Mark[]) {
    if (
      !m ||
      typeof m.code !== 'string' ||
      !validCode(m.code) ||
      !eventTypes.includes(m.kind) ||
      typeof m.memo !== 'string' ||
      typeof m.at !== 'string' ||
      !Number.isFinite(Date.parse(m.at)) ||
      typeof m.date !== 'string' ||
      !/^\d{4}-\d\d-\d\d$/.test(m.date) ||
      !Number.isFinite(Date.parse(m.date)) ||
      new Date(m.date).toISOString().slice(0, 10) !== m.date ||
      (['wish', 'visit'].includes(m.kind) && !place(m.code)) ||
      (m.kind === 'visit' && m.date > today())
    )
      throw Error('足迹中有无效的日期、类型或对象。')
    const id = stamp(m),
      prev = unique.get(id)
    if (prev && m.kind === 'visit' && m.memo !== prev.memo)
      throw Error('同日到访说明冲突，保留本机记录，整批未导入。')
    if (!prev || Date.parse(prev.at) < Date.parse(m.at))
      unique.set(id, { kind: m.kind, code: m.code, at: m.at, date: m.date, memo: m.memo })
  }
  return [...unique.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}
export type Step = { code: string; label: string; mode: string; done: boolean }
export function missions(marks: Mark[], items: Entry[]) {
  const has = (kind: Kind, code: string) => marks.some((m) => m.kind === kind && m.code === code)
  const written = (code: string) => items.some((n) => codeOf(n) === code && n.mode !== '练习')
  const step = (code: string, label: string, mode: string, done: boolean): Step => ({
    code,
    label,
    mode,
    done,
  })
  return [
    {
      name: '从山脊看古道',
      why: '用地形找一个值得复拍的视角。',
      steps: [
        step('A1', '取两点剖面，添入 A1 草稿', 'terrain', has('section', 'A1')),
        step('A1', '在三维视图移动或开始漫游', '3d', has('roam', 'A1')),
        step('A1', '保存一条观察问题或现场手记', 'detail', written('A1')),
      ],
    },
    {
      name: '找出旧图的偏差',
      why: '分清拟合与独立检查，练习图也可完成这组学习任务。',
      steps: [
        step('1923', '阅读图册版本及来源', 'detail', has('view', '1923')),
        step(
          '1923',
          '配准至少三对点，并保留一个检查点',
          'align',
          has('align', '1923') || has('demo', '1923'),
        ),
        step(
          '1923',
          '保存一条误差复盘，可选练习',
          'detail',
          items.some((n) => codeOf(n) === '1923' && /RMSE/.test(n.body)),
        ),
      ],
    },
    {
      name: '南北响堂山对读',
      why: '比较两处地貌，再回到遗址群记录一个差别。',
      steps: [
        step('07A', '移动视角观察北响堂', '3d', has('roam', '07A')),
        step('07B', '移动视角观察南响堂', '3d', has('roam', '07B')),
        step('07', '回到 07 全组保存比较手记', 'detail', written('07')),
      ],
    },
    {
      name: '从复访到判断',
      why: '仅在真实复访后完成，未能进入也是值得记录的限制。',
      steps: [
        step('A2', '为 A2 登记实地到访', 'detail', has('visit', 'A2')),
        step(
          'A2',
          '保存带观察日期的现场记录',
          'detail',
          items.some(
            (n) =>
              codeOf(n) === 'A2' &&
              n.mode === '现场' &&
              marks.some((m) => m.kind === 'visit' && m.code === 'A2' && m.date === n.fields['观察日期']),
          ),
        ),
        step(
          'H2a',
          '保存关于当下空间的判断',
          'detail',
          items.some((n) => codeOf(n) === 'H2a' && n.mode === '判断'),
        ),
        step(
          'H2b',
          '另存历史延续判断，允许未决',
          'detail',
          items.some((n) => codeOf(n) === 'H2b' && n.mode === '判断'),
        ),
      ],
    },
  ]
}
