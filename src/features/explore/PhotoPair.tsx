import { useState, useEffect } from 'react'
import { keyFor } from './evidenceLayers'

type Pair = { old?: File; new?: File }
const slots = ['old', 'new'] as const
const labels = { old: '2012 旧照', new: '本次复拍' }
export function pairStorage(code: string, action: 'get' | 'put' | 'delete', files?: Pair) {
  return new Promise<Pair | undefined>((resolve, reject) => {
    const open = indexedDB.open('atlas-local-photos', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('pairs')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('pairs', action === 'get' ? 'readonly' : 'readwrite')
      const table = tx.objectStore('pairs')
      const id = keyFor(code)
      const req =
        action === 'get' ? table.get(id) : action === 'put' ? table.put(files, id) : table.delete(id)
      tx.oncomplete = () => {
        db.close()
        resolve(action === 'get' ? req.result : undefined)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}
export function usePhoto(file?: File) {
  const [url, set] = useState('')
  useEffect(() => {
    if (!file) {
      set('')
      return
    }
    const src = URL.createObjectURL(file)
    set(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return url
}
export function Photos({ code }: { code: string }) {
  const [pair, choose] = useState<Pair>({})
  const [status, notify] = useState('')
  const [canSlide, align] = useState(false)
  const [split, slide] = useState(50)
  const [stored, flag] = useState(false)
  const [loading, busy] = useState(true)
  const urls = { old: usePhoto(pair.old), new: usePhoto(pair.new) }
  useEffect(() => {
    let active = true
    pairStorage(code, 'get')
      .then((v) => {
        if (active && v) {
          choose(v)
          flag(true)
          notify('已恢复本机图像。')
        }
      })
      .catch(() => {
        if (active) notify('本机图库不可用，可临时查看。')
      })
      .finally(() => {
        if (active) busy(false)
      })
    return () => {
      active = false
    }
  }, [code])
  async function update(action: 'put' | 'delete') {
    busy(true)
    try {
      await pairStorage(code, action, pair)
      flag(action === 'put')
      notify(action === 'put' ? '已保存到当前浏览器。' : '已移除本机保存的图像。')
      if (action === 'delete') {
        choose({})
        align(false)
      }
    } catch {
      notify('保存或移除未完成，请检查浏览器存储。')
    } finally {
      busy(false)
    }
  }
  return (
    <details className="ax-photos">
      <summary>旧照与复拍对照{stored ? ' · 本机已存' : ''}</summary>
      <div className="ax-row">
        {slots.map((slot) => (
          <label className="ax-photo" key={slot}>
            {urls[slot] ? <img src={urls[slot]} alt={labels[slot]} /> : <span>＋ {labels[slot]}</span>}
            <input
              type="file"
              aria-label={labels[slot]}
              accept="image/jpeg,image/png,image/webp"
              disabled={loading}
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) {
                  align(false)
                  choose({ ...pair, [slot]: f })
                  notify('新选择尚未保存。')
                }
              }}
            />
            <small>{pair[slot]?.name ?? '选取本机图片'}</small>
          </label>
        ))}
      </div>
      {urls.old && urls.new && (
        <>
          <label>
            <input type="checkbox" checked={canSlide} onChange={(e) => align(e.target.checked)} />{' '}
            已核对视角与构图，启用滑动比较
          </label>
          {canSlide && (
            <div className="ax-compare">
              <div>
                <img alt="旧照全景" src={urls.old} />
                <img alt="复拍对照" src={urls.new} style={{ clipPath: 'inset(0 0 0 ' + split + '%)' }} />
                <i style={{ left: split + '%' }} />
              </div>
              <input
                type="range"
                aria-label="新旧照片分界"
                value={split}
                onChange={(e) => slide(Number(e.target.value))}
              />
              <small>左侧旧照，右侧复拍。未进行自动配准。</small>
            </div>
          )}
        </>
      )}
      <div className="ax-row">
        {(pair.old || pair.new) && (
          <button disabled={loading} onClick={() => update('put')}>
            {stored ? '更新本机图片' : '保存到本机'}
          </button>
        )}
        {stored && (
          <button disabled={loading} onClick={() => update('delete')}>
            移除本机副本
          </button>
        )}
      </div>
      <small role="status">{status}</small>
      <small>
        每个机位可在本机保留一组图片。更新会替换该组。未保存的图片在切换材料时释放。手记导出不含图像。
      </small>
    </details>
  )
}
