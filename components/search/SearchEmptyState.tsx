"use client";

import type { SearchFilters } from "@/lib/api/search-state";

/** 无结果时给出说明、对比度足够的清除按钮，以及电影 / 电视节目 / 音乐 / 即将上映四个起步方向。 */
export default function SearchEmptyState({
  query,
  canReset,
  onReset,
  onSuggest,
}: {
  query: string;
  canReset: boolean;
  onReset: () => void;
  onSuggest: (partial: Partial<Pick<SearchFilters, "type" | "status">>) => void;
}) {
  return (
    <div
      un-flex="~ col"
      un-items="center"
      un-col="span-full"
      un-p="x-4 y-16"
      un-text="center"
      un-sm="py-24"
      role="status"
    >
      <span
        un-inline-flex="~"
        un-items="center"
        un-justify="center"
        un-size="14"
        un-m="b-5"
        un-text="fg-secondary"
        un-bg="[var(--surface-2)]"
        un-rounded="full"
      >
        <span className="i-material-symbols-search-rounded" un-inline-block="~" un-size="7" aria-hidden="true" />
      </span>
      <p un-text="lg fg" un-font="semibold">
        没有匹配的作品
      </p>
      <p un-max="w-md" un-m="t-2" un-text="sm fg-secondary" un-leading="relaxed">
        {query
          ? "没有与这个关键词匹配的电影、电视节目、音乐、图书或人物。可以换一个词，或清除目前的筛选后再试。"
          : "没有作品符合当前筛选。可搜索电影、电视节目、音乐或图书；也可以放宽条件，或从下面的方向开始。"}
      </p>
      {canReset && (
        <button
          type="button"
          onClick={onReset}
          className="button-accent"
          un-inline-flex="~"
          un-items="center"
          un-gap="2"
          un-min="h-11"
          un-p="x-5 y-2.5"
          un-m="t-6"
          un-text="sm"
          un-font="semibold"
          un-rounded="xl"
        >
          <span
            className="i-material-symbols-filter-alt-off-rounded"
            un-inline-block="~"
            un-size="4"
            aria-hidden="true"
          />
          清除筛选
        </button>
      )}
      <div un-m="t-8">
        <p un-text="sm fg-muted">试试这些</p>
        <div un-flex="~ wrap" un-items="center" un-justify="center" un-gap="2" un-m="t-3">
          <button
            type="button"
            onClick={() => onSuggest({ type: ["movie"] })}
            className="filter-option"
            un-min="h-10"
            un-p="x-4 y-1.5"
            un-text="sm"
            un-rounded="full"
          >
            电影
          </button>
          <button
            type="button"
            onClick={() => onSuggest({ type: ["tv_show"] })}
            className="filter-option"
            un-min="h-10"
            un-p="x-4 y-1.5"
            un-text="sm"
            un-rounded="full"
          >
            电视节目
          </button>
          <button
            type="button"
            onClick={() => onSuggest({ type: ["album"] })}
            className="filter-option"
            un-min="h-10"
            un-p="x-4 y-1.5"
            un-text="sm"
            un-rounded="full"
          >
            音乐
          </button>
          <button
            type="button"
            onClick={() => onSuggest({ status: ["upcoming"] })}
            className="filter-option"
            un-min="h-10"
            un-p="x-4 y-1.5"
            un-text="sm"
            un-rounded="full"
          >
            即将上映
          </button>
        </div>
      </div>
    </div>
  );
}
