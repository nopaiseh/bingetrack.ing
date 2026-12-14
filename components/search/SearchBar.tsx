"use client";

import { readIsCompactNav } from "@/lib/nav-breakpoint";
import { useSyncExternalStore, type RefObject } from "react";

/** 与 MobileTabBar / 顶部导航同一断点：小于 64 根 em 为紧凑布局。 */
function subscribeNarrow(onChange: () => void) {
  window.addEventListener("resize", onChange);
  const root = document.documentElement;
  const observer = typeof MutationObserver !== "undefined" ? new MutationObserver(onChange) : null;
  observer?.observe(root, { attributes: true, attributeFilter: ["style", "class", "data-nav-layout"] });
  return () => {
    window.removeEventListener("resize", onChange);
    observer?.disconnect();
  };
}

function getNarrow() {
  return readIsCompactNav();
}

/** 搜索词输入框和筛选开关。输入框与按钮同一行，放不下时由 .search-bar-row 换行。 */
export default function SearchBar({
  query,
  onQueryChange,
  onClearQuery,
  inputRef,
  inputTooLong,
  maxLength,
  showAdvanced,
  hasActiveAdvancedFilters,
  onToggleAdvanced,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  onClearQuery: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  inputTooLong: boolean;
  maxLength: number;
  showAdvanced: boolean;
  hasActiveAdvancedFilters: boolean;
  onToggleAdvanced: () => void;
}) {
  // 手机：整块 #search-filter-panel 随开关显隐；桌面：面板常显，#search-filters 才是真正折叠区。
  const isNarrow = useSyncExternalStore(subscribeNarrow, getNarrow, () => false);
  const filterControlsId = isNarrow ? "search-filter-panel" : "search-filters";

  return (
    <div className="search-bar-row group" un-relative="~">
      <div un-flex="1" un-relative="~" un-min="w-0">
        <div
          un-flex="~"
          un-absolute="~"
          un-inset="y-0"
          un-left="0"
          un-z="10"
          un-items="center"
          un-p="l-5"
          un-pointer-events="none"
        >
          <span
            className="i-material-symbols-search-rounded"
            un-inline-block="~"
            un-size="4"
            un-text="fg-subtle"
            un-transition="all"
            un-duration="300"
            un-group-focus-within="text-white"
            aria-hidden="true"
          />
        </div>

        <input
          ref={inputRef}
          aria-label="搜索媒体"
          aria-describedby={inputTooLong ? "search-query-limit" : undefined}
          aria-invalid={inputTooLong}
          value={query}
          onChange={
            /* 将搜索输入框内容写入本地输入状态。 */ (e) => {
              onQueryChange(e.target.value);
            }
          }
          placeholder="搜索电影、电视节目、音乐、图书或人物..."
          className="search-bar-control surface-control"
          un-relative="~"
          un-z="0"
          un-w="full"
          un-p="y-4 l-12 r-12"
          un-text="base white"
          un-border="~ [var(--accent-border)]"
          un-outline="hidden"
          un-transition="all"
          un-duration="300"
          un-placeholder="text-fg-subtle"
        />
        <div
          un-flex="~"
          un-absolute="~"
          un-inset="y-0"
          un-right="0"
          un-z="10"
          un-items="center"
          un-p="r-3"
          un-pointer-events="none"
        >
          {query && (
            <button
              type="button"
              onClick={/* 清空搜索词，后续由防抖逻辑同步到 URL。 */ onClearQuery}
              className="tap-target-expand"
              un-inline-flex="~"
              un-items="center"
              un-justify="center"
              un-text="fg-subtle"
              un-transition="all"
              un-duration="300"
              un-pointer-events="auto"
              un-hover="text-[var(--accent-hover)]"
              aria-label="清除搜索"
            >
              <span className="i-material-symbols-close-rounded" un-inline-block="~" un-size="5" aria-hidden="true" />
            </button>
          )}
        </div>
        {inputTooLong && (
          <div
            id="search-query-limit"
            role="tooltip"
            un-absolute="~"
            un-top="full"
            un-left="0"
            un-z="20"
            un-p="x-3 y-2"
            un-m="t-2"
            un-text="sm red-200"
            un-bg="neutral-900"
            un-border="~ red-400/30"
            un-rounded="lg"
            un-shadow="lg"
          >
            搜索词最多 {maxLength} 个字符，请缩短后再搜索。
          </div>
        )}
      </div>
      <button
        type="button"
        aria-expanded={showAdvanced}
        aria-controls={filterControlsId}
        onClick={/* 手机展开整块筛选面板；桌面展开类型、地区、语言和年份。 */ onToggleAdvanced}
        className={`search-bar-control inline-flex min-h-10 shrink-0 items-center gap-2 px-4 py-2 text-sm font-medium ${
          showAdvanced || hasActiveAdvancedFilters ? "filter-option-active" : "filter-option"
        }`}
      >
        <span className="i-material-symbols-tune-rounded" un-inline-block="~" un-size="4" aria-hidden="true" />
        {showAdvanced ? "收起筛选" : "筛选"}
      </button>
    </div>
  );
}
