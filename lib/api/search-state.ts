import { SEARCH_DB_TYPES, isSearchDbMediaType } from "@/lib/media-types";

export const PAGE_SIZE = 30;
export type SearchFilters = Readonly<Record<string, readonly string[]>>;

const TYPE_VALUES = new Set([...SEARCH_DB_TYPES, "series"]);
/** 与 API `creditRole` 白名单一致；页面 URL 也用同名参数。 */
const CREDIT_ROLE_VALUES = new Set(["director", "actor", "author", "artist", "lyricist", "composer"]);
const STATUS_VALUES = new Set(["want_to_watch", "watching", "watched", "in_progress", "upcoming"]);
// “即将上映”在页面上是一个状态选项，但发给 API 时单独成为 upcoming 参数。
// in_progress 为图书「在读」；影视不会产出该状态。
const WATCH_STATUS_VALUES = new Set(["want_to_watch", "watching", "watched", "in_progress"]);
const SORT_VALUES = new Set(["date_asc", "date_desc", "rating_asc", "rating_desc"]);

/** 拆分逗号列表并去重。 */
function readList(value: string | null): string[] {
  return [...new Set(value?.split(",").filter(Boolean) ?? [])];
}

/** 分类、人物角色、状态和排序只接受规范值，出现任何未知值都视为无效地址。 */
export function hasOnlyKnownFilterValues(searchParams: URLSearchParams): boolean {
  const within = (key: string, allowed: Set<string>) =>
    readList(searchParams.get(key)).every(/* 检查每个值是否为规范值。 */ (value) => allowed.has(value));
  const sort = searchParams.get("sort");
  return (
    within("type", TYPE_VALUES) &&
    within("creditRole", CREDIT_ROLE_VALUES) &&
    within("status", STATUS_VALUES) &&
    (sort === null || SORT_VALUES.has(sort))
  );
}

/** 从 URL 读取多选筛选和年份范围，缺省排序使用日期降序。 */
export function readFilters(searchParams: URLSearchParams): SearchFilters {
  // 页面用 type 含 series、status 含 upcoming；API 形态则为 series=true／upcoming=true。
  // 两者都收进筛选，便于 buildCategoryCountQuery 在页面与 API 入参上语义一致。
  const type = readList(searchParams.get("type"));
  if (searchParams.get("series") === "true" && !type.includes("series")) type.push("series");
  const status = readList(searchParams.get("status"));
  if (searchParams.get("upcoming") === "true" && !status.includes("upcoming")) status.push("upcoming");
  const seriesName = searchParams.get("seriesName")?.trim();
  return {
    type,
    creditRole: readList(searchParams.get("creditRole")),
    status,
    genre: searchParams.get("genre")?.split(",").filter(Boolean) ?? [],
    region: searchParams.get("region")?.split(",").filter(Boolean) ?? [],
    language: searchParams.get("language")?.split(",").filter(Boolean) ?? [],
    // 精确系列名：单值；与布尔 series=true／type 含 series 无关。
    seriesName: seriesName ? [seriesName] : [],
    year:
      searchParams.get("startYear") || searchParams.get("endYear")
        ? [searchParams.get("startYear") || "", searchParams.get("endYear") || ""]
        : [],
    sort: [searchParams.get("sort") || "date_desc"],
  };
}

/** 原地重写 URL 中的筛选参数，保留其他参数，并省略空筛选和默认排序。 */
export function writeFilters(params: URLSearchParams, filters: SearchFilters) {
  for (const key of [
    "type",
    "creditRole",
    "status",
    "genre",
    "region",
    "language",
    "seriesName",
    "startYear",
    "endYear",
    "sort",
  ]) {
    params.delete(key);
  }
  for (const key of ["type", "creditRole", "status", "genre", "region", "language"]) {
    if (filters[key]?.length) params.set(key, filters[key].join(","));
  }
  if (filters.seriesName?.[0]) params.set("seriesName", filters.seriesName[0]);
  if (filters.year?.[0]) params.set("startYear", filters.year[0]);
  if (filters.year?.[1]) params.set("endYear", filters.year[1]);
  if (filters.sort?.[0] && filters.sort[0] !== "date_desc") params.set("sort", filters.sort[0]);
}

