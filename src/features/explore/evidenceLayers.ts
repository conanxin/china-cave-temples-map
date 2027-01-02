import { caveFor, caves } from './caveAdapter.ts'

export const field = [
  [
    'A0',
    '古道东端',
    '哪里开始看见旧路？',
    '把路肩、排水与路面一起放进画面。能定位拍摄点，仍可能看不清旧路。',
  ],
  [
    'A1',
    '摩崖造像旧机位',
    '沿路走来，什么时候能看见造像？',
    '找一处能认出的崖脚，记下与路面的高差。换个方向看，造像还在视野里吗？',
  ],
  [
    'A2',
    '穿村古道旧机位',
    '村界与铺装是否连续？',
    '对照墙角、建筑边线与路面接缝。把房屋改建可能带来的视线变化单独记下。',
  ],
  [
    'A3',
    '古道文保碑旧机位',
    '文保碑附近的路面还能延续多远？',
    '辨认碑和铺装的相对位置。此处拍的是文保碑，不能把它当作石牌坊或 1921 年修路碑。',
  ],
  [
    'A4',
    '石牌坊轴线',
    '穿过牌坊时，朝向在哪里改变？',
    '面向来路和去路各取一景，记录中线和基座。若转折发生在别处，也请标出参照物。',
  ],
  [
    'A5',
    '古今道路界面',
    '古道与今天的入口在哪里交接？',
    '允许记录多个界面。并行、遮盖、截断与无法分辨都可分别登记。',
  ],
  [
    '1921',
    '修路题记',
    '两条记载能确定哪一段路？',
    '录文可辨两组端点。石佛界碑、罗喉岭等异文仍待原图核字，不按端点连线。',
  ],
  [
    '1923',
    '西山图册',
    '怎样找到同一版的两幅图？',
    '先按图名 KIE T’AI SZE 和 LU KOW K’IAO 查馆藏。图幅序号可能随版本变化，未取得原图，暂不叠加。',
  ],
  [
    'H',
    '芦潭古道保存段',
    '约一公里的描述指向哪里？',
    '北京旅游网记述了石佛村至戒台寺石牌坊之间的块石铺砌路段。可用“卢潭”查异名，精确线位待核。',
  ],
  [
    'M',
    '环山休闲绿道',
    '今天的入口是否也有转折和门槛感？',
    '用与 A4 一致的观察标准，记录视线、方向和脚下铺装。绿道总长不能替代古道保存段的长度。',
  ],
  [
    '2026',
    '工程复函',
    '文件中的要求能说明现在的路况吗？',
    '复函涉及特定工程的避让与老铺装保护要求。施工范围、执行情况和现状仍须独立核实。',
  ],
  [
    'H2a',
    '今日的入口',
    '两处入口的空间体验有何不同？',
    '比较 A4 与 M 的视线、转折、连续性和门槛。没有对照时先保留未决，检查坡度、植被和取景方向。',
  ],
  [
    'H2b',
    '历史的延续',
    '今天的体验可以上溯到明清吗？',
    '要有可定位且能断代的图像或文献。若早期材料指向另一条入寺路径，应单列反证。',
  ],
]
export const prefix = 'bj:mtg:shifo:'
export const fieldFor = (code: string) => field.find((f) => f[0] === code)
export const validCode = (code: string) => !!(fieldFor(code) || caveFor(code))
export const keyFor = (code: string) => (fieldFor(code) ? prefix : 'cave:') + code
export const titleFor = (code: string) => {
  const cave = caveFor(code)
  return (
    fieldFor(code)?.[1] ?? cave?.points.find((p) => p.markerLabel === code)?.subpointName ?? cave?.name ?? ''
  )
}
export const board = (code: string) =>
  [
    'journal',
    'tasks',
    'tracks',
    'archive',
    'atlas',
    'roads',
    'photos',
    'walk',
    'pano',
    'xishan',
    'sources',
    'cliff',
    'sight',
    'rephoto',
    'corona',
    'courts',
    'valley',
    'shifo',
  ].includes(code)
export const routeFor = (code: string, mode = '') =>
  '#/explore/' +
  (board(code)
    ? code
    : (fieldFor(code) ? 'bj-shifo/' : 'caves/') +
      code +
      (['3d', 'align', 'sat', '1957', 'replay'].includes(mode) ? '/' + mode : ''))
