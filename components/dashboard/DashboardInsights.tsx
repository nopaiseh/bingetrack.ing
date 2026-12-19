import { formatRuntime } from "@/lib/format-runtime";
import type { Summary } from "@/lib/types";
import type { DashboardStats } from "./dashboard-stats";

const YEAR_LIMIT = 6;

/** 只展示最近六个有已看片长的发行年份；不把未来未看作品挤进图表。 */
export function recentRuntimeYears(summary: readonly Summary[], selectedYear: string) {
  const endYear = selectedYear === "All Time" ? Infinity : Number(selectedYear);
  return summary
    .filter((row) => /^\d{4}$/.test(String(row.release_year)) && Number(row.release_year) <= endYear)
    .filter((row) => Number.isFinite(Number(row.total_watched_runtime)) && Number(row.total_watched_runtime) > 0)
    .map((row) => ({
      year: String(row.release_year),
      minutes: Math.round(Number(row.total_watched_runtime)),
    }))
    .sort((a, b) => Number(a.year) - Number(b.year))
    .slice(-YEAR_LIMIT);
}

function nonnegative(value: number | null | undefined): number | null {
  if (value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
}

function formatSongSeconds(seconds: number | null): string {
  if (seconds == null) return "暂无数据";
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  if (!minutes) return `${remainder} 秒`;
  return [formatRuntime(minutes, true), remainder ? `${remainder} 秒` : null].filter(Boolean).join(" ");
}

/** 影视片长、歌曲时长和图书页数独立展示，不推算真实消费时间或把不同媒体单位相加。 */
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
  const data = stats.currentYearData;
  const total = nonnegative(data?.total_watched_runtime);
  const songSeconds = nonnegative(data?.listened_track_seconds);
  const bookPages = nonnegative(data?.read_book_pages);
  const scope = selectedYear === "All Time" ? "全时段" : selectedYear + " 年";
  const ratings = [
    { label: "电影", rating: stats.avgMoviesRating },
    { label: "电视节目", rating: stats.avgSeriesRating },
    { label: "歌曲", rating: stats.avgTracksRating, unavailable: data != null && data.track_avg_rating === undefined },
    { label: "图书", rating: stats.avgBooksRating },
  ];
  return (
    <div className="dashboard-insights">
      <section className="surface-card dashboard-insight-panel dashboard-activity-summary" aria-label="完成记录">
        <p un-text="xs fg-secondary">{scope} · 按发行年份</p>
        <div className="dashboard-activity-metrics">
          <div>
            <p un-text="sm fg-secondary">已看片长</p>
            <p className="dashboard-insight-value" un-font="mono" un-text="fg">
              {total != null ? formatRuntime(total, true) : "暂无数据"}
            </p>
            <p un-text="xs fg-muted">影视片长完成率 {stats.runtimePercent}%</p>
          </div>
          <div>
            <p un-text="sm fg-secondary">已听歌曲时长</p>
            <p className="dashboard-insight-value" un-font="mono" un-text="fg">
              {formatSongSeconds(songSeconds)}
            </p>
            {data && (
              <p un-text="xs fg-muted">
                已听 {stats.listenedTracks} 首
                {data.known_track_durations != null && data.known_track_durations < stats.listenedTracks
                  ? ` · ${data.known_track_durations} 首有时长`
                  : ""}
              </p>
            )}
          </div>
          <div>
            <p un-text="sm fg-secondary">已读书籍</p>
            <p className="dashboard-insight-value" un-font="mono" un-text="fg">
              {data ? `${stats.readBooks} 本` : "暂无数据"}
            </p>
            {bookPages != null && stats.readBooks > 0 && (
              <p un-text="xs fg-muted">
                {bookPages} 页
                {data?.known_book_pages != null && data.known_book_pages < stats.readBooks
                  ? ` · ${data.known_book_pages} 本有页数`
                  : ""}
              </p>
            )}
            {data && stats.readBooks > 0 && bookPages == null && (
              <p un-text="xs fg-muted">{data.read_book_pages === undefined ? "页数暂不可用" : "暂无页数统计"}</p>
            )}
          </div>
        </div>
      </section>
      <section className="surface-card dashboard-insight-panel" aria-labelledby="dashboard-runtime-title">
        <h2 id="dashboard-runtime-title" un-text="base fg" un-font="semibold">
          影视片长 · 发行年份分布
        </h2>
        <p un-text="xs fg-secondary">{scope}</p>
        {years.length ? (
          <ol className="dashboard-chart-list" aria-label="各发行年份已看片长">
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
      </section>

      <section className="surface-card dashboard-insight-panel" aria-labelledby="dashboard-rating-title">
        <h2 id="dashboard-rating-title" un-text="base fg" un-font="semibold">
          平均评分对比
        </h2>
        <p un-text="xs fg-secondary">{scope} · 满分 10 分</p>
        <ul className="dashboard-rating-list">
          {ratings.map(({ label, rating, unavailable }) => {
            const valid = rating != null && Number.isFinite(rating) && rating >= 0 && rating <= 10;
            return (
              <li key={label} className="dashboard-rating-row">
                <span un-text="sm fg-secondary">{label}</span>
                {valid ? (
                  <span className="dashboard-chart-track" aria-hidden="true">
                    <span className="dashboard-chart-bar" style={{ width: `${rating * 10}%` }} />
                  </span>
                ) : (
                  <span aria-hidden="true" />
                )}
                <span className="dashboard-rating-number" un-font="mono" un-text="sm fg">
                  {valid ? rating.toFixed(1) : unavailable ? "暂不可用" : "暂无评分"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
