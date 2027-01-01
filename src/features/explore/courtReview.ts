import { courts, openGround, azimuth, type Court } from './courtPlan.ts'
import { inside, ll, distance, polygon, scale, roofs, type Pt } from './valley.ts'
import lateValues from './shifoEdges2016.json' with { type: 'json' }
import values from './shifoEdges.json' with { type: 'json' }
import frames from './shifoFrames.json' with { type: 'json' }

// Observations refer to the z17 mosaic with north up, not to household boundaries.
export const notes = [
  '空地四面都有屋面。南侧 R010 也临 Y3，先查两院之间是否有过道。',
  '西边 R009 与北边 R008 呈折角。东南侧浅色斜带可能是通道，入口未定。',
  '空地夹在 R010 与 R011 两条近东西向屋面之间，注意北边与 Y1 重合的屋面。',
  '路在北侧，R013 和 R014 围住西南角。东北处间隙不够辨认门柱。',
  '三处屋面一起斜置。重点核对 R017 与 R018 相接处的暗带。',
  '狭长空地向南伸展，东面 R028 与 Y7 相邻。不能直接把屋脊当院墙。',
  '北侧 R029 与南侧 R030 相对。R031 在东南角，留意两者之间的缺口。',
  '北排 R021、R022 相接。西侧 R023 边缘较弱，南边道路旁的开口仅供试走。',
  'R033 与 R036 之间空地很小，东侧 R034 斜接，需区分巷口与院内余地。',
  '西北呈折角，西侧 R042 在暗部。东南侧没有足够线索闭合院界。',
  'R046 东边有两块较浅的短屋面，二者之间的暗缝也可能只是檐下阴影。',
  'R053 和 R054 形成西北角。南边斜路与空地之间有遮挡。',
  '两条长屋面斜向平行。南北两端都能看见间隙，无法确认哪端通行。',
  '四侧屋面围合。南排 R078 北侧有横向暗带，模拟路线未设置门楼。',
  '道路在东侧，R072 与 R073 夹出南北向窄地。向路一侧的出口待查。',
  '西侧 R062、东侧 R063 前后错开。R061 与两侧屋面之间有短缝。',
  '三块屋面方向不同，东侧邻近 R094。需查中间空地是否延伸至巷内。',
  '临斜路的东北侧最开敞。西南角的 R097 与 R100 之间可见狭缝。',
  'R105 沿东北边延展，西侧 R104、R106 错开。内角仍可能有遮棚。',
  'R113 横贯北侧，R114 在东端。南边的 R116、R117 未连成完整一排。',
  '两段斜屋面 R125、R126 前后错位，R128 较短。先辨认折角处是否有巷道。',
  'R131、R132 两排平行，西端开敞。北侧 R129 不宜直接并入同院。',
  'R137 和 R138 之间是狭长暗带，须先分清过道和房前空地。',
  'R140、R143 间距较小。东侧与 Y25 的分界需要分户图核对。',
  '三条红褐色屋面围出南侧开口。西侧 R144 与相邻建筑距离较近。',
  '空地呈楔形。R151、R153 与 R154 斜向不同，难以确定完整院界。',
  '北侧 R166 紧邻 R165。东侧 R167 与南侧 R168 之间有曲折空隙。',
  'R194、R195 南北相对，R196 在西侧。东侧浅色区域可能还有附属物。',
  '西北 R197 与东侧 R198 夹角清楚。南侧 R199 同时临 Y30。',
  'R199 横隔两处候选空地。其明暗变化较大，宜核实是否存在拼接屋顶。',
  'R207 在东侧，R209 在北端，二者也靠近 Y32。长条亮面可能需要拆分判读。',
  'R207 与 R208 之间只有窄缝，R209 横过北端。未从街巷找到可靠通道。',
  '北端 R230 和东侧 R229 形成折角，西南侧 R228 与道路之间有留白。',
  'R231、R232 夹住空地，R233 从东侧斜接。西端和相邻 Y33 的界址待查。',
]
export const frames1967 = frames.map((f) => ({
  ...f,
  hit: inside([116.09, 39.871], f.corners),
  count: courts.filter((c) => inside(ll(c.center), f.corners)).length,
}))
export function framesGeo() {
  return {
    type: 'FeatureCollection',
    features: frames1967.map((f) => ({
      type: 'Feature',
      id: f.id,
      properties: {
        source: f.url,
        preview: f.browse,
        scene: f.id,
        acquired: f.date,
        intersects_reference: f.hit,
        court_centres: f.count,
        kind: '目录四角近似范围，未正射校正',
      },
      geometry: { type: 'Polygon', coordinates: [[...f.corners, f.corners[0]].reverse()] },
    })),
  }
}
type Roof = (typeof roofs)[number]
export const bayCount = (w: number) => Math.max(3, 1 + 2 * Math.round((w / 3.7 - 1) / 2))
export const bayOffset = (w: number, j: number) => ((j + 0.5) / bayCount(w) - 0.5) * (w - 0.86)
export const edgeLimit = 12
const later: Record<string, number[][]> = lateValues
const samples: Record<string, number[][]> = values
function layout(r: Roof) {
  const adjacent = courts.filter((c) => c.houses.includes(r)),
    c = adjacent[0],
    [x, y] = c.center
  const sin = Math.sin(r.angle),
    cos = Math.cos(r.angle)
  const normal = (y - r.center[1]) * cos - (x - r.center[0]) * sin
  const side = Math.sign(normal) || 1
  const at = (u: number, d: number) => {
    const t = (r.h / 2 + d) * side
    return [r.center[0] + (u * cos - t * sin) / scale, r.center[1] + (u * sin + t * cos) / scale]
  }
  const edges = samples[r.id],
    signal = edges.filter(([v]) => v >= edgeLimit).length
  // Avoid choosing a facade for a shared or poorly resolved roof. High contrast alone
  // cannot locate an opening. This is only a clearance test for a virtual walk.
  const hold =
    adjacent.length > 1
      ? '多院相邻'
      : r.weak
        ? '屋面待核'
        : signal < 2
          ? '边缘较弱'
          : Math.abs(normal) * scale < r.h / 2 + 0.8
            ? '山墙朝院'
            : ''
  const count = bayCount(r.w)
  const bays = Array.from({ length: count }, (_, j) => {
    const dx = bayOffset(r.w, j)
    const p = at(dx, 0),
      length = distance(c.center, p)
    const stand = at(dx, Math.min(1.65, (Math.abs(normal) * scale - r.h / 2) * 0.55))
    const clear =
      !hold &&
      [-0.52, 0, 0.52].every((shift) => [0.35, 0.65, 0.95].every((d) => openGround(at(dx + shift, d))))
    let route = clear && openGround(stand) && distance(stand, c.center) > 0.4
    if (route) {
      const steps = Math.ceil(distance(c.center, stand) / 0.09)
      for (let k = 1; k < steps; k++) {
        if (!openGround(stand.map((v, i) => v + ((c.center[i] - v) * k) / steps))) {
          route = false
          break
        }
      }
    }
    return { j, dx, p, stand, clear, route, score: length + 0.42 * Math.abs(dx) }
  })
  const door = bays.filter((b) => b.route).sort((a, b) => a.score - b.score)[0]
  const reason = hold || (!door ? '门前净空不足' : '')
  const windows = bays.filter((b) => door && b.clear && b !== door)
  const revisit = edges.map(([before], i) => {
    const [same, offset, peak] = later[r.id][i]
    return { before, same, offset, peak }
  })
  return { r, c, adjacent, edges, signal, side, door, windows, reason, revisit }
}
export const facades = new Map(
  roofs.filter((r) => courts.some((c) => c.houses.includes(r))).map((r) => [r.id, layout(r)] as const),
)
export type Facade = ReturnType<typeof layout>
export const forCourt = (c: Court) => c.houses.map((h) => facades.get(h.id)!)
export function approach(c: Court, f: Facade, t: number) {
  if (!f.door || c !== f.c) return { p: c.center, yaw: azimuth(c.center, f.r.center) }
  const p = f.door.stand.map((x, j) => c.center[j] + (x - c.center[j]) * t)
  return { p, yaw: azimuth(p, f.door.p) }
}
export function reviewFeatures() {
  const features: object[] = courts.map((c) => ({
    type: 'Feature',
    id: c.id,
    geometry: polygon(c.ring),
    properties: {
      id: c.id,
      layer: '候选院地',
      basis: '2011-02-01 WV02 影像判读',
      review: notes[c.index],
      wall_verified: false,
      entrance_verified: false,
      simulated_walls: c.walls.length,
      simulated_gate: !!c.gate.length,
      related: c.houses.map((h) => h.id).join(','),
    },
  }))
  for (const f of facades.values()) {
    const { r, adjacent, door, windows } = f
    const common = { roof: r.id, yards: adjacent.map((c) => c.id).join(','), verified: false }
    features.push({
      type: 'Feature',
      id: r.id,
      geometry: polygon(r.ring),
      properties: {
        ...common,
        layer: '候选屋面',
        edge_contrast: f.edges.map((e) => e[0]).join(','),
        edges_ge12: f.signal,
        contrast_2016: f.revisit.map((e) => e.same).join(','),
        offset_px_2016: f.revisit.map((e) => e.offset).join(','),
        peak_2016: f.revisit.map((e) => e.peak).join(','),
        comparison: '旧屋面四边的灰度差，邻近峰值限法线正负两像素，存废未定',
        weak: r.weak,
        hold: f.reason,
        opening_count: door ? windows.length + 1 : 0,
      },
    })
    if (door)
      for (const b of [door, ...windows]) {
        features.push({
          type: 'Feature',
          id: r.id + '-bay-' + (b.j + 1),
          geometry: { type: 'Point', coordinates: ll(b.p) },
          properties: {
            ...common,
            layer: b === door ? '模拟房门' : '模拟窗',
            basis: '模型开间及通行净空推演，无逐户附图',
            bay: b.j + 1,
          },
        })
      }
  }
  return { type: 'FeatureCollection', features }
}
