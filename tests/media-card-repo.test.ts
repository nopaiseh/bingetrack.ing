import { beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(
  /* 在模块模拟提升阶段创建共享查询记录和模拟结果容器。 */ () => ({
    executed: [] as Array<{
      table: string;
      args?: Record<string, unknown>;
      columns?: string;
      head?: boolean;
      count?: string;
      limits: number[];
      orders?: Array<{ column: string; ascending?: boolean; nullsFirst?: boolean }>;
      eqs?: Array<{ column: string; value: unknown }>;
      gtes?: Array<{ column: string; value: unknown }>;
      ltes?: Array<{ column: string; value: unknown }>;
      ins?: Array<{ column: string; value: unknown }>;
      ors?: string[];
      ranges?: Array<{ from: number; to: number }>;
    }>,
    results: {} as Record<
      string,
      | {
          data: unknown;
          error: null | { code?: string; message?: string; details?: string | null; hint?: string | null };
          count?: number | null;
          status?: number;
        }
      | ((req: unknown) => unknown)
    >,
  }),
);
vi.mock(
  "@/lib/supabase/public-server",
  /* 提供可记录查询的 Supabase 模块替身。 */ () => ({
    getSupabasePublicServer: /* 返回带链式查询接口的公开服务端客户端替身。 */ () => ({
      /** 为指定表创建查询记录，并返回可等待的链式接口。 */
      from(table: string, rpcArgs?: Record<string, unknown>, rpcOptions?: { head?: boolean; count?: string }) {
        const request: {
          table: string;
          args?: Record<string, unknown>;
          columns?: string;
          head?: boolean;
          count?: string;
          limits: number[];
          orders: Array<{ column: string; ascending?: boolean; nullsFirst?: boolean }>;
          eqs: Array<{ column: string; value: unknown }>;
          gtes: Array<{ column: string; value: unknown }>;
          ltes: Array<{ column: string; value: unknown }>;
          ins: Array<{ column: string; value: unknown }>;
          ors: string[];
          ranges: Array<{ from: number; to: number }>;
        } = {
          table,
          args: rpcArgs,
          head: rpcOptions?.head,
          count: rpcOptions?.count,
          limits: [],
          orders: [],
          eqs: [],
          gtes: [],
          ltes: [],
          ins: [],
          ors: [],
          ranges: [],
        };
        const chain = {
          /** 记录所选字段及是否仅查询计数，并返回链对象继续调用。 */
          select(columns: string, options?: { head?: boolean; count?: string }) {
            request.columns = columns;
            request.head = options?.head ?? request.head;
            request.count = options?.count ?? request.count;
            return chain;
          },
          eq: /* 记录等值筛选并返回同一模拟查询链。 */ (column: string, value: unknown) => {
            request.eqs.push({ column, value });
            return chain;
          },
          in: /* 记录集合筛选并返回同一模拟查询链。 */ (column: string, value: unknown) => {
            request.ins.push({ column, value });
            return chain;
          },
          order: /* 记录排序参数并返回同一模拟查询链。 */ (
            column: string,
            opts?: { ascending?: boolean; nullsFirst?: boolean },
          ) => {
            request.orders.push({ column, ascending: opts?.ascending, nullsFirst: opts?.nullsFirst });
            return chain;
          },
          gte: /* 记录下限筛选并返回同一模拟查询链。 */ (column: string, value: unknown) => {
            request.gtes.push({ column, value });
            return chain;
          },
          lte: /* 记录上限筛选并返回同一模拟查询链。 */ (column: string, value: unknown) => {
            request.ltes.push({ column, value });
            return chain;
          },
          overlaps: () => chain,
          range: /* 记录分页范围并返回同一模拟查询链。 */ (from: number, to: number) => {
            request.ranges.push({ from, to });
            return chain;
          },
          limit: /* 记录条数限制并返回同一模拟查询链。 */ (value: number) => {
            request.limits.push(value);
            return chain;
          },
          or: /* 记录“任一满足”筛选并返回同一模拟查询链。 */ (filter: string) => {
            request.ors.push(filter);
            return chain;
          },
          /** 等待查询时保存请求记录，再把预设表结果交给后续 Promise 回调。 */
          then(resolve: (value: unknown) => unknown) {
            state.executed.push(request);
            const raw = state.results[table];
            const result = typeof raw === "function" ? (raw as (req: typeof request) => unknown)(request) : raw;
            return Promise.resolve(result ?? { data: [], error: null, count: 0 }).then(resolve);
          },
        };
        return chain;
      },
      /** RPC 与表查询共用可链式调用的记录接口，结果按 `rpc:<函数名>` 取得。 */
      rpc(fn: string, args?: Record<string, unknown>, options?: { head?: boolean; count?: string }) {
        return this.from(`rpc:${fn}`, args, options);
      },
    }),
  }),
);
import {
  fetchMediaCardsServer,
  searchMediaServer,
  countMediaServer,
  countMediaCategoriesServer,
  getSeasonsBySeriesId,
  fetchStatsServer,
  getBookStats,
  getAlbumStats,
  fetchUpcomingReleasesServer,
  MediaRepositoryError,
} from "@/lib/functions/media-repo";
import { buildCategoryCountQuery } from "@/lib/api/search-state";
import { parseMediaSearchParams } from "@/lib/api/media-params";
import { SEARCH_DB_TYPES } from "@/lib/media-types";

beforeEach(
  /* 在每个测试前清空执行记录和模拟表结果。 */ () => {
    state.executed = [];
    state.results = {};
  },
);

test(
  "catalog requests omit exact counts and detail columns",
  /* 验证目录卡片查询不请求精确总数，也不读取详情专用字段。 */ async () => {
    state.results.v_media_cards = { data: [{ id: "m", type: "movie", title: "Movie" }], error: null, count: 50 };
    const rows = await fetchMediaCardsServer({ type: "movie", limit: 10 });
    expect(rows).toHaveLength(1);
    expect(state.executed).toHaveLength(1);
    expect(state.executed[0].head).not.toBe(true);
    expect(state.executed[0].columns).not.toMatch(/summary|casts|directors|runtime|\*/);
  },
);

test("countMediaServer uses a single limit-0 id count query without card rows", async () => {
  state.results.v_media_cards = { data: [], error: null, count: 17, status: 200 };
  const total = await countMediaServer({ type: "movie", status: "watched" });
  expect(total).toBe(17);
  expect(state.executed).toHaveLength(1);
  expect(state.executed[0]).toMatchObject({
    table: "v_media_cards",
    columns: "id",
    count: "exact",
    limits: [0],
  });
  expect(state.executed[0].head).not.toBe(true);
  expect(state.executed[0].ins).toEqual([
    { column: "type", value: ["movie"] },
    { column: "status", value: ["watched"] },
  ]);
  expect(state.executed[0].orders).toEqual([]);
});

test("countMediaCategoriesServer uses buildCategoryCountQuery for each type", async () => {
  const countsByType: Record<string, number> = {
    movie: 12,
    tv_show: 4,
    album: 7,
    book: 3,
    music: 1,
  };
  const resolveCount = (request: {
    args?: { p_types?: string[] };
    ins: Array<{ column: string; value: unknown }>;
    ors?: string[];
  }) => {
    const fromIn = request.ins.find((entry) => entry.column === "type")?.value as string[] | undefined;
    const type = fromIn?.[0] ?? request.args?.p_types?.[0] ?? "";
    return { data: null, error: null, count: countsByType[type] ?? 0 };
  };
  // 有关键词时走 search_media RPC（类型在 p_types）；无关键词走 v_all_media。
  state.results.v_all_media = resolveCount as never;
  state.results["rpc:search_media"] = resolveCount as never;

  const input = new URLSearchParams("q=%E5%A4%9C&type=movie&series=true&status=watched&upcoming=true&page=3");
  const counts = await countMediaCategoriesServer(input);

  expect(counts).toEqual({
    movie: 12,
    tv_show: 4,
    album: 7,
    book: 3,
    music: 1,
  });
  expect(state.executed).toHaveLength(SEARCH_DB_TYPES.length);
  expect(
    state.executed.every(
      (query) => query.head !== true && query.columns === "id" && query.count === "exact" && query.limits?.[0] === 0,
    ),
  ).toBe(true);
  expect(state.executed.every((query) => query.table === "rpc:search_media")).toBe(true);
  expect(
    state.executed
      .map((query) => {
        const types = query.args?.p_types;
        return Array.isArray(types) ? String(types[0]) : "";
      })
      .sort(),
  ).toEqual([...SEARCH_DB_TYPES].sort());

  // 与搜索页同一构造函数：各类查询应等于 buildCategoryCountQuery 的解析结果。
  for (const type of SEARCH_DB_TYPES) {
    const expected = parseMediaSearchParams(new URLSearchParams(buildCategoryCountQuery(input, type)));
    expect(expected.type).toBe(type);
    expect(expected.seriesOnly).toBe(false);
    expect(expected.q).toBe("夜");
    expect(expected.status).toBe("watched");
    expect(expected.upcoming).toBe(true);
    expect(expected.limit).toBe(1);
    expect(expected.offset).toBe(0);
  }
  // upcoming + status → .or(status.in.(...),last_air_date.gte....)，不走单独的 .in("status")。
  expect(state.executed.every((query) => query.ors?.some((filter) => filter.includes("status.in.(watched)")))).toBe(
    true,
  );
});

test(
  "search retains exact pagination totals",
  /* 验证搜索仍执行计数请求，并保留精确分页总数。 */ async () => {
    state.results.v_media_cards = { data: [{ id: "m", type: "movie" }], error: null, count: 50 };
    expect((await searchMediaServer()).total).toBe(50);
    const countQueries = state.executed.filter(
      /* 选出精确计数（limit 0）查询记录。 */ (query) => query.columns === "id" && query.limits?.[0] === 0,
    );
    expect(countQueries).toHaveLength(1);
    expect(countQueries[0]?.head).not.toBe(true);
    expect(countQueries[0]?.count).toBe("exact");
  },
);

test(
  "series card years use aggregates without transferring episodes",
  /* 验证电视节目卡片从聚合视图读取年份范围，不传输逐集数据。 */ async () => {
    state.results.v_media_cards = { data: [{ id: "s", type: "tv_show", release_year: "2020 - Present" }], error: null };
    state.results.v_media_series_years = { data: [{ series_id: "s", first_year: 2020, last_year: 2027 }], error: null };
    expect((await fetchMediaCardsServer())[0].release_year).toBe("2020 - 2027");
    expect(state.executed.map(/* 提取查询表名以断言实际访问的数据源。 */ (query) => query.table)).toEqual([
      "v_media_cards",
      "v_media_series_years",
    ]);
  },
);

test(
  "season aggregates preserve empty seasons and single-year display",
  /* 验证季摘要保留空季，并将同年范围显示为单个年份。 */ async () => {
    state.results.v_media_season_summaries = {
      data: [
        {
          id: "empty",
          season_number: 1,
          episode_count: 0,
          watched_episode_count: 0,
          first_year: null,
          last_year: null,
        },
        {
          id: "full",
          season_number: 2,
          episode_count: 12,
          watched_episode_count: 8,
          first_year: 2026,
          last_year: 2026,
        },
      ],
      error: null,
    };
    const rows = await getSeasonsBySeriesId("12345678-1234-1234-1234-123456789abc");
    expect(rows[0]).toMatchObject({ title: "第 1 季", episodeCount: 0, releaseYearRange: undefined });
    expect(rows[1]).toMatchObject({ episodeCount: 12, watchedEpisodeCount: 8, releaseYearRange: "2026" });
    expect(state.executed).toHaveLength(1);
  },
);

test("aggregate view errors throw MediaRepositoryError and do not scan episodes", async () => {
  const id = "12345678-1234-1234-1234-123456789abc";
  state.results.v_media_season_summaries = { data: null, error: { code: "PGRST205" } };
  await expect(getSeasonsBySeriesId(id)).rejects.toMatchObject({
    name: "MediaRepositoryError",
    message: "Media repository operation failed: fetch season aggregates",
  });
  expect(state.executed.map((query) => query.table)).toEqual(["v_media_season_summaries"]);

  state.executed = [];
  state.results.v_media_season_summaries = { data: null, error: { code: "42501" } };
  await expect(getSeasonsBySeriesId(id)).rejects.toBeInstanceOf(MediaRepositoryError);
  expect(state.executed.map((query) => query.table)).toEqual(["v_media_season_summaries"]);

  state.executed = [];
  state.results.v_media_cards = { data: [{ id: "s", type: "tv_show", release_year: "2020" }], error: null };
  state.results.v_media_series_years = { data: null, error: { code: "42P01" } };
  await expect(fetchMediaCardsServer()).rejects.toMatchObject({
    name: "MediaRepositoryError",
    message: "Media repository operation failed: fetch series year aggregates",
  });
  expect(state.executed.map((query) => query.table)).toEqual(["v_media_cards", "v_media_series_years"]);
});

test(
  "fetchStatsServer converts string counts to numbers including upcoming",
  /* 验证统计函数正确转换各种计数为数字（包括 upcoming）。 */ async () => {
    state.results["rpc:get_media_stats"] = {
      data: [{ total: "10", watched: "5", watching: "2", want: "3", upcoming: "1", in_progress: "0" }],
      error: null,
    };
    const stats = await fetchStatsServer("tv_show");
    expect(stats).toEqual({
      total: 10,
      watched: 5,
      watching: 2,
      want: 3,
      upcoming: 1,
    });
    expect(state.executed.map(/* 提取查询表名以确认执行了 RPC。 */ (query) => query.table)).toEqual([
      "rpc:get_media_stats",
    ]);
  },
);

test(
  "getBookStats maps book RPC counts including in_progress",
  /* 验证图书统计助手映射 total／inProgress／watched／wantToWatch。 */ async () => {
    state.results["rpc:get_media_stats"] = {
      data: [
        {
          total: "8",
          watched: "3",
          watching: "0",
          want: "2",
          upcoming: "0",
          in_progress: "3",
        },
      ],
      error: null,
    };
    const stats = await getBookStats();
    expect(stats).toEqual({
      total: 8,
      inProgress: 3,
      watched: 3,
      wantToWatch: 2,
    });
    expect(state.executed).toEqual([
      expect.objectContaining({
        table: "rpc:get_media_stats",
        args: { p_media_type: "book" },
      }),
    ]);
  },
);

test("getBookStats throws MediaRepositoryError when RPC fails", async () => {
  state.results["rpc:get_media_stats"] = {
    data: null,
    error: { code: "42883" },
  };
  await expect(getBookStats()).rejects.toMatchObject({
    name: "MediaRepositoryError",
    message: "Media repository operation failed: fetch book stats",
  });
});

test(
  "getAlbumStats maps album RPC counts and music trackTotal",
  /* 验证专辑统计：album 四项状态 + music.total → trackTotal。 */ async () => {
    // @ts-expect-error test dynamic mock function
    state.results["rpc:get_media_stats"] = (req: { args?: Record<string, unknown> }) => {
      if (req.args?.p_media_type === "album") {
        return {
          data: [
            {
              total: "6",
              watched: "3",
              watching: "1",
              want: "2",
              upcoming: "0",
              in_progress: "0",
            },
          ],
          error: null,
        };
      }
      if (req.args?.p_media_type === "music") {
        return {
          data: [{ total: "42", watched: "10", watching: "0", want: "5", upcoming: "0", in_progress: "0" }],
          error: null,
        };
      }
      return { data: [], error: null };
    };
    const stats = await getAlbumStats();
    expect(stats).toEqual({
      total: 6,
      watched: 3,
      watching: 1,
      want: 2,
      trackTotal: 42,
    });
    expect(state.executed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: "rpc:get_media_stats",
          args: { p_media_type: "album" },
        }),
        expect.objectContaining({
          table: "rpc:get_media_stats",
          args: { p_media_type: "music" },
        }),
      ]),
    );
  },
);

