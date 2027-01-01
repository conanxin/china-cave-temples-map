import { validPosition, type Position } from './trail.ts'
import { validCode } from './evidenceLayers.ts'
export type Photo = { id: string; code: string; date: string; memo: string; file: File; position?: Position }
const schema = 'atlas-photos/1'
export const types = ['image/jpeg', 'image/png', 'image/webp']
export function library(change?: { put?: Photo[]; add?: Photo[]; drop?: string }) {
  return new Promise<Photo[]>((resolve, reject) => {
    const open = indexedDB.open('atlas-local-album', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('images', { keyPath: 'id' })
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('images', change ? 'readwrite' : 'readonly')
      const store = tx.objectStore('images')
      for (const p of change?.put ?? []) store.put(p)
      for (const p of change?.add ?? []) store.add(p)
      if (change?.drop) store.delete(change.drop)
      const req = store.getAll()
      tx.oncomplete = () => {
        db.close()
        resolve(req.result)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}
// Store originals as binary slices. No full-album base64 conversion on phones.
export function pack(photos: Photo[]) {
  const rows = photos.map(({ file, ...fields }) => ({
    ...fields,
    name: file.name,
    type: file.type,
    size: file.size,
    modified: file.lastModified,
  }))
  const header = new TextEncoder().encode(JSON.stringify({ schema, rows }))
  const prefix = new DataView(new ArrayBuffer(4))
  prefix.setUint32(0, header.length, true)
  return new Blob([prefix.buffer, header, ...photos.map((p) => p.file)], { type: 'application/octet-stream' })
}
export async function unpack(file: Blob) {
  const bad = () => Error('摄影包格式不符或文件不完整。')
  if (file.size < 5) throw bad()
  const len = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0, true)
  if (len > 16 * 1024 * 1024 || len > file.size - 4) throw bad()
  const v = JSON.parse(await file.slice(4, len + 4).text())
  if (v?.schema !== schema || !Array.isArray(v.rows)) throw bad()
  const result: Photo[] = [],
    ids = new Set<string>()
  let start = 4 + len
  for (const r of v.rows) {
    if (
      !r ||
      ![r.id, r.code, r.date, r.name, r.memo].every((s) => typeof s === 'string') ||
      !r.id ||
      ids.has(r.id) ||
      !validCode(r.code) ||
      (r.position !== undefined && !validPosition(r.position)) ||
      !types.includes(r.type) ||
      !Number.isSafeInteger(r.size) ||
      r.size <= 0 ||
      !Number.isFinite(r.modified) ||
      start + r.size > file.size ||
      (r.date && !/^\d{4}-\d{2}-\d{2}$/.test(r.date))
    )
      throw bad()
    ids.add(r.id)
    result.push({
      code: r.code,
      date: r.date,
      ...(r.position ? { position: r.position } : {}),
      id: r.id,
      memo: r.memo,
      file: new File([file.slice(start, start + r.size)], r.name, { type: r.type, lastModified: r.modified }),
    })
    start += r.size
  }
  if (start !== file.size) throw bad()
  return result
}
export async function checkImages(photos: Photo[]) {
  for (const p of photos) {
    if (!types.includes(p.file.type) || !p.file.size) throw Error('请选用 JPEG、PNG 或 WebP 照片。')
    const src = URL.createObjectURL(p.file)
    try {
      const img = new Image()
      img.src = src
      await img.decode()
    } catch {
      throw Error(p.file.name + ' 无法解码，整批未导入。')
    } finally {
      URL.revokeObjectURL(src)
    }
  }
}
export function additions(old: Photo[], incoming: Photo[]) {
  const ids = new Set(old.map((p) => p.id))
  return incoming.filter((p) => !ids.has(p.id))
}
