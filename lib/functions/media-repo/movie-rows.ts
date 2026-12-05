import { getSupabasePublicServer } from "@/lib/supabase/public-server";
import { fetchAllPages } from "@/lib/supabase/fetch-all-pages";
import { mapViewRowToMediaCard } from "@/lib/functions/media-mapper";
import { withRetry } from "@/lib/functions/retry";
import { sgtDateKey } from "@/lib/upcoming";
import type { MediaCard, ViewAllMediaRow } from "@/lib/types";
import { MEDIA_CARD_COLUMNS, MEDIA_CARD_VIEW, MediaRepositoryError, firstRelated } from "./shared";
import type { MovieGenreRow, MovieRowsData, MovieSeriesMembership } from "./types";

export type { MovieGenreRow, MovieRowsData, MovieSeriesMembership } from "./types";

type MembershipRow = {
  series_id: string;
  media_item_id: string;
  position: number | null;
  media_series: { name: string | null } | Array<{ name: string | null }> | null;
};

type NextCandidate = {
  card: MediaCard;
  watchedCount: number;
  sortDate: string;
};

/** 卡片上的发行日：映射自 sort_date（电影无 first_air_date）。 */
function sortDateOf(card: MediaCard): string {
  return card.date?.trim() ?? "";
}

/** 目录卡片是否为电影（dbType 优先；测试夹具可能只带公开 type）。 */
function isMovieCard(card: MediaCard): boolean {
  return card.dbType === "movie" || card.type === "movies";
}

/**
 * 每系列取「已看之后、已上映的想看」中发行日最早的一部，再按系列已看数排序。
 * today 由调用方注入（YYYY-MM-DD），便于单测固定日历日。
 */
export function pickNextInSeries(
  cards: readonly MediaCard[],
  memberships: readonly MovieSeriesMembership[],
  today: string,
): MediaCard[] {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const bySeries = new Map<string, MovieSeriesMembership[]>();

  for (const membership of memberships) {
    const list = bySeries.get(membership.seriesId);
    if (list) list.push(membership);
    else bySeries.set(membership.seriesId, [membership]);
  }

  const candidates: NextCandidate[] = [];

  for (const members of bySeries.values()) {
    const movieMembers = members.filter((membership) => {
      const card = byId.get(membership.mediaItemId);
      return card != null && isMovieCard(card);
    });

    const watchedMembers = movieMembers.filter((membership) => byId.get(membership.mediaItemId)?.status === "watched");
    if (watchedMembers.length === 0) continue;

    // 无发行日的已看不参与 firstW；若没有任何带日期的已看，整系列跳过。
    const watchedDates = watchedMembers
      .map((membership) => sortDateOf(byId.get(membership.mediaItemId)!))
      .filter((date) => date !== "");
    if (watchedDates.length === 0) continue;
    const firstW = watchedDates.reduce((earliest, date) => (date < earliest ? date : earliest));

    const wantCandidates = movieMembers
      .map((membership) => ({ membership, card: byId.get(membership.mediaItemId)! }))
      .filter(({ card }) => card.status === "want_to_watch")
      .filter(({ card }) => {
        const date = sortDateOf(card);
        return date !== "" && date <= today && date > firstW;
      })
      .sort(
        (left, right) =>
          sortDateOf(left.card).localeCompare(sortDateOf(right.card)) || left.card.id.localeCompare(right.card.id),
      );

    if (wantCandidates.length === 0) continue;

    const best = wantCandidates[0];
    const position = best.membership.position;
    candidates.push({
      card: {
        ...best.card,
        seriesPosition: typeof position === "number" ? position : null,
      },
      watchedCount: watchedMembers.length,
      sortDate: sortDateOf(best.card),
    });
  }

  candidates.sort(
    (left, right) =>
      right.watchedCount - left.watchedCount ||
      left.sortDate.localeCompare(right.sortDate) ||
      left.card.id.localeCompare(right.card.id),
  );

  const seen = new Set<string>();
  const result: MediaCard[] = [];
  for (const candidate of candidates) {
    if (seen.has(candidate.card.id)) continue;
    seen.add(candidate.card.id);
    result.push(candidate.card);
    if (result.length >= 20) break;
  }
  return result;
}

