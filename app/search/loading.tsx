import { SearchMediaCardSkeleton } from "@/components/SearchMediaCard";

/** 用搜索框、筛选区和十二张卡片占位展示搜索页加载状态。 */
export default function SearchLoading() {
  return (
    <div
      className="page-top page-bottom"
      un-container="~"
      un-w="full"
      un-max="w-7xl"
      un-p="x-4"
      un-m="x-auto"
      un-sm="px-6"
      un-lg="px-8"
      aria-busy="true"
      aria-label="正在加载搜索结果"
    >
      <h1 un-sr-only="~">搜索结果</h1>
      <div className="shimmer-wave" un-w="64" un-h="10" un-max="w-full" un-m="b-3" un-rounded="xl" />
      <div className="shimmer-wave" un-w="28" un-h="4" un-m="b-6" un-rounded="md" />
      <div className="search-bar-row" un-m="b-4">
        <div className="search-bar-control shimmer-wave" un-flex="1" un-min="w-0" />
        <div className="search-bar-control shimmer-wave" un-shrink="0" un-w="24" />
      </div>
      <div className="shimmer-wave" un-h="40" un-m="b-8" un-rounded="2xl" />
      <div un-grid="~ cols-2" un-gap="4" un-sm="grid-cols-3" un-lg="grid-cols-4" un-xl="grid-cols-6">
        {Array.from(
          { length: 12 },
          /* 为搜索页生成一张带稳定索引键的卡片骨架。 */ (_, index) => (
            <SearchMediaCardSkeleton key={index} />
          ),
        )}
      </div>
    </div>
  );
}
