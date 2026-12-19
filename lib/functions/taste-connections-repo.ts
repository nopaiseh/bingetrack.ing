import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabasePublicServer } from "@/lib/supabase/public-server";
import { MEDIA_LISTS_TAG, MEDIA_TAG, PERSON_TAG } from "./media-cache-tags";
import { MediaRepositoryError, MEDIA_CARD_VIEW } from "./media-repo/shared";
import {
  buildConnections,
  completedScore,
  CONNECTION_ROLES,
  readConnectionPages,
  type ConnectionWork,
  type CreditLink,
  type SeriesLink,
} from "./taste-connections";
import type { TasteType } from "./taste-profile";

type NamedPerson = { id: string; name: string; alternate_name: string | null };
type NamedSeries = { name: string };
function first<T>(value: T | T[] | null): T | undefined {
  return Array.isArray(value) ? value[0] : (value ?? undefined);
}

async function fetchConnections(type: TasteType) {
  const db = getSupabasePublicServer();
  const works = await readConnectionPages<ConnectionWork>(async (offset, size) => {
    const { data, error } = await db
      .from(MEDIA_CARD_VIEW)
      .select("id,status,rating")
      .eq("type", type)
      .order("id")
      .range(offset, offset + size - 1);
    if (error) throw new MediaRepositoryError("fetch connection works", error);
    if (!data) throw new Error("Missing connection works");
    return data as ConnectionWork[];
  }, 20_000);
  const credits: CreditLink[] = [];
  const memberships: SeriesLink[] = [];
  const roles = CONNECTION_ROLES[type].map((role) => role.code);
  // Bounded ID batches keep URLs short and avoid fetching private or unrelated works.
  const batchSize = 100;
  for (let start = 0; start < works.length; start += batchSize) {
    const batch = works.slice(start, start + batchSize);
    const ids = batch.map((work) => work.id);
    const rated = batch.filter((work) => completedScore(work) != null).map((work) => work.id);
    const [creditRows, seriesRows] = await Promise.all([
      rated.length
        ? readConnectionPages(async (offset, size) => {
            const { data, error } = await db
              .from("media_credits")
              .select("media_item_id,role,people!inner(id,name,alternate_name)")
              .in("media_item_id", rated)
              .in("role", roles)
              .order("id")
              .range(offset, offset + size - 1);
            if (error) throw new MediaRepositoryError("fetch connection credits", error);
            if (!data) throw new Error("Missing connection credits");
            return data;
          }, 20_000)
        : [],
      readConnectionPages(async (offset, size) => {
        const { data, error } = await db
          .from("media_item_series")
          .select("media_item_id,series_id,media_series!inner(name)")
          .in("media_item_id", ids)
          .order("media_item_id")
          .order("series_id")
          .range(offset, offset + size - 1);
        if (error) throw new MediaRepositoryError("fetch connection series", error);
        if (!data) throw new Error("Missing connection series");
        return data;
      }, 20_000),
    ]);
    for (const row of creditRows) {
      const person = first(row.people as NamedPerson | NamedPerson[] | null);
      if (person)
        credits.push({
          media_item_id: row.media_item_id,
          role: row.role,
          personId: person.id,
          name: person.name,
          alternateName: person.alternate_name,
        });
    }
    for (const row of seriesRows) {
      const series = first(row.media_series as NamedSeries | NamedSeries[] | null);
      if (series) memberships.push({ media_item_id: row.media_item_id, seriesId: row.series_id, name: series.name });
    }
    if (credits.length + memberships.length > 100_000) throw new Error("Connection links limit exceeded");
  }
  return buildConnections(works, credits, memberships, type);
}

export const getCachedConnections = unstable_cache(fetchConnections, ["public-media-connections-v2"], {
  revalidate: 86400,
  tags: [MEDIA_TAG, MEDIA_LISTS_TAG, PERSON_TAG],
});
