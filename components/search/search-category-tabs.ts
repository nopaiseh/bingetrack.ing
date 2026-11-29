import { TYPE_FILTER_ORDER, TYPE_OPTIONS } from "@/components/search/search-model";
import { buildMediaSearchQuery, readFilters, writeFilters } from "@/lib/api/search-state";

/** 搜索分类标签顺序：与 TYPE_FILTER_ORDER 一致（电影／电视节目／专辑／歌曲／图书）。 */
export const SEARCH_CATEGORY_TABS = TYPE_FILTER_ORDER;

export type SearchCategoryTab = (typeof SEARCH_CATEGORY_TABS)[number];

const CATEGORY_TAB_SET = new Set<string>(SEARCH_CATEGORY_TABS);

/** 分类标签中文名；专辑用「专辑」以区别于顶栏「音乐」。 */
export function searchCategoryLabel(type: SearchCategoryTab): string {
  return TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type;
}

/**
 * URL `type=` 必须恰好一个分类标签值才算选中；多值、混入 series、或非法值一律视为无 type。
 * （例如 `movie,series` 不能当成电影标签，否则 series 条件会残留在查询里。）
 */
export function readSingleCategoryType(types: readonly string[]): SearchCategoryTab | null {
  if (types.length !== 1) return null;
  const only = types[0];
  return CATEGORY_TAB_SET.has(only) ? (only as SearchCategoryTab) : null;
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

/**
 * 计数刷新后是否保留当前 URL 分类：
 * - 有明确 type 且该类计数失败（null）→ 保留 URL type，不改选；
 * - 有明确 type 且该类仍有结果（>0）→ 保留；
 * - 有明确 type 但该类为 0 → 改选最多的一类；
 * - 无明确 type → 按成功计数选最大类（仅自动选类）。
 */
export function resolveCategoryAfterCounts(
  current: SearchCategoryTab | null,
  counts: Readonly<Partial<Record<SearchCategoryTab, number | null>>>,
): SearchCategoryTab {
  if (current != null) {
    const count = counts[current];
    if (count == null) return current;
    if (count > 0) return current;
  }
  return pickDefaultCategoryTab(counts);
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

/** 写入单一分类并清除页码，供服务端解析与客户端同步 URL。 */
export function withCategoryType(searchParams: URLSearchParams, type: SearchCategoryTab): URLSearchParams {
  const params = new URLSearchParams(searchParams.toString());
  writeFilters(params, { ...readFilters(params), type: [type] });
  params.delete("page");
  return params;
}

/** 去掉分页 offset，用于判断是否只是翻页（保留旧卡片）还是筛选／分类变了（清空网格）。 */
export function searchKeyWithoutPagination(apiQuery: string): string {
  const params = new URLSearchParams(apiQuery);
  params.delete("offset");
  return params.toString();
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

  return countsFromSettled(settled);
}

/** 服务端按分类取 total（不经 HTTP），供首屏选定默认标签。 */
export async function fetchSearchCategoryCountsServer(
  searchParams: URLSearchParams,
  fetchTotal: (query: string) => Promise<number>,
): Promise<Record<SearchCategoryTab, number | null>> {
  const settled = await Promise.allSettled(
    SEARCH_CATEGORY_TABS.map(async (type) => {
      const total = await fetchTotal(buildCategoryCountQuery(searchParams, type));
      return { type, total };
    }),
  );
  return countsFromSettled(settled);
}

function countsFromSettled(
  settled: PromiseSettledResult<{ type: SearchCategoryTab; total: number }>[],
): Record<SearchCategoryTab, number | null> {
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
