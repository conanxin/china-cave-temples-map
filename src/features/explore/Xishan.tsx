import { useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react'
import { type Photo, library } from './album'
import type { Pilot } from './evidenceLayers'
import { type Walks } from './useWalks'
import { zones, km } from './walk'
import { type Position, linesFor, alongRoad, geo, pointIn, nearest, heading } from './trail'
import { sample } from './terrain'
import { clamp } from './flight'
import { useScenes, SceneBar, ScenePanel } from './SceneLayers'
import { drawEye } from './footView'
import { ViewMap } from './ViewMap'
import { type Layer, modelLayer } from './meshView'
import { Sphere } from './PanoramaTour'
import { usePhoto } from './PhotoPair'
import { spherical } from './sphere'
import { FieldFiles, Models } from './RouteAssets'
import { pavingTexture } from './paving'
import { ribbon } from './ribbon'
import { XishanSources } from './XishanSources'
import { ArchiveScene } from './ArchiveScene'
import { stations, moveTo, nextStation, station, type Station } from './fieldRoute'
import { ReadingDesk } from './ReadingDesk'
import { chapterAt, chapters, mainWay } from './reading'
import './xishan.css'

const west = zones.find((z) => z.id === 'west')!.g
type Props = {
  reading: boolean
  draft: (code: string, body: string) => void
  walk: Walks
  pilot?: Pilot
  go: (c: string) => void
  edit: (p: Photo) => void
}
function PhotoWindow({ photo, sphere, close }: { photo: Photo; sphere: boolean; close: () => void }) {
  const [full, expand] = useState(false)
  const [opacity, slide] = useState(85)
  const url = usePhoto(photo.file)
  return (
    <div className="xr-overlay">
      {sphere ? (
        <Sphere
          site={{
            id: photo.id,
            title: photo.date + ' ' + (photo.memo || photo.file.name),
            file: photo.file,
            yaw: 0,
          }}
          prev={() => {}}
          next={() => {}}
          canStep={false}
          full={full}
          expand={expand}
        />
      ) : (
        <>
          <img alt={photo.file.name} src={url} style={{ opacity: opacity / 100 }} />
          <label>
            叠照
            <input
              type="range"
              min="0"
              max="100"
              aria-label="沿线叠照"
              value={opacity}
              onChange={(e) => slide(+e.target.value)}
            />
            {opacity}%
          </label>
        </>
      )}
      <button className="xr-back" onClick={close}>
        回到路上
      </button>
    </div>
  )
}
function Card({ s, edit, open }: { s: Station; edit: (p: Photo) => void; open: (sphere: boolean) => void }) {
  const p = s.photo
  const url = usePhoto(p?.file)
  const [pano, flag] = useState(false)
  return (
    <article className="xr-card">
      <small>
        {s.date || '日期未定'}　·　{km(s.distance)}　·　距路线 {km(s.offset)}
      </small>
      <h3>{s.title}</h3>
      {p && url && (
        <img
          src={url}
          alt={p.file.name}
          onLoad={(e) => flag(spherical(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight))}
        />
      )}
      <small>
        {s.detail}{' '}
        {p?.position?.yaw != null
          ? ' · 朝向 ' + p.position.yaw.toFixed(0) + '°'
          : p
            ? ' · 方位待核'
            : ' · 资料机位，原片与摄影者未核'}
      </small>
      {p && (
        <div className="ax-row">
          <button onClick={() => open(false)}>叠看原照</button>
          {pano && (
            <button className="ax-primary" onClick={() => open(true)}>
              进入球面
            </button>
          )}
          <button onClick={() => edit(p)}>校正机位</button>
        </div>
      )}
    </article>
  )
}
export function Xishan({ reading, draft, walk, pilot, go, edit }: Props) {
  const s = useScenes(west, 'west', '影像'),
    { g, texture, scenery } = s
  const [photos, update] = useState<Photo[]>([]),
    [notice, warn] = useState('')
  const [layer, change] = useState<Layer>()
  const [gate, enter] = useState(false),
    [wide, expand] = useState(false)
  const [speed, pace] = useState(8),
    [reverse, flip] = useState(false),
    [auto, stop] = useState(true),
    [playing, play] = useState(false)
  const [id, choose] = useState(''),
    [progress, seek] = useState(0),
    [selected, pick] = useState('')
  const [filter, limit] = useState('全部'),
    [radius, range] = useState(60)
  const [study, pave] = useState(false)
  const [band, paint] = useState(true)
  const [angle, rotate] = useState({ yaw: 0, pitch: 0 }),
    [guide, trace] = useState(true)
  const [show, overlay] = useState<{ photo: Photo; sphere: boolean }>()
  const [aspect, resize] = useState(1.85)
  const camera = useRef<HTMLCanvasElement>(null),
    drag = useRef<{ x: number; y: number } | undefined>(undefined)
  const [topic, read] = useState(0)
  const [pending, requested] = useState(false)
  useEffect(() => {
    library()
      .then(update)
      .catch(() => warn('本机摄影档案不可用。'))
  }, [])
  const paths = useMemo(() => linesFor(g, 'west', walk.walks), [g, walk.walks])
  const line = paths.find((p) => p.id === id) ?? paths[0]
  const length = line.path.length,
    d = clamp(progress, 0, length)
  const primary = paths.find((p) => p.way === mainWay)!
  const chapter = line.way === mainWay ? chapterAt(d, length) : undefined
  const paved = study && line.way === mainWay && s.modern && band
  const stones = useMemo(() => (paved ? pavingTexture() : undefined), [paved])
  const all = useMemo(() => stations(g, line, pilot, photos), [g, line, pilot, photos])
  const years = useMemo(
    () => Array.from(new Set(all.map((t) => t.date.slice(0, 4) || '未定年'))).sort(),
    [all],
  )
  const stops = useMemo(
    () =>
      all.filter(
        (p) => p.offset <= radius && (filter === '全部' || (p.date.slice(0, 4) || '未定年') === filter),
      ),
    [all, filter, radius],
  )
  const ahead = nextStation(stops, d, reverse)
  const current =
    stops.find((p) => p.id === selected) ??
    stops.reduce<Station | undefined>(
      (best, q) => (!best || Math.abs(q.distance - d) < Math.abs(best.distance - d) ? q : best),
      undefined,
    )
  const at = alongRoad(g, line, d, reverse)
  const pose = { ...at, yaw: heading(at.yaw + angle.yaw), pitch: clamp(at.pitch + angle.pitch, -42, 38) }
  const position: Position = { ...geo(g, pose), yaw: pose.yaw, method: '漫游估位' }
  const mark =
    layer &&
    station(g, line, { id: 'model', title: '扫描模型', date: '', detail: '', position: layer.anchor })
  const goTo = (n: number, s?: Station) => {
    play(false)
    seek(clamp(n, 0, length))
    pick(s?.id ?? '')
    rotate({ yaw: 0, pitch: 0 })
    overlay(undefined)
  }
  function changeLine(key: string) {
    choose(key)
    goTo(0)
    flip(false)
    limit('全部')
  }
  useEffect(() => {
    if (!pending) return
    const path = paths.find((p) => p.id === walk.chosen + '-0')
    if (path) {
      changeLine(path.id)
      warn('')
    } else warn('未找到当前试区内可行进的有效轨迹段。')
    requested(false)
  }, [pending, paths, walk.chosen])
  function toggle() {
    if (playing) {
      play(false)
      return
    }
    if ((!reverse && d >= length) || (reverse && d <= 0)) seek(reverse ? length : 0)
    overlay(undefined)
    pick('')
    play(true)
  }
  useEffect(() => {
    if (!playing || reading || gate) return
    let last = performance.now(),
      raf = 0,
      dist = clamp(progress, 0, length)
    const tick = (t: number) => {
      const next = auto ? nextStation(stops, dist, reverse) : undefined
      const step = moveTo(dist, (t - last) / 1000, speed, reverse, length, next?.distance)
      dist = step.d
      last = t
      seek(dist)
      if (step.pause) {
        play(false)
        if (next && dist === next.distance) pick(next.id)
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const pause = () => play(false)
    window.addEventListener('blur', pause)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('blur', pause)
    }
  }, [playing, reverse, speed, auto, stops, length, reading, gate])
  useEffect(() => {
    play(false)
    expand(false)
    overlay(undefined)
    enter(false)
  }, [reading])
  useEffect(() => {
    const el = camera.current
    if (!el || gate || reading) return
    const o = new ResizeObserver(() => {
      if (el.clientHeight) resize(el.clientWidth / el.clientHeight)
    })
    o.observe(el)
    return () => o.disconnect()
  }, [gate, reading])
  useEffect(() => {
    const leave = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        expand(false)
        overlay(undefined)
      }
    }
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  }, [])
  useLayoutEffect(() => {
    const el = camera.current
    if (!el || !texture || gate || reading) return
    const fast = playing || !!drag.current
    el.width = Math.max(1, Math.round(Math.min(fast ? 702 : 1240, (fast ? 426 : 795) * aspect)))
    el.height = Math.max(1, Math.round(el.width / aspect))
    const strip = band && s.modern ? modelLayer(g, pose, ribbon(g, line, d, stones)) : undefined
    const mesh = layer ? modelLayer(g, pose, layer) : undefined
    drawEye(el.getContext('2d')!, g, texture, pose, 1.7, guide ? line : undefined, scenery, (...args) => {
      strip?.(...args)
      mesh?.(...args)
    })
  }, [
    texture,
    g,
    d,
    angle,
    reverse,
    scenery,
    layer,
    playing,
    guide,
    aspect,
    gate,
    reading,
    stones,
    line,
    band,
    s.modern,
  ])

  function move(n: number) {
    goTo(d + n * (reverse ? -1 : 1))
  }
  function open(sphere: boolean) {
    if (!current?.photo) return
    goTo(current.distance, current)
    if (!sphere && current.photo.position?.yaw != null) {
      const road = alongRoad(g, line, current.distance, reverse)
      rotate({ yaw: current.photo.position.yaw - road.yaw, pitch: -road.pitch })
    }
    overlay({ photo: current.photo, sphere })
    expand(false)
  }
  return (
    <>
      {reading && (
        <div style={{ display: gate ? 'none' : 'contents' }}>
          <ReadingDesk
            topic={topic}
            read={read}
            draft={draft}
            go={go}
            gate={() => enter(true)}
            g={g}
            line={primary}
            at={line.way === mainWay ? d : undefined}
            walkAt={(distance, studyPaving) => {
              if (studyPaving) {
                s.select('环境')
                paint(true)
                pave(true)
                trace(false)
              }
              if (distance !== undefined) {
                choose(primary.id)
                seek(clamp(distance, 0, primary.path.length))
                flip(false)
                pick('')
                rotate({ yaw: 0, pitch: studyPaving ? -12 : 0 })
              }
              go('xishan')
            }}
          />
        </div>
      )}
      {gate && <ArchiveScene back={() => enter(false)} />}
      <section className="ft-shell xr-page" style={gate || reading ? { display: 'none' } : undefined}>
        <div className="ft-header ax-row ax-spread">
          <div>
            <span className="nr-meta">北京西山　/　石佛村至戒台寺</span>
            <h2>古道实景重建</h2>
          </div>
          <div className="ax-row">
            <button
              onClick={() => {
                play(false)
                if (chapter !== undefined) read(chapter)
                go('sources')
              }}
            >
              西山文献
            </button>
            <button onClick={() => go('valley')}>石佛村影像复原</button>
            <button onClick={() => go('walk')}>地形漫游</button>
            <button onClick={() => go('photos')}>摄影档案</button>
            <button
              className="ax-primary"
              onClick={() => {
                play(false)
                overlay(undefined)
                enter(true)
              }}
            >
              牌楼复原 · 1933–46 ↗
            </button>
          </div>
        </div>
        <div className="ft-columns">
          <section className="ft-main">
            <SceneBar s={s} />
            <div className={'ft-eye xr-eye' + (wide ? ' ft-wide' : '')}>
              <canvas
                ref={camera}
                tabIndex={0}
                aria-label="西山古道连续漫游"
                onKeyDown={(e) => {
                  if (['ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
                    e.preventDefault()
                    if (e.key === ' ') toggle()
                    else move(e.key === 'ArrowRight' ? 5 : -5)
                  }
                }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  drag.current = { x: e.clientX, y: e.clientY }
                }}
                onPointerMove={(e) => {
                  const p = drag.current
                  if (!p) return
                  const dx = (e.clientX - p.x) * 0.28,
                    dy = (p.y - e.clientY) * 0.21
                  rotate((old) => ({ yaw: old.yaw + dx, pitch: clamp(old.pitch + dy, -42, 38) }))
                  drag.current = { x: e.clientX, y: e.clientY }
                }}
                onLostPointerCapture={() => {
                  drag.current = undefined
                  rotate((a) => ({ ...a }))
                }}
              />
              <div className="ft-hud">
                <span>
                  {paved ? '铺装推演' : s.modern ? '环境' : s.year} · {km(d)}
                </span>
                <b>{Math.round(pose.yaw) % 360}°</b>
                <span>{sample(g, pose).toFixed(1)} m</span>
              </div>
              <div className="ft-tools">
                <button onClick={() => expand(!wide)}>{wide ? '退出沉浸' : '沉浸视图'}</button>
                <button onClick={() => rotate({ yaw: 0, pitch: 0 })}>看前方</button>
              </div>
              <div className="xr-sub">
                <button onClick={() => move(-5)}>−5 m</button>
                <button onClick={toggle}>{playing ? '暂停' : '沿线行进'}</button>
                <button onClick={() => move(5)}>＋5 m</button>
              </div>
              {current && Math.abs(current.distance - d) < 7 && (
                <button
                  className="xr-hot"
                  onClick={() => {
                    if (current.photo) open(false)
                    else goTo(current.distance, current)
                  }}
                >
                  {current.title}
                </button>
              )}
              {show && <PhotoWindow {...show} close={() => overlay(undefined)} />}
            </div>
            <div className="xr-strip">
              <div className="ax-row">
                <select aria-label="西山线路" value={line.id} onChange={(e) => changeLine(e.target.value)}>
                  {paths.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.way ? 'OSM · ' : ''}
                      {p.name} · {km(p.path.length)}
                    </option>
                  ))}
                </select>
                <select aria-label="西山速度" value={speed} onChange={(e) => pace(+e.target.value)}>
                  {[1.4, 4, 8, 16, 35].map((v) => (
                    <option key={v} value={v}>
                      {v} m/s
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    flip(!reverse)
                    rotate({ yaw: 0, pitch: 0 })
                  }}
                >
                  {reverse ? '反向 ←' : '正向 →'}
                </button>
                {s.modern && (
                  <button aria-pressed={band} onClick={() => paint(!band)}>
                    路带
                  </button>
                )}
                {s.modern && line.way === mainWay && (
                  <button
                    aria-pressed={paved}
                    onClick={() => {
                      paint(true)
                      pave(!paved)
                      rotate({ yaw: 0, pitch: paved ? 0 : -13 })
                    }}
                  >
                    铺装推演
                  </button>
                )}
                <button aria-pressed={guide} onClick={() => trace(!guide)}>
                  路线
                </button>
              </div>
              <div className="xr-ruler">
                <input
                  type="range"
                  aria-label="西山里程"
                  min="0"
                  max={length}
                  step=".1"
                  value={d}
                  onChange={(e) => goTo(+e.target.value)}
                />
                {stops.map((p) => (
                  <button
                    title={p.title}
                    key={p.id}
                    aria-label={'里程标 ' + p.title}
                    style={{ left: (p.distance / length) * 100 + '%' }}
                    onClick={() => goTo(p.distance, p)}
                  />
                ))}
              </div>
              <div className="ax-row ax-spread">
                <small>
                  {km(d)} / {km(length)}
                </small>
                <label>
                  <input type="checkbox" checked={auto} onChange={(e) => stop(e.target.checked)} /> 到站暂停
                </label>
                <button onClick={() => goTo(reverse ? length : 0)}>回起点</button>
                <button disabled={!ahead} onClick={() => ahead && goTo(ahead.distance, ahead)}>
                  下一站{ahead ? ' · ' + km(Math.abs(ahead.distance - d)) : ''}
                </button>
              </div>
            </div>
            <small>
              {line.way ? (
                <>
                  <a href={'https://www.openstreetmap.org/way/' + line.way} target="_blank" rel="noreferrer">
                    © OpenStreetMap contributors · 当代标绘
                  </a>
                  ，历史路面范围待核。
                </>
              ) : (
                '按导入段回放，断点之间不连线。'
              )}{' '}
              {paved
                ? '依《京西古道》43–44 页试铺约 5 米宽的石路。石块尺寸与配色为推测，未确定铺装实际范围。'
                : s.modern && band
                  ? '路带宽度与颜色为示意。'
                  : ''}
              拖动转向，空格启停。
            </small>
          </section>
          <aside className="ft-side xr-side">
            {chapter !== undefined && (
              <div className="rd-onway">
                <small>沿途阅读 · 第 {chapter + 1} 章　按进度换章，非遗址定位</small>
                <button
                  onClick={() => {
                    read(chapter)
                    play(false)
                    go('sources')
                  }}
                >
                  {chapters[chapter].title}　↗
                </button>
              </div>
            )}
            <div className="ax-row ax-spread">
              <h3>沿途机位 · {stops.length}</h3>
              <small>
                {position.lat.toFixed(5)}° N　{position.lon.toFixed(5)}° E
              </small>
            </div>
            <ViewMap
              texture={texture}
              g={g}
              pose={pose}
              line={line}
              targets={stops
                .map((p, i) => ({ p: pointIn(g, p.position), label: p.photo ? String(i + 1) : p.code! }))
                .concat(mark ? [{ p: pointIn(g, mark.position), label: '模' }] : [])}
              label="西山路线与原始机位"
              onTap={(p) => goTo(nearest(g, line, p))}
            />
            <div className="ax-row">
              <select
                aria-label="照片年份"
                value={filter}
                onChange={(e) => {
                  limit(e.target.value)
                  pick('')
                }}
              >
                {['全部', ...years].map((y) => (
                  <option key={y} value={y}>
                    {y} · 机位
                  </option>
                ))}
              </select>
              <select aria-label="距路线半径" value={radius} onChange={(e) => range(+e.target.value)}>
                {[20, 60, 150, 500, 6000].map((m) => (
                  <option key={m} value={m}>
                    {m === 6000 ? '全试区' : '线旁 ' + m + ' m'}
                  </option>
                ))}
              </select>
            </div>
            {notice && <small>{notice}</small>}
            {current ? (
              <>
                <div className="xr-stations">
                  {stops.map((p, i) => (
                    <button key={p.id} aria-pressed={p.id === current.id} onClick={() => goTo(p.distance, p)}>
                      {p.photo ? i + 1 : p.code} · {km(p.distance)}
                    </button>
                  ))}
                </div>
                <Card key={current.id} s={current} open={open} edit={edit} />
                <small>按距当前里程最近的资料展示。机位不移动，沿线投影只用于对读。叠照未校正焦距。</small>
              </>
            ) : (
              <p>
                {all.length
                  ? '当前条件下没有沿线机位，可扩大范围或更换年份。'
                  : '可以直接沿线行进，或打开「西山文献」对读地方志和历史图。机位资料为可选项。'}
              </p>
            )}
            {mark && (
              <div className="xr-card">
                <b>三维模型 · 偏距 {km(mark.offset)}</b>
                <button
                  onClick={() => {
                    const n = clamp(mark.distance + (reverse ? 1 : -1) * 16, 0, length)
                    goTo(n)
                    const road = alongRoad(g, line, n, reverse)
                    const target = pointIn(g, mark.position)
                    rotate({
                      yaw:
                        (Math.atan2(
                          (target.x - road.x) * (g.w - 1) * g.dx,
                          (road.y - target.y) * (g.h - 1) * g.dy,
                        ) *
                          180) /
                          Math.PI -
                        road.yaw,
                      pitch: -road.pitch,
                    })
                  }}
                >
                  望向模型
                </button>
              </div>
            )}
            <XishanSources />
            <FieldFiles
              g={g}
              pilot={pilot}
              at={position}
              walk={walk}
              update={update}
              selected={current?.photo}
              chooseTrack={() => requested(true)}
            />
            <Models at={position} g={g} change={change} year={s.year} onYear={s.select} />
            <ScenePanel
              s={s}
              pose={pose}
              eye={1.7}
              focus={(p, yaw, pitch) => {
                const n = nearest(g, line, p)
                goTo(n)
                const a = alongRoad(g, line, n, reverse)
                rotate({ yaw: yaw - a.yaw, pitch: (pitch ?? 0) - a.pitch })
                warn('已停在距离目标最近的路段。离开路线请用地形漫游。')
              }}
            />
          </aside>
        </div>
      </section>
    </>
  )
}
