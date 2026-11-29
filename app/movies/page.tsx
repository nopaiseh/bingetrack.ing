import MoviesCatalog from "./MoviesCatalog";
import { getCachedMovieStats } from "@/lib/functions/cached-media";
import { fetchMediaCardsServer } from "@/lib/functions/media-repo";
import { loadSettledSections } from "@/lib/functions/page-data";
import type { MediaCard } from "@/lib/types";
import { buildPageSocialMetadata } from "@/lib/seo/page";

export const metadata = {
  ...buildPageSocialMetadata("电影", "浏览已看、想看与即将上映的电影记录。", "/movies"),
  alternates: { canonical: "/movies" },
};

// 目录的即将上映数量按当天日期计算，保留每天重建一次；统计挂 media:lists，保存时按标签失效。
export const revalidate = 86400;

const DEFAULT_MOVIE_STATS = { total: 0, watched: 0, want: 0, upcoming: 0 };
const EMPTY_CARDS: MediaCard[] = [];

/** 并行读取电影统计及最近的已看、想看卡片；单块失败时降级该块，不拖垮整页。 */
export default async function MoviesPage() {
  const [fetchedStats, watchedRes, wantRes] = await loadSettledSections("movies page", [
    {
      label: "stats",
      load: async () => {
        const stats = await getCachedMovieStats();
        return {
          total: stats.total,
          watched: stats.watched,
          want: stats.want,
          upcoming: stats.upcoming,
        };
      },
      fallback: DEFAULT_MOVIE_STATS,
    },
    {
      label: "watched cards",
      load: () => fetchMediaCardsServer({ type: "movie", status: "watched", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
    {
      label: "want cards",
      load: () =>
        fetchMediaCardsServer({ type: "movie", status: "want_to_watch", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
  ]);

  return <MoviesCatalog watched={watchedRes} want={wantRes} stats={fetchedStats} />;
}
