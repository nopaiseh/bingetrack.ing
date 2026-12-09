import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BackLink } from "@/components/MediaBackLink";
import ClampedCopy from "@/components/ClampedCopy";
import SeasonEpisodeBrowser from "@/components/SeasonEpisodeBrowser";
import SeasonTabList from "@/components/SeasonTabList";
import SeasonUnavailable from "@/components/SeasonUnavailable";
import { formatRuntime, parseRuntimeParts } from "@/lib/format-runtime";
import {
  getCachedMediaById,
  getCachedSeasonEpisodes,
  getCachedSeasonNextEpisodeNumber,
  getCachedSeasonsBySeriesId,
} from "@/lib/functions/cached-media";
import { skipFullRouteCacheForDegrade } from "@/lib/functions/cache-degrade";
import { MediaRepositoryError } from "@/lib/functions/media-repo";
import { reportHandledError } from "@/lib/report-error";
import { buildSeasonJsonLd, buildSeasonMetadata, serializeJsonLd } from "@/lib/seo/media";
import { SEASON_EPISODE_PAGE_SIZE } from "@/lib/season-browse";
import type { EpisodeInfo, Media, SeasonEpisodePage, SeasonInfo } from "@/lib/types";

// 单集分页接口单次最多 100 条。结构化数据按这个上限取未筛选升序结果，页数封顶以免异常集数连续查询。
const JSON_LD_EPISODE_PAGE_SIZE = 100;
const JSON_LD_EPISODE_PAGE_LIMIT = 10;

// 默认季页（第 1 页、全部、升序）按需静态生成；保存条目时沿用媒体标签即时失效，不定时重建。
// 不读取 searchParams，否则整页会变成每次请求都动态渲染。分页和筛选留在客户端，地址仍使用原来的查询串。
export const revalidate = false;

/** 构建时不枚举季 ID，季页由首次访问触发按需生成。 */
export function generateStaticParams() {
  return [];
}

/** 并行读取电视节目与季摘要，找到目标季后生成元数据；缺失时返回未找到标题；仓库错误时降级标题。 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; seasonId: string }>;
}): Promise<Metadata> {
  const { id, seasonId } = await params;
  try {
    const [series, seasons] = await Promise.all([getCachedMediaById(id), getCachedSeasonsBySeriesId(id)]);
    const season = seasons.find(/* 按季 ID 查找目标季。 */ (item) => item.id === seasonId);
    if (!series || !season) return { title: "季度未找到" };
    return buildSeasonMetadata(series, season);
  } catch (error) {
    if (error instanceof MediaRepositoryError) {
      reportHandledError("Season metadata failed:", error);
      // 瞬时库超时降级页不能写入 ISR（revalidate=false），否则会长期卡在错误标题。
      await skipFullRouteCacheForDegrade();
      return { title: "暂时无法加载" };
    }
    throw error;
  }
}

/**
 * 读取未筛选、升序的全部单集，供静态页的 TVSeason 使用。
 * 默认第一页已经包含整季时直接复用，不再额外查询。
 */
async function loadEpisodesForJsonLd(
  seriesId: string,
  seasonId: string,
  seasonPage: SeasonEpisodePage,
): Promise<EpisodeInfo[]> {
  const total = seasonPage.season.episodeCount;
  if (seasonPage.episodes.length >= total) return seasonPage.episodes;

  const pageCount = Math.min(JSON_LD_EPISODE_PAGE_LIMIT, Math.max(1, Math.ceil(total / JSON_LD_EPISODE_PAGE_SIZE)));
  const pages = await Promise.all(
    Array.from({ length: pageCount }, (_, index) =>
      getCachedSeasonEpisodes(seriesId, seasonId, index + 1, JSON_LD_EPISODE_PAGE_SIZE, "all", "asc"),
    ),
  );
  const episodes = pages.flatMap(/* 跳过缺失页，保留已取到的单集。 */ (page) => page?.episodes ?? []);
  return episodes.length > 0 ? episodes : seasonPage.episodes;
}

