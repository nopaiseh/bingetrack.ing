import { beforeEach, describe, expect, it, vi } from "vitest";

type Query = { table: string; calls: Array<{ method: string; args: unknown[] }> };
type Result = { data?: unknown; error?: unknown };

const state = vi.hoisted(() => {
  type RowQuery = { table: string; calls: Array<{ method: string; args: unknown[] }> };
  type RowResult = { data?: unknown; error?: unknown };
  return {
    queries: [] as RowQuery[],
    handle: (() => ({ data: [], error: null })) as (query: RowQuery) => RowResult,
  };
});

vi.mock("@/lib/supabase/public-server", () => ({
  getSupabasePublicServer: () => ({
    from(table: string) {
      const query: Query = { table, calls: [] };
      state.queries.push(query);
      const builder: Record<string, unknown> = {};
      const chain =
        (method: string) =>
        (...args: unknown[]) => {
          query.calls.push({ method, args });
          return builder;
        };
      for (const method of ["select", "eq", "neq", "in", "order", "limit", "gte", "lte"]) {
        builder[method] = chain(method);
      }
      // ranking 视图用 .lte("ranking", N)
      const finish = () => ({ data: [], error: null, ...state.handle(query) });
      builder.then = (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(finish()).then(resolve, reject);
      return builder;
    },
    rpc(fn: string, args: unknown) {
      const query: Query = { table: `rpc:${fn}`, calls: [{ method: "rpc", args: [args] }] };
      state.queries.push(query);
      return Promise.resolve({ data: [], error: null, ...state.handle(query) });
    },
  }),
}));

import { fetchHomeTopMediaServer, fetchTopMediaServer, MediaRepositoryError } from "@/lib/functions/media-repo";

const movieId = "11111111-1111-4111-8111-111111111111";
const showId = "22222222-2222-4222-8222-222222222222";

function args(query: Query, method: string) {
  return query.calls.find((call) => call.method === method)?.args;
}

function cardRow(
  id: string,
  type: "movie" | "tv_show" | "album" | "book",
  title: string,
  rating: number | null,
  extras: { artists?: string[] | null; authors?: string[] | null } = {},
) {
  return {
    id,
    type,
    title,
    sort_date: "2024-01-01",
    release_year: "2024",
    rating,
    genres: ["剧情"],
    languages: ["英语"],
    cover_url: "",
    status: "watched",
    summary: `${title} 简介`,
    artists: extras.artists ?? null,
    authors: extras.authors ?? null,
  };
}

describe("热门榜查询 fetchTopMediaServer", () => {
  beforeEach(() => {
    state.queries = [];
    state.handle = () => ({ data: [], error: null });
  });

  it("电影按评分降序、同分按 ID，并固定条数", async () => {
    state.handle = (query) => {
      if (query.table === "v_media_cards") {
        return {
          data: [
            cardRow(movieId, "movie", "甲", 9),
            cardRow("33333333-3333-4333-8333-333333333333", "movie", "乙", 8.5),
          ],
        };
      }
      return { data: [] };
    };

    const items = await fetchTopMediaServer("movie", "2024", 10);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ id: movieId, title: "甲", type: "movies", rating: 9 });
    expect(items[0]).not.toHaveProperty("casts");
    expect(items[0]).not.toHaveProperty("summary");

    const query = state.queries[0];
    expect(query.table).toBe("v_media_cards");
    // 年度／分类精选读 v_media_cards：不选 authors（图书另行补齐）；首页视图才带 authors。
    expect(String(args(query, "select")?.[0])).not.toContain("authors");
    expect(String(args(query, "select")?.[0])).not.toContain("summary");
    expect(args(query, "eq")).toEqual(["type", "movie"]);
    expect(args(query, "limit")).toEqual([10]);
    expect(args(query, "gte")).toEqual(["sort_date", "2024-01-01"]);
    expect(args(query, "lte")).toEqual(["sort_date", "2024-12-31"]);
    expect(query.calls.filter((call) => call.method === "order").map((call) => call.args)).toEqual([
      ["rating", { ascending: false, nullsFirst: false }],
      ["id", { ascending: true }],
    ]);
  });

  it("无年份电影榜不筛日期；空结果返回 []", async () => {
    state.handle = () => ({ data: [] });
    expect(await fetchTopMediaServer("movie", null, 5)).toEqual([]);
    expect(state.queries[0].calls.some((call) => call.method === "gte")).toBe(false);
    expect(args(state.queries[0], "limit")).toEqual([5]);
  });

  it("视图查询失败抛出 MediaRepositoryError", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const cause = { message: "view down" };
      state.handle = () => ({ data: null, error: cause });
      await expect(fetchTopMediaServer("movie")).rejects.toMatchObject({
        name: "MediaRepositoryError",
        message: "Media repository operation failed: fetch top media",
        cause,
      });
      await expect(fetchTopMediaServer("movie")).rejects.toBeInstanceOf(MediaRepositoryError);
    } finally {
      log.mockRestore();
    }
  });

  it("年度电视节目先 RPC 排名再补卡片；排名为空返回 []", async () => {
    state.handle = (query) => {
      if (query.table === "rpc:get_top_tv_shows_by_year") {
        return { data: [{ series_id: showId, year_rating: "8.7" }] };
      }
      if (query.table === "v_media_cards") {
        return { data: [cardRow(showId, "tv_show", "人生切割术", 9.1)] };
      }
      if (query.table === "v_media_series_years") {
        return { data: [{ series_id: showId, first_year: 2022, last_year: 2025 }] };
      }
      return { data: [] };
    };

    const items = await fetchTopMediaServer("tv_show", "2024", 3);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: showId,
      type: "shows",
      title: "人生切割术",
      rating: 8.7,
      release_year: "2022 - 2025",
    });
    expect(state.queries[0].table).toBe("rpc:get_top_tv_shows_by_year");
    expect(args(state.queries[0], "rpc")).toEqual([{ p_year: 2024, p_limit: 3 }]);

    state.queries = [];
    state.handle = (query) => (query.table === "rpc:get_top_tv_shows_by_year" ? { data: [] } : { data: [] });
    expect(await fetchTopMediaServer("tv_show", "2024", 3)).toEqual([]);
    expect(state.queries.map((query) => query.table)).toEqual(["rpc:get_top_tv_shows_by_year"]);
  });

  it("年度电视节目 RPC 或卡片查询失败向上抛出", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      state.handle = (query) =>
        query.table === "rpc:get_top_tv_shows_by_year" ? { data: null, error: { message: "rpc down" } } : { data: [] };
      await expect(fetchTopMediaServer("tv_show", "2024")).rejects.toMatchObject({
        message: "Media repository operation failed: rank year-specific TV series",
      });

      state.handle = (query) => {
        if (query.table === "rpc:get_top_tv_shows_by_year") {
          return { data: [{ series_id: showId, year_rating: 9 }] };
        }
        if (query.table === "v_media_cards") return { data: null, error: { message: "cards down" } };
        return { data: [] };
      };
      await expect(fetchTopMediaServer("tv_show", "2024")).rejects.toMatchObject({
        message: "Media repository operation failed: fetch year-specific TV series",
      });
    } finally {
      log.mockRestore();
    }
  });

  it.each([
    {
      mediaType: "album" as const,
      publicType: "albums",
      id: "44444444-4444-4444-8444-444444444444",
      title: "叶惠美",
      extras: { artists: ["周杰伦"], authors: null },
      expectArtists: ["周杰伦"],
      expectAuthors: [],
    },
    {
      mediaType: "book" as const,
      publicType: "books",
      id: "55555555-5555-4555-8555-555555555555",
      title: "三体",
      extras: { artists: null, authors: ["刘慈欣"] },
      expectArtists: [],
      expectAuthors: ["刘慈欣"],
    },
  ])("精选 $mediaType 按评分与 sort_date 规则查询，不含单曲", async (fixture) => {
    state.handle = (query) => {
      if (query.table === "v_media_cards") {
        return {
          data: [cardRow(fixture.id, fixture.mediaType, fixture.title, 9.1, fixture.extras)],
        };
      }
      if (query.table === "media_credits" && fixture.mediaType === "book") {
        return {
          data: (fixture.expectAuthors as string[]).map((name, index) => ({
            media_item_id: fixture.id,
            credit_order: index,
            people: { name },
          })),
        };
      }
      return { data: [] };
    };

    const items = await fetchTopMediaServer(fixture.mediaType, "2024", 10);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: fixture.id,
      title: fixture.title,
      type: fixture.publicType,
      rating: 9.1,
      artists: fixture.expectArtists,
      authors: fixture.expectAuthors,
    });
    expect(items[0]).not.toHaveProperty("summary");

    const query = state.queries[0];
    expect(query.table).toBe("v_media_cards");
    expect(String(args(query, "select")?.[0])).not.toContain("authors");
    expect(String(args(query, "select")?.[0])).not.toContain("summary");
    expect(args(query, "eq")).toEqual(["type", fixture.mediaType]);
    expect(args(query, "limit")).toEqual([10]);
    expect(args(query, "gte")).toEqual(["sort_date", "2024-01-01"]);
    expect(args(query, "lte")).toEqual(["sort_date", "2024-12-31"]);
    expect(query.calls.filter((call) => call.method === "order").map((call) => call.args)).toEqual([
      ["rating", { ascending: false, nullsFirst: false }],
      ["id", { ascending: true }],
    ]);
    // 只按 album／book 过滤，不会查 type=music。
    expect(query.calls.some((call) => call.method === "eq" && call.args[1] === "music")).toBe(false);
    if (fixture.mediaType === "book") {
      expect(state.queries.some((q) => q.table === "media_credits")).toBe(true);
    }
  });
});

