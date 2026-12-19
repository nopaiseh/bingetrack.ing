import { describe, expect, it } from "vitest";
import {
  aggregateListenedSongs,
  aggregateReadBooks,
  enrichDashboardSummary,
} from "@/lib/functions/dashboard-supplement";
import type { Summary } from "@/lib/types";

describe("dashboard media supplements", () => {
  it("counts each completed song once and does not mistake a zero rating for no rating", () => {
    const a = { id: "a", release_year: "2024", rating: 0, runtime: 239 };
    const results = aggregateListenedSongs([
      a,
      a,
      { id: "b", release_year: "2024", rating: 8, runtime: 245 },
      { id: "c", release_year: "2025", rating: null, runtime: null },
    ]);
    expect(results["2024"]).toEqual({ track_avg_rating: 4, listened_track_seconds: 484, known_track_durations: 2 });
    expect(results["2025"]).toEqual({ track_avg_rating: null, listened_track_seconds: null, known_track_durations: 0 });
    expect(results["All Time"]).toEqual(results["2024"]);
  });

  it("keeps known page totals separate from unknown metadata", () => {
    const a = { id: "a", release_date: "2024-03-01", books: { page_count: 320 } };
    expect(
      aggregateReadBooks([a, a, { id: "b", release_date: "2024-04-01", books: { page_count: null } }])["2024"],
    ).toEqual({ read_book_pages: 320, known_book_pages: 1 });
  });

  it("distinguishes a failed supplement from empty results and does not alter existing aggregates", () => {
    const row = { release_year: "2024", listened_tracks: 0, read_books: 1, album_avg_rating: 9 } as Summary;
    expect(enrichDashboardSummary([row], null, null)).toEqual([row]);
    expect(enrichDashboardSummary([row], {}, {})).toEqual([
      {
        ...row,
        track_avg_rating: null,
        listened_track_seconds: 0,
        known_track_durations: 0,
        read_book_pages: null,
        known_book_pages: 0,
      },
    ]);
  });
});
