import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  buildCategoryCountQuery,
  categoryCountFilterKey,
  fetchSearchCategoryCounts,
  pickDefaultCategoryTab,
  readSingleCategoryType,
  resolveCategoryAfterCounts,
  SEARCH_CATEGORY_TABS,
  searchCategoryLabel,
  searchKeyWithoutPagination,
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

  it("keys count refreshes without type or page", () => {
    expect(categoryCountFilterKey(new URLSearchParams("q=夜&type=movie&page=2&status=watched"))).toBe(
      "q=%E5%A4%9C&status=watched",
    );
  });

  it("compares media query keys ignoring pagination offset", () => {
    expect(searchKeyWithoutPagination("type=movie&limit=30&offset=0")).toBe(
      searchKeyWithoutPagination("type=movie&limit=30&offset=30"),
    );
    expect(searchKeyWithoutPagination("type=movie&limit=30&offset=0")).not.toBe(
      searchKeyWithoutPagination("type=tv_show&limit=30&offset=0"),
    );
  });
});

describe("fetchSearchCategoryCounts", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns totals from Promise.allSettled and uses a dash-ready null on failure", async () => {
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = new URL(String(input), "http://localhost");
      const type = url.searchParams.get("type");
      if (type === "tv_show") return new Response("{}", { status: 500 });
      if (type === "movie") return new Response(JSON.stringify({ rows: [], total: 12 }));
      if (type === "album") return new Response(JSON.stringify({ rows: [], total: 7 }));
      if (type === "music") return new Response(JSON.stringify({ rows: [], total: 0 }));
      return new Response(JSON.stringify({ rows: [], total: 3 }));
    });

    const counts = await fetchSearchCategoryCounts(new URLSearchParams("q=夜"));
    expect(counts).toEqual({
      movie: 12,
      tv_show: null,
      album: 7,
      music: 0,
      book: 3,
    });
    expect(fetch).toHaveBeenCalledTimes(5);
  });
});
