import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { isMediaId } from "@/lib/functions/media-id";
import { MEDIA_LISTS_TAG, MEDIA_TAG, mediaItemTag, PERSON_TAG, personItemTag } from "@/lib/functions/media-cache-tags";
import { referenceTypes, type ReferenceType } from "@/lib/admin/catalog";
import { fetchAllPages } from "@/lib/supabase/fetch-all-pages";

/**
 * 目录页／首页／站点地图在渲染时已挂 `media`／`media:lists`（unstable_cache），
 * 保存后只失效标签即可刷新 Full Route Cache 与数据缓存，不再对每条路径 revalidatePath。
 * 这样突发多次 manage_save_media 时不会对 /, /movies, /shows, /albums, /books, /sitemap.xml
 * 各打一遍路径失效，避免 ISR 重建风暴拖垮 get_media_stats／v_all_media。
 *
 * 写入失效默认用 stale-while-revalidate（`revalidateTag(tag, "max")`）：下次访问先回旧页并后台重建，
 * 避免 `{ expire: 0 }` 硬过期让冷渲染堵住 Postgres。
 * 刚保存的条目详情用 `updateTag`（read-your-writes），让管理端立刻看到改动；聚合标签仍走 `"max"`。
 * `updateTag`／`readYourWritesIds` 只能在 Server Action 内使用（Next 限制）；路由 Handler 等勿调用。
 * 不做进程内跨请求合并：`revalidateTag`／`updateTag` 必须在请求／Server Action 内同步调用。
 */

/** Next.js 16：`max` = SWR。 */
export type TagProfile = "max";

/** 保存后公开数据默认用 SWR，避免硬过期触发阻塞式重建风暴。 */
export const STALE_TAG_PROFILE: TagProfile = "max";

type BatchStore = {
  /** 聚合／关联条目：revalidateTag(..., "max") */
  tags: Map<string, TagProfile>;
  /** 刚写入条目：updateTag（立即过期，read-your-writes） */
  updateTags: Set<string>;
  allMedia: boolean;
};

/** 按请求隔离的失效队列；并发请求各有独立 store，不会互相抢占或合并。 */
const batchStorage = new AsyncLocalStorage<BatchStore>();

function flushStore(store: BatchStore) {
  if (store.allMedia) {
    revalidateTag(MEDIA_TAG, STALE_TAG_PROFILE);
    revalidatePath("/", "layout");
    return;
  }
  for (const tag of store.updateTags) {
    updateTag(tag);
  }
  for (const [tag, profile] of store.tags) {
    // 已对刚保存条目 updateTag 时，不再用 SWR 重复打同一 item tag。
    if (store.updateTags.has(tag)) continue;
    revalidateTag(tag, profile);
  }
}

function queueTag(tag: string, profile: TagProfile) {
  const store = batchStorage.getStore();
  if (store) {
    if (store.allMedia) return;
    store.tags.set(tag, profile);
    return;
  }
  revalidateTag(tag, profile);
}

function queueUpdateTag(tag: string) {
  const store = batchStorage.getStore();
  if (store) {
    if (store.allMedia) return;
    store.updateTags.add(tag);
    return;
  }
  updateTag(tag);
}

/**
 * 合并一批写入触发的失效：同一请求内多次 revalidateMediaItems／revalidatePersonItems
 * 对同一 tag 只调用一次 Next API。基于 AsyncLocalStorage，请求间互不干扰。
 */
export function runRevalidationBatch<T>(fn: () => T): T {
  if (batchStorage.getStore()) return fn();
  const store: BatchStore = { tags: new Map(), updateTags: new Set(), allMedia: false };
  return batchStorage.run(store, () => {
    try {
      return fn();
    } finally {
      flushStore(store);
    }
  });
}

/** 异步批次：await 完所有写入后再 flush。嵌套时并入外层 store。 */
export async function runRevalidationBatchAsync<T>(fn: () => Promise<T>): Promise<T> {
  if (batchStorage.getStore()) return fn();
  const store: BatchStore = { tags: new Map(), updateTags: new Set(), allMedia: false };
  return batchStorage.run(store, async () => {
    try {
      return await fn();
    } finally {
      flushStore(store);
    }
  });
}

/** 从查询结果中取出非空 ID 列；查询失败或 data 非数组时返回 null。 */
function column<K extends string>(
  result: { data: Record<K, string | null>[] | null; error: unknown },
  key: K,
): string[] | null {
  if (result.error) return null;
  const rows = result.data;
  if (rows == null) return [];
  if (!Array.isArray(rows)) return null;
  return rows.flatMap(/* 保留非空 ID。 */ (row) => (row[key] ? [row[key] as string] : []));
}

/**
 * 找出条目变更会波及的公开详情页：条目本身、季或单集所属的电视节目、
 * 单曲所属的专辑、专辑下的曲目，以及这些条目所在作品系列的其他成员（详情页内嵌相关作品卡片）。
 * 保存前后各调用一次，才能覆盖移出系列或改换上级的情况。查询失败时返回 null，由调用方退回全站失效。
 */
