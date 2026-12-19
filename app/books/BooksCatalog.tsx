import CatalogEmptyState from "@/components/CatalogEmptyState";
import CatalogStatGrid from "@/components/CatalogStatGrid";
import MediaRow from "@/components/MediaRow";
import type { MediaCard } from "@/lib/types";

export type BookCatalogStats = {
  total: number;
  reading: number;
  read: number;
  want: number;
};

/** 图书目录：统计卡与在读／已读／想读横向分区（与电影／电视同构，无筛选标签）。 */
export default function BooksCatalog({
  reading,
  read,
  want,
  stats,
}: {
  reading: MediaCard[];
  read: MediaCard[];
  want: MediaCard[];
  stats: BookCatalogStats | null;
}) {
  const readingItems = reading ?? [];
  const readItems = read ?? [];
  const wantItems = want ?? [];
  const unavailable = stats == null;
  const isEmpty = unavailable
    ? readingItems.length + readItems.length + wantItems.length === 0
    : (stats.total ?? 0) === 0;

  const statItems = [
    { label: "图书总数量", value: unavailable ? null : stats.total || 0, href: "/search?type=book" },
    { label: "读过的书", value: unavailable ? null : stats.read || 0, href: "/search?type=book&status=watched" },
    { label: "在读的书", value: unavailable ? null : stats.reading || 0, href: "/search?type=book&status=in_progress" },
    { label: "想读的书", value: unavailable ? null : stats.want || 0, href: "/search?type=book&status=want_to_watch" },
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
        <h1 un-sr-only="~">图书</h1>
        <CatalogStatGrid items={statItems} showZero />

        {isEmpty ? (
          <CatalogEmptyState
            title="还没有图书"
            description="录入作品后，在读、读过与想读会显示在这里。"
            ctaHref="/search?type=book"
            ctaLabel="去搜索"
          />
        ) : (
          <div className="section-stack">
            <MediaRow
              title="在读"
              items={readingItems}
              eagerCount={2}
              viewAllLink="/search?type=book&status=in_progress"
              type="book"
              hideStatusBadge
            />
            <MediaRow
              title="我已读"
              items={readItems}
              eagerCount={readingItems.length ? 0 : 2}
              viewAllLink="/search?type=book&status=watched"
              type="book"
              hideStatusBadge
            />
            <MediaRow
              title="我想读"
              items={wantItems}
              eagerCount={readingItems.length || readItems.length ? 0 : 2}
              viewAllLink="/search?type=book&status=want_to_watch"
              type="book"
              hideStatusBadge
            />
          </div>
        )}
      </div>
    </div>
  );
}
