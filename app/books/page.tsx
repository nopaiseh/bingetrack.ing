import BooksCatalog from "./BooksCatalog";
import { getCachedBookStats } from "@/lib/functions/cached-media";
import { fetchMediaCardsServer } from "@/lib/functions/media-repo";
import { loadSettledSections } from "@/lib/functions/page-data";
import type { MediaCard } from "@/lib/types";
import { buildPageSocialMetadata } from "@/lib/seo/page";

export const metadata = {
  ...buildPageSocialMetadata("图书", "浏览在读、读过与想读的图书记录。", "/books"),
  alternates: { canonical: "/books" },
};

// 图书统计挂 media:lists；保存时按标签失效，不定时重建。
export const revalidate = false;

const DEFAULT_STATS = { total: 0, reading: 0, read: 0, want: 0 };
const EMPTY_CARDS: MediaCard[] = [];

/** 并行读取图书统计与在读／读过／想读卡片；单块失败时降级该块，不拖垮整页。 */
export default async function BooksPage() {
  const [stats, reading, read, want] = await loadSettledSections("books page", [
    {
      label: "stats",
      load: async () => {
        const bookStats = await getCachedBookStats();
        return {
          total: bookStats.total,
          reading: bookStats.inProgress,
          read: bookStats.watched,
          want: bookStats.wantToWatch,
        };
      },
      fallback: DEFAULT_STATS,
    },
    {
      label: "reading cards",
      load: () =>
        fetchMediaCardsServer({ type: "book", status: "in_progress", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
    {
      label: "read cards",
      load: () => fetchMediaCardsServer({ type: "book", status: "watched", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
    {
      label: "want cards",
      load: () =>
        fetchMediaCardsServer({ type: "book", status: "want_to_watch", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
  ]);

  return <BooksCatalog reading={reading} read={read} want={want} stats={stats} />;
}