test("getAlbumStats counts only album type for status fields", async () => {
  // @ts-expect-error test dynamic mock function
  state.results["rpc:get_media_stats"] = (req: { args?: Record<string, unknown> }) => {
    // music 行带非零 watched／want，确认不会渗进 album 状态字段。
    if (req.args?.p_media_type === "album") {
      return {
        data: [{ total: "2", watched: "1", watching: "0", want: "1", upcoming: "0", in_progress: "0" }],
        error: null,
      };
    }
    return {
      data: [{ total: "99", watched: "50", watching: "20", want: "29", upcoming: "0", in_progress: "0" }],
      error: null,
    };
  };
  await expect(getAlbumStats()).resolves.toEqual({
    total: 2,
    watched: 1,
    watching: 0,
    want: 1,
    trackTotal: 99,
  });
});

test("getAlbumStats returns zeros when library is empty", async () => {
  // @ts-expect-error test dynamic mock function
  state.results["rpc:get_media_stats"] = (req: { args?: Record<string, unknown> }) => {
    if (req.args?.p_media_type === "album" || req.args?.p_media_type === "music") {
      return {
        data: [{ total: "0", watched: "0", watching: "0", want: "0", upcoming: "0", in_progress: "0" }],
        error: null,
      };
    }
    return { data: [], error: null };
  };
  await expect(getAlbumStats()).resolves.toEqual({
    total: 0,
    watched: 0,
    watching: 0,
    want: 0,
    trackTotal: 0,
  });
});

