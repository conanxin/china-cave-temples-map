import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const [pilotFile, output, sourceFile] = process.argv.slice(2)
if (!pilotFile || !output)
  throw Error(
    'node scripts/build-explore.mjs <private-pilot.json> <private-output.html> [reading-pages.json]',
  )
const pilot = JSON.parse(await readFile(pilotFile, 'utf8'))
if (pilot.schema !== 'cn-history-atlas/private-pilot/0.1' || pilot.visibility !== 'private')
  throw Error('Expected v0.1 private pilot')
const pages = sourceFile ? JSON.parse(await readFile(sourceFile, 'utf8')) : null
const result = await build({
  configFile: false,
  publicDir: false,
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    write: false,
    minify: true,
    target: 'es2022',
    lib: { entry: resolve('src/features/explore/offline.tsx'), formats: ['iife'], name: 'AtlasOffline' },
  },
})
const files = [result].flat().flatMap((r) => r.output)
const js = files
  .filter((x) => x.type === 'chunk')
  .map((x) => x.code)
  .join('\n')
const css = files
  .filter((x) => x.fileName.endsWith('.css'))
  .map((x) => x.source)
  .join('\n')
if (!js || !css) throw Error('Missing script or stylesheet')
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>中国历史地理探索地图 · 石佛村桥下与街上 0.18</title><style>body{margin:0} ${css}</style></head><body><div id="root"></div><script id="pilot" type="application/json">${JSON.stringify(pilot).replaceAll('<', '\\u003c')}</script><script id="reading-pages" type="application/json">${JSON.stringify(pages).replaceAll('<', '\\u003c')}</script><script>${js.replace(/<\\?\/script/gi, '<\\/script')}</script></body></html>`
await writeFile(output, html)
console.log('Private offline HTML written to', output)
