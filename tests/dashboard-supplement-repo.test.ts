import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCachedListenedSongStats,
  getCachedReadBookStats,
  readDashboardPages,
} from "@/lib/functions/dashboard-supplement-repo";

const { db, query } = vi.hoisted(() => {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    not: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    gt: vi.fn(),
    then: vi.fn(),
  };
  return { query, db: { from: vi.fn() } };
});

vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/supabase/public-server", () => ({ getSupabasePublicServer: () => db }));

const respond = (data: unknown, error: unknown = null) =>
  query.then.mockImplementationOnce((resolve: (value: unknown) => unknown) => resolve({ data, error }));

describe("dashboard supplement repository", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.from.mockReturnValue(query);
    for (const fn of [query.select, query.eq, query.not, query.order, query.limit, query.gt]) fn.mockReturnValue(query);
  });

  it("uses public completed song rows, release years and native seconds, with keyset pagination", async () => {
    respond([{ id: "a", release_year: "2024", runtime: 240, rating: 0 }]);
    respond([{ id: "b", release_year: "2024", runtime: 250, rating: 8 }]);
    respond([]);
    expect((await getCachedListenedSongStats())["2024"]).toEqual({
      track_avg_rating: 4,
      listened_track_seconds: 490,
      known_track_durations: 2,
    });
    expect(db.from).toHaveBeenCalledWith("v_all_media");
    expect(query.select).toHaveBeenCalledWith("id,release_year,runtime,rating");
    expect(query.eq).toHaveBeenCalledWith("type", "music");
    expect(query.eq).toHaveBeenCalledWith("status", "watched");
    expect(query.gt.mock.calls).toEqual([
      ["id", "a"],
      ["id", "b"],
    ]);
  });

  it("only reads pages from finished books with a release date", async () => {
    respond([{ id: "a", release_date: "2024-01-01", books: { page_count: 320 } }]);
    respond([]);
    expect((await getCachedReadBookStats())["All Time"]).toEqual({ read_book_pages: 320, known_book_pages: 1 });
    expect(db.from).toHaveBeenCalledWith("media_items");
    expect(query.select).toHaveBeenCalledWith("id,release_date,books!inner(page_count),tracking!inner(status)");
    expect(query.eq).toHaveBeenCalledWith("tracking.status", "watched");
  });

  it("does not cache partial results after a later read fails", async () => {
    respond([{ id: "a", release_year: "2024", runtime: 240, rating: 0 }]);
    respond(null, { message: "failed" });
    await expect(getCachedListenedSongStats()).rejects.toThrow("fetch dashboard songs");
    respond(null, { message: "failed" });
    await expect(getCachedReadBookStats()).rejects.toThrow("fetch dashboard book pages");
  });

  it("rejects a repeated cursor instead of double-counting", async () => {
    await expect(readDashboardPages(async () => [{ id: "a" }])).rejects.toThrow("Invalid dashboard pagination cursor");
  });
});