test("getAlbumStats returns zeros when RPC rows are missing", async () => {
  state.results["rpc:get_media_stats"] = { data: [], error: null };
  await expect(getAlbumStats()).resolves.toEqual({
    total: 0,
    watched: 0,
    watching: 0,
    want: 0,
    trackTotal: 0,
  });
});

test("getAlbumStats throws MediaRepositoryError when album RPC fails", async () => {
  // @ts-expect-error test dynamic mock function
  state.results["rpc:get_media_stats"] = (req: { args?: Record<string, unknown> }) => {
    if (req.args?.p_media_type === "album") {
      return { data: null, error: { code: "42883" } };
    }
    return {
      data: [{ total: "1", watched: "0", watching: "0", want: "0", upcoming: "0", in_progress: "0" }],
      error: null,
    };
  };
  await expect(getAlbumStats()).rejects.toMatchObject({
    name: "MediaRepositoryError",
    message: "Media repository operation failed: fetch album stats",
  });
});

test("fetchMediaCardsServer retries on transient gateway timeout and succeeds on retry", async () => {
  let attempt = 0;
  state.results.v_media_cards = () => {
    attempt++;
    if (attempt === 1) {
      return { data: null, error: { message: "Gateway Timeout" }, count: 0 };
    }
    return { data: [{ id: "m-retry", type: "movie", title: "Recovered Movie" }], error: null, count: 1 };
  };

  const rows = await fetchMediaCardsServer({ type: "movie", limit: 10 });
  expect(rows).toHaveLength(1);
  expect(rows[0].title).toBe("Recovered Movie");
  expect(attempt).toBe(2);
});

