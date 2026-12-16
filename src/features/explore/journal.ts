import { keyFor, validCode } from './evidenceLayers.ts'

export const storage = 'history-atlas-0.2'
export const schema = 'field-note/0.2'
export const modes = ['问题', '现场', '练习', '判断'] as const
export type Mode = (typeof modes)[number]
export type Fields = Record<string, string>
export interface Entry {
  id: string
  target: string
  updatedAt: string
  mode: Mode
  body: string
  fields: Fields
}
export const codeOf = (note: Entry) => note.target.split(':').at(-1)!
export function exportBook(items: Entry[]) {
  return JSON.stringify({ schema, visibility: 'private', items }, null, 2)
}
export function mergeBook(existing: Entry[], json: string) {
  const data = JSON.parse(json)
  if (
    ![schema, 'field-note/0.1'].includes(data?.schema) ||
    data.visibility !== 'private' ||
    !Array.isArray(data.items)
  )
    throw Error('请导入 v0.1 或 v0.2 私人手记 JSON。')
  const ids = new Map(existing.map((n) => [n.id, n]))
  let added = 0,
    skipped = 0
  for (const n of data.items) {
    if (
      typeof n?.body !== 'string' ||
      !n.body.trim() ||
      typeof n.id !== 'string' ||
      !n.id ||
      typeof n.updatedAt !== 'string' ||
      Number.isNaN(Date.parse(n.updatedAt))
    )
      throw Error('手记格式不完整，整批未导入。')
    let note: Entry
    if (data.schema === 'field-note/0.1') {
      const code =
        n.id === 'BJ1921'
          ? '1921'
          : /^BJ-A[0-5]$/.test(n.id)
            ? n.id.slice(3)
            : /^CAVE-\d{2,3}$/.test(n.id)
              ? n.id.slice(5)
              : ''
      if (!validCode(code)) throw Error('旧手记的对象未知，整批未导入。')
      note = {
        id: 'legacy-' + n.id + '-' + n.updatedAt,
        target: keyFor(code),
        updatedAt: n.updatedAt,
        mode: '问题',
        body: n.body,
        fields: {},
      }
    } else {
      const code = typeof n.target === 'string' ? codeOf(n) : ''
      if (
        !validCode(code) ||
        keyFor(code) !== n.target ||
        !modes.includes(n.mode) ||
        !n.fields ||
        typeof n.fields !== 'object' ||
        Array.isArray(n.fields) ||
        !Object.values(n.fields).every((v) => typeof v === 'string')
      )
        throw Error('对象或字段无法识别，整批未导入。')
      note = {
        id: n.id,
        target: n.target,
        updatedAt: n.updatedAt,
        mode: n.mode,
        body: n.body,
        fields: n.fields,
      }
    }
    const old = ids.get(note.id)
    if (old) {
      const equal =
        old.mode === note.mode &&
        old.target === note.target &&
        old.body === note.body &&
        old.updatedAt === note.updatedAt &&
        Object.keys(old.fields).length === Object.keys(note.fields).length &&
        Object.entries(old.fields).every(([key, value]) => note.fields[key] === value)
      if (!equal) throw Error('同编号记录内容冲突，整批未导入，原记录未改。')
      skipped++
    } else {
      ids.set(note.id, note)
      added++
    }
  }
  const items = [...ids.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  return { items, added, skipped }
}
export function download(text: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.download = name
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
export function digest(items: Entry[]) {
  return [
    '# 历史地理探索手记',
    '个人记录，未核定。练习不计作到访。',
    ...items.map((n) =>
      [
        '## ' + n.target + ' · ' + n.mode,
        n.updatedAt,
        n.body,
        ...Object.entries(n.fields)
          .filter(([, v]) => v)
          .map(([k, v]) => '- ' + k + '　' + v),
      ].join('\n\n'),
    ),
  ].join('\n\n')
}
