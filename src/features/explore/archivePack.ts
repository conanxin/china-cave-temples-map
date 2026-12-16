import { exportBook, mergeBook, type Entry } from './journal.ts'
import { mergeMarks, type Mark } from './journey.ts'
import type { Walk, Fix } from './walk.ts'
const schema = 'atlas-fieldbook/1'
export function exportArchive(items: Entry[], marks: Mark[], walks: Walk[]) {
  return JSON.stringify({ schema, visibility: 'private', items, marks, walks })
}
export function signature(w: Walk) {
  return JSON.stringify([
    w.source === '计划',
    w.legs.map((leg) => leg.map((p) => [p.lon, p.lat, p.ele, p.time])),
  ])
}
function parseWalk(w: Walk) {
  const invalid = () => {
    throw Error('轨迹内容无效，未合并。')
  }
  if (
    !w ||
    typeof w.id !== 'string' ||
    !w.id ||
    ['demo', 'pending', 'all'].includes(w.id) ||
    typeof w.name !== 'string' ||
    !w.name.trim() ||
    typeof w.saved !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(w.saved) ||
    !Number.isFinite(Date.parse(w.saved)) ||
    !['GPS', 'GPX', '计划'].includes(w.source) ||
    !Array.isArray(w.legs) ||
    !w.legs.length
  )
    invalid()
  const legs = w.legs.map((line) => {
    if (!Array.isArray(line) || !line.length) invalid()
    return line.map((p: Fix) => {
      if (
        !p ||
        !Number.isFinite(p.lon) ||
        Math.abs(p.lon) > 180 ||
        !Number.isFinite(p.lat) ||
        Math.abs(p.lat) > 90 ||
        (p.ele !== undefined && !Number.isFinite(p.ele)) ||
        (p.accuracy !== undefined && (!Number.isFinite(p.accuracy) || p.accuracy < 0)) ||
        (p.time !== undefined && (typeof p.time !== 'string' || !Number.isFinite(Date.parse(p.time))))
      )
        invalid()
      const { lat, lon, ele, accuracy, time } = p
      return { lat, lon, ele, accuracy, time: time ? new Date(time).toISOString() : undefined }
    })
  })
  return { id: w.id, name: w.name, source: w.source, saved: w.saved, legs } satisfies Walk
}
export function mergeArchive(json: string, items: Entry[], marks: Mark[], walks: Walk[]) {
  const data = JSON.parse(json)
  if (
    data?.schema !== schema ||
    data.visibility !== 'private' ||
    !Array.isArray(data.walks) ||
    !Array.isArray(data.items) ||
    !Array.isArray(data.marks)
  )
    throw Error('请选择档案页导出的私人档案 JSON。')
  const notes = mergeBook(items, exportBook(data.items))
  const merged = mergeMarks(
    marks,
    JSON.stringify({ schema: 'atlas-trail/1', visibility: 'private', marks: data.marks }),
  )
  const ids = new Map(walks.map((w) => [w.id, signature(w)]))
  const seen = new Set(ids.values())
  const added: Walk[] = []
  for (const raw of data.walks) {
    const w = parseWalk(raw),
      key = signature(w)
    if (ids.has(w.id) && ids.get(w.id) !== key) throw Error('同编号轨迹内容冲突，未合并。')
    ids.set(w.id, key)
    if (seen.has(key)) continue
    seen.add(key)
    added.push(w)
  }
  return { items: notes.items, marks: merged, added }
}