export async function affectedMediaIds(db: SupabaseClient, ids: string[]): Promise<string[] | null> {
  const targets = ids.filter(isMediaId);
  if (targets.length === 0) return [];

  const [episodeRows, seasonRows, trackAlbumRows, albumTrackRows] = await Promise.all([
    db.from("tv_episodes").select("season_id").in("id", targets),
    db.from("tv_seasons").select("series_id").in("id", targets),
    // 曲目 → 所属专辑
    db.from("album_tracks").select("album_id").in("song_id", targets),
    // 专辑 → 其下曲目（改专辑名／封面时曲目页也要刷新）
    db.from("album_tracks").select("song_id").in("album_id", targets),
  ]);
  const episodeSeasons = column(episodeRows, "season_id");
  const seasonShows = column(seasonRows, "series_id");
  const trackAlbums = column(trackAlbumRows, "album_id");
  const albumSongs = column(albumTrackRows, "song_id");
  if (!episodeSeasons || !seasonShows || !trackAlbums || !albumSongs) return null;

  const episodeShows =
    episodeSeasons.length > 0
      ? column(await db.from("tv_seasons").select("series_id").in("id", episodeSeasons), "series_id")
      : [];
  if (!episodeShows) return null;

  const pages = [...new Set([...targets, ...seasonShows, ...episodeShows, ...trackAlbums, ...albumSongs])];
  const collections = column(
    await db.from("media_item_series").select("series_id").in("media_item_id", pages),
    "series_id",
  );
  if (!collections) return null;

  const members =
    collections.length > 0
      ? column(
          await db
            .from("media_item_series")
            .select("media_item_id")
            .in("series_id", [...new Set(collections)]),
          "media_item_id",
        )
      : [];
  if (!members) return null;

  return [...new Set([...pages, ...members])];
}

/**
 * 找出引用指定资料（人物、系列、类型、地区、语言）的公开详情页，再按 affectedMediaIds 扩展到所属电视节目、专辑与系列成员。
 * 删除或合并前调用，级联删除会先移除关联行。查询失败时返回 null，由调用方退回全站失效。
 */
export async function referenceMediaIds(
  db: SupabaseClient,
  kind: ReferenceType,
  ids: string[],
): Promise<string[] | null> {
  const { link, key } = referenceTypes[kind];
  // media_credits 等关联表可能超过 PostgREST 默认 1000 行，翻页读完。
  const linked = column(
    await fetchAllPages((from, to) =>
      db.from(link).select("media_item_id").in(key, ids).order("media_item_id").range(from, to),
    ),
    "media_item_id",
  );
  return linked && affectedMediaIds(db, [...new Set(linked)]);
}

/**
 * 删除前查出条目演职员人物 id：含专辑本身及其 album_tracks 曲目上的 credits。
 * 级联删除会先清掉 media_credits，必须在删除前调用。查询失败时返回 null（调用方应退回人物全站失效）。
 */
export async function creditedPersonIds(db: SupabaseClient, ids: string[]): Promise<string[] | null> {
  const targets = ids.filter(isMediaId);
  if (targets.length === 0) return [];

  const albumSongs = column(
    await fetchAllPages((from, to) =>
      db.from("album_tracks").select("song_id").in("album_id", targets).order("song_id").range(from, to),
    ),
    "song_id",
  );
  if (!albumSongs) return null;

  const mediaIds = [...new Set([...targets, ...albumSongs])];
  const people = column(
    await fetchAllPages((from, to) =>
      db
        .from("media_credits")
        .select("person_id")
        .in("media_item_id", mediaIds)
        .order("person_id")
        .order("media_item_id")
        .order("role")
        .range(from, to),
    ),
    "person_id",
  );
  if (!people) return null;
  return [...new Set(people)];
}

/** 合并保存前后的受影响条目；任一侧未知时整体视为未知。 */
export function mergeAffected(...groups: (string[] | null)[]): string[] | null {
  if (groups.some(/* 检查是否有查询失败的一侧。 */ (group) => group === null)) return null;
  return [...new Set(groups.flat() as string[])];
}

/**
 * 只失效受影响条目的详情标签与聚合标签（media:lists）。
 * 目录／首页／站点地图已挂 media:lists，不再逐路径 revalidatePath。
 * 条目未知时退回全站失效。处于 runRevalidationBatch 时入队去重，否则立即失效。
 *
 * @param readYourWritesIds 刚保存／需要立刻可见的条目：对这些 id 使用 updateTag
 *   （仅限 Server Action 内），其余仍 SWR。
 */
export function revalidateMediaItems(ids: string[] | null, options?: { readYourWritesIds?: readonly string[] }) {
  if (ids === null) {
    revalidateAllMedia();
    return;
  }
  const immediate = new Set((options?.readYourWritesIds ?? []).filter(isMediaId));
  for (const id of new Set(ids)) {
    const tag = mediaItemTag(id);
    if (immediate.has(id)) queueUpdateTag(tag);
    else queueTag(tag, STALE_TAG_PROFILE);
  }
  queueTag(MEDIA_LISTS_TAG, STALE_TAG_PROFILE);
}

/**
 * 失效人物公开详情缓存（`person:item:<id>`）；忽略非法 ID。
 * 传入 null 时退回 `person` 全站标签（与 `revalidateMediaItems(null)` 对称），避免查询失败漏刷。
 */
export function revalidatePersonItems(ids: readonly string[] | null) {
  if (ids === null) {
    queueTag(PERSON_TAG, STALE_TAG_PROFILE);
    return;
  }
  for (const id of new Set(ids)) {
    if (isMediaId(id)) queueTag(personItemTag(id), STALE_TAG_PROFILE);
  }
}

/** 使全部公开数据与页面失效；用于影响面无法界定的写入，例如批量清理。始终 SWR，不用硬过期。 */
export function revalidateAllMedia() {
  const store = batchStorage.getStore();
  if (store) {
    store.allMedia = true;
    store.tags.clear();
    store.updateTags.clear();
    return;
  }
  revalidateTag(MEDIA_TAG, STALE_TAG_PROFILE);
  revalidatePath("/", "layout");
}
