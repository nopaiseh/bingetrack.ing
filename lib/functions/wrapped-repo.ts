import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabasePublicServer } from "@/lib/supabase/public-server";
import { MEDIA_LISTS_TAG, MEDIA_TAG } from "./media-cache-tags";
import { MEDIA_CARD_VIEW, MediaRepositoryError } from "./media-repo/shared";
import { readConnectionPages } from "./taste-connections";
import { TASTE_TYPES } from "./taste-profile";
import { buildWrappedArchive, type WrappedRow } from "./wrapped-profile";

async function fetchWrappedArchive() {
  const db = getSupabasePublicServer();
  const rows = await readConnectionPages<WrappedRow>(async (offset, size) => {
    const { data, error } = await db
      .from(MEDIA_CARD_VIEW)
      .select("id,type,title,status,rating,release_year,genres,regions,languages")
      .in(
        "type",
        TASTE_TYPES.map(({ value }) => value),
      )
      .order("id")
      .range(offset, offset + size - 1);
    if (error) throw new MediaRepositoryError("fetch wrapped archive", error);
    if (!data) throw new Error("Missing wrapped archive result");
    return data as WrappedRow[];
  }, 20_000);
  return buildWrappedArchive(rows);
}

// 一个聚合缓存包含所有实际存在的发行年份；不按任意 URL 年份新建缓存键。
export const getCachedWrappedArchive = unstable_cache(fetchWrappedArchive, ["public-media-wrapped-v1"], {
  revalidate: 86400,
  tags: [MEDIA_TAG, MEDIA_LISTS_TAG],
});
