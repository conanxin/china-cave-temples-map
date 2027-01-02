import { surfaceMaterial } from './courtMaterial.ts'
import * as T from 'three'
import { ground, model } from './villageModel.ts'
import { type View, type Site, type Epoch, frame, bridgeRise, clamp, buildings } from './village.ts'

type WalkSource = {
  decorate?: (scene:T.Scene)=>()=>void
  walk?: () => { height: number; fov: number; light: number }
  marker: () => { x: number; z: number; lift: number; label: HTMLSpanElement } | null
  model: (era: Epoch, hyp: boolean) => { positions: number[]; colors: number[]; finishes?: number[] }
  pose: (view: View) => { x: number; z: number; yaw: number }
  elevation: (x: number, z: number) => number
}
export function renderVillage(canvas: HTMLCanvasElement, source?: WalkSource) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(52, 1, 0.11, 1950)
  const sky = new T.Color(source ? '#d4e4e5' : '#e9e4ce')
  scene.background = sky
  scene.fog = new T.FogExp2(sky, source ? 0.00255 : 0.0039)
  const ctx = canvas.getContext('webgl2', { antialias: true, alpha: false })
  const debug = ctx?.getExtension('WEBGL_debug_renderer_info')
  const software = !!(
    ctx &&
    debug &&
    /swiftshader|llvmpipe|software/i.test(ctx.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  )
  const gpu = ctx ? new T.WebGLRenderer({ canvas, context: ctx, antialias: true, alpha: false }) : null
  const pen = gpu ? null : canvas.getContext('2d')
  if (!pen && !gpu) throw Error('浏览器不支持画布')
  if (gpu) {
    gpu.shadowMap.enabled = true
    gpu.shadowMap.type = T.PCFShadowMap
    gpu.shadowMap.autoUpdate = false
  }
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.shadowSide = T.DoubleSide
  if (source) surfaceMaterial(mat)
  const land = new T.Mesh(new T.BufferGeometry(), mat)
  land.receiveShadow = land.castShadow = true
  const sun = new T.DirectionalLight('#fff1d3', 2.05)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(software ? 1024 : 2048)
  const reach = source?.walk ? 43 : 166
  let lighting = -1
  const daylight = new T.HemisphereLight('#f6fcff', '#e3c3a1', 1.92)
  // Three illustrative winter sun angles. x east, z south. No photo-time inference.
  const winter = [
    { dir: [176, 127, 212], sky: '#b3cfda', sun: '#ffe6be', power: 2.27, fill: 1.63 },
    { dir: [0, 168, 262], sky: '#c4d7e1', sun: '#fff1d6', power: 2.38, fill: 1.82 },
    { dir: [-209, 83, 179], sky: '#ebcbab', sun: '#ffba79', power: 2.65, fill: 1.21 },
  ]
  Object.assign(sun.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: 4,
    far: 720,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = source?.walk ? 0.039 : source ? 0.32 : 0.12
  sun.shadow.bias = source?.walk ? -0.000085 : source ? -0.00086 : -0.00018
  scene.add(land, daylight, sun, sun.target)
  const clearDetails = gpu ? source?.decorate?.(scene) : undefined
  let key = ''
  let fence: WebGLSync | null = null,
    queued = 0
  let anchorX = Infinity,
    anchorZ = Infinity
  function draw(site: Site, era: Epoch, hyp: boolean, v: View, early = false) {
    cancelAnimationFrame(queued)
    if (fence && ctx) {
      if (ctx.clientWaitSync(fence, 0, 0) === ctx.TIMEOUT_EXPIRED) {
        queued = requestAnimationFrame(() => draw(site, era, hyp, v, early))
        return
      }
      ctx.deleteSync(fence)
      fence = null
    }
    const id = [site, era, hyp, early].join('-')
    if (key !== id) {
      const build = source ? source.model(era, hyp) : model(site, era, hyp, early)
      const { positions, colors } = build
      const mesh = new T.BufferGeometry()
      if ('finishes' in build && Array.isArray(build.finishes))
        mesh.setAttribute('finishUV', new T.Float32BufferAttribute(build.finishes, 3))
      mesh.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      mesh.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      mesh.computeVertexNormals()
      land.geometry.dispose()
      land.geometry = mesh
      const o = frame(site, site === 'street' ? 180 : 110)
      sun.target.position.set(o.x, o.y, o.z)
      sun.position.set(o.x - 162, o.y + 268, o.z + 143)
      if (gpu) gpu.shadowMap.needsUpdate = true
      key = id
    }
    const scale = software ? 0.87 : gpu ? Math.min(window.devicePixelRatio || 1, 1.65) : 1
    const w = Math.max(1, Math.round(canvas.clientWidth * scale)),
      h = Math.max(1, Math.round(canvas.clientHeight * scale))
    if (canvas.width !== w || canvas.height !== h) {
      if (gpu) gpu.setSize(w, h, false)
      else {
        canvas.width = w
        canvas.height = h
      }
    }
    const p = source ? source.pose(v) : frame(site, v.d, 0, v.eye ? 7 : 18)
    const high = (x: number, z: number) => (source ? source.elevation(x, z) : ground(site, x, z))
    const y = high(p.x, p.z)
    const light = source?.walk?.().light
    const hour = light === undefined ? null : winter[light]
    if (hour && light !== undefined && lighting !== light) {
      lighting = light
      sky.set(hour.sky)
      scene.fog!.color.copy(sky)
      daylight.intensity = hour.fill
      sun.color.set(hour.sun)
      sun.intensity = hour.power
      if (gpu) gpu.shadowMap.needsUpdate = true
      canvas.dataset.light = String(light)
    }
    if (
      source &&
      gpu &&
      (gpu.shadowMap.needsUpdate || Math.hypot(p.x - anchorX, p.z - anchorZ) > reach * 0.5)
    ) {
      anchorX = p.x
      anchorZ = p.z
      sun.target.position.set(p.x, y, p.z)
      const [sx, sy, sz] = hour?.dir ?? [-162, 268, 143]
      sun.position.set(p.x + sx, y + sy, p.z + sz)
      gpu.shadowMap.needsUpdate = true
    }
    const yaw = p.yaw + v.yaw
    const r = v.eye ? 0 : v.radius
    const dx = Math.sin(yaw),
      dz = -Math.cos(yaw)
    const x = p.x - r * Math.cos(v.tilt) * dx,
      z = p.z - r * Math.cos(v.tilt) * dz
    if (v.eye) {
      const eye =
        y +
        (source?.walk?.().height ?? 1.85) +
        (!source && buildings(site, era, hyp).bridge ? bridgeRise(site, v.d) : 0)
      camera.position.set(x, eye, z)
      camera.lookAt(x + dx, eye - Math.tan(v.tilt), z + dz)
    } else {
      camera.position.set(x, Math.max(high(x, z) + 6, y + 2 + r * Math.sin(v.tilt)), z)
      camera.lookAt(p.x, y + 2, p.z)
    }
    canvas.dataset.pose = [site, era, Math.round(v.d), v.eye, hyp, early].join('/')
    camera.aspect = w / h
    camera.fov = v.eye ? (source?.walk?.().fov ?? 70) : 49
    camera.updateProjectionMatrix()
    const pin = source?.marker()
    if (pin) {
      camera.updateMatrixWorld()
      const q = new T.Vector3(pin.x, high(pin.x, pin.z) + pin.lift, pin.z).project(camera)
      pin.label.hidden = Math.abs(q.x) > 0.96 || Math.abs(q.y) > 0.93 || Math.abs(q.z) > 1
      pin.label.style.left = (q.x + 1) * 50 + '%'
      pin.label.style.top = (1 - q.y) * 50 + '%'
    }
    if (gpu && ctx) {
      gpu.render(scene, camera)
      fence = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0)
      ctx.flush()
    } else if (pen) paintTriangles(pen, camera, land.geometry, w, h)
  }
  return {
    draw,
    mode: gpu ? 'WebGL 2' : '简化三维',
    dispose: () => {
      cancelAnimationFrame(queued)
      if (fence) ctx?.deleteSync(fence)
      land.geometry.dispose()
      clearDetails?.()
      mat.dispose()
      sun.shadow.dispose()
      gpu?.dispose()
    },
  }
}
// The same mesh and camera can also be inspected offline on devices without WebGL.
function paintTriangles(
  pen: CanvasRenderingContext2D,
  camera: T.Camera,
  geo: T.BufferGeometry,
  w: number,
  h: number,
) {
  pen.fillStyle = '#e9e4ce'
  pen.fillRect(0, 0, w, h)
  camera.updateMatrixWorld()
  const M = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements
  const p = geo.getAttribute('position').array,
    c = geo.getAttribute('color').array,
    n = geo.getAttribute('normal').array
  const visible: number[][] = []
  for (let i = 0; i < p.length; i += 9) {
    const t = [0, i]
    for (let k = i; k < i + 9; k += 3) {
      const x = p[k],
        y = p[k + 1],
        z = p[k + 2]
      const d = M[3] * x + M[7] * y + M[11] * z + M[15]
      if (d < 0.08 || d > 480) break
      t[0] += d / 3
      t.push(
        w * 0.5 * (1 + (M[0] * x + M[4] * y + M[8] * z + M[12]) / d),
        h * 0.5 * (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / d),
      )
    }
    if (
      t.length === 8 &&
      Math.max(t[2], t[4], t[6]) >= 0 &&
      Math.min(t[2], t[4], t[6]) <= w &&
      Math.max(t[3], t[5], t[7]) >= 0 &&
      Math.min(t[3], t[5], t[7]) <= h
    )
      visible.push(t)
  }
  visible.sort((a, b) => b[0] - a[0])
  const color = new T.Color(),
    fog = new T.Color('#e9e4ce')
  for (const [d, i, x, y, u, v, a, b] of visible) {
    const light = 0.57 + 0.52 * Math.abs(-0.43 * n[i] + 0.78 * n[i + 1] + 0.45 * n[i + 2])
    pen.fillStyle = pen.strokeStyle = color
      .setRGB(c[i], c[i + 1], c[i + 2])
      .multiplyScalar(light)
      .lerp(fog, clamp((d * d) / 147000, 0, 1))
      .getStyle()
    pen.beginPath()
    pen.moveTo(x, y)
    pen.lineTo(u, v)
    pen.lineTo(a, b)
    pen.closePath()
    pen.fill()
    if (d > 40) {
      pen.lineWidth = 0.5
      pen.stroke()
    }
  }
}
