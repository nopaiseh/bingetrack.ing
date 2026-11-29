"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import {
  SEARCH_CATEGORY_TABS,
  searchCategoryLabel,
  type SearchCategoryTab,
} from "@/components/search/search-category-tabs";

/** 按分类查看搜索结果的标签栏：横向可滚动、方向键切换、空分类禁用。 */
export default function SearchCategoryTabs({
  selected,
  counts,
  countsReady,
  onSelect,
  autoPicked,
}: {
  selected: SearchCategoryTab | null;
  counts: Readonly<Partial<Record<SearchCategoryTab, number | null>>> | null;
  /** 当前筛选的计数是否已对齐；未对齐时显示「…」避免挂旧数字。 */
  countsReady: boolean;
  onSelect: (type: SearchCategoryTab) => void;
  /** 无 ?type= 时由计数自动选中最佳分类后提示一句。 */
  autoPicked?: boolean;
}) {
  const tablistRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<SearchCategoryTab, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (!selected) return;
    const activeButton = tabRefs.current[selected];
    const list = tablistRef.current;
    if (!activeButton || !list) return;
    const listRect = list.getBoundingClientRect();
    const tabRect = activeButton.getBoundingClientRect();
    if (tabRect.left < listRect.left || tabRect.right > listRect.right) {
      activeButton.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
    }
  }, [selected, counts, countsReady]);

  /** 仅在可选（非空）标签间移动；Home／End 跳到两端可选标签。 */
  function onTabListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const key = event.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;

    const selectable = SEARCH_CATEGORY_TABS.filter((type) => {
      const count = countsReady ? counts?.[type] : undefined;
      if (type === selected) return true;
      return count !== 0;
    });
    if (selectable.length === 0) return;

    event.preventDefault();
    const currentIndex = selected ? selectable.indexOf(selected) : 0;
    let nextIndex = currentIndex < 0 ? 0 : currentIndex;
    if (key === "ArrowLeft") nextIndex = (currentIndex - 1 + selectable.length) % selectable.length;
    if (key === "ArrowRight") nextIndex = (currentIndex + 1) % selectable.length;
    if (key === "Home") nextIndex = 0;
    if (key === "End") nextIndex = selectable.length - 1;

    const nextTab = selectable[nextIndex] ?? selected;
    if (!nextTab) return;
    onSelect(nextTab);
    tabRefs.current[nextTab]?.focus();
  }

  return (
    <div className="mt-4">
      <div
        ref={tablistRef}
        className="max-w-full overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="按分类查看搜索结果"
        onKeyDown={onTabListKeyDown}
      >
        <div className="flex w-max min-w-full items-center gap-2 py-0.5">
          {SEARCH_CATEGORY_TABS.map((type) => {
            const count = countsReady ? counts?.[type] : undefined;
            const countLabel = !countsReady || count === undefined ? "…" : count === null ? "—" : String(count);
            const isSelected = selected === type;
            const isEmpty = countsReady && count === 0;
            const disabled = Boolean(isEmpty && !isSelected);
            return (
              <button
                key={type}
                ref={(node) => {
                  tabRefs.current[type] = node;
                }}
                type="button"
                role="tab"
                id={`search-tab-${type}`}
                aria-controls={isSelected ? `search-panel-${type}` : undefined}
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                disabled={disabled}
                onClick={() => {
                  if (!disabled) onSelect(type);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-sm transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-40 ${
                  isSelected ? "filter-option-active" : "filter-option"
                }`}
              >
                {searchCategoryLabel(type)}
                <span className="font-mono text-xs opacity-80" aria-hidden="true">
                  {countLabel}
                </span>
                <span className="sr-only">，{countLabel === "—" ? "计数不可用" : `${countLabel} 条`}</span>
              </button>
            );
          })}
        </div>
      </div>
      {autoPicked ? <p className="mt-2 text-xs text-fg-muted">已为你打开匹配最好的分类。空分类不可选。</p> : null}
    </div>
  );
}