describe("首页合并精选 fetchHomeTopMediaServer", () => {
  beforeEach(() => {
    state.queries = [];
    state.handle = () => ({ data: [], error: null });
  });

  it("一次读 v_home_media_rankings 并按 type 拆桶", async () => {
    state.handle = (query) => {
      if (query.table === "v_home_media_rankings") {
        return {
          data: [
            { ...cardRow(movieId, "movie", "甲", 9), ranking: 1 },
            { ...cardRow(showId, "tv_show", "乙", 8.8), ranking: 1 },
            {
              ...cardRow("33333333-3333-4333-8333-333333333333", "album", "丙", 8.5, { artists: ["丁"] }),
              ranking: 1,
            },
            {
              ...cardRow("44444444-4444-4444-8444-444444444444", "book", "戊", 8.2, {
                authors: ["己"],
              }),
              ranking: 1,
            },
          ],
        };
      }
      if (query.table === "v_media_series_years") {
        return { data: [{ series_id: showId, first_year: 2020, last_year: 2021 }] };
      }
      return { data: [] };
    };

    const buckets = await fetchHomeTopMediaServer(10);
    expect(buckets.movie[0]).toMatchObject({ id: movieId, title: "甲" });
    expect(buckets.tv_show[0]).toMatchObject({ id: showId, title: "乙", release_year: "2020 - 2021" });
    expect(buckets.album[0]).toMatchObject({ title: "丙", artists: ["丁"] });
    expect(buckets.book[0]).toMatchObject({ title: "戊", authors: ["己"] });

    const query = state.queries[0];
    expect(query.table).toBe("v_home_media_rankings");
    expect(String(args(query, "select")?.[0])).toContain("authors");
    expect(args(query, "lte")).toEqual(["ranking", 10]);
  });

  it("查询失败抛出 MediaRepositoryError", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      state.handle = () => ({ data: null, error: { message: "rankings down" } });
      await expect(fetchHomeTopMediaServer()).rejects.toBeInstanceOf(MediaRepositoryError);
    } finally {
      log.mockRestore();
    }
  });

  it("无作者图书：首页视图与 /api/top-media 路径均返回空数组（非 null）", async () => {
    const bookId = "66666666-6666-4666-8666-666666666666";

    state.handle = (query) => {
      if (query.table === "v_home_media_rankings") {
        // 与视图 COALESCE(..., '{}') 一致：无作者为 []，不是 null。
        return {
          data: [{ ...cardRow(bookId, "book", "无作者书", 7, { authors: [] }), ranking: 1 }],
        };
      }
      if (query.table === "v_media_cards") {
        return { data: [cardRow(bookId, "book", "无作者书", 7)] };
      }
      if (query.table === "media_credits") {
        return { data: [] };
      }
      return { data: [] };
    };

    const home = await fetchHomeTopMediaServer(10);
    expect(home.book[0]?.authors).toEqual([]);
    expect(home.book[0]?.authors).not.toBeNull();

    state.queries = [];
    const top = await fetchTopMediaServer("book", null, 10);
    expect(top[0]?.authors).toEqual([]);
    expect(top[0]?.authors).not.toBeNull();
  });
});
