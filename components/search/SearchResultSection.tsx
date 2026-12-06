"use client";

import { SearchMediaCard, SearchMediaCardSkeleton } from "@/components/SearchMediaCard";
import SearchEmptyState from "@/components/search/SearchEmptyState";
import { sortCaption } from "@/components/search/search-model";
import type { SearchCategoryTab } from "@/components/search/search-category-tabs";
import { PAGE_SIZE, type SearchFilters } from "@/lib/api/search-state";
import { MEDIA_TYPE_DEFINITIONS } from "@/lib/media-types";
import { SEARCH_ABOVE_FOLD_COUNT } from "@/lib/poster-image-sizes";
import type { MediaCard } from "@/lib/types";
import { pageNumbers } from "@/lib/pagination";

/** 结果说明、错误、统一比例卡片网格和分页。加载中且尚无卡片时铺满占位。 */
export default function SearchResultSection({
  filters,
  category,
  mediaItems,
  total,
  page,
  totalPages,
  isLoading,
  requestError,
  queryTooLong,
  rangeLabel,
  returnHref,
  canResetSearch,
  urlQuery,
  onRetry,
  onReset,
  onSuggest,
  onPage,
}: {
  filters: SearchFilters;
  category: SearchCategoryTab | null;
  mediaItems: MediaCard[];
  total: number;
  page: number;
  totalPages: number;
  isLoading: boolean;
  requestError: string | null;
  queryTooLong: boolean;
  rangeLabel: string | null;
  returnHref: string;
  canResetSearch: boolean;
  urlQuery: string;
  onRetry: () => void;
  onReset: () => void;
  onSuggest: (partial: Partial<Pick<SearchFilters, "type" | "status">>) => void;
  onPage: (page: number) => void;
}) {
  const coverAspect = category ? MEDIA_TYPE_DEFINITIONS[category].coverAspect : "2/3";
  const panelId = category ? `search-panel-${category}` : "search-panel";
  const tabId = category ? `search-tab-${category}` : undefined;

  return (
    <div id={panelId} role="tabpanel" aria-labelledby={tabId} un-m="t-2">
      {(mediaItems.length > 0 || (isLoading && !requestError)) && (
        <div un-flex="~ wrap" un-items="baseline" un-justify="between" un-gap="2" un-m="b-4" un-text="sm fg-muted">
          <p>{sortCaption(filters.sort?.[0] || "date_desc")}</p>
          {rangeLabel ? <p un-font="mono">{rangeLabel}</p> : null}
        </div>
      )}

      {requestError && (
        <div
          role="alert"
          un-p="x-4 y-3"
          un-m="b-6"
          un-text="sm red-200"
          un-bg="red-500/10"
          un-border="~ red-400/30"
          un-rounded="xl"
        >
          {requestError}
          {!queryTooLong && (
            <button
              type="button"
              un-m="l-3"
              un-underline="~"
              un-underline-offset="4"
              onClick={/* 清除已完成的查询键，重新请求当前搜索条件。 */ onRetry}
            >
              重试
            </button>
          )}
        </div>
      )}

      <div
        className={`relative grid grid-cols-2 items-start gap-x-[var(--card-gap)] gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 ${
          isLoading && mediaItems.length === 0 ? "min-h-128" : ""
        }`}
        aria-busy={isLoading}
      >
        {isLoading && mediaItems.length === 0 ? (
          [...Array(PAGE_SIZE)].map(
            /* 为首轮搜索加载生成一张占位卡片。 */ (_, i) => (
              <SearchMediaCardSkeleton key={`loading-initial-${i}`} coverAspect={coverAspect} />
            ),
          )
        ) : requestError ? null : mediaItems.length > 0 ? (
          mediaItems.map(
            /* 首屏 preload／eager；其余 defer 到接近视口再设 src。 */ (item, index) => (
              <SearchMediaCard
                key={`${item.dbType ?? "media"}-${item.id}`}
                item={item}
                returnHref={returnHref}
                preload={index === 0}
                eager={index < SEARCH_ABOVE_FOLD_COUNT}
                deferPoster={index >= SEARCH_ABOVE_FOLD_COUNT}
              />
            ),
          )
        ) : total === 0 ? (
          <SearchEmptyState query={urlQuery} canReset={canResetSearch} onReset={onReset} onSuggest={onSuggest} />
        ) : null}
      </div>

      {totalPages > 1 && !isLoading && (
        <nav un-flex="~ wrap" un-items="center" un-justify="center" un-gap="2" un-m="t-10" aria-label="搜索结果分页">
          <button
            onClick={/* 返回上一页搜索结果。 */ () => onPage(page - 1)}
            disabled={page === 1}
            className="surface-control"
            un-p="2.5"
            un-text="fg-secondary"
            un-rounded="xl"
            un-transition="all"
            un-hover="text-white"
            un-disabled="pointer-events-none opacity-30"
            aria-label="上一页"
          >
            <span
              className="i-material-symbols-chevron-left-rounded"
              un-inline-block="~"
              un-size="4"
              aria-hidden="true"
            />
          </button>
          {pageNumbers(page, totalPages).map(
            /* 将页码窗口中的一页渲染为分页按钮。 */ (pageNumber) => (
              <button
                key={pageNumber}
                onClick={/* 跳转到点击的结果页。 */ () => onPage(pageNumber)}
                aria-current={pageNumber === page ? "page" : undefined}
                className={`min-w-10 rounded-xl px-3 py-2 text-center text-sm transition-all ${pageNumber === page ? "filter-option-active shadow-md" : "surface-muted border border-white/10 text-fg-secondary hover:bg-white/10 hover:text-white"}`}
              >
                {pageNumber}
              </button>
            ),
          )}
          <button
            onClick={/* 前往下一页搜索结果。 */ () => onPage(page + 1)}
            disabled={page === totalPages}
            className="surface-control"
            un-p="2.5"
            un-text="fg-secondary"
            un-rounded="xl"
            un-transition="all"
            un-hover="text-white"
            un-disabled="pointer-events-none opacity-30"
            aria-label="下一页"
          >
            <span
              className="i-material-symbols-chevron-right-rounded"
              un-inline-block="~"
              un-size="4"
              aria-hidden="true"
            />
          </button>
        </nav>
      )}
    </div>
  );
}
