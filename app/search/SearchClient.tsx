"use client";

import { useState, useEffect, Suspense, useCallback, useMemo, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { MediaCard } from "@/lib/types";
import { MAX_SEARCH_QUERY_LENGTH } from "@/lib/api/search-limits";
import type { SearchOptions } from "@/lib/functions/search-options";
import {
  PAGE_SIZE,
  readFilters,
  writeFilters,
  readSearchPage,
  buildMediaSearchQuery,
  type SearchFilters,
} from "@/lib/api/search-state";
import ActiveFilterBar from "@/components/search/ActiveFilterBar";
import SearchBar from "@/components/search/SearchBar";
import SearchCategoryTabs from "@/components/search/SearchCategoryTabs";
import SearchFilterPanel from "@/components/search/SearchFilterPanel";
import SearchResultSection from "@/components/search/SearchResultSection";
import SearchScrollTop from "@/components/search/SearchScrollTop";
import {
  categoryCountFilterKey,
  fetchSearchCategoryCounts,
  readSingleCategoryType,
  resolveCategoryAfterCounts,
  SEARCH_REQUEST_DEBOUNCE_MS,
  searchKeyWithoutPagination,
  unavailableCategoryCounts,
  withCategoryType,
  type SearchCategoryTab,
} from "@/components/search/search-category-tabs";
import {
  countActiveFilters,
  EMPTY_FILTERS,
  resultRange,
  resultsCountLabel,
  resultsHeading,
} from "@/components/search/search-model";
import { scrollBehavior } from "@/lib/scroll-behavior";
import SearchLoading from "./loading";

type SearchProps = {
  initialOptions: SearchOptions;
  initialResult: { rows: MediaCard[]; total: number; key: string; error: string | null };
  /** 服务端已解析的分类（URL 无合法单一 type 时由服务端选定）。 */
  initialCategory: SearchCategoryTab;
  initialAutoPicked: boolean;
  initialCounts: Record<SearchCategoryTab, number | null>;
};

/** 以 URL 为筛选和分页状态来源，复用服务端首屏结果，并管理搜索、防抖请求和交互界面。 */
function SearchContent({
  initialOptions,
  initialResult,
  initialCategory,
  initialAutoPicked,
  initialCounts,
}: SearchProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();
  const latestSearchParamsRef = useRef(searchParamsString);
  const selectedCategoryRef = useRef(initialCategory);
  // 输入防抖提交 URL 后，请求层对同一次键变化跳过二次防抖，避免 300ms + 300ms 双重延迟；
  // 筛选按钮连点不写入这两个 ref，仍保留 300ms 请求防抖以保护限流额度。
  const immediateCountKeyRef = useRef<string | null>(null);
  const immediateApiQueryRef = useRef<string | null>(null);
  // 保存最新 URL 参数，供延迟执行的搜索回调读取。
  useEffect(() => {
    latestSearchParamsRef.current = searchParamsString;
  }, [searchParamsString]);
  const urlQuery = searchParams.get("q") || "";
  const returnHref = searchParams.size > 0 ? `${pathname}?${searchParamsString}` : pathname;

  const [query, setQuery] = useState(urlQuery);
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery);

  if (urlQuery !== prevUrlQuery) {
    setPrevUrlQuery(urlQuery);
    setQuery(urlQuery);
  }

  const filters = useMemo(
    /** 按当前 URL 参数计算筛选状态，参数未变时复用结果。 */
    () => readFilters(new URLSearchParams(searchParamsString)),
    [searchParamsString],
  );

  const urlCategory = readSingleCategoryType(filters.type);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const initialCountKey = categoryCountFilterKey(new URLSearchParams(searchParamsString));
  const [categoryCounts, setCategoryCounts] = useState(initialCounts);
  const [countsKey, setCountsKey] = useState(initialCountKey);
  const [autoPickedHint, setAutoPickedHint] = useState(initialAutoPicked);
  const countFilterKey = categoryCountFilterKey(new URLSearchParams(searchParamsString));
  const countsReady = countsKey === countFilterKey;
  // URL 无 type 时：计数就绪则按最新结果重选；否则沿用上一次展示的分类，避免闪回首屏默认类。
  const [fallbackCategory, setFallbackCategory] = useState(initialCategory);
  const selectedCategory =
    urlCategory ?? (countsReady ? resolveCategoryAfterCounts(null, categoryCounts) : fallbackCategory);
  if (selectedCategory !== fallbackCategory) {
    setFallbackCategory(selectedCategory);
  }
  useEffect(() => {
    selectedCategoryRef.current = selectedCategory;
  }, [selectedCategory]);
  // 地址无 type 且已按计数自动选类时打开提示（避免只在 effect 里 setState）。
  if (!urlCategory && countsReady && !autoPickedHint) {
    setAutoPickedHint(true);
  }

  // 有效查询：URL 无合法 type 时用当前选中分类补齐；自动选类时会清掉 page，与服务端首屏一致。
  const effectiveSearchParams = useMemo(() => {
    const params = new URLSearchParams(searchParamsString);
    if (readSingleCategoryType(readFilters(params).type)) return params;
    return withCategoryType(params, selectedCategory);
  }, [searchParamsString, selectedCategory]);
  // 无 type 时 effective 已清 page，故分页 UI 与结果都按第 1 页，避免 /search?page=2 显示页码 2 却渲染第 1 页数据。
  const page = readSearchPage(effectiveSearchParams);
  const apiQuery = buildMediaSearchQuery(effectiveSearchParams);

  const {
    genres: genreOptions,
    regions: regionOptions,
    languages: languageOptions,
    years: yearOptions,
  } = initialOptions;

  const [result, setResult] = useState(initialResult);
  const { rows: mediaItems, total } = result;
  const inputTooLong = query.trim().length > MAX_SEARCH_QUERY_LENGTH;
  const queryTooLong = urlQuery.trim().length > MAX_SEARCH_QUERY_LENGTH;
  const staleResult = result.key !== apiQuery;
  const isLoading = !queryTooLong && staleResult;
  const requestError = queryTooLong ? null : isLoading ? null : result.error;
  const [showScrollTop, setShowScrollTop] = useState(false);
  const resultsRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const filterPanelRef = useRef<HTMLDivElement>(null);

  // 写入目标页码并省略第一页参数，按需要新增或替换浏览器历史记录。
  const updatePage = useCallback(
    (nextPage: number, replace = false) => {
      const params = new URLSearchParams(searchParams.toString());
      if (nextPage > 1) params.set("page", String(nextPage));
      else params.delete("page");
      const href = params.size > 0 ? `${pathname}?${params.toString()}` : pathname;
      if (replace) window.history.replaceState(null, "", href);
      else window.history.pushState(null, "", href);
    },
    [pathname, searchParams],
  );

  // 根据新筛选状态重写 URL，并删除页码以从第一页重新搜索。
  const setFilters = useCallback(
    (update: SearchFilters | ((previous: SearchFilters) => SearchFilters)) => {
      const nextFilters = typeof update === "function" ? update(filters) : update;
      const params = new URLSearchParams(searchParams.toString());
      writeFilters(params, nextFilters);
      params.delete("page");
      const href = params.size > 0 ? `${pathname}?${params.toString()}` : pathname;
      window.history.replaceState(null, "", href);
    },
    [filters, pathname, searchParams],
  );

  /** 切换分类标签：写入单一 type、重置页码，并清除自动选中提示。 */
  const selectCategory = useCallback(
    (type: SearchCategoryTab) => {
      setAutoPickedHint(false);
      setFilters((prev) => ({ ...prev, type: [type] }));
    },
    [setFilters],
  );

  // 地址尚无 type 且计数已就绪时，写入按最新计数选出的分类（含首屏与「即将上映」等清空 type 的场景）。
  useEffect(() => {
    if (urlCategory || !countsReady) return;
    const picked = resolveCategoryAfterCounts(null, categoryCounts);
    const params = withCategoryType(new URLSearchParams(searchParamsString), picked);
    const href = params.size > 0 ? `${pathname}?${params.toString()}` : pathname;
    if (params.toString() !== searchParamsString) {
      window.history.replaceState(null, "", href);
    }
  }, [categoryCounts, countsReady, pathname, searchParamsString, urlCategory]);

  // 无 type 等待／写入自动选类时也显示提示；有 type 后沿用 state（含服务端 initialAutoPicked）。
  const showAutoPickedHint = autoPickedHint || (!urlCategory && countsReady);

  // 输入词与 URL 不一致时安排 300 毫秒防抖更新；恢复历史 URL 时不重置页码。
  useEffect(() => {
    // 从历史 URL 恢复搜索时保留页码；只有输入变化才在防抖结束后回到第一页。
    if (inputTooLong || query.trim() === urlQuery.trim()) return;
    const typedQuery = query.trim();
    // 将最新输入合并到当前 URL，清除旧页码，且只在参数改变时替换地址。
    const timeoutId = window.setTimeout(() => {
      const currentParams = latestSearchParamsRef.current;
      const currentUrlQuery = new URLSearchParams(currentParams).get("q")?.trim() || "";
      // 地址已与本次输入对齐（例如历史恢复已写入 q）时，不再回写或清页码。
      if (typedQuery === currentUrlQuery) return;
      const params = new URLSearchParams(currentParams);
      if (typedQuery) params.set("q", typedQuery);
      else params.delete("q");
      params.delete("page");
      const href = params.size > 0 ? `${pathname}?${params.toString()}` : pathname;
      if (params.toString() !== currentParams) {
        immediateCountKeyRef.current = categoryCountFilterKey(params);
        const effective = readSingleCategoryType(readFilters(params).type)
          ? params
          : withCategoryType(params, selectedCategoryRef.current);
        immediateApiQueryRef.current = buildMediaSearchQuery(effective);
        window.history.replaceState(null, "", href);
      }
    }, SEARCH_REQUEST_DEBOUNCE_MS);
    // 清除尚未触发的防抖计时器。
    return () => window.clearTimeout(timeoutId);
  }, [pathname, query, urlQuery, inputTooLong]);

  // 导航栏在搜索页隐藏自己的输入框，⌘K 与 / 改为聚焦页内搜索框。
  useEffect(() => {
    const onFocusSearch = () => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };
    window.addEventListener("bingetrack:focus-search", onFocusSearch);
    return () => window.removeEventListener("bingetrack:focus-search", onFocusSearch);
  }, []);

  // 监听滚动位置以控制回到顶部按钮，并在清理时移除监听器。
  useEffect(() => {
    /** 滚动超过 500 像素时显示回到顶部按钮。 */
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 500);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    // 移除滚动事件监听，避免组件卸载后继续更新状态。
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  /** 滚动到页面顶部；系统要求减少动态效果时不做平滑动画。 */
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  // 按当前筛选（不含 type／page）一次拉取五类总数（count=only）；失败项显示「—」，不重试 429／57014。
  // 仅在 countFilterKey 变化时防抖／abort；切换分类或翻页不打断进行中的计数请求。
  useEffect(() => {
    if (queryTooLong) return;
    if (countsKey === countFilterKey) return;
    const controller = new AbortController();
    const requestKey = countFilterKey;
    const applyCounts = (next: Record<SearchCategoryTab, number | null>) => {
      if (controller.signal.aborted) return;
      setCategoryCounts(next);
      setCountsKey(requestKey);
      const params = new URLSearchParams(latestSearchParamsRef.current);
      const urlType = readSingleCategoryType(readFilters(params).type);
      // 无 type 时传 null，按新计数重选最多的一类，不回落到首屏 initialCategory。
      const picked = resolveCategoryAfterCounts(urlType, next);
      if (urlType && picked === urlType) return;
      writeFilters(params, { ...readFilters(params), type: [picked] });
      params.delete("page");
      const href = params.size > 0 ? `${pathname}?${params.toString()}` : pathname;
      setAutoPickedHint(!urlType || picked !== urlType);
      window.history.replaceState(null, "", href);
    };
    const runCounts = () => {
      const loadCounts = async () => {
        // 用最新 URL；count=only 会自行去掉 type／page，与 requestKey 对齐。
        const next = await fetchSearchCategoryCounts(
          new URLSearchParams(latestSearchParamsRef.current),
          controller.signal,
        );
        applyCounts(next);
      };
      void loadCounts().catch(() => {
        if (controller.signal.aborted) return;
        applyCounts(unavailableCategoryCounts());
      });
    };
    const skipDebounce = immediateCountKeyRef.current === requestKey;
    if (skipDebounce) {
      immediateCountKeyRef.current = null;
      runCounts();
      return () => {
        controller.abort();
      };
    }
    const timeoutId = window.setTimeout(runCounts, SEARCH_REQUEST_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [countFilterKey, countsKey, pathname, queryTooLong]);

  // 查询键变化时防抖请求新结果；429／其它错误不自动重试，并在筛选再变或卸载时取消旧请求。
  useEffect(() => {
    // 首屏结果与查询一致时不重复请求。
    if (queryTooLong || result.key === apiQuery) return;
    const controller = new AbortController();
    const requestQuery = apiQuery;
    const fetchMedia = async () => {
      try {
        const res = await fetch(`/api/media?${requestQuery}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (res.status === 400) {
          setResult({ rows: [], total: 0, key: requestQuery, error: "搜索条件无效，请检查搜索词和筛选条件。" });
          return;
        }
        if (res.status === 429) {
          setResult({ rows: [], total: 0, key: requestQuery, error: "请求过于频繁，请稍后再试。" });
          return;
        }
        // 503 等不自动重试，交给界面错误态；用户可点「重试」。
        if (!res.ok) throw new Error(`MediaCard request failed with status ${res.status}`);
        const json: { rows?: MediaCard[]; total?: number } = await res.json();
        if (!controller.signal.aborted) {
          setResult({ rows: json.rows ?? [], total: json.total ?? 0, key: requestQuery, error: null });
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Failed to fetch media:", error);
        setResult({ rows: [], total: 0, key: requestQuery, error: "暂时无法加载搜索结果，请稍后重试。" });
      }
    };
    const skipDebounce = immediateApiQueryRef.current === requestQuery;
    if (skipDebounce) {
      immediateApiQueryRef.current = null;
      void fetchMedia();
      return () => {
        controller.abort();
      };
    }
    const timeoutId = window.setTimeout(() => {
      void fetchMedia();
    }, SEARCH_REQUEST_DEBOUNCE_MS);
    // 取消防抖与已过期的媒体搜索请求。
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [apiQuery, result.key, queryTooLong]);

  // 分类／筛选变了才清空网格；仅翻页时保留当前卡片，避免整页骨架闪烁。
  const filterMismatch = searchKeyWithoutPagination(result.key) !== searchKeyWithoutPagination(apiQuery);
  const displayRows = filterMismatch ? [] : mediaItems;
  const displayTotal = filterMismatch ? 0 : total;
  const totalPages = Math.max(1, Math.ceil((filterMismatch ? total : displayTotal) / PAGE_SIZE));
  const stableTotalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  useEffect(
    /* 成功加载后若当前页超出末页，将 URL 替换为最后一个有效页码。 */ () => {
      if (!isLoading && !requestError && page > stableTotalPages) updatePage(stableTotalPages, true);
    },
    [isLoading, requestError, page, stableTotalPages, updatePage],
  );

  /** 切换结果页，并滚动到搜索结果区域；系统要求减少动态效果时不做平滑动画。 */
  const goToPage = (nextPage: number) => {
    updatePage(nextPage);
    resultsRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  };

  const hasActiveFilters = Object.entries(filters).some(
    /* 判断是否存在非排序、非分类筛选；年份只在至少一个端点有值时算启用。 */ ([key, arr]) => {
      if (key === "sort" || key === "type") return false;
      if (key === "year") return arr.length > 0 && (arr[0] !== "" || arr[1] !== "");
      return arr.length > 0;
    },
  );

  const hasActiveAdvancedFilters = Boolean(
    (filters.genre?.length ?? 0) > 0 ||
    (filters.region?.length ?? 0) > 0 ||
    (filters.language?.length ?? 0) > 0 ||
    (filters.year?.length > 0 && (filters.year[0] !== "" || filters.year[1] !== "")),
  );

  const activeFilterCount = countActiveFilters(filters);
  const canResetSearch = activeFilterCount > 0 || urlQuery.trim().length > 0;

  /** 清空搜索词和全部筛选，保留当前分类标签。 */
  const clearSearchConditions = () => {
    setQuery("");
    setFilters({
      ...EMPTY_FILTERS,
      type: [selectedCategory],
    });
  };

  /** 用一个起步方向替换当前关键词和筛选。 */
  const suggestFilters = (partial: Partial<Pick<SearchFilters, "type" | "status">>) => {
    setQuery("");
    setAutoPickedHint(false);
    setFilters({ ...EMPTY_FILTERS, ...partial });
  };

  const resultsPending = isLoading || Boolean(requestError);
  const heading = resultsHeading(urlQuery.trim(), displayTotal, resultsPending);
  const rangeLabel = resultRange(page, resultsPending ? 0 : displayTotal);
  const countLabel = resultsCountLabel(displayTotal, [selectedCategory]);

  return (
    <div
      className="page-top page-bottom"
      un-relative="~"
      un-text="fg"
      un-font="sans"
      un-selection="bg-[var(--accent-soft)] text-white"
    >
      <div un-container="~" un-relative="~" un-z="1" un-max="w-7xl" un-p="x-4" un-m="x-auto" un-sm="px-6" un-lg="px-8">
        <section ref={resultsRef} un-w="full" aria-labelledby="search-results-heading">
          <h1
            id="search-results-heading"
            un-text="balance 3xl fg"
            un-font="semibold"
            un-tracking="tight"
            un-sm="text-4xl"
          >
            {heading}
          </h1>
          <p un-m="t-2" un-text="sm fg-muted">
            {isLoading ? "加载中..." : requestError ? "加载失败" : countLabel}
          </p>

          <div un-m="b-8 t-6">
            <SearchBar
              query={query}
              onQueryChange={setQuery}
              onClearQuery={() => setQuery("")}
              inputRef={searchInputRef}
              inputTooLong={inputTooLong}
              maxLength={MAX_SEARCH_QUERY_LENGTH}
              showAdvanced={showAdvanced}
              hasActiveAdvancedFilters={hasActiveAdvancedFilters}
              onToggleAdvanced={() => setShowAdvanced(!showAdvanced)}
            />
            <SearchFilterPanel
              filters={filters}
              setFilters={setFilters}
              advancedVisible={showAdvanced}
              genreOptions={genreOptions}
              regionOptions={regionOptions}
              languageOptions={languageOptions}
              yearOptions={yearOptions}
              panelRef={filterPanelRef}
            />
            {hasActiveFilters && (
              <ActiveFilterBar
                filters={filters}
                setFilters={setFilters}
                genreOptions={genreOptions}
                regionOptions={regionOptions}
                languageOptions={languageOptions}
              />
            )}
            <SearchCategoryTabs
              selected={selectedCategory}
              counts={categoryCounts}
              countsReady={countsReady}
              onSelect={selectCategory}
              autoPicked={showAutoPickedHint}
            />
          </div>

          <SearchResultSection
            filters={filters}
            category={selectedCategory}
            mediaItems={displayRows}
            total={displayTotal}
            page={page}
            totalPages={isLoading ? 1 : totalPages}
            isLoading={isLoading}
            requestError={requestError}
            queryTooLong={queryTooLong}
            rangeLabel={rangeLabel}
            returnHref={returnHref}
            canResetSearch={canResetSearch}
            urlQuery={urlQuery.trim()}
            onRetry={() => setResult({ ...result, key: "", error: null })}
            onReset={clearSearchConditions}
            onSuggest={suggestFilters}
            onPage={goToPage}
          />
        </section>
      </div>

      <SearchScrollTop visible={showScrollTop} onClick={scrollToTop} />
    </div>
  );
}

/** 为读取 URL 参数的搜索组件提供 Suspense 边界及等待指示器。 */
export default function SearchClient(props: SearchProps) {
  return (
    <Suspense fallback={<SearchLoading />}>
      <SearchContent {...props} />
    </Suspense>
  );
}
