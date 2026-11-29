import AlbumsCatalog from "./AlbumsCatalog";
import { getCachedAlbumStats } from "@/lib/functions/cached-media";
import { fetchMediaCardsServer, type AlbumStats } from "@/lib/functions/media-repo";
import { loadSettledSections } from "@/lib/functions/page-data";
import type { MediaCard } from "@/lib/types";
import { buildPageSocialMetadata } from "@/lib/seo/page";

export const metadata = {
  ...buildPageSocialMetadata("专辑", "浏览已听、在听与想听的专辑记录。", "/albums"),
  alternates: { canonical: "/albums" },
};

// 专辑统计挂 media:lists；保存时按标签失效，不定时重建。
export const revalidate = false;

const EMPTY_STATS: AlbumStats = {
  total: 0,
  watched: 0,
  watching: 0,
  want: 0,
  trackTotal: 0,
};
const EMPTY_CARDS: MediaCard[] = [];

/** 并行读取专辑统计与已听／在听／想听卡片；单块失败时降级该块，不拖垮整页。 */
export default async function AlbumsPage() {
  const [stats, watched, watching, want] = await loadSettledSections("albums page", [
    { label: "stats", load: () => getCachedAlbumStats(), fallback: EMPTY_STATS },
    {
      label: "watched cards",
      load: () => fetchMediaCardsServer({ type: "album", status: "watched", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
    {
      label: "watching cards",
      load: () =>
        fetchMediaCardsServer({ type: "album", status: "watching", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
    {
      label: "want cards",
      load: () =>
        fetchMediaCardsServer({ type: "album", status: "want_to_watch", limit: 10, offset: 0, sort: "date_desc" }),
      fallback: EMPTY_CARDS,
    },
  ]);

  return <AlbumsCatalog watched={watched} watching={watching} want={want} stats={stats} />;
}
