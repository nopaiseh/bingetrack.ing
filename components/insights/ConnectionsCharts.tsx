import type { Connections } from "@/lib/functions/taste-connections";

export default function ConnectionsCharts({ result }: { result: Connections }) {
  return (
    <>
      <section className="surface-panel taste-panel" aria-label="人物偏好">
        <h2 un-text="xl fg" un-font="semibold">
          人物偏好
        </h2>
        <p un-text="sm fg-secondary" un-m="t-2">
          每个角色至少有 3 部已完成且有评分的作品，按平均分取前 5 名。
        </p>
        <div className="taste-preferences" un-m="t-4">
          {result.people.map(({ code, label, entries }) => (
            <section key={code} className="surface-card taste-metric">
              <h3 un-text="lg fg" un-font="semibold">
                {label}
              </h3>
              {entries.length ? (
                <ol className="taste-list">
                  {entries.map((entry) => (
                    <li key={entry.id}>
                      <div className="taste-preference-label">
                        <span un-text="fg">
                          {entry.name}
                          {entry.alternateName && <span un-text="sm fg-secondary">（{entry.alternateName}）</span>}
                        </span>
                        <span un-text="sm fg-secondary">
                          {entry.average.toFixed(1)} 分 · {entry.count} 部
                        </span>
                      </div>
                      <div className="taste-track" aria-hidden="true">
                        <span style={{ width: `${entry.average * 10}%` }} />
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p un-text="sm fg-secondary" un-m="t-3">
                  暂无满足样本要求的人物。
                </p>
              )}
            </section>
          ))}
        </div>
      </section>
      <section className="surface-panel taste-panel" aria-label="系列完成进度">
        <h2 un-text="xl fg" un-font="semibold">
          系列完成进度
        </h2>
        <p un-text="sm fg-secondary" un-m="t-2">
          只计算本站已收录的同类作品（至少 2 部），不代表整套系列的实际作品总数。
        </p>
        {result.series.length ? (
          <>
            <p un-text="sm fg-secondary" un-m="t-3">
              共 {result.seriesCount} 个系列，按收录数量展示前 {result.series.length} 个。
            </p>
            <ul className="taste-list">
              {result.series.map((series) => (
                <li key={series.id}>
                  <div className="taste-preference-label">
                    <span un-text="fg">{series.name}</span>
                    <span un-text="sm fg-secondary">
                      已完成 {series.completed}/{series.total} 部 ·{" "}
                      {Math.round((series.completed / series.total) * 100)}%
                    </span>
                  </div>
                  <div className="taste-track" aria-hidden="true">
                    <span style={{ width: `${(series.completed / series.total) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p un-text="sm fg-secondary" un-m="t-3">
            暂无收录两部以上作品的系列。
          </p>
        )}
      </section>
    </>
  );
}
