import ShowsCatalog from "./ShowsCatalog";
import { getCachedShowStats } from "@/lib/functions/cached-media";
import { fetchMediaCardsServer } from "@/lib/functions/media-repo";
import { loadSettledSections } from "@/lib/functions/page-data";
import type { MediaCard } from "@/lib/types";
import { buildPageSocialMetadata } from "@/lib/seo/page";

export const metadata = {
  ...buildPageSocialMetadata("电视节目", "浏览已看、在看与想看的电视节目记录。", "/shows"),
  alternates: { canonical: "/shows" },
};

// 目录的即将上映数量按当天日期计算，保留每天重建一次；统计挂 media:lists，保存时按标签失效。
export const revalidate = 86400;

const DEFAULT_SERIES_STATS = { total: 0, watched: 0, watching: 0, want: 0, upcoming: 0 };
const EMPTY_CARDS: MediaCard[] = [];

/** 并行读取电视节目统计与已看、在看、想看卡片；单块失败时降级该块，不拖垮整页。 */
export default async function SeriesPage() {
  const [fetchedStats, watchedRes, watchingRes, wantRes] = await loadSettledSections("series page", [
    {
      label: "stats",
      load: async () => {
        const stats = await getCachedShowStats();
        return {
          total: stats.total,
          watched: stats.watched,
          watching: stats.watching,
          want: stats.want,
          upcoming: stats.upcoming,
        };
      },
      fallback: DEFAULT_SERIES_STATS,
    },
    {
      label: "watched cards",
      load: () =>
        fetchMediaCardsServer({ type: "tv_show", status: "watched", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
    {
      label: "watching cards",
      load: () =>
        fetchMediaCardsServer({ type: "tv_show", status: "watching", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
    {
      label: "want cards",
      load: () =>
        fetchMediaCardsServer({ type: "tv_show", status: "want_to_watch", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
  ]);

  return <ShowsCatalog watched={watchedRes} want={wantRes} watching={watchingRes} stats={fetchedStats} />;
}
