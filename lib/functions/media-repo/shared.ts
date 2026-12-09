import { getSupabasePublicServer } from "@/lib/supabase/public-server";
import type { MediaCard } from "@/lib/types";
import { normalizeDbErrorCause, pickDbErrorFields } from "@/lib/report-error";

// 统一为查询失败附加操作名称和原始错误，让页面区分加载失败与查无记录。
export class MediaRepositoryError extends Error {
  /** 失败的仓库操作名（如 fetch media list），供 Sentry 标注查询／视图。 */
  readonly operation: string;
  /**
   * PostgREST HTTP 状态码（低基数）；来自响应而非用户数据。
   * 刻意不用 `status`：`isTransientError` 会读 `.status` 并误加重试。
   */
  readonly httpStatus?: number;
  /** PostgREST／Postgres 错误码（如 42703、PGRST205）。 */
  readonly code?: string;
  /** 库侧 details（可能为空）。 */
  readonly details?: string | null;
  /** 库侧 hint（可能为空）。 */
  readonly hint?: string | null;
  /**
   * 库侧原文 message。与 Error.message（操作包装文案）分开，
   * 避免 Sentry／findDbErrorFields 误用包装句。
   */
  readonly dbMessage?: string;

  /** 创建包含操作名称和原始原因的仓库错误；PostgREST 对象会收成 Error 挂到 cause 上。 */
  constructor(operation: string, cause?: unknown) {
    const normalized = normalizeDbErrorCause(cause);
    super(`Media repository operation failed: ${operation}`, { cause: normalized });
    this.name = "MediaRepositoryError";
    this.operation = operation;
    const fields = pickDbErrorFields(normalized) ?? pickDbErrorFields(cause);
    if (fields?.httpStatus != null) this.httpStatus = fields.httpStatus;
    if (fields?.code != null) this.code = fields.code;
    if (fields?.details !== undefined) this.details = fields.details;
    if (fields?.hint !== undefined) this.hint = fields.hint;
    if (fields?.message != null) this.dbMessage = fields.message;
  }
}

// 列表只读取卡片需要的字段，避免把简介和演职员等详情数据传到客户端。
// 目录浏览走 v_media_cards（瘦视图）；不选 authors／regions（regions 仍可在视图上 overlaps 筛选）。
// 详情仍走 v_all_media 的 select("*")，会带上 authors。
export const MEDIA_CARD_COLUMNS =
  "id,type,title,sort_date,first_air_date,last_air_date,release_year,rating,genres,languages,cover_url,status,artists";
// 榜单／首页精选读瘦视图卡片列 + authors（图书）；不含 summary 等详情列，也不再读 v_all_media。
export const TOP_MEDIA_COLUMNS = `${MEDIA_CARD_COLUMNS},authors`;

/** 目录列表／卡片查询的瘦视图（不含详情列）；关键词搜索仍用 search_media → v_all_media。 */
export const MEDIA_CARD_VIEW = "v_media_cards";

/**
 * 首页全时段精选：在 v_media_cards 上按 type 分区排名的瘦视图。
 * 一次查询可取齐 movie／tv_show／album／book 的前 N 名（`.lte("ranking", N)`）。
 */
export const HOME_TOP_MEDIA_VIEW = "v_home_media_rankings";

// v_media_cards／v_all_media 实际输出的观看／阅读状态。
export const WATCH_STATUSES = new Set(["want_to_watch", "watching", "watched", "in_progress"]);

/** 缺少任一端年份时返回 undefined，同年显示单年，跨年显示起止范围。 */
export function formatYearRange(first: number | null, last: number | null): string | undefined {
  if (first == null || last == null) return undefined;
  return first === last ? String(first) : `${first} - ${last}`;
}

// 关联结果可能是对象或数组，统一取首项，并将空关联转换为 undefined。
export function firstRelated<T>(value: T | T[] | null | undefined): T | undefined {
  return Array.isArray(value) ? value[0] : (value ?? undefined);
}

/**
 * 榜单读 v_media_cards 时不含 authors；图书精选再按 credit_order 补齐作者。
 * 首页精选走 v_home_media_rankings（已含 authors）不必调用。
 */
export async function addBookAuthors<T extends MediaCard>(
  db: ReturnType<typeof getSupabasePublicServer>,
  items: T[],
): Promise<T[]> {
  const bookIds = items.filter((item) => item.type === "books").map((item) => item.id);
  if (bookIds.length === 0) return items;

  const { data, error } = await db
    .from("media_credits")
    .select("media_item_id, credit_order, people!inner(name)")
    .in("media_item_id", bookIds)
    .eq("role", "author")
    .order("credit_order", { ascending: true });
  if (error) throw new MediaRepositoryError("fetch book authors", error);

  const authorsById = new Map<string, string[]>();
  for (const row of data ?? []) {
    const id = String((row as { media_item_id?: string }).media_item_id ?? "");
    const person = (row as { people?: { name?: string } | { name?: string }[] | null }).people;
    const name = Array.isArray(person) ? person[0]?.name : person?.name;
    if (!id || !name?.trim()) continue;
    const list = authorsById.get(id) ?? [];
    list.push(name.trim());
    authorsById.set(id, list);
  }

  return items.map((item) => (item.type === "books" ? { ...item, authors: authorsById.get(item.id) ?? [] } : item));
}

/** 用 v_media_series_years 为电视节目卡片补齐单集首末年份。查询失败一律抛出 MediaRepositoryError。 */
export async function addSeriesReleaseYearRanges<T extends MediaCard>(
  db: ReturnType<typeof getSupabasePublicServer>,
  items: T[],
): Promise<T[]> {
  const seriesIds = items
    .filter(/* 只保留电视节目条目以补充单集年份范围。 */ (item) => item.type === "shows")
    .map(/* 提取需要查询年份范围的电视节目 ID。 */ (item) => item.id);
  if (seriesIds.length === 0) return items;

  const { data, error } = await db
    .from("v_media_series_years")
    .select("series_id,first_year,last_year")
    .in("series_id", seriesIds);
  if (error) throw new MediaRepositoryError("fetch series year aggregates", error);
  const years = new Map(
    (data ?? []).map(
      /* 将电视节目 ID 与格式化后的首末年份组成查找表条目。 */ (row) => [
        row.series_id,
        formatYearRange(row.first_year, row.last_year),
      ],
    ),
  );
  return items.map(
    /* 用聚合年份覆盖显示年份，缺少聚合结果时保留原值。 */ (item) => ({
      ...item,
      release_year: years.get(item.id) ?? item.release_year,
    }),
  );
}
