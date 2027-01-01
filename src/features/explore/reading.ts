import { sources, chapters } from './readingData.ts'
export { sources, chapters }
export const mainWay = 896452719

// Equal reading intervals are a playback convention, never archaeological points.
export function chapterAt(d: number, length: number) {
  return Math.min(chapters.length - 1, Math.max(0, Math.floor((d / length) * chapters.length + 1e-9)))
}
export const startOf = (n: number, length: number) => (length * n) / chapters.length

export type Source = {
  id: string
  title: string
  edition: string
  kind: string
  page?: number
  printed?: string
  book?: string
  url?: string
  ref: string
  finding: string
  limit: string
  keywords: string
}
export type Chapter = { name: string; title: string; code: string; ids: string[]; question: string }

export function citation(s: Source) {
  return [s.title, s.edition, s.ref, s.printed && '书页 ' + s.printed, s.page && 'PDF 第 ' + s.page + ' 页']
    .filter(Boolean)
    .join(' · ')
}
export function matches(s: Source, query: string) {
  const normalize = (v: string) => v.replace(/[\s《》·]/g, '').toLowerCase()
  const haystack = normalize([citation(s), s.kind, s.keywords, s.finding, s.limit].join(' '))
  return query
    .trim()
    .split(/\s+/)
    .every((w) => haystack.includes(normalize(w)))
}
export type Shelf = { files: Record<string, string>; images: Record<string, string> }
export function parseShelf(data: unknown, protocol: string): Shelf {
  const files: Record<string, string> = {},
    images: Record<string, string> = {}
  const obj = data as Partial<Shelf> | null
  if (protocol === 'file:' && obj) {
    for (const entry of sources) {
      const file = entry.book && obj.files?.[entry.book],
        image = obj.images?.[entry.id]
      if (entry.book && typeof file === 'string' && /^[a-z]:[\\/][^?*"<|>:#\x00-\x1f]+\.pdf$/i.test(file)) {
        const name = file.slice(3).split(/[\\/]/).map(encodeURIComponent).join('/')
        files[entry.book] = 'file:///' + file[0] + ':/' + name
      }
      if (typeof image === 'string' && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(image))
        images[entry.id] = image
    }
  }
  return { files, images }
}
export const pageUrl = (url: string, page: number) => url + '#page=' + page
export function readList(n: number) {
  return chapters[n].ids.map((id) => sources.find((s) => s.id === id)!)
}
export function sourceNote(s: Source, c: Chapter, detail: string) {
  return ['【文献对读】' + citation(s), s.url || '', s.finding, '待核　' + s.limit, c.question, detail.trim()]
    .filter(Boolean)
    .join('\n')
}

export const figures = [
  '释迦牟尼佛',
  '释迦与两胁侍菩萨',
  '供养人',
  '观音菩萨',
  '释迦牟尼佛',
  '阿弥陀佛',
  '观音菩萨',
  '地藏菩萨',
  '大势至菩萨',
  '释迦牟尼佛',
  '释迦牟尼佛',
  '药师佛',
  '释迦牟尼佛',
  '罗汉',
  '释迦牟尼佛',
  '菩萨',
].map((label, i) => {
  const n = i + 1
  return {
    n,
    label,
    count: n === 2 ? 3 : 1,
    phase: [4, 5, 6, 10, 11, 13, 15].includes(n) ? 1 : 2,
    example: n === 6 || n === 2,
  }
})
