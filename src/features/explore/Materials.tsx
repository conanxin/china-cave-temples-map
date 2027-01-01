import { type Cave, sourceURL } from './caveAdapter'
import { type Pilot, distance, links, refNames, refs, fieldFor, steps, titleFor } from './evidenceLayers'
import { period } from './epochs'
import { Photos } from './PhotoPair'

type Go = (s: string) => void
export function Reading({ code, cave, pilot, go }: { code: string; cave?: Cave; pilot?: Pilot; go: Go }) {
  const era = cave ? period(cave) : undefined
  const card = fieldFor(code)
  const urls = pilot?.urls ?? refs
  const point = cave?.points.find((p) => p.markerLabel === code)
  const next = steps[cave?.code ?? code] ?? ['05', 'A1']
  const status = card
    ? code.startsWith('A')
      ? code < 'A4'
        ? '旧照记录'
        : '拟设 · 未测'
      : code.startsWith('H2')
        ? '待判断'
        : '资料卡'
    : !cave?.points.length
      ? '待定位'
      : point?.subpointId
        ? '组成点'
        : cave.subpoints?.length
          ? '遗址群'
          : '已核位置'
  return (
    <>
      <div className="ax-meta">
        {code}　/　{status}
      </div>
      <h2>{titleFor(code)}</h2>
      {card && (
        <>
          <h3>{card[2]}</h3>
          <p>{card[3]}</p>
          <div className="ax-row ax-links">
            {(links[code] ?? (code < 'A4' ? ['legacy', 'form'] : ['form']))
              .filter((k) => urls[k])
              .map((k) => (
                <a key={k} href={urls[k]} target="_blank" rel="noreferrer">
                  {refNames[k]} ↗
                </a>
              ))}
          </div>
          {/^A[0-3]$/.test(code) && <Photos code={code} key={code} />}
        </>
      )}
      {cave && (
        <>
          <p>{[cave.province, cave.prefecture, cave.county].filter(Boolean).join(' · ')}</p>
          <small>
            {era?.label}
            {era?.url && (
              <>
                {' '}
                ·{' '}
                <a href={era.url} target="_blank" rel="noreferrer">
                  {era.source} ↗
                </a>
              </>
            )}
            　/　{cave.points.length} 个核验点
          </small>
          {cave.subpoints?.length ? (
            <div className="ax-row ax-members">
              {[cave.code, ...cave.subpoints.map((p) => cave.code + p.codeSuffix)].map((s) => (
                <button key={s} onClick={() => go(s)} aria-pressed={s === code}>
                  {s} {s === cave.code ? '全组' : titleFor(s)}
                </button>
              ))}
            </div>
          ) : null}
          <p>
            {point?.source ??
              (cave.points.length
                ? '本组分别记录组成点，不补画中心点。'
                : '本条暂无核验位置。保留上一视野，未使用行政中心代替。')}
          </p>
          <div className="ax-row ax-links">
            <a href={sourceURL} target="_blank" rel="noreferrer">
              名录原文 · {cave.code} ↗
            </a>
            {urls[cave.code] && (
              <a href={urls[cave.code]} target="_blank" rel="noreferrer">
                Notion 档案 ↗
              </a>
            )}
          </div>
        </>
      )}
      <div className="ax-next">
        <div className="ax-sub">接着看</div>
        {next.map((s) => {
          const cross = !!fieldFor(s) !== !!card
          return (
            <button key={s} onClick={() => go(s)}>
              <span>
                {s}　{titleFor(s)}
              </span>
              <small>{cross ? '方法对照' : '相关材料'} →</small>
            </button>
          )
        })}
      </div>
    </>
  )
}
export function Evidence({ code, cave, pilot, go }: { code: string; cave?: Cave; pilot?: Pilot; go: Go }) {
  const pins = pilot?.pins
  const p = pins?.find((p) => p.code === code)
  const ds = pins?.slice(1).map((b, i) => Math.round(distance(pins[i], b)))
  if (cave)
    return (
      <div className="ax-evidence">
        <div className="ax-sub">位置依据　/　{cave.code}</div>
        <p>
          {cave.subpoints?.find((s) => s.id === cave.points.find((pt) => pt.markerLabel === code)?.subpointId)
            ?.verificationNote ??
            cave.verificationNote ??
            cave.notes ??
            (cave.points.length ? '查看组成点，分别核对位置来源。' : '仍缺可核验的位置依据。')}
        </p>
        {cave.spatialExtents?.map((e) => (
          <details key={e.id}>
            <summary>
              {e.geometryStatus === 'verified' ? '研究范围' : '仅文字'} · {e.label}
            </summary>
            <p>{e.description}</p>
            {e.sourceUrl ? (
              <a target="_blank" rel="noreferrer" href={e.sourceUrl}>
                {e.source} ↗
              </a>
            ) : (
              <small>{e.source}</small>
            )}
          </details>
        ))}
      </div>
    )
  return (
    <div className="ax-evidence">
      {code === '1921' ? (
        <>
          <div className="ax-sub">1921　/　两组端点 · 录文待核图版</div>
          <div className="ax-pair">
            <b>甲　戒台寺、岢罗屯</b>
            <b>乙　石佛村、罗睺岭</b>
          </div>
        </>
      ) : code === '1923' ? (
        <>
          <div className="ax-sub">1923　/　Bouillard 图册</div>
          <p>
            KIE T’AI SZE　·　LU KOW K’IAO
            <br />
            仅有目录线索，图版、图例、版次与控制点待核。
          </p>
        </>
      ) : code === '2026' ? (
        <>
          <div className="ax-sub">2026　/　文件与调查计划</div>
          <p>分别核查工程要求、施工痕迹与可见铺装。四个旧机位尚缺本轮标准复拍。</p>
        </>
      ) : code === 'H' || code === 'M' || code.startsWith('H2') ? (
        <>
          <div className="ax-sub">两个空间对象　/　共线关系待查</div>
          <div className="ax-pair">
            <button onClick={() => go('H')}>
              H　古道保存段
              <br />
              <strong>约 1 km</strong>
            </button>
            <button onClick={() => go('M')}>
              M　现代绿道
              <br />
              <strong>约 2.935 km</strong>
            </button>
          </div>
          <small>H2a 记录现状差异，H2b 单独评估历史延续。</small>
        </>
      ) : (
        <>
          <div className="ax-sub">
            {p
              ? code + '　/　2012 旧照机位 · 原始精度未知'
              : code >= 'A4'
                ? code + '　/　拟设点 · 暂无位置'
                : '尚未载入私人机位'}
          </div>
          {p && (
            <p className="ax-coords">
              {p.lat.toFixed(6)}° N　 {p.lng.toFixed(6)}° E
            </p>
          )}
          {ds && (
            <>
              <div className="ax-dist">
                {ds.map((v, i) => (
                  <button key={i} onClick={() => go('A' + (i + 1))} aria-pressed={code === 'A' + i}>
                    <small>
                      A{i} 与 A{i + 1}
                    </small>
                    <strong>
                      {v} <em>m</em>
                    </strong>
                  </button>
                ))}
              </div>
              <small>
                三段直线相加约 {ds.reduce((a, b) => a + b).toLocaleString('en-US')} 米。最西端为 A3
                文保碑机位，A4 石牌坊仍待定位。距离不作导航。
              </small>
            </>
          )}
        </>
      )}
    </div>
  )
}
