import { useState } from 'react'
import type { Mark } from './journey'
import type { Entry } from './journal'
import { discoveries } from './epochs'
import { refs, titleFor } from './evidenceLayers'
import historic from './layers/vicinity.webp'
import west from './layers/west.webp'
const stone =
  'https://wwj.beijing.gov.cn/bjww/resource/cms/article/bjww_362761/515795/2024120516365283697.pdf#page=2'
const routeSource = 'https://www.visitbeijing.com.cn/article/4NJtSTbE45D'
const chart = [
  {
    year: 1791,
    name: '塔院与石刻',
    text: '《北京文物》记述了石佛村发现的乾隆五十六年石刻和塔院界桩。把碑的出土地、碑文提到的地方和香道分别记录，不能用一块碑定出整条路。',
    source: stone,
    code: 'H2b',
    label: '记录历史判断',
  },
  {
    year: 1921,
    name: '两组修路端点',
    text: '已有录文把戒台寺与岢罗屯、石佛村与罗睺岭分列。先核地名与字形，再查它们同今天保存段的关系。两组端点之间暂不补线。',
    code: '1921',
    label: '查看题记卡',
  },
  {
    year: 1923,
    name: '图册的两幅候选图',
    text: '按图名 KIE T’AI SZE、LU KOW K’IAO 与版次查证。原图仍待核验，暂不推断这一年道路的走向。',
    source: refs.atlas,
    code: '1923',
    label: '查看图册卡',
  },
  {
    year: 1957,
    name: '把 Shih-fo 放回山谷',
    text: '1954 年编绘，1957 年初印。这一图幅可对读村落与山口的大致方位，不能按图上符号还原步道宽度。',
    source: 'https://maps.lib.utexas.edu/maps/ams/china/txu-oclc-10552568-nj50-2.jpg',
    image: historic,
    code: 'A1',
    mode: '1957',
    label: '叠加历史图',
  },
  {
    year: 2012,
    name: '四个旧机位',
    text: '从古道东端、摩崖、穿村路段到文保碑，可逐一核对旧照的取景方向。请在本机选择原图，同一地点可以保存多次复拍。',
    code: 'photos',
    label: '打开摄影档案',
  },
  {
    year: 2024,
    name: '卫星影像中的山口',
    text: '10 月 28 日的 Sentinel-2 影像提供山坡、建设用地与谷地线索。把预判的遮挡位置写成问题，再去现场找反例。',
    image: west,
    code: 'A1',
    mode: 'sat',
    label: '打开卫星图',
  },
  {
    year: 2026,
    name: '工程与路面',
    text: '工程复函可用来整理避让与保护要求。现场记录应另写实际看到的材料、断点以及未能观察的段落。',
    source: refs.projectReply,
    code: '2026',
    label: '打开复函卡',
  },
]
const nodes = [
  '卢沟桥',
  '长辛店',
  '东王佐',
  '沙窝',
  '大灰厂',
  '石佛村',
  '戒台寺',
  '罗锅岭',
  '南村',
  '鲁家滩',
  '南辛房',
  '平原村',
  '潭柘寺',
]
const edges = [
  {
    title: '香道沿线',
    list: nodes,
    detail: '按北京旅游网的地名顺序阅读。选择节点可查相邻地名。图中间距相等，不代表实际方向和里程。',
    url: routeSource,
  },
  {
    title: '保存段',
    list: ['石佛村', '戒台寺石牌坊'],
    detail: '资料记述约一公里块石铺砌。石牌坊与戒台寺、文保碑是不同对象，保存段的精确范围待核。',
    url: refs.historical,
  },
  {
    title: '修路录文甲',
    list: ['戒台寺', '岢罗屯'],
    detail: '按项目已有录文保留端点。岢罗屯的写法与今天的地名对应关系需另核。',
  },
  {
    title: '修路录文乙',
    list: ['石佛村', '罗睺岭'],
    detail: '石佛界碑、罗喉岭等异文待原图复核。罗锅岭与罗睺岭暂作不同名称，不自动合并。',
  },
]
type Go = (s: string, mode?: string) => void
export function Roads({
  marks,
  items,
  go,
  draft,
}: {
  marks: Mark[]
  items: Entry[]
  go: Go
  draft: (code: string, text: string) => void
}) {
  const [at, choose] = useState(3),
    [which, source] = useState(0),
    [node, select] = useState('石佛村')
  const row = chart[at],
    net = edges[which]
  const list = discoveries(marks, items)
  return (
    <section className="ax-book nr-roads">
      <div className="ax-row ax-spread">
        <div>
          <span className="nr-meta">京西　/　芦潭古道</span>
          <h2>穿过石佛村</h2>
        </div>
        <div className="ax-row">
          <button className="ax-primary" onClick={() => go('walk')}>
            沿古道行进 ↗
          </button>
          <button onClick={() => go('atlas')}>全国山河</button>
          <button onClick={() => go('photos')}>摄影档案</button>
        </div>
      </div>
      <div className="nr-dates">
        {chart.map((e, i) => (
          <button key={e.year} aria-pressed={at === i} onClick={() => choose(i)}>
            {e.year}
          </button>
        ))}
      </div>
      <input
        aria-label="西山资料年份"
        type="range"
        min={0}
        max={chart.length - 1}
        value={at}
        aria-valuetext={String(row.year)}
        onChange={(e) => choose(+e.target.value)}
      />
      <article className="nr-year">
        <div>
          <div className="nr-meta">材料年份　/　{row.year}</div>
          <h3>{row.name}</h3>
          <p>{row.text}</p>
          <div className="ax-row">
            <button className="ax-primary" onClick={() => go(row.code, row.mode)}>
              {row.label} ↗
            </button>
            {row.source && (
              <a href={row.source} target="_blank" rel="noreferrer">
                查看来源 ↗
              </a>
            )}
          </div>
        </div>
        {row.image ? <img src={row.image} alt={row.name} /> : <b aria-hidden>{row.year}</b>}
      </article>
      <h3>古道关系图</h3>
      <p>这里按来源排列地名。下方各组独立于上方年份，便于跨材料对读。</p>
      <div className="ax-row">
        {edges.map((e, i) => (
          <button
            key={e.title}
            aria-pressed={which === i}
            onClick={() => {
              source(i)
              if (!e.list.includes(node)) select(e.list[0])
            }}
          >
            {e.title}
          </button>
        ))}
      </div>
      <div className="nr-chain">
        {net.list.map((n, i) => (
          <button key={n} aria-pressed={node === n} onClick={() => select(n)}>
            <small>{String(i + 1).padStart(2, '0')}</small>
            {n}
          </button>
        ))}
      </div>
      <div className="nr-origin">
        <h4>
          {node} · {net.title}
        </h4>
        <p>
          {net.detail}{' '}
          {net.url && (
            <a href={net.url} target="_blank" rel="noreferrer">
              原资料 ↗
            </a>
          )}
        </p>
        <div className="ax-row">
          {edges.map((edge, i) => {
            const j = edge.list.indexOf(node)
            if (j < 0) return null
            return (
              <button key={i} onClick={() => source(i)}>
                {edge.title}　{edge.list.slice(Math.max(0, j - 1), j + 2).join(' — ')}
              </button>
            )
          })}
        </div>
        <div className="ax-row">
          <button
            onClick={() => go(which >= 2 ? '1921' : which === 1 ? 'H' : node === '石佛村' ? 'A2' : 'H2b')}
          >
            关联手记 ↗
          </button>
          <button
            onClick={() => draft('H2a', '【' + net.title + ' · ' + node + '】现场可见的路面或边界有哪些？')}
          >
            记录现状
          </button>
          <button onClick={() => go('H2b')}>判断历史延续</button>
        </div>
      </div>
      <div className="ax-row ax-spread">
        <h3>沿途发现</h3>
        <b>
          {list.filter((i) => i.open).length} / {list.length} 已展开
        </b>
      </div>
      <p>
        打开一组中的两个条目，新的比较问题就会出现。进度从浏览和到访历史计算，线上查看不会增加实地到访次数。
      </p>
      <div className="nr-find">
        {list.map((f, i) => (
          <article key={f.name}>
            <div className="nr-meta">
              0{i + 1}　/　{f.open ? '已发现' : f.seen.length + ' / 2'}
            </div>
            <h4>{f.name}</h4>
            <div className="ax-row">
              {f.pair.map((code) => (
                <button key={code} onClick={() => go(code)}>
                  {f.seen.includes(code) ? '✓ ' : ''}
                  {titleFor(code)}
                </button>
              ))}
            </div>
            {f.open && (
              <>
                <p>{f.text}</p>
                <div className="ax-row">
                  <button onClick={() => go(f.target)}>关联手记 · {f.notes} ↗</button>
                  <button onClick={() => draft(f.target, '【' + f.name + '】' + f.text)}>
                    把问题带入草稿
                  </button>
                </div>
              </>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
