import CatalogEmptyState from "@/components/CatalogEmptyState";
import CatalogStatGrid from "@/components/CatalogStatGrid";
import MediaRow from "@/components/MediaRow";
import { MediaCatalogProps } from "@/lib/types";

/** 将电视节目统计及已看、在看、想看列表渲染为目录页。 */
export default function ShowsCatalog({ watched, watching, want, stats }: MediaCatalogProps) {
  const watchedItems = watched ?? [];
  const watchingItems = watching ?? [];
  const wantItems = want ?? [];
  const unavailable = stats == null;
  // 以统计总数为准：仅「近期将播出」等计入 total 时，不显示「还没有电视节目」；统计不可用时看卡片是否为空。
  const isEmpty = unavailable
    ? watchedItems.length + watchingItems.length + wantItems.length === 0
    : (stats.total ?? 0) === 0;

  const statItems = [
    { label: "电视节目总数量", value: unavailable ? null : stats.total || 0, href: "/search?type=tv_show" },
    {
      label: "已看的电视节目",
      value: unavailable ? null : stats.watched || 0,
      href: "/search?type=tv_show&status=watched",
    },
    {
      label: "在看的电视节目",
      value: unavailable ? null : stats.watching || 0,
      href: "/search?type=tv_show&status=watching",
    },
    {
      label: "想看的电视节目",
      value: unavailable ? null : stats.want || 0,
      href: "/search?type=tv_show&status=want_to_watch",
    },
    {
      label: "近期将播出",
      value: unavailable ? null : stats.upcoming || 0,
      href: "/search?type=tv_show&status=upcoming&sort=date_asc",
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
        <h1 un-sr-only="~">电视节目</h1>
        <CatalogStatGrid items={statItems} />

        {isEmpty ? (
          <CatalogEmptyState
            title="还没有电视节目"
            description="录入剧集后，已看、在看与想看会显示在这里。"
            ctaHref="/search?type=tv_show"
            ctaLabel="去搜索"
          />
        ) : (
          <div className="section-stack">
            <MediaRow
              title="我已看"
              items={watchedItems}
              eagerCount={2}
              viewAllLink="/search?type=tv_show&status=watched"
              type="tv_show"
              hideStatusBadge
            />
            <MediaRow
              title="我在看"
              items={watchingItems}
              eagerCount={watchedItems.length ? 0 : 2}
              viewAllLink="/search?type=tv_show&status=watching"
              type="tv_show"
              hideStatusBadge
            />
            <MediaRow
              title="我想看"
              items={wantItems}
              eagerCount={watchedItems.length || watchingItems.length ? 0 : 2}
              viewAllLink="/search?type=tv_show&status=want_to_watch"
              type="tv_show"
              hideStatusBadge
            />
          </div>
        )}
      </div>
    </div>
  );
}
