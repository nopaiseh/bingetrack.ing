import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCachedWrappedArchive } from "@/lib/functions/wrapped-repo";

const { db, query } = vi.hoisted(() => {
  const query = { select: vi.fn(), in: vi.fn(), order: vi.fn(), range: vi.fn(), then: vi.fn() };
  return { query, db: { from: vi.fn() } };
});
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/supabase/public-server", () => ({ getSupabasePublicServer: () => db }));

describe("Wrapped public archive repository", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.from.mockReturnValue(query);
    for (const fn of [query.select, query.in, query.order, query.range]) fn.mockReturnValue(query);
  });

  it("reads only the narrow public collection projection, never activity dates or tracking history", async () => {
    query.then
      .mockImplementationOnce((resolve: (value: unknown) => unknown) =>
        resolve({
          data: [
            {
              id: "a",
              type: "movie",
              title: "A",
              rating: 0,
              status: "watched",
              release_year: "2024",
              genres: [],
              regions: [],
              languages: [],
            },
          ],
          error: null,
        }),
      )
      .mockImplementationOnce((resolve: (value: unknown) => unknown) => resolve({ data: [], error: null }));
    const archive = await getCachedWrappedArchive();
    expect(archive.allTime).toMatchObject({ total: 1, completed: 1, rated: 1, average: 0 });
    expect(db.from).toHaveBeenCalledWith("v_media_cards");
    expect(query.select).toHaveBeenCalledWith("id,type,title,status,rating,release_year,genres,regions,languages");
    expect(query.in).toHaveBeenCalledWith("type", ["movie", "tv_show", "album", "music", "book"]);
    expect(query.range.mock.calls).toEqual([
      [0, 499],
      [1, 500],
    ]);
  });

  it("rejects a failed later page instead of publishing incomplete report totals", async () => {
    query.then
      .mockImplementationOnce((resolve: (value: unknown) => unknown) => resolve({ data: [{ id: "a" }], error: null }))
      .mockImplementationOnce((resolve: (value: unknown) => unknown) =>
        resolve({ data: null, error: { message: "failed" } }),
      );
    await expect(getCachedWrappedArchive()).rejects.toThrow("fetch wrapped archive");
  });
});
