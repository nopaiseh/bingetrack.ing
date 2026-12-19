import { formatRuntime } from "@/lib/format-runtime";
import type { Summary } from "@/lib/types";
import type { DashboardStats } from "./dashboard-stats";

const YEAR_LIMIT = 6;

/** 保留真实发行年份统计，绝不把作品年份当成消费日期或把缺失年份补成零。 */
export function recentRuntimeYears(summary: readonly Summary[], selectedYear: string) {
  const endYear = selectedYear === "All Time" ? Infinity : Number(selectedYear);
  return summary
    .filter((row) => /^\d{4}$/.test(String(row.release_year)) && Number(row.release_year) <= endYear)
    .filter((row) => Number.isFinite(Number(row.total_watched_runtime)) && row.total_watched_runtime != null)
    .map((row) => ({
      year: String(row.release_year),
      minutes: Math.max(0, Math.round(Number(row.total_watched_runtime))),
    }))
    .sort((a, b) => Number(a.year) - Number(b.year))
    .slice(-YEAR_LIMIT);
}

function runtimeMinutes(value: number | null | undefined): number | null {
  if (value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
}

/** 总览的时长与评分图表共用首页现有聚合数据；不请求额外接口。 */
export default function DashboardInsights({
  stats,
  summary,
  selectedYear,
}: {
  stats: DashboardStats;
  summary: readonly Summary[];
  selectedYear: string;
}) {
  const years = recentRuntimeYears(summary, selectedYear);
  const maxMinutes = Math.max(1, ...years.map((row) => row.minutes));
  const ratings = [
    { label: "电影", rating: stats.avgMoviesRating },
    { label: "电视节目", rating: stats.avgSeriesRating },
    { label: "专辑", rating: stats.avgAlbumsRating },
    { label: "图书", rating: stats.avgBooksRating },
  ];
  const total = runtimeMinutes(stats.currentYearData?.total_watched_runtime);
  const scope = selectedYear === "All Time" ? "全时段" : selectedYear + " 年";
  return (
    <div className="dashboard-insights">
      <section className="surface-card dashboard-insight-panel" aria-labelledby="dashboard-runtime-title">
        <h2 id="dashboard-runtime-title" un-text="base fg" un-font="semibold">
          已看影视时长
        </h2>
        <p className="dashboard-insight-value" un-font="mono" un-text="fg">
          {total != null ? formatRuntime(total, true) : "暂无数据"}
        </p>
        <p un-text="xs fg-secondary">{scope} · 按已看作品片长统计，不含音乐与阅读。</p>

        <div className="dashboard-insight-chart">
          <h3 un-text="sm fg" un-font="medium">
            发行年份分布
          </h3>
          <p un-text="xs fg-secondary">最多展示最近 {YEAR_LIMIT} 个有记录的发行年份，并非观看日期。</p>
          {years.length ? (
            <ol className="dashboard-chart-list" aria-label="各发行年份已看时长">
              {years.map(({ year, minutes }) => (
                <li key={year} className="dashboard-chart-row" data-selected={year === selectedYear || undefined}>
                  <span un-font="mono" un-text="sm fg-secondary">
                    {year}
                  </span>
                  <span className="dashboard-chart-track" aria-hidden="true">
                    <span className="dashboard-chart-bar" style={{ width: `${(minutes / maxMinutes) * 100}%` }} />
                  </span>
                  <span un-font="mono" un-text="xs fg">
                    {formatRuntime(minutes, true)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p un-text="sm fg-muted" un-p="y-4">
              暂无发行年份时长数据
            </p>
          )}
        </div>
      </section>

      <section className="surface-card dashboard-insight-panel" aria-labelledby="dashboard-rating-title">
        <h2 id="dashboard-rating-title" un-text="base fg" un-font="semibold">
          平均评分对比
        </h2>
        <p un-text="xs fg-secondary">{scope} · 各类别的平均评分（满分 10 分）。</p>
        <ul className="dashboard-rating-list">
          {ratings.map(({ label, rating }) => {
            const valid = rating != null && Number.isFinite(rating) && rating >= 0 && rating <= 10;
            return (
              <li key={label} className="dashboard-rating-row">
                <div un-flex="~ wrap" un-items="baseline" un-justify="between" un-gap="2">
                  <span un-text="sm fg-secondary">{label}</span>
                  <span un-font="mono" un-text="lg fg">
                    {valid ? rating.toFixed(1) : "暂无评分"}
                  </span>
                </div>
                <span className="dashboard-chart-track" aria-hidden="true">
                  {valid && <span className="dashboard-chart-bar" style={{ width: `${rating * 10}%` }} />}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
