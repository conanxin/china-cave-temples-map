import readings from './bankReadings.json' with { type: 'json' }
import { scale, ll, polygon, roofs, type Pt } from './valley.ts'
import { sections, bridge } from './cliff.ts'
export const metadata13 =
  'https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2017_r16/MapServer/6/query?geometry=116.09037%2C39.87063&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=%2A&returnGeometry=false&f=json'
export const town =
  'https://www.bjmtg.gov.cn/mtg11J208/zfxxgkzn/202601/80f20e1c373748278daea4f084a8d36c.shtml'
export const archives = 'https://ghzrzyw.beijing.gov.cn/zhengminhudong/cjwt/202508/t20250820_4178506.html'
export const records = readings
export const calendar = ['2011.02.01', '2013.09.21', '2016.10.31']
export const entries = readings.years[0].roofs.map((r, index) => ({
  ...roofs.find((p) => p.id === r.id)!,
  values: readings.years.map((y) => y.roofs[index]),
}))
export const bright13 = [
  [1085.5, 655.5],
  [1091.5, 651.5],
].map(([x, y]) => [x + readings.offset[0], y + readings.offset[1]])
// 2013 map readings before translation. 2016 values read in the registered view.
const mid = [
  [1083, 1094.5],
  [1086, 1097],
  [1089, 1100],
  [1092.5, 1104.5],
]
const late = [
  [1079.6, 1088.6],
  [1080.8, 1091],
  [1082.3, 1094.7],
  [1084, 1099.6],
]
export const cuts = mid.map((pair, i) => {
  const y = 660 + 5 * i,
    row = sections.find((p) => p.y === y)!
  const points = [[row.road, row.band], pair.map((x) => x + readings.offset[0]), late[i]]
  return { y, points, distances: points.map(([l, r]) => (r - l) * scale) }
})
export function plotAxes(index: number) {
  const readings = records.years.map((r) => r.readings[index])
  const w = readings[0].width / 2,
    h = w - 1
  const box = [
    [1084 - w, 654 - h],
    [1084 + w, 654 - h],
    [1084 + w, 654 + h],
    [1084 - w, 654 + h],
  ]
  return {
    box,
    axes: readings.map((r) => {
      const a = (r.angle * Math.PI) / 180
      return [-3, 3].map((f) => [r.center[0] + f * Math.sin(a), r.center[1] - f * Math.cos(a)])
    }),
  }
}
export function bankFile() {
  const lines = (id: string, path: Pt[], source: string) => ({
    type: 'Feature',
    properties: { id, source, status: 'image interpretation' },
    geometry: { type: 'LineString', coordinates: path.map(ll) },
  })
  return {
    type: 'FeatureCollection',
    metadata: {
      grid: '2011 z17, x0=107799*256 y0=49680*256, east and south positive',
      notes:
        'Apparent separations only, not bank or span surveys. Bright-axis length is symbolic. Delta = median inside minus two-pixel outer ring.',
      dates: calendar,
      metadata13,
      cuts,
      ...records,
    },
    features: [
      lines('bright13', bright13, '2013 candidate crossing'),
      lines('bright16', bridge, '2016 candidate crossing'),
      ...calendar.flatMap((name, i) =>
        [0, 1].map((j) =>
          lines(
            name + (j ? ' edge' : ' road'),
            cuts.map((s) => [s.points[i][j], s.y]),
            j ? (i ? 'edge of forecourt' : 'pale trace') : 'candidate road',
          ),
        ),
      ),
      ...calendar.map((name, i) =>
        lines(name + ' axis', plotAxes(0).axes[i], 'brightest decile, symbolic length'),
      ),
      ...entries.map((r) => ({
        type: 'Feature',
        properties: {
          id: r.id,
          weak: r.weak,
          status: '2011 roof candidate',
          delta11: r.values[0].delta,
          delta13: r.values[1].delta,
          delta16: r.values[2].delta,
        },
        geometry: polygon(r.ring),
      })),
    ],
  }
}
export const requestText = `查询范围为北京市门头沟区永定镇原石佛村摩崖造像前过沟石拱桥。桥旁残碑可读“重修于公元二〇一一年”“由门头沟区人民政府出…”“由北京国林古建工程…”及“承建”。暂以石佛桥、过桥亭、石佛村摩崖造像环境整治、芦潭古道（卢潭古道）等名称辅助查找，工程正式名称待核。

请协助查询 2010 至 2012 年间该桥工程现存档案目录、正式工程名称、立项或合同编号、建设和施工单位、开竣工日期及以下附件的档号和查阅途径。
1. 施工前现状测绘、原桥台及拱脚平剖面、沟道横断面、原桥址与新桥址关系图。
2. 总平面、施工放线图、设计变更、桥岸接顺及古道铺装图。
3. 竣工总图、竣工验收记录、工程前后同机位照片及图号说明。
4. 如有桥址附近原有地形图，请优先提供沟西侧道路、两岸与沿街房屋外轮廓同图的图幅号。无须户主、补偿或其他个人资料。
如未保管，请告知可供查找的移交线索。如只能查目录，先提供可查的已有条目即可。`