/** 已看且评分达到下限的电影，按评分／发行日／id 排序后截断。 */
export function pickTopRated(cards: readonly MediaCard[], options: { min?: number; limit?: number } = {}): MediaCard[] {
  const min = options.min ?? 8;
  const limit = options.limit ?? 20;

  return cards
    .filter((card) => card.status === "watched" && card.rating != null && card.rating >= min)
    .sort(
      (left, right) =>
        (right.rating ?? 0) - (left.rating ?? 0) ||
        sortDateOf(right).localeCompare(sortDateOf(left)) ||
        left.id.localeCompare(right.id),
    )
    .slice(0, limit);
}

/**
 * 按已看数量挑类型行：已看／总量过门槛后取前若干类；
 * 行内想看在前（发行日倒序），已看在后（评分倒序）。
 */
export function pickGenreRows(
  cards: readonly MediaCard[],
  options: { maxRows?: number; minWatched?: number; minTotal?: number; limit?: number } = {},
): MovieGenreRow[] {
  const maxRows = options.maxRows ?? 6;
  const minWatched = options.minWatched ?? 3;
  const minTotal = options.minTotal ?? 4;
  const limit = options.limit ?? 20;

  const stats = new Map<string, { watched: number; total: number; cards: MediaCard[] }>();

  for (const card of cards) {
    for (const genre of card.genres ?? []) {
      if (!genre) continue;
      let entry = stats.get(genre);
      if (!entry) {
        entry = { watched: 0, total: 0, cards: [] };
        stats.set(genre, entry);
      }
      entry.total += 1;
      if (card.status === "watched") entry.watched += 1;
      entry.cards.push(card);
    }
  }

  return [...stats.entries()]
    .filter(([, entry]) => entry.watched >= minWatched && entry.total >= minTotal)
    .sort(
      (left, right) =>
        right[1].watched - left[1].watched || right[1].total - left[1].total || left[0].localeCompare(right[0], "zh"),
    )
    .slice(0, maxRows)
    .map(([name, entry]) => {
      const want = entry.cards
        .filter((card) => card.status === "want_to_watch")
        .sort((left, right) => sortDateOf(right).localeCompare(sortDateOf(left)) || left.id.localeCompare(right.id));
      const watched = entry.cards
        .filter((card) => card.status === "watched")
        .sort(
          (left, right) =>
            (right.rating ?? Number.NEGATIVE_INFINITY) - (left.rating ?? Number.NEGATIVE_INFINITY) ||
            left.id.localeCompare(right.id),
        );
      return { name, items: [...want, ...watched].slice(0, limit) };
    });
}

/**
 * 读取全部电影卡片与系列成员关系，再算出三行数据。
 * today 默认新加坡日历日；缓存包装层不传参，由本函数在重建时取当天。
 */
export async function fetchMovieRowsServer(today: string = sgtDateKey()): Promise<MovieRowsData> {
  return withRetry(async () => {
    const db = getSupabasePublicServer();

    const cardsResult = await fetchAllPages<ViewAllMediaRow>((from, to) =>
      db
        .from(MEDIA_CARD_VIEW)
        .select(MEDIA_CARD_COLUMNS)
        .eq("type", "movie")
        .order("id", { ascending: true })
        .range(from, to),
    );
    if (cardsResult.error) {
      throw new MediaRepositoryError("fetch movie row cards", cardsResult.error);
    }

    const membershipsResult = await fetchAllPages<MembershipRow>((from, to) =>
      db
        .from("media_item_series")
        .select("series_id, media_item_id, position, media_series(name)")
        .order("series_id", { ascending: true })
        .order("media_item_id", { ascending: true })
        .range(from, to),
    );
    if (membershipsResult.error) {
      throw new MediaRepositoryError("fetch movie series memberships", membershipsResult.error);
    }

    const cards = (cardsResult.data ?? []).map((row) => mapViewRowToMediaCard(row));
    const memberships: MovieSeriesMembership[] = (membershipsResult.data ?? []).map((row) => {
      const linked = firstRelated(row.media_series);
      return {
        seriesId: String(row.series_id),
        seriesName: linked?.name?.trim() || "",
        mediaItemId: String(row.media_item_id),
        position: typeof row.position === "number" ? row.position : null,
      };
    });

    return {
      next: pickNextInSeries(cards, memberships, today),
      top: pickTopRated(cards, { min: 8, limit: 20 }),
      genres: pickGenreRows(cards, { maxRows: 6, minWatched: 3, minTotal: 4, limit: 20 }),
    };
  });
}
