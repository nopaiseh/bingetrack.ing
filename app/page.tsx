import HomeDashboard from "@/app/HomeDashboard";
import type { ContinueListeningCard } from "@/components/ContinueListeningRail";
import type { ContinueWatchingCard } from "@/components/ContinueWatchingRail";
import type { CurrentlyReadingCard } from "@/components/CurrentlyReadingRail";
import type { ContinueListeningItem, ContinueWatchingItem, CurrentlyReadingItem } from "@/lib/continue-watching";
import {
  getCachedHomeContinue,
  getCachedHomeTopMediaServer,
  getCachedReleaseYearStats,
  getCachedMediaDistributionsServer,
  getCachedUpcomingReleasesServer,
} from "@/lib/functions/cached-media";
import { getCachedListenedSongStats, getCachedReadBookStats } from "@/lib/functions/dashboard-supplement-repo";
import { enrichDashboardSummary } from "@/lib/functions/dashboard-supplement";
import { buildMediaDistributions } from "@/lib/functions/media-distributions";
import { loadSettledSections } from "@/lib/functions/page-data";
import { TOP_MEDIA_LIMIT } from "@/lib/api/media-params";
import { sgtDateKey } from "@/lib/upcoming";
import type { MediaCard, Summary, UpcomingRelease } from "@/lib/types";
import type { Metadata } from "next";
import { buildWebsiteJsonLd } from "@/lib/seo/page";
import { serializeJsonLd } from "@/lib/seo/media";

// 规范地址只写在本页。根布局的 metadata 会合并进所有子路由，未单独声明的页面会因此继承首页地址。
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// 首页仍是静态 ISR。倒计时天数按新加坡日历日计算，24 小时会让“今天”在午夜后陈旧一整天，
// 因此页面重新验证缩短到 1 小时（3600 必须是字面量，Next.js 才能静态分析）。
// 过期后的第一次请求仍可能拿到旧页面（stale-while-revalidate），下一次即为新的一天。
// 榜单、分布、即将上映候选池和继续看仍走数据缓存；保存时 media:lists 标签失效刷新。
export const revalidate = 3600;

const EMPTY_DISTRIBUTIONS = buildMediaDistributions([]);
const EMPTY_CARDS: MediaCard[] = [];
const EMPTY_SUMMARY: Summary[] = [];
const EMPTY_UPCOMING: UpcomingRelease[] = [];
const EMPTY_HOME_TOP = {
  movie: EMPTY_CARDS,
  tv_show: EMPTY_CARDS,
  album: EMPTY_CARDS,
  book: EMPTY_CARDS,
};
const EMPTY_CONTINUE = {
  watching: [] as ContinueWatchingCard[],
  listening: [] as ContinueListeningCard[],
  reading: [] as CurrentlyReadingCard[],
};

/**
 * 丢掉 lastWatchedAt。该字段目前是上映日，不是观看时间，不能交给界面。
 */
function continueWatchingCards(items: readonly ContinueWatchingItem[]): ContinueWatchingCard[] {
  return items.map((item) => ({
    showId: item.showId,
    title: item.title,
    posterPath: item.posterPath,
    href: item.href,
    nextEpisode: item.nextEpisode,
    seasonProgress: item.seasonProgress,
  }));
}

/** 丢掉 latestWatchedTrackReleaseAt（曲目上映日排序键，不是收听时间），只把展示字段交给界面。 */
function continueListeningCards(items: readonly ContinueListeningItem[]): ContinueListeningCard[] {
  return items.map((item) => ({
    albumId: item.albumId,
    title: item.title,
    posterPath: item.posterPath,
    href: item.href,
    trackProgress: item.trackProgress,
  }));
}

/** 丢掉 releaseAt 排序键，只把展示字段交给界面。 */
function currentlyReadingCards(items: readonly CurrentlyReadingItem[]): CurrentlyReadingCard[] {
  return items.map((item) => ({
    bookId: item.bookId,
    title: item.title,
    posterPath: item.posterPath,
    href: item.href,
    authors: item.authors,
  }));
}

/** 有限并发读取年度统计、合并榜单、分布、即将上映和继续；单块失败时降级该块，不拖垮整页。 */
export default async function HomePage() {
  const [summary, homeTop, distributions, upcoming, continueBlocks, songStats, bookStats] = await loadSettledSections(
    "home",
    [
      { label: "release year stats", load: () => getCachedReleaseYearStats(), fallback: EMPTY_SUMMARY },
      {
        label: "top media",
        load: async () => (await getCachedHomeTopMediaServer(TOP_MEDIA_LIMIT)) ?? EMPTY_HOME_TOP,
        fallback: EMPTY_HOME_TOP,
      },
      {
        label: "distributions",
        load: () => getCachedMediaDistributionsServer(),
        fallback: EMPTY_DISTRIBUTIONS,
      },
      { label: "upcoming", load: () => getCachedUpcomingReleasesServer(), fallback: EMPTY_UPCOMING },
      {
        label: "continue",
        load: async () => {
          const homeContinue = await getCachedHomeContinue();
          return {
            watching: continueWatchingCards(homeContinue.watching),
            listening: continueListeningCards(homeContinue.listening),
            reading: currentlyReadingCards(homeContinue.reading ?? []),
          };
        },
        fallback: EMPTY_CONTINUE,
      },
      { label: "listened song stats", load: getCachedListenedSongStats, fallback: null },
      { label: "read book pages", load: getCachedReadBookStats, fallback: null },
    ],
  );

  const now = new Date();

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildWebsiteJsonLd()) }} />
      <HomeDashboard
        summary={enrichDashboardSummary(summary, songStats, bookStats)}
        topMovies={homeTop.movie}
        topSeries={homeTop.tv_show}
        topAlbums={homeTop.album}
        topBooks={homeTop.book}
        distributions={distributions}
        upcoming={upcoming}
        continueWatching={continueBlocks.watching}
        continueListening={continueBlocks.listening}
        currentlyReading={continueBlocks.reading}
        renderedOn={sgtDateKey(now)}
      />
    </div>
  );
}
