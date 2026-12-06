"use client";

import dynamic from "next/dynamic";
import CatalogEmptyState from "@/components/CatalogEmptyState";
import AnimatedNumber from "@/components/AnimatedNumber";
import { PosterRowSkeleton } from "@/components/LoadingSkeletons";
import MediaStatusCard from "@/components/dashboard/MediaStatusCard";
import { getSearchViewAllLink, getStatusSearchLink } from "@/components/dashboard/dashboard-links";
import type { DashboardStats } from "@/components/dashboard/dashboard-stats";
import TopMediaInlineError from "@/components/dashboard/TopMediaInlineError";
import { WATCH_STATUSES } from "@/components/watch-status";
import { formatCompactCount, normalizeCount } from "@/lib/format-compact-count";
import type { MediaCard } from "@/lib/types";

const DistributionTop5Cards = dynamic(() => import("@/components/dashboard/DistributionTop5Cards"), {
  loading: () => <div un-min="h-60" un-bg="white/5" un-rounded="2xl" un-animate="pulse" />,
});

const MediaRow = dynamic(() => import("@/components/MediaRow"), {
  loading: () => <PosterRowSkeleton />,
});

type MusicBookKind = "music" | "books";

/** 音乐或图书标签：状态卡、平均评分、分布，以及专辑／图书精选横排。 */
export default function MusicBookCategoryPanel({
  stats,
  kind,
  selectedYear,
  isTopMediaLoading,
  topMediaError = null,
  onRetryTopMedia,
  allTimeItems,
  yearItems,
}: {
  stats: DashboardStats;
  kind: MusicBookKind;
  selectedYear: string;
  isTopMediaLoading: boolean;
  topMediaError?: string | null;
  onRetryTopMedia?: () => void;
  allTimeItems: MediaCard[];
  yearItems: MediaCard[];
}) {
  const yearLabel = selectedYear === "All Time" ? "全时段" : selectedYear;
  const isMusic = kind === "music";
  const panelKey = isMusic ? "music" : "books";
  const categoryName = isMusic ? "音乐" : "图书";
  // 音乐面板抬头与首页 intro 一致：按曲目数；图书仍按本数。状态卡仍按专辑／图书计。
  const total = isMusic ? stats.totalTracks : stats.totalBooks;
  const unit = isMusic ? "首" : "本";
  const avgRating = isMusic ? stats.avgAlbumsRating : stats.avgBooksRating;
  const avgRatingPercent = isMusic ? stats.avgAlbumsRatingPercent : stats.avgBooksRatingPercent;
  const distribution = isMusic ? stats.albumDistribution : stats.bookDistribution;
  const hasRating = avgRating != null && Number.isFinite(avgRating);
  const empty = total <= 0;
  const showTrackProgress = isMusic && stats.totalTracks > 0;
  const mediaType = isMusic ? ("album" as const) : ("book" as const);
  const searchType = mediaType;
  const allTimeTitle = isMusic ? "专辑精选" : "图书精选";
  const featuredItems = selectedYear === "All Time" ? allTimeItems : yearItems;
  const exactTotal = normalizeCount(total);
  const compactTotal = formatCompactCount(exactTotal);

  return (
    <div
      id={`dashboard-panel-${panelKey}`}
      role="tabpanel"
      aria-labelledby={`dashboard-tab-${panelKey}`}
      un-flex="~ col"
      un-gap="4"
      un-animate="fade-in"
      un-md="gap-6"
    >
      {empty ? (
        <CatalogEmptyState
          title={isMusic ? "暂无收听记录" : "暂无阅读记录"}
          description={
            isMusic
              ? "这一年还没有收录专辑。收录后会在这里展示收听进度、评分与分布。"
              : "这一年还没有收录图书。收录后会在这里展示阅读进度、评分与分布。"
          }
        />
      ) : (
        <>
          <div un-grid="~ cols-1" un-gap="4" un-md="grid-cols-2 gap-6" un-lg="grid-cols-4">
            <div
              className="surface-card"
              un-flex="~ col"
              un-justify="center"
              un-col="span-1"
              un-p="4"
              un-rounded="2xl"
              un-sm="p-5"
              un-lg="col-span-3 p-6"
            >
              <div un-flex="~" un-items="center" un-justify="between" un-m="b-4" un-text="fg-secondary">
                <h3 un-text="lg" un-font="semibold">
                  {yearLabel} {categoryName} {isMusic ? "收听进度" : "阅读进度"}
                </h3>
                <p un-text="xs fg-muted" un-font="mono" un-sm="text-sm">
                  共{" "}
                  <span title={String(exactTotal)} aria-label={String(exactTotal)}>
                    {compactTotal}
                  </span>{" "}
                  {unit}
                </p>
              </div>

              {isMusic ? (
                <div un-grid="~ cols-2" un-gap="3" un-sm="gap-4">
                  <MediaStatusCard
                    title="已听"
                    icon="i-material-symbols-check-circle-outline-rounded"
                    toneClass={WATCH_STATUSES.watched.textClass}
                    count={stats.listenedAlbums}
                    unit="张"
                    href={getStatusSearchLink("album", "watched", selectedYear)}
                  />
                  <MediaStatusCard
                    title="想听"
                    icon="i-material-symbols-bookmark-outline-rounded"
                    toneClass={WATCH_STATUSES.want_to_watch.textClass}
                    count={stats.wantAlbums}
                    unit="张"
                    href={getStatusSearchLink("album", "want_to_watch", selectedYear)}
                  />
                </div>
              ) : (
                <div un-grid="~ cols-3" un-gap="2.5" un-sm="gap-4">
                  <MediaStatusCard
                    title="已读"
                    icon="i-material-symbols-check-circle-outline-rounded"
                    toneClass={WATCH_STATUSES.watched.textClass}
                    count={stats.readBooks}
                    unit="本"
                    href={getStatusSearchLink("book", "watched", selectedYear)}
                  />
                  <MediaStatusCard
                    title="在读"
                    icon="i-material-symbols-menu-book-outline-rounded"
                    toneClass={WATCH_STATUSES.in_progress.textClass}
                    count={stats.readingBooks}
                    unit="本"
                    href={getStatusSearchLink("book", "in_progress", selectedYear)}
                  />
                  <MediaStatusCard
                    title="想读"
                    icon="i-material-symbols-bookmark-outline-rounded"
                    toneClass={WATCH_STATUSES.want_to_watch.textClass}
                    count={stats.wantBooks}
                    unit="本"
                    href={getStatusSearchLink("book", "want_to_watch", selectedYear)}
                  />
                </div>
              )}

              {showTrackProgress ? (
                <div un-flex="~ col" un-gap="2" un-m="t-5">
                  <div un-flex="~" un-items="center" un-justify="between" un-text="xs fg-secondary" un-font="medium">
                    <span>曲目收听进度</span>
                    <span un-text="fg" un-font="mono">
                      {stats.listenedTracks} / {stats.totalTracks} 首 · {stats.tracksPercent}%
                    </span>
                  </div>
                  <div
                    className="progress-track"
                    un-overflow="hidden"
                    un-w="full"
                    un-h="2"
                    un-rounded="full"
                    role="progressbar"
                    aria-label={`已听 ${stats.listenedTracks} 首，共 ${stats.totalTracks} 首`}
                    aria-valuenow={stats.tracksPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="progress-fill"
                      un-h="full"
                      un-rounded="full"
                      style={{
                        width: `${stats.tracksPercent}%`,
                        transition: "width 1s cubic-bezier(0.4, 0, 0.2, 1)",
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <div
              className="surface-card"
              un-flex="~ col"
              un-justify="center"
              un-col="span-1"
              un-p="4"
              un-rounded="2xl"
              un-sm="p-5"
              un-lg="p-6"
            >
              <div un-flex="~" un-items="center" un-justify="between" un-m="b-4" un-text="fg-secondary">
                <h3 un-text="lg" un-font="semibold">
                  平均{categoryName}评分
                </h3>
              </div>
              <div>
                {hasRating ? (
                  <>
                    <div un-flex="~" un-items="baseline" un-gap="2" un-m="b-2">
                      <span un-text="4xl white" un-font="mono">
                        <AnimatedNumber value={avgRating} decimals={1} />
                      </span>
                      <span un-text="sm fg-secondary" un-font="medium">
                        / 10
                      </span>
                    </div>
                    <div className="progress-track" un-overflow="hidden" un-w="full" un-h="2" un-rounded="full">
                      <div
                        className="progress-fill"
                        un-h="full"
                        un-rounded="full"
                        style={{
                          width: `${Number.isFinite(avgRatingPercent) ? avgRatingPercent : 0}%`,
                          transition: "width 1s cubic-bezier(0.4, 0, 0.2, 1)",
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <p un-text="2xl fg-muted" un-font="medium" un-sm="text-3xl">
                    暂无评分
                  </p>
                )}
              </div>
            </div>
          </div>

          <DistributionTop5Cards distribution={distribution} regionTitle="产地分布 Top 5" />

          <div className="section-stack" un-m="t-4">
            {isTopMediaLoading ? (
              <PosterRowSkeleton />
            ) : topMediaError && onRetryTopMedia ? (
              <TopMediaInlineError message={topMediaError} onRetry={onRetryTopMedia} />
            ) : (
              <MediaRow
                title={selectedYear === "All Time" ? allTimeTitle : `${selectedYear} 年度精选`}
                items={featuredItems}
                viewAllLink={getSearchViewAllLink(searchType, selectedYear)}
                type={mediaType}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
