import { caves, type Cave } from './caveAdapter.ts'
import { gcj02ToWgs84 } from '../../geo/gcj02ToWgs84.ts'
import type { Mark } from './journey.ts'
import { codeOf, type Entry } from './journal.ts'

export const eras = ['全部', '东汉', '魏晋南北朝', '隋唐', '五代', '宋辽金夏', '元', '明', '清', '民国']
const bin: Record<string, number> = {
  东汉: 1,
  晋: 2,
  六朝: 2,
  十六国: 2,
  北魏: 2,
  北朝: 2,
  东魏: 2,
  北齐: 2,
  北周: 2,
  南北朝: 2,
  隋: 3,
  唐: 3,
  五代: 4,
  宋: 5,
  北宋: 5,
  辽: 5,
  西夏: 5,
  金: 5,
  元: 6,
  明: 7,
  清: 8,
  民国: 9,
}
// Supplement only empty exhibition records. These are catalogue periods, not founding dates.
const batches: Record<string, string> = {
  '01': '北魏',
  '02': '北魏至元',
  '03': '北魏至元',
  '04': '北魏至唐',
  '05': '北魏至明',
  '06': '北魏至明',
  '08': '唐至宋',
  '09': '唐至宋',
  '10': '唐',
  '11': '唐、宋',
  '12': '唐、宋',
  '13': '宋',
  '14': '南诏、大理（649–1094）',
  '15': '北魏至宋',
  '16': '北朝至唐',
  '17': '唐',
  '18': '唐至元',
  '19': '五代至元',
  '20': '东汉',
  '21': '北魏至宋',
  '22': '北魏至唐',
  '23': '北魏',
  '24': '北周至唐',
  '25': '隋至宋',
  '27': '唐',
  '29': '北宋',
  '30': '宋至明',
  '47': '北魏、西夏、元',
}
const orders = [
  '国务院关于公布第一批全国重点文物保护单位名单的通知',
  '国务院关于公布第二批全国重点文物保护单位的通知',
  '国务院关于公布第三批全国重点文物保护单位的通知',
]
export function period(c: Cave) {
  const original = c.mainPeriods.length > 0
  const label = original ? c.mainPeriods.join('、') : (batches[c.code] ?? '待核')
  const bins = new Set<number>()
  for (const part of label.split('、')) {
    if (c.code === '14' && !original) {
      ;[3, 4, 5].forEach((i) => bins.add(i))
      continue
    }
    const [a, b] = part.split('至')
    if (a === '唐宋') {
      bins.add(3)
      bins.add(5)
      continue
    }
    if (a === '宋金') {
      bins.add(5)
      continue
    }
    const l = bin[a],
      r = bin[b ?? a]
    if (l && r) for (let i = l; i <= r; i++) bins.add(i)
  }
  const batch = c.id <= 14 ? 0 : c.id <= 19 ? 1 : 2
  const source = original
    ? '馆图名录已有记录'
    : c.code === '47'
      ? '鄂托克旗政府 · 始凿与兴盛期'
      : '国保第' + ['一', '二', '三'][batch] + '批公布表 · 转录'
  const url = original
    ? ''
    : c.code === '47'
      ? 'https://eq.gov.cn/zjetk1/whly/xyetk/202512/t20251201_1574302.html'
      : 'https://zh.wikisource.org/wiki/' + encodeURIComponent(orders[batch])
  return { label, bins, source, url }
}
export const chronicle = caves.map((c) => ({
  c,
  ...period(c),
  pins: c.points.map((p) => {
    const [lon, lat] = gcj02ToWgs84(p.lng, p.lat)
    return { id: p.markerLabel, code: c.code, name: p.subpointName || c.name, lon, lat }
  }),
}))
export type NodePin = (typeof chronicle)[number]['pins'][number]
export const topics = [
  { name: '全国', ids: [], question: '先看山脉与河谷，再选择石窟。' },
  {
    name: '西域与河西',
    ids: ['08', '09', '31', '46', '18', '02', '03', '45', '32', '44'],
    question: '从绿洲到山前，哪些石窟靠近河谷出口？',
  },
  {
    name: '黄河与太行',
    ids: ['06', '05', '21', '22', '01', '35', '07', '33', '04', '15'],
    question: '隔山对读时，洞窟与山前平原的关系如何变化？',
  },
  {
    name: '蜀地摩崖',
    ids: ['10', '11', '25', '17', '56', '28', '41', '12', '13'],
    question: '与开凿在山崖内的洞窟相比，哪些造像更面向河谷？',
  },
]
export function matchSites(era: number, topic: number, q: string) {
  const ids = topics[topic]?.ids ?? []
  const word = q.trim().toLowerCase()
  return chronicle.filter(
    ({ c, bins, pins, label }) =>
      (!era || bins.has(era)) &&
      (!ids.length || ids.includes(c.code)) &&
      (!word ||
        [
          c.code,
          c.name,
          c.province,
          c.prefecture,
          c.county,
          ...c.aliases,
          label,
          ...pins.map((p) => p.id + ' ' + p.name),
        ].some((v) => v?.toLowerCase().includes(word))),
  )
}
export const finds = [
  {
    name: '一山两面',
    pair: ['07A', '07B'],
    text: '南北响堂的崖面朝向有何不同？试着固定同一个高度倍率，先对比山前的开敞程度。',
    target: '07',
  },
  {
    name: '两种山口',
    pair: ['02', '03'],
    text: '莫高窟与榆林窟分别处在怎样的沟谷？将能看出的高差与仍需细图验证的部分分开。',
    target: '03',
  },
  {
    name: '山门以前',
    pair: ['A1', 'A4'],
    text: '造像进入视线和石牌坊出现是同一时刻吗？分别记录两个方向上的参照物。',
    target: 'H2a',
  },
  {
    name: '一段路的两份记录',
    pair: ['1921', 'H'],
    text: '修路录文的端点和今日保存段的端点有没有重合？地名相同能说明多少？',
    target: 'H2b',
  },
  {
    name: '河岸与崖壁',
    pair: ['17', '12'],
    text: '站在造像前能看到多远？把两地的观看距离作为下一次记录的共同问题。',
    target: '12',
  },
]
export function discoveries(marks: Mark[], items: Entry[]) {
  const seen = new Set(marks.filter((m) => m.kind === 'view' || m.kind === 'visit').map((m) => m.code))
  return finds.map((f) => ({
    ...f,
    seen: f.pair.filter((x) => seen.has(x)),
    open: f.pair.every((x) => seen.has(x)),
    notes: items.filter((n) => codeOf(n) === f.target).length,
  }))
}