test("fetchMediaCardsServer applies compound date sort with sort_date, first_air_date and id", async () => {
  state.results.v_media_cards = { data: [{ id: "s1", type: "tv_show" }], error: null };
  await fetchMediaCardsServer({ type: "tv_show", sort: "date_desc", limit: 10 });
  const query = state.executed.find((req) => req.table === "v_media_cards");
  expect(query?.orders).toEqual([
    { column: "sort_date", ascending: false, nullsFirst: false },
    { column: "first_air_date", ascending: false, nullsFirst: false },
    { column: "id", ascending: true, nullsFirst: undefined },
  ]);
});

test("fetchMediaCardsServer applies decoupled year interval filter on last_air_date and first_air_date", async () => {
  state.results.v_media_cards = { data: [{ id: "s1", type: "tv_show" }], error: null };
  await fetchMediaCardsServer({ type: "tv_show", startYear: "2010", endYear: "2015", limit: 10 });
  const query = state.executed.find((req) => req.table === "v_media_cards");
  expect(query?.gtes).toEqual([{ column: "last_air_date", value: "2010-01-01" }]);
  expect(query?.ltes).toEqual([{ column: "first_air_date", value: "2015-12-31" }]);
});

test("searchMediaServer filters music singles by type, year, and listened/want status", async () => {
  state.results.v_media_cards = { data: [{ id: "t1", type: "music", title: "单曲" }], error: null, count: 1 };
  await searchMediaServer({
    type: "music",
    status: "watched",
    startYear: "2082",
    endYear: "2082",
    limit: 30,
  });
  const query = state.executed.find((req) => req.table === "v_media_cards" && req.limits.length === 0);
  expect(query?.ins).toEqual([
    { column: "type", value: ["music"] },
    { column: "status", value: ["watched"] },
  ]);
  expect(query?.gtes).toEqual([{ column: "last_air_date", value: "2082-01-01" }]);
  expect(query?.ltes).toEqual([{ column: "first_air_date", value: "2082-12-31" }]);

  state.executed = [];
  await searchMediaServer({
    type: "music",
    status: "want_to_watch",
    startYear: "2082",
    endYear: "2082",
  });
  const wantQuery = state.executed.find((req) => req.table === "v_media_cards" && req.limits.length === 0);
  expect(wantQuery?.ins).toEqual([
    { column: "type", value: ["music"] },
    { column: "status", value: ["want_to_watch"] },
  ]);
});