export const routeMode = (hash: string) => hash.match(/\/(3d|align|sat|1957|replay)$/)?.[1] ?? ''
export function readRoute(hash: string) {
  const mode = routeMode(hash)
  const code = hash.split('/').at(mode ? -2 : -1) ?? ''
  return (board(code) || validCode(code)) && routeFor(code, mode) === hash ? code : 'A1'
}
export const refs: Record<string, string> = {
  historical: 'https://s.visitbeijing.com.cn/gallery/6162',
  greenway: 'https://www.visitbeijing.com.cn/article/4RPAHZ8uLOa',
  projectReply: 'https://wwj.beijing.gov.cn/bjww/362679/362680/482911/744008857/index.html',
  atlas: 'https://lbezone.hkust.edu.hk/bib/b563234',
}
export const refNames: Record<string, string> = {
  historical: '北京旅游网 · 古道',
  greenway: '北京旅游网 · 绿道',
  projectReply: '北京市文物局复函',
  atlas: '香港科技大学馆藏',
  legacy: 'P4-A 旧照档案',
  form: 'P4-B 采集表',
  study: '西山研究',
  textual: '题记对勘',
}
export const links: Record<string, string[]> = {
  '1921': ['textual', 'study'],
  '1923': ['atlas'],
  '2026': ['projectReply'],
  H: ['historical', 'study'],
  M: ['greenway', 'form'],
  H2a: ['form', 'greenway'],
  H2b: ['textual', 'atlas'],
}
export const steps: Record<string, string[]> = {
  A0: ['A1', 'H'],
  A1: ['A2', '20'],
  A2: ['A3', 'A1'],
  A3: ['A4', '07'],
  A4: ['M', 'A5'],
  A5: ['H', '2026'],
  '1921': ['1923', 'H'],
  '1923': ['1921', 'H2b'],
  H: ['M', 'A0'],
  M: ['A4', 'H2a'],
  '2026': ['A5', 'H'],
  H2a: ['A4', 'H2b'],
  H2b: ['1923', '1921'],
  '20': ['A1', '07'],
  '07': ['A3', '20'],
  '05': ['31', '46'],
  '31': ['46', '05'],
  '46': ['31', '05'],
}
export type Pin = { code: string; lng: number; lat: number }
export interface Pilot {
  pins: Pin[]
  urls: Record<string, string>
  date: string
}
export function pilotFrom(input: unknown): Pilot {
  const d = input as {
    schema: string
    visibility: string
    snapshotDate: string
    anchors: { id: string; kind: string; location: { crs: string; lng: number; lat: number } | null }[]
    catalog: { Code: string; name: string; notionUrl: string }[]
    sources: Record<string, string>
  }
  if (
    d?.schema !== 'cn-history-atlas/private-pilot/0.1' ||
    d.visibility !== 'private' ||
    !Array.isArray(d.anchors) ||
    d.anchors.length !== 6 ||
    !Array.isArray(d.catalog) ||
    d.catalog.length !== caves.length ||
    typeof d.snapshotDate !== 'string'
  )
    throw Error('请选择石窟寺对照与西山试区 v0.1 JSON。')
  const pins: Pin[] = []
  for (const [code] of field.slice(0, 6)) {
    const p = d.anchors.find((a) => a.id === prefix + code)
    if (!p || (code > 'A3' && p.location !== null)) throw Error('缺少机位或拟设点带有位置。')
    if (code > 'A3') continue
    const loc = p.location
    if (
      p.kind !== 'legacy_photo_position' ||
      loc?.crs !== 'WGS84' ||
      !Number.isFinite(loc.lng) ||
      !Number.isFinite(loc.lat) ||
      Math.abs(loc.lng) > 180 ||
      Math.abs(loc.lat) > 90
    )
      throw Error('旧机位坐标无效。')
    pins.push({ code, lng: loc.lng, lat: loc.lat })
  }
  const urls = { ...refs }
  const allowed = (s: string) => typeof s === 'string' && /^https:\/\/(app|www)\.notion\.(com|so)\//.test(s)
  for (const key of ['legacy', 'form', 'textual', 'study'])
    if (allowed(d.sources?.[key])) urls[key] = d.sources[key]
  for (const s of caves) {
    const c = d.catalog.find((v) => v.Code === s.code && v.name === s.name)
    if (!c) throw Error('名录编号或名称与当前版本不符。')
    if (allowed(c.notionUrl)) urls[s.code] = c.notionUrl
  }
  return { pins, urls, date: d.snapshotDate }
}
export function distance(a: Pin, b: Pin) {
  const rad = Math.PI / 180
  const t =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lng - b.lng) * rad) / 2) ** 2
  return 12742017.6 * Math.asin(Math.sqrt(Math.min(t, 1)))
}
export const paving = [
  '不明或覆盖',
  '现代沥青',
  '现代水泥',
  '现代景观石材',
  '不规则块石旧铺装',
  '条石或规则石材旧铺装',
  '裸露路基或土路',
]
export const continuity = [
  '不可通',
  '可通，历史路面难辨',
  '路线大致连续，现代覆盖明显',
  '历史铺装或路形连续可辨',
  '历史路面或结构高度连续',
]
