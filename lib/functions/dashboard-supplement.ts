import type { Summary } from "@/lib/types";

export type ListenedSongRow = {
  id: string;
  release_year: string;
  rating: number | string | null;
  runtime: number | null;
};

export type ReadBookRow = {
  id: string;
  release_date: string;
  books: { page_count: number | null } | null;
};

type MusicStats = {
  track_avg_rating: number | null;
  listened_track_seconds: number | null;
  known_track_durations: number;
};

type BookStats = {
  read_book_pages: number | null;
  known_book_pages: number;
};

type SongBucket = { count: number; ratingCount: number; ratingSum: number; durationCount: number; seconds: number };
type BookBucket = { count: number; pageCount: number; pages: number };

function nonnegative(value: number | string | null | undefined): number | null {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
}

/** 歌曲仅按自身发行年份（缺失时视图已回退到最早专辑发行年）统计，一首歌只计算一次。 */
export function aggregateListenedSongs(rows: readonly ListenedSongRow[]): Record<string, MusicStats> {
  const buckets = new Map<string, SongBucket>();
  const seen = new Set<string>();
  for (const row of rows) {
    if (!/^\d{4}$/.test(row.release_year) || seen.has(row.id)) continue;
    seen.add(row.id);
    for (const year of ["All Time", row.release_year]) {
      const bucket = buckets.get(year) ?? { count: 0, ratingCount: 0, ratingSum: 0, durationCount: 0, seconds: 0 };
      bucket.count++;
      const rating = nonnegative(row.rating);
      if (rating != null && rating <= 10) {
        bucket.ratingCount++;
        bucket.ratingSum += rating;
      }
      const seconds = nonnegative(row.runtime);
      if (seconds != null && seconds > 0) {
        bucket.durationCount++;
        bucket.seconds += seconds;
      }
      buckets.set(year, bucket);
    }
  }
  return Object.fromEntries(
    [...buckets].map(([year, bucket]) => [
      year,
      {
        track_avg_rating: bucket.ratingCount ? bucket.ratingSum / bucket.ratingCount : null,
        listened_track_seconds: bucket.durationCount ? bucket.seconds : null,
        known_track_durations: bucket.durationCount,
      },
    ]),
  );
}

/** 只统计已读且具有有效页数的书籍，不把未知页数当成零，也不推算阅读耗时。 */
export function aggregateReadBooks(rows: readonly ReadBookRow[]): Record<string, BookStats> {
  const buckets = new Map<string, BookBucket>();
  const seen = new Set<string>();
  for (const row of rows) {
    const releaseYear = row.release_date?.slice(0, 4);
    if (!releaseYear || !/^\d{4}$/.test(releaseYear) || seen.has(row.id)) continue;
    seen.add(row.id);
    for (const year of ["All Time", releaseYear]) {
      const bucket = buckets.get(year) ?? { count: 0, pageCount: 0, pages: 0 };
      bucket.count++;
      const pages = nonnegative(row.books?.page_count);
      if (pages != null && pages > 0) {
        bucket.pageCount++;
        bucket.pages += pages;
      }
      buckets.set(year, bucket);
    }
  }
  return Object.fromEntries(
    [...buckets].map(([year, bucket]) => [
      year,
      { read_book_pages: bucket.pageCount ? bucket.pages : null, known_book_pages: bucket.pageCount },
    ]),
  );
}

/** 新统计独立降级：null 表示请求失败，空对象表示结果有效但没有已完成记录。 */
export function enrichDashboardSummary(
  summary: readonly Summary[],
  music: Record<string, MusicStats> | null,
  books: Record<string, BookStats> | null,
): Summary[] {
  return summary.map((row) => {
    const year = String(row.release_year);
    return {
      ...row,
      ...(music == null
        ? {}
        : (music[year] ?? {
            track_avg_rating: null,
            listened_track_seconds: Number(row.listened_tracks) > 0 ? null : 0,
            known_track_durations: 0,
          })),
      ...(books == null
        ? {}
        : (books[year] ?? {
            read_book_pages: Number(row.read_books) > 0 ? null : 0,
            known_book_pages: 0,
          })),
    };
  });
}
