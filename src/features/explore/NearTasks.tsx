import { useState, useEffect, useRef } from 'react'
import { type Spot, type Reading, arrivalGate, usable, nearby } from './trail'
import { uid, km } from './walk'
import { keyFor } from './evidenceLayers'
import { today } from './journey'
import type { Entry } from './journal'
import { usePhoto } from './PhotoPair'

export function useArrivals(sites: Spot[]) {
  const [active, set] = useState(false),
    [fix, locate] = useState<Reading>(),
    [status, say] = useState('')
  const [alerts, show] = useState<Spot[]>([])
  const [notice, tell] = useState('')
  const latest = useRef(sites)
  latest.current = sites
  useEffect(() => {
    if (!active) return
    if (!navigator.geolocation || !window.isSecureContext) {
      say('此环境无法定位，请从 HTTPS 正式站开启。')
      set(false)
      return
    }
    let live = true,
      id: number | undefined,
      repeat: number | undefined,
      expire: number | undefined
    const gate = arrivalGate()
    const options = { enableHighAccuracy: true, maximumAge: 0, timeout: 18000 }
    const fail = (e: GeolocationPositionError) => {
      if (!live) return
      if (e.code === 1) {
        say('未获得位置权限，提醒已关闭。')
        set(false)
      } else say('暂未取得位置，等待新的信号。')
      locate(undefined)
    }
    const accept = ({ coords, timestamp }: GeolocationPosition) => {
      if (!live || document.hidden) return
      const p = { lon: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy, stamp: timestamp }
      const hits = gate(latest.current, p)
      if (!usable(p, Date.now())) {
        locate(undefined)
        say('精度超过 35 m 或信号过期，不触发。')
        return
      }
      locate(p)
      window.clearTimeout(expire)
      expire = window.setTimeout(
        () => {
          if (live) {
            locate(undefined)
            say('等待位置更新…')
          }
        },
        Math.max(1, 20000 - Date.now() + p.stamp),
      )
      const near = nearby(latest.current, p)[0]
      say(
        '精度 ±' +
          Math.round(p.accuracy) +
          ' m' +
          (near ? ' · 最近为' + near.spot.name + '，相距 ' + km(near.distance) : ''),
      )
      if (hits.length) {
        tell(hits[0].name)
        show((old) => [...hits, ...old.filter((s) => !hits.some((v) => v.id === s.id))])
      }
      // Some devices emit no further watch event while standing still.
      if (repeat === undefined && near && near.distance + p.accuracy <= near.spot.radius) {
        repeat = window.setTimeout(() => {
          if (live && !document.hidden) navigator.geolocation.getCurrentPosition(accept, fail, options)
        }, 2700)
      }
      if (!near || near.distance > near.spot.radius + 30) {
        window.clearTimeout(repeat)
        repeat = undefined
      }
    }
    const stop = () => {
      live = false
      set(false)
      say('页面离开前台，定位提醒已关闭。')
    }
    const hide = () => {
      if (document.hidden) stop()
    }
    try {
      id = navigator.geolocation.watchPosition(accept, fail, options)
    } catch {
      set(false)
      say('定位服务不可用。')
    }
    window.addEventListener('pagehide', stop)
    document.addEventListener('visibilitychange', hide)
    return () => {
      live = false
      if (id !== undefined) navigator.geolocation.clearWatch(id)
      window.clearTimeout(repeat)
      window.clearTimeout(expire)
      locate(undefined)
      window.removeEventListener('pagehide', stop)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [active])
  return {
    active,
    fix,
    status,
    alerts,
    notice,
    dismiss: () => tell(''),
    toggle: () => {
      tell('')
      say(active ? '已停止位置监听。' : '正在等候定位…')
      if (active) locate(undefined)
      set(!active)
    },
  }
}
function Task({ s, done, append }: { s: Spot; done: boolean; append: (e: Entry) => void }) {
  const src = usePhoto(s.photo?.file)
  const [body, write] = useState('')
  return (
    <article className="ft-task">
      <b>
        {s.name}　·　{done ? '今日已记录' : '已触发'}
      </b>
      {src && <img src={src} alt="待复拍的旧照片" />}
      <p>{s.question}</p>
      {!done && (
        <>
          <textarea
            aria-label={'观察记录 ' + s.name}
            placeholder="记录一处实际看到的细节，或写明无法观察的原因"
            value={body}
            onChange={(e) => write(e.target.value)}
          />
          <button
            disabled={!body.trim()}
            onClick={() =>
              append({
                id: uid(),
                target: keyFor(s.code),
                updatedAt: new Date().toISOString(),
                mode: '现场',
                body: body.trim(),
                fields: { 观察日期: today(), 附近任务: s.id, 观察问题: s.question },
              })
            }
          >
            保存现场手记
          </button>
        </>
      )}
    </article>
  )
}
export function NearTasks({
  listener,
  items,
  append,
  count,
}: {
  listener: ReturnType<typeof useArrivals>
  items: Entry[]
  append: (e: Entry) => void
  count: number
}) {
  const { active, status, alerts, toggle } = listener
  const done = new Set(
    items
      .filter((n) => n.fields['观察日期'] === today() && n.fields['附近任务'])
      .map((n) => n.fields['附近任务']),
  )
  return (
    <section className="ft-tasks">
      <div className="ax-row ax-spread">
        <h3>附近任务</h3>
        <button className={active ? '' : 'ax-primary'} onClick={toggle}>
          {active ? '停止位置提醒' : '开启位置提醒'}
        </button>
      </div>
      <p className="ft-status" role="status">
        {status || '只在此页前台监听，不录轨迹，不自动记到访。'}
      </p>
      <div className="ft-alerts" aria-live="polite">
        {alerts.map((s) => (
          <Task key={s.id} s={s} done={done.has(s.id)} append={append} />
        ))}
      </div>
      <small>
        共 {count} 个目标（含已标机位） · 今日完成 {done.size} 项。机位 55 m，古道观察点 75 m，石窟代表点 150
        m。两次合格定位间隔至少 2 秒，计入误差后仍在范围内才提醒。每轮每处提醒一次。
      </small>
    </section>
  )
}
