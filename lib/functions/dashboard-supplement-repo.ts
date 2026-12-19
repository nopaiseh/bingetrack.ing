import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabasePublicServer } from "@/lib/supabase/public-server";
import { MEDIA_TAG, MEDIA_LISTS_TAG } from "./media-cache-tags";
import { MediaRepositoryError } from "./media-repo/shared";
import {
  aggregateListenedSongs,
  aggregateReadBooks,
  type ListenedSongRow,
  type ReadBookRow,
} from "./dashboard-supplement";

const PAGE_SIZE = 500;
const MAX_ROWS = 100_000;

/** 有界 ID 游标分页，不截断到 PostgREST 默认行数；任何一页失败都不发布部分聚合。 */
export async function readDashboardPages<T extends { id: string }>(
  read: (after: string | null, size: number) => Promise<T[]>,
): Promise<T[]> {
  const rows: T[] = [];
  let after: string | null = null;
  for (;;) {
    const batch = await read(after, PAGE_SIZE);
    if (!batch.length) return rows;
    if (batch.length > PAGE_SIZE || rows.length + batch.length > MAX_ROWS)
      throw new Error("Dashboard page limit exceeded");
    for (const row of batch) {
      if (!row.id || (after != null && row.id <= after)) throw new Error("Invalid dashboard pagination cursor");
      after = row.id;
      rows.push(row);
    }
  }
}

async function fetchListenedSongStats() {
  const db = getSupabasePublicServer();
  const rows = await readDashboardPages<ListenedSongRow>(async (after, size) => {
    // v_all_media 中歌曲 runtime 的单位是秒；发行年份口径与 release_year_stats 一致。
    let query = db
      .from("v_all_media")
      .select("id,release_year,runtime,rating")
      .eq("type", "music")
      .eq("status", "watched")
      .not("release_year", "is", null)
      .order("id")
      .limit(size);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error || !data) throw new MediaRepositoryError("fetch dashboard songs", error ?? new Error("Missing results"));
    return data as ListenedSongRow[];
  });
  return aggregateListenedSongs(rows);
}

async function fetchReadBookStats() {
  const db = getSupabasePublicServer();
  const rows = await readDashboardPages<ReadBookRow>(async (after, size) => {
    // books 与 media_items 是一对一关系，仅公开页数，不读取阅读时间。
    let query = db
      .from("media_items")
      .select("id,release_date,books!inner(page_count),tracking!inner(status)")
      .eq("type", "book")
      .eq("tracking.status", "watched")
      .not("release_date", "is", null)
      .order("id")
      .limit(size);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error || !data)
      throw new MediaRepositoryError("fetch dashboard book pages", error ?? new Error("Missing results"));
    // PostgREST 的一对一关系返回对象；兼容未生成关系类型的客户端。
    return (
      data as unknown as Array<
        Omit<ReadBookRow, "books"> & { books: ReadBookRow["books"] | NonNullable<ReadBookRow["books"]>[] }
      >
    ).map((row) => ({ ...row, books: Array.isArray(row.books) ? (row.books[0] ?? null) : row.books }));
  });
  return aggregateReadBooks(rows);
}

export const getCachedListenedSongStats = unstable_cache(fetchListenedSongStats, ["public-dashboard-song-stats-v1"], {
  revalidate: false,
  tags: [MEDIA_TAG, MEDIA_LISTS_TAG],
});

export const getCachedReadBookStats = unstable_cache(fetchReadBookStats, ["public-dashboard-book-pages-v1"], {
  revalidate: false,
  tags: [MEDIA_TAG, MEDIA_LISTS_TAG],
});
