import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  buildCategoryCountQuery,
  buildCategoryCountsOnlyQuery,
  categoryCountFilterKey,
  fetchSearchCategoryCounts,
  isNonRetryableCountFailure,
  pickDefaultCategoryTab,
  readSingleCategoryType,
  resolveCategoryAfterCounts,
  SEARCH_CATEGORY_TABS,
  SEARCH_REQUEST_DEBOUNCE_MS,
  searchCategoryLabel,
  searchKeyWithoutPagination,
  unavailableCategoryCounts,
} from "@/components/search/search-category-tabs";

describe("search category tabs helpers", () => {
  it("lists media categories with existing Chinese labels", () => {
    expect([...SEARCH_CATEGORY_TABS]).toEqual(["movie", "tv_show", "album", "music", "book"]);
    expect(SEARCH_CATEGORY_TABS.map(searchCategoryLabel)).toEqual(["电影", "电视节目", "专辑", "歌曲", "图书"]);
  });

  it("requires a strict single category value from type=", () => {
    expect(readSingleCategoryType([])).toBeNull();
    expect(readSingleCategoryType(["movie"])).toBe("movie");
    expect(readSingleCategoryType(["movie", "tv_show"])).toBeNull();
    expect(readSingleCategoryType(["movie", "series"])).toBeNull();
    expect(readSingleCategoryType(["series"])).toBeNull();
    expect(readSingleCategoryType(["music"])).toBe("music");
  });

  it("picks the largest count and breaks ties by tab order", () => {
    expect(
      pickDefaultCategoryTab({
        movie: 3,
        tv_show: 12,
        album: 12,
        music: 1,
        book: 0,
      }),
    ).toBe("tv_show");
    expect(pickDefaultCategoryTab({ movie: 0, tv_show: 0, album: 0, music: 0, book: 0 })).toBe("movie");
    expect(pickDefaultCategoryTab({ movie: null, tv_show: null, album: 2, music: null, book: null })).toBe("album");
  });

  it("keeps the current type after counts refresh only when it still has results", () => {
    const counts = { movie: 0, tv_show: 4, album: 1, music: 0, book: 2 };
    expect(resolveCategoryAfterCounts("movie", counts)).toBe("tv_show");
    expect(resolveCategoryAfterCounts("book", counts)).toBe("book");
    expect(resolveCategoryAfterCounts(null, counts)).toBe("tv_show");
  });

  it("keeps the URL type when that category's count query failed", () => {
    const counts = { movie: 0, tv_show: 4, album: null, music: 0, book: 2 };
    expect(resolveCategoryAfterCounts("album", counts)).toBe("album");
    expect(
      resolveCategoryAfterCounts("movie", { movie: null, tv_show: null, album: null, music: null, book: null }),
    ).toBe("movie");
  });

  it("builds a limit=1 count query for one type while keeping other filters", () => {
    const query = buildCategoryCountQuery(new URLSearchParams("q=夜&status=watched&page=3"), "album");
    const params = new URLSearchParams(query);
    expect(params.get("q")).toBe("夜");
    expect(params.get("type")).toBe("album");
    expect(params.get("status")).toBe("watched");
    expect(params.get("limit")).toBe("1");
    expect(params.get("offset")).toBe("0");
    expect(params.has("page")).toBe(false);
  });

  it("builds a single count=only query without type or pagination", () => {
    const query = buildCategoryCountsOnlyQuery(
      new URLSearchParams("q=夜&type=movie&status=watched&page=3&series=true"),
    );
    const params = new URLSearchParams(query);
    expect(params.get("count")).toBe("only");
    expect(params.get("q")).toBe("夜");
    expect(params.get("status")).toBe("watched");
    expect(params.has("type")).toBe(false);
    expect(params.has("series")).toBe(false);
    expect(params.has("page")).toBe(false);
    expect(params.has("limit")).toBe(false);
    expect(params.has("offset")).toBe(false);
  });

  it("keys count refreshes without type or page", () => {
    expect(categoryCountFilterKey(new URLSearchParams("q=夜&type=movie&page=2&status=watched"))).toBe(
      "q=%E5%A4%9C&status=watched",
    );
  });

  it("keeps seriesName in the category count filter key", () => {
    expect(
      categoryCountFilterKey(
        new URLSearchParams("seriesName=%E6%BC%AB%E5%A8%81%E7%94%B5%E5%BD%B1%E5%AE%87%E5%AE%99&type=movie&page=2"),
      ),
    ).toBe("seriesName=%E6%BC%AB%E5%A8%81%E7%94%B5%E5%BD%B1%E5%AE%87%E5%AE%99");
  });

  it("compares media query keys ignoring pagination offset", () => {
    expect(searchKeyWithoutPagination("type=movie&limit=30&offset=0")).toBe(
      searchKeyWithoutPagination("type=movie&limit=30&offset=30"),
    );
    expect(searchKeyWithoutPagination("type=movie&limit=30&offset=0")).not.toBe(
      searchKeyWithoutPagination("type=tv_show&limit=30&offset=0"),
    );
  });

  it("exposes a 300ms debounce window for search requests", () => {
    expect(SEARCH_REQUEST_DEBOUNCE_MS).toBe(300);
  });

  it("treats HTTP 429 and body code 57014 as non-retryable count failures", () => {
    expect(isNonRetryableCountFailure(429, { error: "rate limited" })).toBe(true);
    expect(isNonRetryableCountFailure(503, { code: "57014", error: "Unable to load media" })).toBe(true);
    expect(isNonRetryableCountFailure(503, { error: "Unable to load media" })).toBe(false);
    expect(isNonRetryableCountFailure(500, null)).toBe(false);
  });
});