/** 窄屏统计只保留天和小时，省掉空格，避免总时长把整行挤出屏幕。 */
function compactRuntime(runtime: number): string {
  const { days, hours, minutes } = parseRuntimeParts(runtime);
  if (days > 0) return `${days}天${hours > 0 ? `${hours}小时` : ""}`;
  if (hours > 0) return `${hours}小时${minutes > 0 ? `${minutes}分` : ""}`;
  return `${minutes}分钟`;
}

/** 渲染已成功加载的季页主体。 */
function SeasonPageBody({
  id,
  seasonId,
  series,
  seasonData,
  seasons,
  nextEpisodeNumber,
  episodesForJsonLd,
}: {
  id: string;
  seasonId: string;
  series: Media;
  seasonData: SeasonEpisodePage;
  seasons: SeasonInfo[];
  nextEpisodeNumber: number | null;
  episodesForJsonLd: EpisodeInfo[];
}) {
  const watchedPercent =
    seasonData.season.episodeCount > 0
      ? Math.round((seasonData.watchedCount / seasonData.season.episodeCount) * 100)
      : 0;
  const basePath = `/shows/${id}/seasons/${seasonId}`;
  const jsonLd = buildSeasonJsonLd(series, seasonData.season, episodesForJsonLd);

  return (
    <div className="page-top page-bottom" un-text="fg">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <div un-container="~" un-w="full" un-min="w-0" un-max="w-7xl" un-p="x-4" un-m="x-auto" un-sm="px-6" un-lg="px-8">
        <BackLink href={`/shows/${id}`} label={`返回《${series.title}》`} />

        <header
          className="surface-panel"
          un-relative="~"
          un-overflow="hidden"
          un-min="w-0"
          un-p="x-5 t-5 b-6"
          un-m="b-6"
          un-rounded="3xl"
          un-sm="p-6"
          un-lg="p-8"
        >
          <p un-m="b-1.5" un-text="sm [var(--accent-hover)]" un-font="medium" un-tracking="widest">
            {series.title} · 第 {seasonData.season.seasonNumber} 季
          </p>
          <h1
            un-min="w-0"
            un-text="2xl balance transparent"
            un-font="display bold"
            un-tracking="tight"
            un-break="words"
            un-bg="linear-to-b/srgb clip-text"
            un-from="white"
            un-via="white/95"
            un-to="white/75"
            un-sm="text-4xl"
            un-lg="text-5xl"
          >
            {seasonData.season.title}
          </h1>
          <p un-m="t-1.5" un-text="sm fg-subtle">
            {seasonData.season.releaseYearRange ? `${seasonData.season.releaseYearRange} · ` : ""}
            {seasonData.season.episodeCount} 集
          </p>

          <SeasonTabList seriesId={id} seasonId={seasonId} seasons={seasons} />

          {seasonData.season.summary ? (
            <div className={seasons.length > 1 ? "mt-5 min-w-0" : "mt-5 min-w-0 border-t border-white/10 pt-4"}>
              <h2 un-text="sm fg-muted" un-font="semibold" un-tracking="widest">
                本季简介
              </h2>
              <div un-m="t-2">
                <ClampedCopy
                  text={seasonData.season.summary}
                  persistClamp
                  lines={4}
                  fullWidth
                  expandLabel="展开"
                  collapseLabel="收起"
                />
              </div>
            </div>
          ) : null}
        </header>

        <section
          un-flex="~"
          un-items="baseline"
          un-gap="x-3"
          un-overflow="x-auto"
          un-min="w-0"
          un-m="b-6"
          un-text="sm"
          un-whitespace="nowrap"
          un-lg="grid grid-cols-4 gap-3 overflow-visible whitespace-normal"
          aria-label="本季统计"
        >
          {(
            [
              [
                "观看进度",
                "进度",
                `${seasonData.watchedCount} / ${seasonData.season.episodeCount}`,
                `${seasonData.watchedCount}/${seasonData.season.episodeCount}`,
              ],
              ["完成比例", "完成", `${watchedPercent}%`, `${watchedPercent}%`],
              [
                "总时长",
                "时长",
                formatRuntime(seasonData.totalRuntime, true) ?? "0 分钟",
                compactRuntime(seasonData.totalRuntime),
              ],
              [
                "平均评分",
                "评分",
                seasonData.averageRating === null ? "—" : seasonData.averageRating.toFixed(1),
                seasonData.averageRating === null ? "—" : seasonData.averageRating.toFixed(1),
              ],
            ] as const
          ).map(
            /* 窄屏用短标签排成一行，宽屏保持四张统计卡片。 */ ([label, shortLabel, value, compactValue]) => (
              <div
                key={label}
                className="lg:surface-muted"
                un-inline-flex="~"
                un-items="baseline"
                un-gap="1.5"
                un-shrink="0"
                un-lg="block rounded-2xl border border-white/10 p-4"
              >
                <p un-text="xs fg-muted">
                  <span un-lg="hidden">{shortLabel}</span>
                  <span un-hidden="~" un-lg="inline">
                    {label}
                  </span>
                </p>
                <p un-text="sm white" un-font="mono" un-lg="mt-2 text-xl">
                  <span un-lg="hidden">{compactValue}</span>
                  <span un-hidden="~" un-lg="inline">
                    {value}
                  </span>
                </p>
              </div>
            ),
          )}
        </section>

        <SeasonEpisodeBrowser
          basePath={basePath}
          seriesId={id}
          seasonId={seasonId}
          initialEpisodes={seasonData.episodes}
          initialTotal={seasonData.total}
          initialNextEpisodeNumber={nextEpisodeNumber}
        />
      </div>
    </div>
  );
}

