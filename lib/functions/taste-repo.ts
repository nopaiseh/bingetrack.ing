import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabasePublicServer } from "@/lib/supabase/public-server";
import { MEDIA_LISTS_TAG, MEDIA_TAG } from "./media-cache-tags";
import { buildTasteProfiles, type TasteRow, type TasteType } from "./taste-profile";
import { MediaRepositoryError, MEDIA_CARD_VIEW } from "./media-repo/shared";

const PAGE_SIZE = 500;
const MAX_ROWS = 20_000;
const MAX_PAGES = 100;

/** 有界 keyset 分页；只读取已完成且有评分的公开作品，不含时间记录或详情内容。 */
export async function readTasteRows(
  readPage: (after: string | null, size: number) => Promise<TasteRow[]>,
): Promise<TasteRow[]> {
  const rows: TasteRow[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = await readPage(after, PAGE_SIZE);
    if (!batch.length) return rows;
    for (const row of batch) {
      if (!row.id || (after != null && row.id <= after)) throw new Error("Invalid taste pagination cursor");
      after = row.id;
      rows.push(row);
      if (rows.length > MAX_ROWS) throw new Error("Taste profile exceeded supported collection size");
    }
  }
  throw new Error("Taste profile page limit exceeded");
}

async function fetchTasteProfiles(type: TasteType) {
  const db = getSupabasePublicServer();
  const rows = await readTasteRows(async (after, size) => {
    let query = db
      .from(MEDIA_CARD_VIEW)
      .select("id,rating,release_year,genres,regions,languages")
      .eq("type", type)
      .eq("status", "watched")
      .gte("rating", 0)
      .lte("rating", 10)
      .order("id", { ascending: true })
      .limit(size);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error) throw new MediaRepositoryError("fetch taste profile", error);
    if (!data) throw new Error("Missing taste profile result");
    return data as TasteRow[];
  });
  return buildTasteProfiles(rows);
}

// 每种媒体一个缓存键（最多五类）；保存评分或标签时沿用现有媒体标签失效。
export const getCachedTasteProfiles = unstable_cache(fetchTasteProfiles, ["public-media-taste-v1"], {
  revalidate: 86400,
  tags: [MEDIA_TAG, MEDIA_LISTS_TAG],
});
