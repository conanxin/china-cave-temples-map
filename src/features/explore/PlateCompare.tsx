import { useRef, useEffect, useState } from 'react'
import far from './xishan/hv20-108.webp'
import middle from './xishan/hv20-113.webp'
import near from './xishan/hv20-114.webp'
const archive = [
  { id: '108', name: '远望', w: 795, h: 600, src: far },
  { id: '113', name: '侧望', w: 522, h: 600, src: middle },
  { id: '114', name: '近观', w: 800, h: 597, src: near },
]
type Pair = [string, number, number[]]
function pairFor(id: string): Pair | undefined {
  if (location.protocol !== 'file:') return
  const item = JSON.parse(document.getElementById('reading-pages')?.textContent || 'null')?.pairs?.[id]
  if (
    Array.isArray(item) &&
    typeof item[0] === 'string' &&
    Number.isInteger(item[1]) &&
    Array.isArray(item[2]) &&
    item[2].length === 8 &&
    item[2].every(Number.isFinite)
  )
    return item as Pair
}
// The projective transform aligns two reproductions of one frame, never image to ground.
function transform([a, b, c, d, e, f, g, h]: number[]) {
  return 'matrix3d(' + [a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1].join(',') + ')'
}
export function PlateCompare({ images }: { images: Record<string, string> }) {
  const [n, pick] = useState(2),
    [cut, move] = useState(50),
    [scale, resize] = useState(1)
  const outer = useRef<HTMLDivElement>(null)
  const photo = archive[n],
    { w, h, id } = photo
  const [pairs] = useState(() => archive.map((v) => pairFor(v.id)))
  const raw = images['pair' + id],
    pair = raw && pairs[n]
  useEffect(() => {
    const el = outer.current!
    const fit = () => resize(Math.min(el.clientWidth / w, el.clientHeight / h))
    const ob = new ResizeObserver(fit)
    ob.observe(el)
    fit()
    return () => ob.disconnect()
  }, [w, h])
  return (
    <>
      <div ref={outer} className="sf-compare">
        <div style={{ width: w * scale, height: h * scale }}>
          <div
            style={{
              position: 'relative',
              width: w,
              height: h,
              overflow: 'hidden',
              transformOrigin: '0 0',
              transform: 'scale(' + scale + ')',
            }}
          >
            <img width={w} height={h} src={photo.src} alt={'馆藏 Hv20-' + id} />
            {pair && (
              <div style={{ position: 'absolute', inset: 0, clipPath: 'inset(0 ' + (100 - cut) + '% 0 0)' }}>
                <img
                  src={raw}
                  alt={'档案 ' + pair[0]}
                  style={{ transformOrigin: '0 0', transform: transform(pair[2]) }}
                />
                <span
                  style={{
                    position: 'absolute',
                    insetBlock: 0,
                    left: cut + '%',
                    borderLeft: '3px solid #ffdd8d',
                    marginLeft: -2,
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>
      {pair && (
        <label className="sf-blend">
          档案 {pair[0]}
          <input
            aria-label="老照片叠合分界"
            type="range"
            value={cut}
            min="0"
            max="100"
            onChange={(e) => move(+e.target.value)}
          />
          馆藏 Hv20-{id}
        </label>
      )}
      <div className="ax-row">
        {archive.map((a, i) => (
          <button key={a.id} aria-pressed={n === i} onClick={() => pick(i)}>
            {a.name}
          </button>
        ))}
        <a href={'https://www.hpcbristol.sjtu.edu.cn/visual/Hv20-' + id} target="_blank" rel="noreferrer">
          Hv20-{id} ↗
        </a>
      </div>
      <small>
        {pair ? '左右拖动比较两版影像。图像配准有 ' + pair[1] + ' 个内点，边缘仍有细微偏差。' : ''}
        对照树杈、檐角与两侧墙头。拍摄年代约 1933–1946 年，照片中的牌楼与村西石牌坊能否认作一处仍待核。
      </small>
    </>
  )
}