type SeasonPageData = {
  series: Media;
  seasonData: SeasonEpisodePage;
  seasons: SeasonInfo[];
  nextEpisodeNumber: number | null;
  episodesForJsonLd: EpisodeInfo[];
};

type SeasonPageLoad =
  { ok: true; data: SeasonPageData } | { ok: false; seriesTitle: string | null; error: MediaRepositoryError };

/** 加载季页所需数据；仓库错误时带回已拿到的节目标题供降级页使用。 */
async function loadSeasonPageData(id: string, seasonId: string): Promise<SeasonPageLoad> {
  let seriesTitle: string | null = null;
  try {
    // 四路并行；节目摘要先落 title，其它查询超时仍可供降级页返回链接。
    const seriesPromise = getCachedMediaById(id).then((series) => {
      seriesTitle = series?.title ?? null;
      return series;
    });
    const [series, seasonData, seasons, nextEpisodeNumber] = await Promise.all([
      seriesPromise,
      getCachedSeasonEpisodes(id, seasonId, 1, SEASON_EPISODE_PAGE_SIZE, "all", "asc"),
      getCachedSeasonsBySeriesId(id),
      getCachedSeasonNextEpisodeNumber(id, seasonId),
    ]);

    if (!series || !seasonData) notFound();

    // 结构化数据来自静态默认页的未筛选单集。客户端改分页或筛选时不会改写这段脚本。
    const episodesForJsonLd = await loadEpisodesForJsonLd(id, seasonId, seasonData);
    return { ok: true, data: { series, seasonData, seasons, nextEpisodeNumber, episodesForJsonLd } };
  } catch (error) {
    if (error instanceof MediaRepositoryError) {
      return { ok: false, seriesTitle, error };
    }
    throw error;
  }
}

/** 加载默认单集页、季摘要和相邻季；MediaRepositoryError 时渲染降级页，避免 500。 */
export default async function SeasonPage({ params }: { params: Promise<{ id: string; seasonId: string }> }) {
  const { id, seasonId } = await params;
  const loaded = await loadSeasonPageData(id, seasonId);

  if (!loaded.ok) {
    reportHandledError("Season page failed:", loaded.error);
    // 瞬时库超时降级页不能写入 ISR（revalidate=false），否则会长期卡在错误页。
    await skipFullRouteCacheForDegrade();
    return <SeasonUnavailable seriesId={id} seriesTitle={loaded.seriesTitle} />;
  }

  const { series, seasonData, seasons, nextEpisodeNumber, episodesForJsonLd } = loaded.data;
  return (
    <SeasonPageBody
      id={id}
      seasonId={seasonId}
      series={series}
      seasonData={seasonData}
      seasons={seasons}
      nextEpisodeNumber={nextEpisodeNumber}
      episodesForJsonLd={episodesForJsonLd}
    />
  );
}