describe("fetchSearchCategoryCounts", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses a single count=only request and maps the counts payload", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          counts: { movie: 12, tv_show: 4, album: 7, music: 0, book: 3 },
        }),
      ),
    );

    const counts = await fetchSearchCategoryCounts(new URLSearchParams("q=夜&type=movie&page=2"));
    expect(counts).toEqual({
      movie: 12,
      tv_show: 4,
      album: 7,
      music: 0,
      book: 3,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    const url = new URL(String(vi.mocked(fetch).mock.calls[0]![0]), "http://localhost");
    expect(url.pathname).toBe("/api/media");
    expect(url.searchParams.get("count")).toBe("only");
    expect(url.searchParams.get("q")).toBe("夜");
    expect(url.searchParams.has("type")).toBe(false);
  });

  it("returns unavailable counts once on HTTP 429 without retrying", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: "Too Many Requests" }), { status: 429 }));

    const counts = await fetchSearchCategoryCounts(new URLSearchParams("q=夜"));
    expect(counts).toEqual(unavailableCategoryCounts());
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("returns unavailable counts once on Postgres 57014 without retrying", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ code: "57014", error: "Unable to load media" }), { status: 503 }),
    );

    const counts = await fetchSearchCategoryCounts(new URLSearchParams("q=夜"));
    expect(counts).toEqual(unavailableCategoryCounts());
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("maps missing category fields to null without breaking other counts", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ counts: { movie: 12, album: 7, music: 0, book: 3 } })),
    );

    const counts = await fetchSearchCategoryCounts(new URLSearchParams("q=夜"));
    expect(counts).toEqual({
      movie: 12,
      tv_show: null,
      album: 7,
      music: 0,
      book: 3,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("rethrows abort errors so callers can ignore stale responses", async () => {
    const controller = new AbortController();
    vi.mocked(fetch).mockImplementation(async (_input, init) => {
      const signal = init?.signal;
      return await new Promise<Response>((_resolve, reject) => {
        const abort = () => reject(new DOMException("Aborted", "AbortError"));
        if (signal?.aborted) {
          abort();
          return;
        }
        signal?.addEventListener("abort", abort, { once: true });
      });
    });

    const pending = fetchSearchCategoryCounts(new URLSearchParams("q=夜"), controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