test("keyword search matches inside the database function without ID round-trips", async () => {
  state.results["rpc:search_media"] = { data: [{ id: "m", type: "movie", title: "Movie" }], error: null, count: 250 };
  const result = await searchMediaServer({ q: "  星光 ", type: "movie", creditRole: "actor", limit: 30 });
  expect(result.total).toBe(250);
  expect(state.executed.map((query) => query.table)).toEqual(["rpc:search_media", "rpc:search_media"]);
  expect(state.executed[0].args).toEqual({
    p_query: "星光",
    p_types: ["movie"],
    p_series_only: false,
    p_credit_roles: ["actor"],
  });
  expect(
    state.executed.filter((query) => query.columns === "id" && query.count === "exact" && query.limits[0] === 0),
  ).toHaveLength(1);
});

test("keyword search forwards book and music credit roles to search_media", async () => {
  state.results["rpc:search_media"] = { data: [], error: null, count: 0 };
  await searchMediaServer({
    q: "方文山",
    type: "music",
    creditRole: "author,artist,lyricist,composer,producer",
    limit: 30,
  });
  expect(state.executed[0].args).toEqual({
    p_query: "方文山",
    p_types: ["music"],
    p_series_only: false,
    p_credit_roles: ["author", "artist", "lyricist", "composer"],
  });
});

test("series-only browsing uses the database function; plain catalogs keep the view", async () => {
  await searchMediaServer({ seriesOnly: true });
  expect(state.executed.every((query) => query.table === "rpc:search_media")).toBe(true);
  // 计数请求走 HEAD 查询串，null 会变成字符串 "null"，因此无关键词时必须省略 p_query。
  expect(state.executed.every((query) => query.args && !("p_query" in query.args))).toBe(true);
  expect(state.executed[0].args).toMatchObject({ p_series_only: true, p_types: [] });
  expect(state.executed[0].ins).toEqual([]);

  state.executed = [];
  await searchMediaServer({ type: "movie" });
  expect(state.executed.every((query) => query.table === "v_media_cards")).toBe(true);
  expect(state.executed[0].ins).toEqual([{ column: "type", value: ["movie"] }]);
});

test("seriesName filters list and counts by exact media_series membership", async () => {
  const seriesId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const memberA = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const memberB = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  state.results.media_series = { data: [{ id: seriesId }], error: null };
  state.results.media_item_series = {
    data: [{ media_item_id: memberA }, { media_item_id: memberB }],
    error: null,
  };
  state.results.v_media_cards = {
    data: [{ id: memberA, type: "movie", title: "钢铁侠" }],
    error: null,
    count: 2,
  };

  const result = await searchMediaServer({ seriesName: "漫威电影宇宙", type: "movie" });
  expect(result.total).toBe(2);
  expect(result.rows).toHaveLength(1);

  const seriesLookup = state.executed.find((query) => query.table === "media_series");
  expect(seriesLookup?.eqs).toEqual([{ column: "name", value: "漫威电影宇宙" }]);
  const membership = state.executed.find((query) => query.table === "media_item_series");
  expect(membership?.eqs).toEqual([{ column: "series_id", value: seriesId }]);
  const listQueries = state.executed.filter((query) => query.table === "v_media_cards");
  expect(listQueries.length).toBeGreaterThanOrEqual(1);
  expect(listQueries.every((query) => (query.ins ?? []).some((entry) => entry.column === "id"))).toBe(true);
  expect(listQueries[0]?.ins).toEqual(
    expect.arrayContaining([
      { column: "type", value: ["movie"] },
      { column: "id", value: [memberA, memberB] },
    ]),
  );
});

