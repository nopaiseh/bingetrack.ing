import CatalogEmptyState from "@/components/CatalogEmptyState";
import CatalogStatGrid from "@/components/CatalogStatGrid";
import MediaRow from "@/components/MediaRow";
import type { MovieRowsData } from "@/lib/functions/media-repo/types";
import { MediaCatalogProps } from "@/lib/types";

type MoviesCatalogProps = MediaCatalogProps & {
  /** 继续看下一部／高分／类型行；缺省或失败降级为空。 */
  movieRows?: MovieRowsData;
};

/** 将电影统计和已看、想看列表渲染为目录页。 */
export default function MoviesCatalog({ watched, want, stats, movieRows }: MoviesCatalogProps) {
  const watchedItems = watched ?? [];
  const wantItems = want ?? [];
  const rows = movieRows ?? { next: [], top: [], genres: [] };
  const unavailable = stats == null;
  // 以统计总数为准：仅「近期将上映」等计入 total 时，不显示「还没有电影」；统计不可用时看卡片是否为空。
  const isEmpty = unavailable ? watchedItems.length + wantItems.length === 0 : (stats.total ?? 0) === 0;

  // 仅第一个非空横滑行预加载（eagerCount=2）；后续行一律 0。
  const rowPresence = [
    rows.next.length > 0,
    watchedItems.length > 0,
    wantItems.length > 0,
    rows.top.length > 0,
    ...rows.genres.map((genre) => genre.items.length > 0),
  ];
  const firstEagerIndex = rowPresence.findIndex(Boolean);
  const eagerAt = (index: number) => (index === firstEagerIndex ? 2 : 0);

  const statItems = [
    { label: "电影总数量", value: unavailable ? null : stats.total || 0, href: "/search?type=movie" },
    { label: "已看的电影", value: unavailable ? null : stats.watched || 0, href: "/search?type=movie&status=watched" },
    {
      label: "想看的电影",
      value: unavailable ? null : stats.want || 0,
      href: "/search?type=movie&status=want_to_watch",
    },
    {
      label: "近期将上映",
      value: unavailable ? null : stats.upcoming || 0,
      href: "/search?type=movie&status=upcoming&sort=date_asc",
    },
  ];

  return (
    <div un-relative="~" un-min="h-[60vh]" un-text="fg">
      <div
        className="page-top page-bottom"
        un-container="~"
        un-relative="~"
        un-z="1"
        un-w="full"
        un-max="w-7xl"
        un-p="x-4"
        un-m="x-auto"
        un-sm="px-6"
        un-lg="px-8"
      >
        <h1 un-sr-only="~">电影</h1>
        <CatalogStatGrid items={statItems} />

        {isEmpty ? (
          <CatalogEmptyState
            title="还没有电影"
            description="录入作品后，已看与想看会显示在这里。"
            ctaHref="/search?type=movie"
            ctaLabel="去搜索"
          />
        ) : (
          <div className="section-stack">
            <MediaRow title="继续看下一部" items={rows.next} eagerCount={eagerAt(0)} type="movie" showSeriesPosition />
            <MediaRow
              title="我已看"
              items={watchedItems}
              eagerCount={eagerAt(1)}
              viewAllLink="/search?type=movie&status=watched"
              type="movie"
              hideStatusBadge
            />
            <MediaRow
              title="我想看"
              items={wantItems}
              eagerCount={eagerAt(2)}
              viewAllLink="/search?type=movie&status=want_to_watch"
              type="movie"
              hideStatusBadge
            />
            <MediaRow
              title="我的高分片"
              items={rows.top}
              eagerCount={eagerAt(3)}
              viewAllLink="/search?type=movie&status=watched&sort=rating_desc"
              type="movie"
              hideStatusBadge
            />
            {rows.genres.map((genre, genreIndex) => (
              <MediaRow
                key={genre.name}
                title={genre.name}
                items={genre.items}
                eagerCount={eagerAt(4 + genreIndex)}
                viewAllLink={`/search?type=movie&genre=${encodeURIComponent(genre.name)}`}
                type="movie"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
