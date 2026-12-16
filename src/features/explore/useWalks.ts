import { useEffect, useRef, useState } from 'react'
import { appendFix, readGPX, uid, summary, type Fix, type Walk } from './walk'
import { signature } from './archivePack'
import { today } from './journey'

function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('atlas-local-walks', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('paths', { keyPath: 'id' })
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
}
// Start each transaction in the initiating gesture. IndexedDB serializes writes to this store.
function disk(db: IDBDatabase, store?: Walk[], remove?: string) {
  return new Promise<Walk[]>((resolve, reject) => {
    const tx = db.transaction('paths', store ? 'readwrite' : 'readonly')
    const table = tx.objectStore('paths')
    if (remove) table.delete(remove)
    for (const walk of store ?? []) table.put(walk)
    const get = store ? null : table.getAll()
    tx.oncomplete = () => resolve(get?.result ?? [])
    tx.onabort = () => reject(tx.error)
  })
}
export function useWalks() {
  const [walks, replace] = useState<Walk[]>([]),
    [draft, setDraft] = useState<Walk>()
  const [warning, warn] = useState(''),
    [status, say] = useState(''),
    [running, run] = useState(false)
  const [ready, enable] = useState(false)
  const [chosen, pick] = useState('')
  const [accuracy, signal] = useState<number>()
  const watch = useRef<number | undefined>(undefined),
    current = useRef<Walk | undefined>(undefined),
    generation = useRef(0)
  const db = useRef<IDBDatabase | null>(null)
  const error = () => warn('本机轨迹存储不可用。当前变更可能丢失，离开前请导出 GPX。')
  const write = (w?: Walk | Walk[], id?: string) => {
    if (!db.current) {
      error()
      return Promise.resolve()
    }
    return disk(db.current, Array.isArray(w) ? w : w ? [w] : [], id)
      .then(() => {})
      .catch(error)
  }
  function end() {
    generation.current++
    if (watch.current !== undefined) navigator.geolocation.clearWatch(watch.current)
    watch.current = undefined
  }
  function pause() {
    end()
    run(false)
    signal(undefined)
  }
  useEffect(() => {
    let live = true
    connect()
      .then((connection) => {
        if (!live) {
          connection.close()
          return []
        }
        db.current = connection
        connection.onversionchange = () => connection.close()
        return disk(connection)
      })
      .then((list) => {
        if (!live) return
        replace(list.filter((w) => w.id !== 'pending').sort((a, b) => b.saved.localeCompare(a.saved)))
        current.current = list.find((w) => w.id === 'pending')
        setDraft(current.current)
      })
      .catch(() => {
        if (live) error()
      })
      .finally(() => {
        if (live) enable(true)
      })
    const leave = () => {
      if (watch.current !== undefined) pause()
    }
    window.addEventListener('pagehide', leave)
    return () => {
      live = false
      db.current?.close()
      db.current = null
      end()
      window.removeEventListener('pagehide', leave)
    }
  }, [])
  function start() {
    if (!navigator.geolocation || !window.isSecureContext) {
      say('此浏览器无法定位，请打开 HTTPS 正式站或导入 GPX。')
      return
    }
    pause()
    const session = generation.current
    let split = true
    run(true)
    say('等待设备定位…')
    try {
      watch.current = navigator.geolocation.watchPosition(
        ({ coords, timestamp }) => {
          if (session !== generation.current) return
          const { latitude: lat, longitude: lon, altitude, accuracy } = coords
          signal(Math.round(accuracy))
          if (!Number.isFinite(accuracy) || accuracy > 80) {
            say('定位误差超过 80 米，跳过该点。')
            return
          }
          const p: Fix = { lat, lon, accuracy, time: new Date(timestamp).toISOString() }
          if (altitude !== null && Number.isFinite(altitude)) p.ele = altitude
          const prev = current.current ?? {
            id: 'pending',
            name: today() + ' 田野记录',
            saved: today(),
            source: 'GPS' as const,
            legs: [],
          }
          const next = appendFix(prev, p, split)
          say('正在本机记录')
          split = false
          if (prev === next) return
          current.current = next
          setDraft(next)
          write(next)
        },
        (e) => {
          if (session !== generation.current) return
          if (e.code === 1) {
            pause()
            say('未获定位授权。可随时改为导入 GPX。')
          } else say('暂时未取得定位，等待下一次信号。')
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
      )
    } catch {
      pause()
      say('无法开始定位，请检查浏览器权限。')
    }
  }
  async function include(all: Walk[]) {
    if (!all.length) return
    await write(all)
    replace((current) => [...all, ...current])
    pick(all[0].id)
  }
  async function keep(w: Walk, remove?: string) {
    await write(w, remove)
    replace((all) => [w, ...all.filter((a) => a.id !== w.id)])
    pick(w.id)
  }
  function finish(save: boolean) {
    pause()
    if (save && current.current) {
      keep({ ...current.current, id: uid() }, 'pending').then(() => say('轨迹已收录，实际到访请另行登记。'))
    } else {
      write(undefined, 'pending')
      say('已放弃本段记录。')
    }
    current.current = undefined
    setDraft(undefined)
  }
  async function load(file: File) {
    try {
      if (file.size > 16 * 1024 * 1024) throw Error('请将 GPX 分成不超过 16 MB 的文件。')
      const w = readGPX(await file.text(), file.name)
      const key = signature(w)
      const existing = walks.find((a) => signature(a) === key)
      if (existing) {
        pick(existing.id)
        say('相同轨迹已在档案中。')
        return
      }
      await keep(w)
      say(
        (w.source === '计划' ? '已载入计划路线，不计探索格。' : '已导入轨迹。') + summary(w).count + ' 点。',
      )
    } catch (e) {
      say((e as Error).message)
    }
  }
  function drop(id: string) {
    replace((all) => all.filter((w) => w.id !== id))
    write(undefined, id)
    pick('')
    say('已移除该轨迹。')
  }
  return {
    walks,
    draft,
    chosen,
    pick,
    ready,
    status,
    warning,
    running,
    accuracy,
    start,
    pause: () => {
      pause()
      say('记录暂停。')
    },
    finish,
    load,
    drop,
    keep,
    include,
  }
}
export type Walks = ReturnType<typeof useWalks>
