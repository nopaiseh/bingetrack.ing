import { TYPE_FILTER_ORDER, TYPE_OPTIONS } from "@/components/search/search-model";
import { buildMediaSearchQuery, readFilters, writeFilters } from "@/lib/api/search-state";
import { isSearchDbMediaType, type SearchDbMediaType } from "@/lib/media-types";

/** 搜索分类标签顺序：与 TYPE_FILTER_ORDER 一致（电影／电视节目／专辑／歌曲／图书）。 */
export const SEARCH_CATEGORY_TABS = TYPE_FILTER_ORDER;

export type SearchCategoryTab = (typeof SEARCH_CATEGORY_TABS)[number];

/** 分类标签中文名；专辑用「专辑」以区别于顶栏「音乐」。 */
export function searchCategoryLabel(type: SearchCategoryTab): string {
  return TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type;
}

/** URL `type=` 恰好对应一个可搜索分类时返回该分类，否则 null（多选／系列／空）。 */
export function readSingleCategoryType(types: readonly string[]): SearchCategoryTab | null {
  const mediaTypes = types.filter((type): type is SearchDbMediaType => isSearchDbMediaType(type));
  if (mediaTypes.length !== 1) return null;
  const only = mediaTypes[0];
  return SEARCH_CATEGORY_TABS.includes(only) ? only : null;
}

/** 计数失败用 null；有结果时取最大，平手按 SEARCH_CATEGORY_TABS 顺序；全空或全失败时取第一个。 */
export function pickDefaultCategoryTab(
  counts: Readonly<Partial<Record<SearchCategoryTab, number | null>>>,
): SearchCategoryTab {
  let best: SearchCategoryTab = SEARCH_CATEGORY_TABS[0];
  let bestCount = -1;
  for (const type of SEARCH_CATEGORY_TABS) {
    const count = counts[type];
    if (typeof count !== "number" || count <= 0) continue;
    if (count > bestCount) {
      best = type;
      bestCount = count;
    }
  }
  return best;
}

/** 生成计数请求键：去掉分页与 type／series，保留 q 与其余筛选。 */
export function categoryCountFilterKey(searchParams: URLSearchParams): string {
  const params = new URLSearchParams(searchParams.toString());
  for (const key of ["page", "type", "series", "limit", "offset"]) params.delete(key);
  return params.toString();
}

/** 为单个分类构造 `limit=1` 的媒体 API 查询（复用现有筛选映射）。 */
export function buildCategoryCountQuery(searchParams: URLSearchParams, type: SearchCategoryTab): string {
  const params = new URLSearchParams(searchParams.toString());
  writeFilters(params, { ...readFilters(params), type: [type] });
  params.delete("page");
  const api = new URLSearchParams(buildMediaSearchQuery(params));
  api.set("limit", "1");
  api.set("offset", "0");
  return api.toString();
}

/**
 * 用当前筛选条件分别请求各类 `total`；`limit=1` 以尽量少拉行。
 * `Promise.allSettled`：任一失败记为 null（界面显示「—」），不影响其余。
 */
export async function fetchSearchCategoryCounts(
  searchParams: URLSearchParams,
  signal?: AbortSignal,
): Promise<Record<SearchCategoryTab, number | null>> {
  const settled = await Promise.allSettled(
    SEARCH_CATEGORY_TABS.map(async (type) => {
      const res = await fetch(`/api/media?${buildCategoryCountQuery(searchParams, type)}`, { signal });
      if (!res.ok) throw new Error(`count ${type} failed: ${res.status}`);
      const json: { total?: number } = await res.json();
      return { type, total: typeof json.total === "number" ? json.total : 0 };
    }),
  );

  const counts = Object.fromEntries(SEARCH_CATEGORY_TABS.map((type) => [type, null])) as Record<
    SearchCategoryTab,
    number | null
  >;
  for (const [index, result] of settled.entries()) {
    const type = SEARCH_CATEGORY_TABS[index]!;
    if (result.status === "fulfilled") counts[type] = result.value.total;
  }
  return counts;
}