test("unknown or empty seriesName returns empty results without querying cards", async () => {
  state.results.media_series = { data: [], error: null };
  expect(await searchMediaServer({ seriesName: "不存在的系列", type: "movie" })).toEqual({ rows: [], total: 0 });
  expect(state.executed.map((query) => query.table)).toEqual(["media_series"]);

  state.executed = [];
  state.results.media_series = { data: [{ id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" }], error: null };
  state.results.media_item_series = { data: [], error: null };
  expect(await countMediaServer({ seriesName: "空系列" })).toBe(0);
  expect(state.executed.map((query) => query.table)).toEqual(["media_series", "media_item_series"]);
});

test("seriesName membership reads page past the PostgREST 1000-row cap", async () => {
  const seriesId = "11111111-1111-4111-8111-111111111111";
  const memberIds = Array.from(
    { length: 1001 },
    (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  );
  state.results.media_series = { data: [{ id: seriesId }], error: null };
  state.results.media_item_series = (req: unknown) => {
    const range = (req as { ranges?: Array<{ from: number; to: number }> }).ranges?.[0] ?? { from: 0, to: 999 };
    return {
      data: memberIds.slice(range.from, range.to + 1).map((media_item_id) => ({ media_item_id })),
      error: null,
    };
  };
  state.results.v_media_cards = { data: [], error: null, count: 0 };

  await countMediaServer({ seriesName: "超长系列" });
  const membershipQueries = state.executed.filter((query) => query.table === "media_item_series");
  expect(membershipQueries).toHaveLength(2);
  expect(membershipQueries[0]?.ranges).toEqual([{ from: 0, to: 999 }]);
  expect(membershipQueries[1]?.ranges).toEqual([{ from: 1000, to: 1999 }]);
});

test("seriesName splits large member ID lists across multiple in-filters", async () => {
  const seriesId = "22222222-2222-4222-8222-222222222222";
  const memberIds = Array.from(
    { length: 101 },
    (_, index) => `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  );
  state.results.media_series = { data: [{ id: seriesId }], error: null };
  state.results.media_item_series = {
    data: memberIds.map((media_item_id) => ({ media_item_id })),
    error: null,
  };
  state.results.v_media_cards = (req: unknown) => {
    const request = req as { ins?: Array<{ column: string; value: unknown }>; count?: string };
    const ids = request.ins?.find((entry) => entry.column === "id")?.value;
    const size = Array.isArray(ids) ? ids.length : 0;
    return { data: [], error: null, count: request.count === "exact" ? size : 0 };
  };

  expect(await countMediaServer({ seriesName: "分块系列" })).toBe(101);
  const idFilters = state.executed
    .filter((query) => query.table === "v_media_cards")
    .flatMap((query) => query.ins ?? [])
    .filter((entry) => entry.column === "id")
    .map((entry) => (Array.isArray(entry.value) ? entry.value.length : 0));
  expect(idFilters.sort((a, b) => a - b)).toEqual([1, 100]);
});

test("category counts with seriesName apply the same membership filter", async () => {
  const seriesId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const memberId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  state.results.media_series = { data: [{ id: seriesId }], error: null };
  state.results.media_item_series = { data: [{ media_item_id: memberId }], error: null };
  state.results.v_media_cards = { data: [], error: null, count: 1 };

  const counts = await countMediaCategoriesServer(new URLSearchParams({ seriesName: "漫威电影宇宙" }));
  expect(Object.keys(counts).sort()).toEqual([...SEARCH_DB_TYPES].sort());
  expect(Object.values(counts).every((total) => total === 1)).toBe(true);
  const cardCounts = state.executed.filter((query) => query.table === "v_media_cards");
  expect(cardCounts.length).toBe(SEARCH_DB_TYPES.length);
  expect(
    cardCounts.every((query) =>
      (query.ins ?? []).some(
        (entry) => entry.column === "id" && Array.isArray(entry.value) && entry.value.includes(memberId),
      ),
    ),
  ).toBe(true);
});

test("series and type without person are ANDed via PostgREST type filter", async () => {
  state.results["rpc:search_media"] = { data: [], error: null, count: 0 };
  await searchMediaServer({ seriesOnly: true, type: "movie" });
  expect(state.executed.every((query) => query.table === "rpc:search_media")).toBe(true);
  // RPC 只做系列匹配；类型由 PostgREST 叠加，避免 search_media 的系列∨类型 OR。
  expect(state.executed[0].args).toMatchObject({ p_series_only: true, p_types: [], p_credit_roles: [] });
  expect(state.executed[0].ins).toEqual([{ column: "type", value: ["movie"] }]);
  expect(state.executed[1].ins).toEqual([{ column: "type", value: ["movie"] }]);
});

test("series and type with person keep RPC args so SQL can AND all three", async () => {
  state.results["rpc:search_media"] = { data: [], error: null, count: 0 };
  await searchMediaServer({
    q: "诺兰",
    seriesOnly: true,
    type: "movie",
    creditRole: "director",
  });
  expect(state.executed[0].args).toEqual({
    p_query: "诺兰",
    p_types: ["movie"],
    p_series_only: true,
    p_credit_roles: ["director"],
  });
  // 人物路径仍由 search_media 内部 AND；不再额外叠 PostgREST 类型筛选。
  expect(state.executed[0].ins).toEqual([]);
});

test("type-only keyword search still forwards types to search_media", async () => {
  state.results["rpc:search_media"] = { data: [], error: null, count: 0 };
  await searchMediaServer({ q: "星际", type: "movie" });
  expect(state.executed[0].args).toMatchObject({
    p_query: "星际",
    p_types: ["movie"],
    p_series_only: false,
    p_credit_roles: [],
  });
  expect(state.executed[0].ins).toEqual([]);
});

test(
  "upcoming filter is OR-combined with watch statuses",
  /* 验证“即将上映”与观看状态同选时按任一满足合并，数据与计数查询一致。 */ async () => {
    state.results.v_media_cards = { data: [], error: null, count: 0 };
    await searchMediaServer({ status: "want_to_watch", upcoming: true });
    const [dataQuery, countQuery] = state.executed;
    expect(dataQuery.ors).toEqual([
      expect.stringMatching(/^status\.in\.\(want_to_watch\),last_air_date\.gte\.\d{4}-\d{2}-\d{2}$/),
    ]);
    expect(countQuery.ors).toEqual(dataQuery.ors);
  },
);

test(
  "status values outside the allowlist never reach the or() expression",
  /* 验证即使调用方未校验，拼入 .or() 的状态也只保留允许值，防止 PostgREST 过滤注入。 */ async () => {
    state.results.v_media_cards = { data: [], error: null, count: 0 };
    await searchMediaServer({ status: "watched,id.neq.0),title.eq.x", upcoming: true });
    expect(state.executed[0].ors).toEqual([
      expect.stringMatching(/^status\.in\.\(watched\),last_air_date\.gte\.\d{4}-\d{2}-\d{2}$/),
    ]);
  },
);

test(
  "upcoming releases merge movies and next episodes with series details",
  /* 验证倒计时候选合并电影与单集，单集用所属剧的标题和海报并链接到季页。 */ async () => {
    state.results.v_all_media = ((request: { columns?: string; gtes: Array<{ column: string }> }) =>
      request.gtes.length > 0
        ? {
            data: [{ id: "m1", type: "movie", title: "Dune", sort_date: "2026-10-09", genres: [], languages: [] }],
            error: null,
          }
        : {
            data: [
              {
                id: "s1",
                type: "tv_show",
                title: "Severance",
                cover_url: "https://example.com/s.jpg",
                summary: "Office.",
                genres: [],
                languages: [],
              },
            ],
            error: null,
          }) as never;
    state.results.media_items = {
      data: [
        {
          id: "e1",
          title: "Echo",
          release_date: "2026-09-28",
          tv_episodes: { season_id: "season-3", episode_number: 5, tv_seasons: { season_number: 3, series_id: "s1" } },
        },
      ],
      error: null,
    };

    const releases = await fetchUpcomingReleasesServer();
    expect(releases.map((item) => item.id)).toEqual(["e1", "m1"]);
    // row.title 有值（Echo）时 subtitle 仍只用季集编号，不拼接集名。
    expect(releases[0]).toMatchObject({
      kind: "episode",
      groupId: "s1",
      title: "Severance",
      subtitle: "第 3 季 · 第 5 集",
      href: "/shows/s1/seasons/season-3",
      cover_url: "https://example.com/s.jpg",
      summary: "Office.",
    });
    expect(releases[0].subtitle).not.toContain("Echo");
    expect(releases[1]).toMatchObject({ kind: "movie", href: "/movies/m1", releaseDate: "2026-10-09" });

    const movieQuery = state.executed.find((req) => req.table === "v_all_media" && (req.gtes?.length ?? 0) > 0);
    const seriesQuery = state.executed.find((req) => req.table === "v_all_media" && (req.ins?.length ?? 0) > 0);
    const episodeQuery = state.executed.find((req) => req.table === "media_items");
    expect(movieQuery?.columns).toBe("id,type,title,sort_date,genres,languages,cover_url,summary");
    expect(seriesQuery?.columns).toBe("id,type,title,sort_date,genres,languages,cover_url,summary");
    expect(episodeQuery?.columns).toBe(
      "id,release_date,tv_episodes!inner(season_id,episode_number,tv_seasons!inner(season_number,series_id))",
    );
    expect(episodeQuery?.columns).not.toMatch(/(^|,)title(,|$)/);
    expect(movieQuery?.columns).not.toMatch(/rating|status|artists|authors|release_year/);
  },
);

test(
  "upcoming releases propagate repository errors so callers can degrade without caching empties",
  /* 验证查询失败仍抛 MediaRepositoryError，由缓存层在 unstable_cache 外接住。 */ async () => {
    state.results.v_all_media = { data: null, error: { code: "57014" } };
    state.results.media_items = { data: [], error: null };

    await expect(fetchUpcomingReleasesServer()).rejects.toBeInstanceOf(MediaRepositoryError);
    await expect(fetchUpcomingReleasesServer()).rejects.toThrow(/fetch upcoming releases/);
  },
);

test("countMediaServer failure carries httpStatus/code/message and does not retry", async () => {
  const dbError = {
    code: "42703",
    message: 'column "authors" does not exist',
    details: null as string | null,
    hint: "Perhaps you meant artists.",
  };
  let calls = 0;
  state.results.v_media_cards = () => {
    calls += 1;
    return { data: null, error: dbError, count: null, status: 400 };
  };

  const err = await countMediaServer({ type: "movie" }).catch((error: unknown) => error);
  expect(err).toMatchObject({
    name: "MediaRepositoryError",
    operation: "count media",
    httpStatus: 400,
    code: "42703",
    dbMessage: 'column "authors" does not exist',
    details: null,
    hint: "Perhaps you meant artists.",
  });
  expect(err).not.toHaveProperty("status");
  expect((err as MediaRepositoryError).cause).not.toHaveProperty("status");
  // 非瞬时库错误不重试（withRetry 默认 maxRetries=2，若误重试会 >1）
  expect(calls).toBe(1);
  expect(JSON.stringify(state.results)).not.toContain("user@");
});

test.each([429, 503, 504])(
  "countMediaServer httpStatus %s with empty message does not retry (matches pre-httpStatus behavior)",
  async (httpStatus) => {
    let calls = 0;
    state.results.v_media_cards = () => {
      calls += 1;
      return { data: null, error: { message: "" }, count: null, status: httpStatus };
    };

    const err = await countMediaServer({ type: "movie" }).catch((error: unknown) => error);
    expect(err).toMatchObject({
      name: "MediaRepositoryError",
      operation: "count media",
      httpStatus,
    });
    expect(err).not.toHaveProperty("status");
    expect((err as MediaRepositoryError).cause).not.toHaveProperty("status");
    expect((err as MediaRepositoryError).dbMessage).toBeUndefined();
    expect(calls).toBe(1);
  },
);

test("searchMediaServer count failure carries httpStatus/code/message without extra retries", async () => {
  const dbError = {
    code: "57014",
    message: "canceling statement due to statement timeout",
    details: null as string | null,
    hint: null as string | null,
  };
  let countCalls = 0;
  state.results.v_media_cards = (req: unknown) => {
    const request = req as { limits: number[]; columns?: string };
    if (request.columns === "id" && request.limits?.[0] === 0) {
      countCalls += 1;
      return { data: [], error: dbError, count: null, status: 500 };
    }
    return { data: [{ id: "m", type: "movie", title: "Ok" }], error: null, count: null, status: 200 };
  };

  await expect(searchMediaServer({ type: "movie" })).rejects.toMatchObject({
    name: "MediaRepositoryError",
    operation: "count media",
    httpStatus: 500,
    code: "57014",
    dbMessage: "canceling statement due to statement timeout",
  });
  expect(countCalls).toBe(1);
});

test("searchMediaServer prefers list failure over a simultaneous count failure", async () => {
  state.results.v_media_cards = (req: unknown) => {
    const request = req as { limits: number[]; columns?: string };
    if (request.columns === "id" && request.limits?.[0] === 0) {
      return {
        data: null,
        error: { code: "57014", message: "canceling statement due to statement timeout", details: null, hint: null },
        count: null,
        status: 500,
      };
    }
    return {
      data: null,
      error: { code: "42501", message: "permission denied", details: null, hint: null },
      count: null,
      status: 401,
    };
  };

  const err = await searchMediaServer({ type: "movie" }).catch((error: unknown) => error);
  expect(err).toMatchObject({
    name: "MediaRepositoryError",
    operation: "fetch media list",
    httpStatus: 401,
    code: "42501",
    dbMessage: "permission denied",
  });
});

test("searchMediaServer data query failure carries httpStatus", async () => {
  state.results.v_media_cards = (req: unknown) => {
    const request = req as { limits: number[]; columns?: string };
    if (request.columns === "id" && request.limits?.[0] === 0) {
      return { data: [], error: null, count: 3, status: 200 };
    }
    return {
      data: null,
      error: { code: "42501", message: "permission denied", details: null, hint: null },
      count: null,
      status: 401,
    };
  };

  const err = await searchMediaServer({ type: "movie" }).catch((error: unknown) => error);
  expect(err).toMatchObject({
    name: "MediaRepositoryError",
    operation: "fetch media list",
    httpStatus: 401,
    code: "42501",
    dbMessage: "permission denied",
  });
  expect(err).not.toHaveProperty("status");
});

test("searchMediaServer success path still returns rows and exact total", async () => {
  state.results.v_media_cards = (req: unknown) => {
    const request = req as { limits: number[]; columns?: string };
    if (request.columns === "id" && request.limits?.[0] === 0) {
      return { data: [], error: null, count: 42, status: 200 };
    }
    return {
      data: [{ id: "m1", type: "movie", title: "Dune", genres: [], languages: [] }],
      error: null,
      count: null,
      status: 200,
    };
  };

  await expect(searchMediaServer({ type: "movie", limit: 10 })).resolves.toMatchObject({
    total: 42,
    rows: [expect.objectContaining({ id: "m1", title: "Dune" })],
  });
  expect(state.executed.some((query) => query.head === true)).toBe(false);
  expect(state.executed.some((query) => query.columns === "id" && query.limits?.[0] === 0)).toBe(true);
});

test("countMediaServer treats count null and 0 as total 0 / 0", async () => {
  state.results.v_media_cards = { data: [], error: null, count: null, status: 200 };
  await expect(countMediaServer({ type: "movie" })).resolves.toBe(0);

  state.executed = [];
  state.results.v_media_cards = { data: [], error: null, count: 0, status: 200 };
  await expect(countMediaServer({ type: "movie" })).resolves.toBe(0);
});

test("fetchMediaCardsServer with includeTotal=false skips count query", async () => {
  state.results.v_media_cards = {
    data: [{ id: "m", type: "movie", title: "Only rows" }],
    error: null,
    count: 99,
    status: 200,
  };
  const rows = await fetchMediaCardsServer({ type: "movie", limit: 5 });
  expect(rows).toHaveLength(1);
  expect(state.executed).toHaveLength(1);
  expect(state.executed[0].limits).toEqual([]);
  expect(state.executed[0].columns).not.toBe("id");
});

test("countMediaServer empty message leaves dbMessage unset; httpStatus 0 is kept", async () => {
  state.results.v_media_cards = {
    data: null,
    error: { message: "   ", code: "PGRST301" },
    count: null,
    status: 0,
  };
  const err = await countMediaServer({ type: "movie" }).catch((error: unknown) => error);
  expect(err).toMatchObject({
    name: "MediaRepositoryError",
    operation: "count media",
    httpStatus: 0,
    code: "PGRST301",
  });
  expect((err as MediaRepositoryError).dbMessage).toBeUndefined();
  expect(err).not.toHaveProperty("status");
});
