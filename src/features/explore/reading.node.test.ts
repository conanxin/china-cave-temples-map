import test from 'node:test'
import assert from 'node:assert/strict'
import {
  chapterAt,
  chapters,
  startOf,
  figures,
  mainWay,
  readList,
  sources,
  sourceNote,
  citation,
  matches,
  parseShelf,
  pageUrl,
} from './reading.ts'
import { validCode, readRoute, routeFor } from './evidenceLayers.ts'
import { zones } from './walk.ts'
import { linesFor } from './trail.ts'
import { ribbon } from './ribbon.ts'

test('documentary routes and editorial sections never create field coordinates', () => {
  assert.equal(readRoute(routeFor('sources')), 'sources')
  const ids = chapters.flatMap((chapter, i) => {
    assert.ok(validCode(chapter.code))
    assert.deepEqual(
      readList(i).map((x) => x.id),
      chapter.ids,
    )
    return chapter.ids
  })
  assert.equal(new Set(ids).size, sources.length)
  assert.equal(new Set(sources.map((s) => s.id)).size, sources.length)
  for (const s of sources) {
    assert.ok(s.finding && s.limit)
    assert.ok(!('lat' in s || 'position' in s))
  }
})
test('reading intervals work on the designated way with both endpoints clamped', () => {
  const g = zones.find((z) => z.id === 'west')!.g,
    line = linesFor(g, 'west', []).find((p) => p.way === mainWay)!
  const length = line.path.length
  assert.ok(length > 2000 && length < 2100)
  for (let i = 0; i < chapters.length; i++) {
    const d = startOf(i, length)
    assert.equal(chapterAt(d, length), i)
    assert.equal(chapterAt(d - 0.01, length), Math.max(i - 1, 0))
  }
  assert.equal(chapterAt(length, length), chapters.length - 1)
})
test('a reading draft includes the page reference, the limitation, and the observation', () => {
  const s = sources.find((x) => x.id === 'niches')!
  const note = sourceNote(s, chapters[1], '查六号龛')
  assert.ok(note.includes('书页 214') && note.includes('PDF 第 248 页') && note.includes(s.limit))
  assert.ok(note.endsWith('查六号龛'))
  assert.ok(!note.includes('file:'))
})
test('subject and spelling searches allow multiword and numeric queries', () => {
  assert.ok(sources.some((s) => matches(s, '石佛村 芦潭')))
  assert.ok(sources.some((s) => matches(s, '卢潭 46')))
  assert.equal(sources.filter((s) => matches(s, '牙石 43')).length, 1)
  assert.equal(sources.filter((s) => matches(s, '不存在的文献')).length, 0)
})
test('printed and PDF pagination remain edition-specific', () => {
  const offsets: Record<string, number> = { names: 40, monuments: 34, road: 8 }
  for (const s of sources.filter((s) => s.book)) {
    assert.ok(s.page && s.page > 0)
    if (s.printed) assert.equal(Number(s.printed.split('–')[0]) + offsets[s.book!], s.page, citation(s))
  }
})
test('chapter labels do not turn free-standing figures into niches', () => {
  assert.equal(figures.length, 16)
  assert.equal(
    figures.reduce((n, v) => n + v.count, 0),
    18,
  )
  assert.deepEqual(
    figures.filter((f) => f.phase === 1).map((f) => f.n),
    [4, 5, 6, 10, 11, 13, 15],
  )
  assert.deepEqual(
    figures.filter((f) => f.example).map((f) => f.n),
    [2, 6],
  )
  assert.equal(figures[1].count, 3)
})
test('local files stay in the offline edition and only vetted keys and types are resolved', () => {
  const input = {
    files: {
      road: 'D:/a b/书.pdf',
      other: 'C:/a.pdf',
      names: 'https://host/test.pdf',
      monuments: 'X:/a.pdf#x',
    },
    images: {
      route: 'data:image/webp;base64,AA==',
      gate: 'https://host/example',
      sheet: 'data:image/svg+xml;base64,AA==',
    },
  }
  assert.deepEqual(parseShelf(input, 'https:'), { files: {}, images: {} })
  const shelf = parseShelf(input, 'file:')
  assert.deepEqual(shelf.files, { road: 'file:///D:/a%20b/%E4%B9%A6.pdf' })
  assert.deepEqual(Object.keys(shelf.images), ['route'])
  assert.ok(pageUrl(shelf.files.road, 50).endsWith('#page=50'))
})
test('source-based paving spans five metres only when requested, including the last interval', () => {
  const g = zones.find((z) => z.id === 'west')!.g,
    line = linesFor(g, 'west', [])[0]
  const tex = {} as ImageData
  assert.equal(ribbon(g, line, 500).mesh.span[0], 2)
  for (const d of [0, 710, line.path.length]) {
    const { mesh } = ribbon(g, line, d, tex)
    assert.equal(mesh.span[0], 5)
    const p = mesh.parts[0]
    assert.equal(p.tex, tex)
    assert.equal(p.uv!.length, 2 * mesh.vertices)
    assert.ok(p.xyz.every(Number.isFinite))
    assert.ok(p.faces!.every((i) => i < mesh.vertices))
    assert.ok(Math.abs(Math.hypot(p.xyz[18] - p.xyz[0], p.xyz[20] - p.xyz[2]) - 5) < 0.001)
  }
})
