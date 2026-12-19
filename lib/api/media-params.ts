import type { FetchMediaListOptions } from "@/lib/types";
import { SEARCH_DB_TYPES } from "@/lib/media-types";
import { MAX_SEARCH_QUERY_LENGTH } from "./search-limits";

export class ApiValidationError extends Error {
  /** 创建具名参数校验错误，供 API 区分客户端输入错误与服务端故障。 */
  constructor(message: string) {
    super(message);
    this.name = "ApiValidationError";
  }
}

/** 搜索 type= 白名单：目录类型 + music（单曲）；精选榜单另见 parseTopMediaParams。 */
const MEDIA_TYPES = new Set<string>(SEARCH_DB_TYPES);
/** 精选榜单 type=：电影／电视／专辑／图书；不含 music（单曲）。 */
const TOP_MEDIA_TYPES = new Set(["movie", "tv_show", "album", "book"]);
const CREDIT_ROLES = new Set(["director", "actor", "author", "artist", "lyricist", "composer"]);
// 与 v_all_media 实际产生的状态一致；含图书在读 in_progress；视图不会输出 "unwatched"。
const STATUSES = new Set(["want_to_watch", "watching", "watched", "in_progress"]);
const SORTS = new Set(["date_asc", "date_desc", "rating_asc", "rating_desc"]);

// 拒绝非安全整数，并把合法数值限制在允许范围，约束分页请求大小。
function parseBoundedInteger(value: string | null, fallback: number, min: number, max: number) {
  if (value === null) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new ApiValidationError("Invalid integer");
  return Math.min(max, Math.max(min, parsed));
}

/** 拆分并修剪逗号分隔列表，限制长度和项数，并在提供白名单时校验每项。 */
function parseList(value: string | null, name: string, allowed?: Set<string>): string | undefined {
  if (!value) return undefined;
  if (value.length > 200) throw new ApiValidationError(`${name} is too long`);
  const values = value
    .split(",")
    .map(/* 去除列表项两端的空白。 */ (item) => item.trim())
    .filter(Boolean);
  if (values.length > 20) throw new ApiValidationError(`Too many ${name} values`);
  if (allowed && values.some(/* 检查是否存在不属于白名单的值。 */ (item) => !allowed.has(item))) {
    throw new ApiValidationError(`Invalid ${name}`);
  }
  return values.length > 0 ? values.join(",") : undefined;
}

/** 排序只接受单个白名单值，避免逗号拼接的多个值通过校验后被错误解析。 */
function parseSort(value: string | null): string | undefined {
  if (!value) return undefined;
  if (!SORTS.has(value)) throw new ApiValidationError("Invalid sort");
  return value;
}

/** 允许空年份，其他值必须为 1888 到当前 UTC 年份加五之间的四位年份。 */
function parseYear(value: string | null, name: string): string | undefined {
  if (!value) return undefined;
  const latestSupportedYear = new Date().getUTCFullYear() + 5;
  if (!/^\d{4}$/.test(value) || Number(value) < 1888 || Number(value) > latestSupportedYear) {
    throw new ApiValidationError(`Invalid ${name}`);
  }
  return value;
}

/** 精确系列名：去空白后保留原文；过长拒绝。与布尔 `series=true`（seriesOnly）分开。 */
function parseSeriesName(value: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 200) throw new ApiValidationError("seriesName is too long");
  return trimmed;
}

/**
 * `count=only`：只返回五类精确总数，不拉行。
 * 缺省为列表模式；其他值视为无效参数。
 */
export function parseCountMode(searchParams: URLSearchParams): boolean {
  const value = searchParams.get("count");
  if (value === null) return false;
  if (value === "only") return true;
  throw new ApiValidationError("Invalid count");
}

// 集中校验 API 筛选参数；保留合法搜索文本，表达式转义交给查询层处理。
export function parseMediaSearchParams(searchParams: URLSearchParams): FetchMediaListOptions {
  const q = searchParams.get("q")?.trim() || undefined;
  if (q && q.length > MAX_SEARCH_QUERY_LENGTH) throw new ApiValidationError("Search query is too long");

  const startYear = parseYear(searchParams.get("startYear"), "start year");
  const endYear = parseYear(searchParams.get("endYear"), "end year");
  if (startYear && endYear && startYear > endYear) {
    throw new ApiValidationError("Start year must not be after end year");
  }

  return {
    q,
    type: parseList(searchParams.get("type"), "media type", MEDIA_TYPES),
    seriesOnly: searchParams.get("series") === "true",
    seriesName: parseSeriesName(searchParams.get("seriesName")),
    creditRole: parseList(searchParams.get("creditRole"), "credit role", CREDIT_ROLES),
    status: parseList(searchParams.get("status"), "status", STATUSES),
    upcoming: searchParams.get("upcoming") === "true",
    genre: parseList(searchParams.get("genre"), "genre"),
    region: parseList(searchParams.get("region"), "region"),
    language: parseList(searchParams.get("language"), "language"),
    startYear,
    endYear,
    sort: parseSort(searchParams.get("sort")),
    limit: parseBoundedInteger(searchParams.get("limit"), 30, 1, 100),
    offset: parseBoundedInteger(searchParams.get("offset"), 0, 0, 100_000),
  };
}

// 榜单条数固定，不接受请求参数，数据缓存的键只随类型和年份变化。
export const TOP_MEDIA_LIMIT = 10;

/** 接受电影／电视／专辑／图书榜单并校验可选年份；条数固定为 TOP_MEDIA_LIMIT。单曲 music 不进精选。 */
export function parseTopMediaParams(searchParams: URLSearchParams): {
  type: "movie" | "tv_show" | "album" | "book";
  year: string | null;
  limit: number;
} {
  const type = searchParams.get("type");
  // 精选白名单显式列类型；不能用 isCatalogDbMediaType 代替（避免误放行其他目录类型）。
  if (!type || !TOP_MEDIA_TYPES.has(type)) {
    throw new ApiValidationError("Invalid media type");
  }

  const year = parseYear(searchParams.get("year"), "year") ?? null;
  return { type: type as "movie" | "tv_show" | "album" | "book", year, limit: TOP_MEDIA_LIMIT };
}