/** 读取正整数页码，非法值回退第一页，最大限制为 3334。 */
export function readSearchPage(params: URLSearchParams): number {
  const page = Number(params.get("page") ?? "1");
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 3334) : 1;
}

// 把页面筛选项和页码转换成 API 参数，供服务端首屏与浏览器后续请求共用。
export function buildMediaSearchQuery(searchParams: URLSearchParams): string {
  const filters = readFilters(searchParams);
  const query = searchParams.get("q")?.trim() || "";
  const page = readSearchPage(searchParams);
  const params = new URLSearchParams();
  if (query) params.set("q", query);

  const mediaTypes = filters.type.filter(/* 媒体分类映射为数据库媒体类型（含单曲）。 */ (t) => isSearchDbMediaType(t));
  const creditRoles = filters.creditRole.filter(/* 仅保留白名单人物角色。 */ (role) => CREDIT_ROLE_VALUES.has(role));
  if (mediaTypes.length > 0) params.set("type", mediaTypes.join(","));
  if (filters.type.includes("series")) params.set("series", "true");
  if (creditRoles.length > 0) params.set("creditRole", creditRoles.join(","));
  const statuses = filters.status.filter(/* 忽略无法识别的状态值。 */ (s) => WATCH_STATUS_VALUES.has(s));
  if (statuses.length > 0) params.set("status", statuses.join(","));
  if (filters.status.includes("upcoming")) params.set("upcoming", "true");

  if (filters.genre && filters.genre.length > 0) params.set("genre", filters.genre.join(","));
  if (filters.region && filters.region.length > 0) params.set("region", filters.region.join(","));
  if (filters.language && filters.language.length > 0) params.set("language", filters.language.join(","));
  if (filters.seriesName?.[0]) params.set("seriesName", filters.seriesName[0]);

  if (filters.year && filters.year.length === 2) {
    if (filters.year[0]) params.set("startYear", filters.year[0]);
    if (filters.year[1]) params.set("endYear", filters.year[1]);
  }

  if (filters.sort && filters.sort.length > 0) params.set("sort", filters.sort[0]);

  params.set("limit", PAGE_SIZE.toString());
  params.set("offset", ((page - 1) * PAGE_SIZE).toString());
  return params.toString();
}

/**
 * 为单个搜索分类构造计数用的媒体 API 查询串（limit=1）。
 * 覆盖 type、清除页码与 series；保留 q 与其余筛选。搜索页与 `/api/media?count=only` 共用此函数。
 */
export function buildCategoryCountQuery(searchParams: URLSearchParams, type: string): string {
  const params = new URLSearchParams(searchParams.toString());
  writeFilters(params, { ...readFilters(params), type: [type] });
  params.delete("page");
  // writeFilters 只重写 type=，不会清掉 API 形态的 series=；删掉以免 buildMediaSearchQuery 再次并入。
  params.delete("series");
  const api = new URLSearchParams(buildMediaSearchQuery(params));
  api.set("limit", "1");
  api.set("offset", "0");
  return api.toString();
}

/**
 * 构造 `/api/media?count=only` 查询：去掉 type／分页，保留 q 与其余筛选。
 * 一次请求由服务端并行返回五类精确总数。
 */
export function buildCategoryCountsOnlyQuery(searchParams: URLSearchParams): string {
  const params = new URLSearchParams(searchParams.toString());
  writeFilters(params, { ...readFilters(params), type: [] });
  params.delete("page");
  params.delete("series");
  params.delete("type");
  params.delete("count");
  const api = new URLSearchParams(buildMediaSearchQuery(params));
  api.delete("limit");
  api.delete("offset");
  api.delete("type");
  api.set("count", "only");
  return api.toString();
}
