import { notFound } from "next/navigation";
import type { Metadata } from "next";
import SearchClient from "./SearchClient";
import {
  fetchSearchCategoryCountsServer,
  pickDefaultCategoryTab,
  readSingleCategoryType,
  withCategoryType,
  type SearchCategoryTab,
} from "@/components/search/search-category-tabs";
import { fetchSearchOptionsServer, hasOnlyKnownTagFilters } from "@/lib/functions/search-options";
import { countCachedMedia, searchCachedMedia } from "@/lib/functions/cached-media";
import { countMediaServer, searchMediaServer } from "@/lib/functions/media-repo";
import { ApiValidationError, parseMediaSearchParams } from "@/lib/api/media-params";
import { buildMediaSearchQuery, hasOnlyKnownFilterValues, readFilters } from "@/lib/api/search-state";
import { reportHandledError } from "@/lib/report-error";
import type { FetchMediaListOptions, MediaCard } from "@/lib/types";

/**
 * 只缓存第一页、无关键词、无年份范围，且类型／地区／语言各至多一个值的查询，对应详情页标签链接等常见入口；取值已在上游核对为现有选项。
 * 带 seriesName 时不走数据缓存（成员集合随编辑变动，且避免与其它系列结果键碰撞以外的额外缓存条目）。
 * 其余组合（翻页、年份、多选）直接查询：页面本身按请求渲染，不缓存不会产生写入，缓存它们反而让每个组合各写一条数据缓存。
 */
function isCacheableSearch(params: FetchMediaListOptions): boolean {
  const single = (value: string | null | undefined) => !value?.includes(",");
  return (
    !params.q &&
    !params.seriesName &&
    !params.offset &&
    !params.startYear &&
    !params.endYear &&
    single(params.genre) &&
    single(params.region) &&
    single(params.language)
  );
}

/** 无参数的 /search 可索引并声明规范地址；带任意查询参数时不收录、允许跟随，且不把这些地址归并到 /search。 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const query = await searchParams;
  const indexable = Object.keys(query).length === 0;
  return {
    robots: { index: indexable, follow: true },
    ...(indexable ? { alternates: { canonical: "/search" } } : {}),
  };
}

/** 分类精确计数（countMediaServer／limit 0）；与列表相同的可缓存条件走 count 缓存，其余（年份／多选等）直查。 */
function loadCategoryCounts(params: URLSearchParams) {
  return fetchSearchCategoryCountsServer(params, async (query) => {
    const parsed = parseMediaSearchParams(new URLSearchParams(query));
    return isCacheableSearch(parsed) ? countCachedMedia(query) : countMediaServer(parsed);
  });
}

async function loadMediaResult(key: string): Promise<{
  rows: MediaCard[];
  total: number;
  key: string;
  error: string | null;
}> {
  try {
    const parsed = parseMediaSearchParams(new URLSearchParams(key));
    const data = isCacheableSearch(parsed) ? await searchCachedMedia(key) : await searchMediaServer(parsed);
    return { ...data, key, error: null };
  } catch (error) {
    const invalid = error instanceof ApiValidationError;
    if (!invalid) reportHandledError("Initial search failed:", error);
    return {
      rows: [],
      total: 0,
      key,
      error: invalid ? "搜索条件无效，请检查搜索词和筛选条件。" : "暂时无法加载搜索结果，请稍后重试。",
    };
  }
}

/**
 * 有合法单一 type：分类计数与列表并行。
 * 无 type：先并行拉 5 类精确计数再选默认类并查列表（无关键词计数可命中缓存）。
 */
async function resolveSearchPage(params: URLSearchParams): Promise<{
  params: URLSearchParams;
  category: SearchCategoryTab;
  autoPicked: boolean;
  counts: Record<SearchCategoryTab, number | null>;
  initialResult: { rows: MediaCard[]; total: number; key: string; error: string | null };
}> {
  const current = readSingleCategoryType(readFilters(params).type);
  const countsPromise = loadCategoryCounts(params);

  if (current) {
    const key = buildMediaSearchQuery(params);
    const [counts, initialResult] = await Promise.all([countsPromise, loadMediaResult(key)]);
    return { params, category: current, autoPicked: false, counts, initialResult };
  }

  const counts = await countsPromise;
  const category = pickDefaultCategoryTab(counts);
  const resolvedParams = withCategoryType(params, category);
  const key = buildMediaSearchQuery(resolvedParams);
  const initialResult = await loadMediaResult(key);
  return { params: resolvedParams, category, autoPicked: true, counts, initialResult };
}

/** 分类、状态、排序或类型／地区／语言含未知值时返回 404；否则将路由参数规范化为查询字符串，校验后读取首屏结果，再传给客户端搜索组件。 */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  if (!hasOnlyKnownFilterValues(params)) notFound();

  const initialOptions = await fetchSearchOptionsServer();
  // notFound() 以抛错实现，须放在下方 try 之外。
  if (
    !hasOnlyKnownTagFilters(
      { genre: params.get("genre"), region: params.get("region"), language: params.get("language") },
      initialOptions,
    )
  )
    notFound();

  const resolved = await resolveSearchPage(params);
  const key = resolved.initialResult.key;

  return (
    <SearchClient
      key={key}
      initialOptions={initialOptions}
      initialResult={resolved.initialResult}
      initialCategory={resolved.category}
      initialAutoPicked={resolved.autoPicked}
      initialCounts={resolved.counts}
    />
  );
}
