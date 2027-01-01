import {
  BufferGeometry,
  Color,
  Group,
  LoadingManager,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Points,
  Vector3,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js'
import type { Mesh as Model, Part } from './meshView'

export async function readMesh(file: File, zUp: boolean): Promise<Model> {
  if (file.size > 96 * 1024 * 1024) throw Error('请先将模型裁切到 96 MB 以内。')
  const kind = file.name.split('.').pop()?.toLowerCase()
  const data = await file.arrayBuffer()
  let root: Object3D
  if (kind === 'glb') {
    const manager = new LoadingManager()
    manager.setURLModifier((url) => {
      if (!/^(blob:|data:)/i.test(url)) throw Error('模型含外部文件，请导出内嵌纹理的 GLB。')
      return url
    })
    root = (await new GLTFLoader(manager).parseAsync(data, '')).scene
  } else if (kind === 'obj') {
    root = new OBJLoader().parse(new TextDecoder().decode(data))
  } else if (kind === 'ply') {
    const geom = new PLYLoader().parse(data)
    root = geom.index ? new Mesh(geom) : new Points(geom)
  } else throw Error('请输入 GLB、OBJ 或 PLY。')
  const container = new Group()
  container.add(root)
  if (zUp) container.rotation.x = -Math.PI / 2
  container.updateMatrixWorld(true)
  const low = new Vector3(Infinity, Infinity, Infinity),
    high = new Vector3(-Infinity, -Infinity, -Infinity)
  const parts: Part[] = [],
    point = new Vector3(),
    color = new Color()
  let vertices = 0,
    faces = 0
  const materials = new Set<Material>(),
    geoms = new Set<BufferGeometry>()
  try {
    container.traverseVisible((child) => {
      if (!(child instanceof Mesh || child instanceof Points)) return
      const geom = child.geometry as BufferGeometry
      geoms.add(geom)
      const material = (
        Array.isArray(child.material) ? child.material[0] : child.material
      ) as MeshStandardMaterial
      if (material) materials.add(material)
      const pos = geom.getAttribute('position'),
        rgb = geom.getAttribute('color'),
        st = geom.getAttribute('uv')
      if (!pos?.count) return
      const count = pos.count,
        isMesh = child instanceof Mesh
      vertices += count
      faces += isMesh ? Math.floor((geom.index?.count ?? count) / 3) : 0
      if (vertices > 1200000 || faces > 400000) throw Error('请简化至 40 万面、120 万顶点以内。')
      const xyz = new Float32Array(count * 3)
      const colors = rgb ? new Uint8Array(count * 3) : undefined
      const uv = st && material?.map ? new Float32Array(count * 2) : undefined
      for (let i = 0; i < count; i++) {
        point.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld)
        if (!Number.isFinite(point.x + point.y + point.z)) throw Error('模型含无效顶点。')
        low.min(point)
        high.max(point)
        point.toArray(xyz, i * 3)
        if (rgb && colors) {
          color.setRGB(rgb.getX(i), rgb.getY(i), rgb.getZ(i)).convertLinearToSRGB()
          colors[i * 3] = Math.round(color.r * 255)
          colors[i * 3 + 1] = Math.round(color.g * 255)
          colors[i * 3 + 2] = Math.round(color.b * 255)
        }
        if (uv) {
          uv[i * 2] = st.getX(i)
          uv[i * 2 + 1] = st.getY(i)
        }
      }
      let tex: ImageData | undefined
      const img = material?.map?.image as HTMLImageElement | undefined
      if (uv && img?.width) {
        const el = document.createElement('canvas')
        const ratio = Math.min(1, 2048 / Math.max(img.width, img.height))
        el.width = Math.max(1, Math.round(img.width * ratio))
        el.height = Math.max(1, Math.round(img.height * ratio))
        const ctx = el.getContext('2d')!
        ctx.drawImage(img, 0, 0, el.width, el.height)
        tex = ctx.getImageData(0, 0, el.width, el.height)
      }
      const indices = isMesh
        ? geom.index
          ? Uint32Array.from(geom.index.array)
          : Uint32Array.from({ length: count }, (_, i) => i)
        : undefined
      if (indices && (indices.length % 3 || indices.some((i) => i >= count)))
        throw Error('模型三角网索引不完整。')
      parts.push({ xyz, colors, uv, tex, base: material?.color?.getHex() ?? 0xceb08a, faces: indices })
    })
    if (!vertices || high.distanceTo(low) < 1e-6) throw Error('没有可展示的三维几何。')
    for (const part of parts)
      for (let j = 0; j < part.xyz.length; j += 3) {
        part.xyz[j] -= (low.x + high.x) / 2
        part.xyz[j + 1] -= low.y
        part.xyz[j + 2] -= (low.z + high.z) / 2
      }
    return { parts, faces, vertices, span: high.sub(low).toArray() }
  } finally {
    geoms.forEach((g) => g.dispose())
    materials.forEach((m) => {
      ;(m as MeshStandardMaterial).map?.dispose()
      m.dispose()
    })
  }
}
