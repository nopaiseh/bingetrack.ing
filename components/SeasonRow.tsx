import Link from "next/link";
import type { SeasonInfo } from "@/lib/types";
import { seasonListLabel } from "@/lib/season-label";
import SectionHeader from "@/components/SectionHeader";
import { WatchStatusBadge, type WatchStatusId } from "@/components/watch-status";

/** 已看完、看过一部分、还没看；徽标只吃数据库枚举，未看单独渲染。 */
function seasonWatchStatus(season: SeasonInfo): WatchStatusId | "unwatched" {
  if (season.episodeCount > 0 && season.watchedEpisodeCount >= season.episodeCount) return "watched";
  if (season.watchedEpisodeCount > 0) return "watching";
  return "unwatched";
}

/** 有观看记录时写出进度，否则只写集数。 */
function episodeCountLabel(season: SeasonInfo): string {
  if (season.watchedEpisodeCount > 0) return `${season.watchedEpisodeCount}/${season.episodeCount} 集`;
  return `${season.episodeCount} 集`;
}

/** 把年份范围里的连字符收成短横线；没有年份时不占位。 */
function yearLabel(season: SeasonInfo): string | null {
  const year = season.releaseYearRange?.trim();
  return year ? year.replace(/\s*-\s*/g, "–") : null;
}

/** 纯文字季行：季序号、统一季名、原标题、年份、集数和观看进度。 */
function SeasonListItem({ seriesId, season }: { seriesId: string; season: SeasonInfo }) {
  const label = seasonListLabel(season);
  const watchStatus = seasonWatchStatus(season);
  const year = yearLabel(season);
  const started = season.watchedEpisodeCount > 0;
  const percent =
    season.episodeCount > 0 ? Math.min(100, Math.round((season.watchedEpisodeCount / season.episodeCount) * 100)) : 0;
  return (
    <Link
      href={`/shows/${seriesId}/seasons/${season.id}`}
      un-grid="~ cols-[auto_minmax(0,1fr)]"
      un-items="start"
      un-gap="x-3 y-2.5"
      un-p="x-3.5 y-4"
      un-transition="colors"
      un-sm="grid-cols-[auto_minmax(0,1fr)_auto] gap-x-5 px-6 py-5"
      un-hover="bg-white/[0.04]"
    >
      <div
        className={`font-mono text-[30px] font-light leading-none tracking-[-0.04em] sm:min-w-[76px] sm:pt-0.5 sm:text-right sm:text-[44px] ${started ? "text-[var(--accent-hover)]" : "text-fg-subtle"}`}
      >
        {season.seasonNumber}
      </div>
      <div un-min="w-0">
        <h3 un-text="base fg" un-font="bold" un-leading="snug" un-break="words" un-sm="text-[17px]">
          {label.title}
        </h3>
        {label.subtitle ? (
          <p className="text-[12.5px]" un-m="t-0.5" un-text="fg-subtle" un-leading="snug" un-break="words">
            {label.subtitle}
          </p>
        ) : null}
        <p
          className="text-[12.5px]"
          un-flex="~ wrap"
          un-items="center"
          un-gap="x-3.5 y-1"
          un-m="t-2"
          un-text="fg-muted"
        >
          {year ? <span>{year}</span> : null}
          {year ? (
            <span aria-hidden="true" un-text="white/25">
              ·
            </span>
          ) : null}
          <span>{episodeCountLabel(season)}</span>
        </p>
        {season.episodeCount > 0 ? (
          <div
            className="progress-track"
            un-overflow="hidden"
            un-h="1"
            un-m="t-2.5"
            un-rounded="full"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${label.title}观看进度`}
          >
            <div className="progress-fill" un-h="full" style={{ width: `${percent}%` }} />
          </div>
        ) : null}
      </div>
      <div un-justify="self-start" un-col="start-2" un-sm="col-start-3 row-start-1 self-start">
        {watchStatus === "unwatched" ? (
          <span
            un-inline-flex="~"
            un-items="center"
            un-gap="1.5"
            un-shrink="0"
            un-p="x-2.5 y-1"
            un-text="xs fg-muted"
            un-font="medium"
            un-whitespace="nowrap"
            un-bg="[var(--surface-2)]"
            un-border="~ [var(--border)]"
            un-rounded="full"
          >
            未看
          </span>
        ) : (
          <WatchStatusBadge status={watchStatus} className="px-2.5 py-1" />
        )}
      </div>
    </Link>
  );
}

/** 电视节目详情里的季列表。用文字行代替同一张海报的季卡片，方便直接比较季名和进度。 */
export default function SeasonRow({ seriesId, seasons }: { seriesId: string; seasons: SeasonInfo[] }) {
  return (
    <div className="section-top">
      <SectionHeader title="季度列表" meta={seasons.length > 0 ? `共 ${seasons.length} 季` : undefined} />
      {seasons.length === 0 ? (
        <div
          className="surface-muted"
          un-p="x-6 y-10"
          un-text="center sm fg-muted"
          un-border="~ white/10"
          un-rounded="xl"
        >
          暂无季集数据
        </div>
      ) : (
        <section
          className="surface-card"
          un-overflow="hidden"
          un-divide="y white/[0.07]"
          un-rounded="[20px]"
          aria-label="季度列表"
        >
          {seasons.map((season) => (
            <SeasonListItem key={season.id} seriesId={seriesId} season={season} />
          ))}
        </section>
      )}
    </div>
  );
}
