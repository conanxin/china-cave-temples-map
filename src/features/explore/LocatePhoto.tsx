import { useState, useRef, useEffect } from 'react'
import type { Photo } from './album'
import type { Pilot } from './evidenceLayers'
import { type Region } from './terrain'
import { zones } from './walk'
import { chronicle } from './epochs'
import { ViewMap, useSurface } from './ViewMap'
import {
  names,
  type Position,
  validPosition,
  regionOf,
  asPose,
  geo,
  bearing,
  pointIn,
  inside,
  usable,
  heading,
} from './trail'

type Props = {
  photo: Photo
  pilot?: Pilot
  busy: boolean
  save: (p: Photo) => Promise<boolean>
  open: (id: string, region: Region) => void
  pose?: Position
}
export function LocatePhoto({ photo, pilot, busy, save, open, pose }: Props) {
  const old = pilot?.pins.find((p) => p.code === photo.code)
  const ref = chronicle.flatMap((r) => r.pins).find((p) => p.id === photo.code)
  const start = photo.position
  const [region, choose] = useState<Region>((start && regionOf(start)) || (ref && regionOf(ref)) || 'west')
  const [a, lon] = useState(start?.lon.toString() ?? ''),
    [b, lat] = useState(start?.lat.toString() ?? '')
  const [yaw, turn] = useState(start?.yaw?.toString() ?? '')
  const [source, method] = useState<Position['method']>(start?.method ?? '坐标录入')
  const [accuracy, error] = useState(start?.accuracy)
  const [status, say] = useState(''),
    [aim, target] = useState(false)
  const alive = useRef(0)
  useEffect(
    () => () => {
      alive.current++
    },
    [],
  )
  const g = zones.find((z) => z.id === region)!.g
  const texture = useSurface(g, region)
  const candidate: Position = {
    lon: Number(a),
    lat: Number(b),
    method: source,
    accuracy,
    yaw: yaw.trim() ? Number(yaw) : undefined,
  }
  const good = a.trim() && b.trim() && validPosition(candidate)
  const shown = good && inside(pointIn(g, candidate))
  const current = shown ? asPose(g, candidate) : undefined
  function use(lng: number, latitude: number, tag: Position['method'], radius?: number) {
    alive.current++
    lon(lng.toFixed(7))
    lat(latitude.toFixed(7))
    method(tag)
    error(radius)
    target(false)
    say('机位已选，尚未保存。')
    const zone = regionOf({ lon: lng, lat: latitude })
    if (zone) choose(zone)
  }
  function edit() {
    alive.current++
    method('坐标录入')
    error(undefined)
    target(false)
    say('坐标修改后需保存。')
  }
  function GPS() {
    if (!navigator.geolocation || !window.isSecureContext) {
      say('定位不可用，可在图上选点。')
      return
    }
    const request = ++alive.current
    say('正在获取一次设备定位…')
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        if (request !== alive.current) return
        const { longitude: lon, latitude: lat, accuracy } = coords
        if (usable({ lon, lat, accuracy, stamp: timestamp }, Date.now())) use(lon, lat, '现场定位', accuracy)
        else say('信号较旧或误差超过 35 米，请重试或在图上选点。')
      },
      () => {
        if (request === alive.current) say('未能获取位置，可在图上选点。')
      },
      { maximumAge: 0, timeout: 15000, enableHighAccuracy: true },
    )
  }
  return (
    <div className="ft-locate">
      <div className="ax-row ax-spread">
        <h3>照片机位 · {photo.file.name}</h3>
        <small>
          {start
            ? '已存 · ' + start.method + (start.yaw !== undefined ? ' · ' + start.yaw + '°' : ' · 方向待核')
            : '尚未定位'}
        </small>
      </div>
      <p>
        两张对照时只标注甲图，交换可改标乙图。先点图选拍摄点，再点「指向地标」选画面中心方向。可只存位置，正北为
        0°，向东为 90°。
      </p>
      <div className="ax-row">
        <select
          aria-label="机位底图"
          value={region}
          onChange={(ev) => {
            choose(ev.target.value as Region)
            target(false)
          }}
        >
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {names[z.id]}
            </option>
          ))}
        </select>
        <button disabled={!shown} aria-pressed={aim} onClick={() => target(!aim)}>
          {aim ? '点图确定方向' : '指向地标'}
        </button>
        {old && <button onClick={() => use(old.lng, old.lat, '旧机位')}>沿用 {old.code} 旧机位</button>}
        {pose && (
          <button
            onClick={() => {
              use(pose.lon, pose.lat, '漫游估位')
              turn(String(pose.yaw ?? ''))
            }}
          >
            取漫游视角
          </button>
        )}
        <button onClick={GPS}>用当前位置</button>
      </div>
      <ViewMap
        texture={texture}
        g={g}
        pose={current}
        label="点击设置拍摄位置与方向"
        targets={ref && regionOf(ref) === region ? [{ p: pointIn(g, ref), label: ref.id }] : []}
        onTap={(p) => {
          if (aim && current) {
            if (Math.hypot(current.x - p.x, current.y - p.y) < 0.002) {
              say('请选择稍远的参照物。')
              return
            }
            turn(String(heading(Math.round(bearing(g, current, p)))))
            target(false)
            say('方向已选，请保存。')
          } else {
            const fix = geo(g, p)
            use(fix.lon, fix.lat, '地图估位')
          }
        }}
      />
      <small>
        {source}
        {accuracy != null ? ' ±' + Math.round(accuracy) + ' m' : ''} ·{' '}
        {good && !shown
          ? '机位位于当前底图之外。'
          : yaw === ''
            ? '方向待核，图中箭头暂朝北。'
            : '箭头为拍摄朝向，扇形仅作方向提示。'}{' '}
        可手填任意 WGS84 坐标。
      </small>
      <div className="ft-fields">
        <label>
          经度
          <input
            aria-label="机位经度"
            type="number"
            step="any"
            min="-180"
            max="180"
            value={a}
            onChange={(e) => {
              lon(e.target.value)
              edit()
            }}
          />
        </label>
        <label>
          纬度
          <input
            aria-label="机位纬度"
            type="number"
            step="any"
            min="-90"
            max="90"
            value={b}
            onChange={(e) => {
              lat(e.target.value)
              edit()
            }}
          />
        </label>
        <label>
          朝向 °
          <input
            aria-label="机位朝向"
            type="number"
            min="0"
            max="359.99"
            step="any"
            placeholder="待核"
            value={yaw}
            onChange={(e) => turn(e.target.value)}
          />
        </label>
      </div>
      <div className="ax-row">
        <button
          disabled={!good || busy}
          className="ax-primary"
          onClick={async () => {
            alive.current++
            if (await save({ ...photo, position: candidate })) say('本机已保存机位。')
            else say('保存失败，请检查空间。')
          }}
        >
          保存机位
        </button>
        {start && regionOf(start) && (
          <button onClick={() => open(photo.id, regionOf(start)!)}>回到已存机位 ↗</button>
        )}
        {start && (
          <button
            disabled={busy}
            onClick={async () => {
              if (confirm('移除机位和朝向，保留照片？') && (await save({ ...photo, position: undefined }))) {
                edit()
                lon('')
                lat('')
                turn('')
                say('机位已移除。')
              }
            }}
          >
            移除机位
          </button>
        )}
      </div>
      <small role="status">{status || '只在本机保存，摄影包会包含位置。请勿公开私密机位。'}</small>
    </div>
  )
}
