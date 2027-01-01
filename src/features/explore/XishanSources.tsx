import { useState } from 'react'

const originals = [
  [
    '222',
    '古道文保碑',
    '碑上写明 2005 年 9 月公布，2006 年 3 月立。照片元数据早于立碑，排除以它直接确定拍摄日。',
  ],
  ['529', '崖壁造像', '观察龛口、岩层交界与崖脚的关系，复访时用固定轮廓核对方向。'],
  ['822', '古道与坡脚', '核对路旁石块、坡脚走向和远处屋脊。无法单凭土石路面判断古道保存年代。'],
]
export function XishanSources() {
  const [index, pick] = useState(-1),
    [failed, fail] = useState(false)
  const ref = originals[index]
  const src = ref ? 'https://r1.visitbeijing.com.cn/vbj-s/2017/0815/20170815051616' + ref[0] + '.jpg' : ''
  return (
    <details className="xr-tools">
      <summary>古道实拍对读 · 3 张</summary>
      <small>北京旅游网 / SipaPhoto · 2017 年发布。点击按主题查看原站影像，机位与年份待核。</small>
      <div className="ax-row">
        {originals.map(([id, name], i) => (
          <button
            key={id}
            aria-pressed={i === index}
            onClick={() => {
              fail(false)
              pick(i)
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {ref && (
        <>
          {!failed && (
            <img
              className="xr-ref"
              src={src}
              referrerPolicy="no-referrer"
              onError={() => fail(true)}
              alt={ref[1]}
            />
          )}
          <p>{ref[2]}</p>
          {failed && <small>原站图像未载入。联网后可查看原图。</small>}
          <a href={src} target="_blank" rel="noreferrer">
            查看原图 ↗
          </a>
          　
        </>
      )}
      <a href="https://s.visitbeijing.com.cn/gallery/6162" target="_blank" rel="noreferrer">
        原图集 ↗
      </a>
      <p>
        三张影像的 EXIF 原始时间均写作 2005 年 4 月 1
        日，与碑面立碑年月冲突。仅按题材对照，不加入时间匹配或站点坐标。
      </p>
    </details>
  )
}
