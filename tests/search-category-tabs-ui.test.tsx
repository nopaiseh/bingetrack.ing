import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, afterEach, expect, test, vi } from "vitest";
import { useSyncExternalStore } from "react";
import SearchClient from "@/app/search/SearchClient";
import { buildMediaSearchQuery } from "@/lib/api/search-state";
import { SEARCH_REQUEST_DEBOUNCE_MS } from "@/components/search/search-category-tabs";
import type { MediaCard } from "@/lib/types";
import type { SearchCategoryTab } from "@/components/search/search-category-tabs";

vi.mock(
  "next/navigation",
  /* 模拟搜索路由，并使搜索参数订阅浏览器地址变化。 */ () => ({
    usePathname: /* 固定返回搜索页路径。 */ () => "/search",
    useSearchParams: /* 用外部存储订阅读取地址中的查询串，并转换为 URLSearchParams。 */ () =>
      new URLSearchParams(
        useSyncExternalStore(
          /** 订阅 popstate 事件，让地址变更通知测试中的搜索组件。 */
          (notify) => {
            window.addEventListener("popstate", notify);
            return /* 解除 popstate 订阅。 */ () => window.removeEventListener("popstate", notify);
          },
          /** 返回当前查询串作为外部存储快照。 */
          () => window.location.search,
        ),
      ),
  }),
);

beforeEach(() => {
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history);
    vi.spyOn(window.history, method).mockImplementation((...args) => {
      original(...args);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
  }
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const options = { genres: [], regions: [], languages: [], years: [] };

function searchProps(
  initialResult: { rows: MediaCard[]; total: number; error: string | null; key: string },
  category: SearchCategoryTab = "movie",
  counts: Record<SearchCategoryTab, number | null>,
  autoPicked = false,
) {
  return {
    initialOptions: options,
    initialResult,
    initialCategory: category,
    initialAutoPicked: autoPicked,
    initialCounts: counts,
  };
}

/** 首屏结果键与当前 URL 对齐。 */
const resultFor = (search: string, total = 0) => ({
  rows: [],
  total,
  error: null,
  key: buildMediaSearchQuery(new URLSearchParams(search)),
});

function isCountOnlyUrl(input: RequestInfo | URL): boolean {
  const url = new URL(String(input), "http://localhost");
  return url.searchParams.get("count") === "only";
}

function isListUrl(input: RequestInfo | URL): boolean {
  return !isCountOnlyUrl(input);
}

/** 按 type 返回不同 total；count=only 一次返回；未知或失败类型可配置。 */
function mockCountsAndResults(totals: Record<string, number | "fail">) {
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.searchParams.get("count") === "only") {
      const counts: Record<string, number> = {};
      for (const type of ["movie", "tv_show", "album", "music", "book"] as const) {
        const value = totals[type];
        if (value === "fail") return new Response(JSON.stringify({ error: "Unable to load media" }), { status: 500 });
        counts[type] = typeof value === "number" ? value : 0;
      }
      return new Response(JSON.stringify({ counts }));
    }
    const type = url.searchParams.get("type") || "";
    const value = totals[type];
    const total = typeof value === "number" ? value : 0;
    return new Response(JSON.stringify({ rows: [], total }));
  });
}

async function advanceSearchDebounce() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(SEARCH_REQUEST_DEBOUNCE_MS);
  });
  // 放行 setTimeout 回调里启动的 fetch Promise。
  await act(async () => {
    await Promise.resolve();
  });
}

test("tabs render per-category counts from parallel /api/media requests", async () => {
  window.history.replaceState(null, "", "/search?q=夜&type=movie");
  const counts = { movie: 12, tv_show: 6, album: 7, music: 0, book: 3 };
  mockCountsAndResults(counts);
  render(<SearchClient {...searchProps(resultFor("?q=夜&type=movie", 12), "movie", counts)} />);

  const tablist = await screen.findByRole("tablist", { name: "按分类查看搜索结果" });
  expect(within(tablist).getByRole("tab", { name: /电影/ })).toHaveTextContent("12");
  expect(within(tablist).getByRole("tab", { name: /电视节目/ })).toHaveTextContent("6");
  expect(within(tablist).getByRole("tab", { name: /专辑/ })).toHaveTextContent("7");
  expect(within(tablist).getByRole("tab", { name: /歌曲/ })).toHaveTextContent("0");
  expect(within(tablist).getByRole("tab", { name: /图书/ })).toHaveTextContent("3");
  expect(within(tablist).getByRole("tab", { name: /电影/ })).toHaveAttribute("aria-selected", "true");
  expect(within(tablist).getByRole("tab", { name: /电影/ })).toHaveAttribute("aria-controls", "search-panel-movie");
  expect(within(tablist).getByRole("tab", { name: /专辑/ })).not.toHaveAttribute("aria-controls");
});

test("default tab is the category with the largest count when type is missing", async () => {
  window.history.replaceState(null, "", "/search?q=夜");
  const counts = { movie: 3, tv_show: 12, album: 7, music: 1, book: 0 };
  mockCountsAndResults(counts);
  render(<SearchClient {...searchProps(resultFor("?q=夜&type=tv_show", 12), "tv_show", counts, true)} />);

  await waitFor(() => {
    expect(new URLSearchParams(window.location.search).get("type")).toBe("tv_show");
  });
  const tab = screen.getByRole("tab", { name: /电视节目/ });
  expect(tab).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("已为你打开匹配最好的分类。空分类不可选。")).toBeInTheDocument();
});

test("empty category tab is disabled and not selectable", async () => {
  window.history.replaceState(null, "", "/search?q=夜&type=movie");
  const counts = { movie: 12, tv_show: 6, album: 0, music: 0, book: 3 };
  mockCountsAndResults(counts);
  render(<SearchClient {...searchProps(resultFor("?q=夜&type=movie", 12), "movie", counts)} />);

  const album = screen.getByRole("tab", { name: /专辑/ });
  expect(album).toBeDisabled();
  expect(album).toHaveAttribute("aria-selected", "false");
  fireEvent.click(album);
  expect(new URLSearchParams(window.location.search).get("type")).toBe("movie");
});

test("clicking a tab updates the URL type and resets page", async () => {
  window.history.replaceState(null, "", "/search?q=夜&type=movie&page=2&status=watched");
  const counts = { movie: 40, tv_show: 6, album: 7, music: 1, book: 3 };
  mockCountsAndResults(counts);
  render(<SearchClient {...searchProps(resultFor("?q=夜&type=movie&page=2&status=watched", 40), "movie", counts)} />);

  fireEvent.click(screen.getByRole("tab", { name: /专辑/ }));

  await waitFor(() => {
    const params = new URLSearchParams(window.location.search);
    expect(params.get("type")).toBe("album");
    expect(params.get("q")).toBe("夜");
    expect(params.get("status")).toBe("watched");
    expect(params.has("page")).toBe(false);
  });
  expect(screen.getByRole("tab", { name: /专辑/ })).toHaveAttribute("aria-selected", "true");
});

test("failed category count shows a dash instead of breaking other tabs", async () => {
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 12, tv_show: null, album: 7, music: 0, book: 3 };
  mockCountsAndResults({ movie: 12, tv_show: "fail", album: 7, music: 0, book: 3 });
  render(<SearchClient {...searchProps(resultFor("?type=movie", 12), "movie", counts)} />);

  const tablist = screen.getByRole("tablist", { name: "按分类查看搜索结果" });
  expect(within(tablist).getByRole("tab", { name: /电视节目/ })).toHaveTextContent("—");
  expect(within(tablist).getByRole("tab", { name: /电影/ })).toHaveTextContent("12");
  expect(within(tablist).getByRole("tab", { name: /专辑/ })).toHaveTextContent("7");
});

test("count failures keep the URL type instead of auto-picking another tab", async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/search?type=book&q=旧");
  const counts = { movie: 3, tv_show: 2, album: 1, music: 0, book: 4 };
  mockCountsAndResults({ movie: "fail", tv_show: "fail", album: "fail", music: "fail", book: "fail" });
  render(<SearchClient {...searchProps(resultFor("?type=book&q=旧", 4), "book", counts)} />);

  fireEvent.change(screen.getByRole("textbox", { name: "搜索媒体" }), { target: { value: "新" } });
  // 输入防抖提交 URL 后立即触发 count=only，单次防抖窗口即可拿到结果。
  await advanceSearchDebounce();
  expect(screen.getByRole("tab", { name: /图书/ })).toHaveTextContent("—");
  expect(new URLSearchParams(window.location.search).get("type")).toBe("book");
  expect(screen.getByRole("tab", { name: /图书/ })).toHaveAttribute("aria-selected", "true");
});

test("changing the query shows ellipsis until new counts arrive, and re-picks when current type is empty", async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 12, tv_show: 6, album: 7, music: 0, book: 3 };
  let resolveCounts: ((value: Response) => void) | undefined;
  vi.mocked(fetch).mockImplementation(async (input) => {
    if (isCountOnlyUrl(input)) {
      return await new Promise<Response>((resolve) => {
        resolveCounts = resolve;
      });
    }
    return new Response(JSON.stringify({ rows: [], total: 0 }));
  });
  render(<SearchClient {...searchProps(resultFor("?type=movie", 12), "movie", counts)} />);

  fireEvent.change(screen.getByRole("textbox", { name: "搜索媒体" }), { target: { value: "新词" } });
  await advanceSearchDebounce();
  expect(screen.getByRole("tab", { name: /电影/ })).toHaveTextContent("…");
  expect(resolveCounts).toBeTypeOf("function");

  await act(async () => {
    resolveCounts?.(new Response(JSON.stringify({ counts: { movie: 0, tv_show: 9, album: 0, music: 0, book: 0 } })));
    await Promise.resolve();
  });
  expect(screen.getByRole("tab", { name: /电视节目/ })).toHaveTextContent("9");
  expect(new URLSearchParams(window.location.search).get("type")).toBe("tv_show");
});

test("switching category tabs does not restart a pending count=only request", async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 12, tv_show: 6, album: 7, music: 0, book: 3 };
  let resolveCounts: ((value: Response) => void) | undefined;
  let countOnlyCalls = 0;
  vi.mocked(fetch).mockImplementation(async (input) => {
    if (isCountOnlyUrl(input)) {
      countOnlyCalls += 1;
      return await new Promise<Response>((resolve) => {
        resolveCounts = resolve;
      });
    }
    return new Response(JSON.stringify({ rows: [], total: 12 }));
  });
  render(<SearchClient {...searchProps(resultFor("?type=movie", 12), "movie", counts)} />);

  fireEvent.click(screen.getByRole("button", { name: "想看" }));
  await advanceSearchDebounce();
  expect(countOnlyCalls).toBe(1);

  // type 不进 countFilterKey：切标签不应 abort／重开计数请求。
  fireEvent.click(screen.getByRole("tab", { name: /电视节目/ }));
  await advanceSearchDebounce();
  expect(countOnlyCalls).toBe(1);
  expect(new URLSearchParams(window.location.search).get("type")).toBe("tv_show");

  await act(async () => {
    resolveCounts?.(new Response(JSON.stringify({ counts: { movie: 4, tv_show: 9, album: 0, music: 0, book: 0 } })));
    await Promise.resolve();
  });
  expect(screen.getByRole("tab", { name: /电视节目/ })).toHaveTextContent("9");
  expect(countOnlyCalls).toBe(1);
});

test("rapid filter changes debounce into one count=only batch", async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 12, tv_show: 6, album: 7, music: 0, book: 3 };
  mockCountsAndResults({ movie: 1, tv_show: 2, album: 3, music: 0, book: 0 });
  render(<SearchClient {...searchProps(resultFor("?type=movie", 12), "movie", counts)} />);

  fireEvent.click(screen.getByRole("button", { name: "想看" }));
  fireEvent.click(screen.getByRole("button", { name: "在看" }));
  fireEvent.click(screen.getByRole("button", { name: "已看" }));

  expect(vi.mocked(fetch).mock.calls.filter(([input]) => isCountOnlyUrl(input)).length).toBe(0);

  await act(async () => {
    await vi.advanceTimersByTimeAsync(SEARCH_REQUEST_DEBOUNCE_MS - 1);
  });
  expect(vi.mocked(fetch).mock.calls.filter(([input]) => isCountOnlyUrl(input)).length).toBe(0);

  await advanceSearchDebounce();

  const countCalls = vi.mocked(fetch).mock.calls.filter(([input]) => isCountOnlyUrl(input));
  expect(countCalls).toHaveLength(1);
  const countUrl = new URL(String(countCalls[0]![0]), "http://localhost");
  expect(countUrl.searchParams.get("count")).toBe("only");
  expect(countUrl.searchParams.get("status")).toBe("want_to_watch,watching,watched");
  expect(countUrl.searchParams.has("type")).toBe(false);

  const listCalls = vi.mocked(fetch).mock.calls.filter(([input]) => isListUrl(input));
  expect(listCalls).toHaveLength(1);
});

test("HTTP 429 on counts shows dashes without retrying or breaking the list", async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 12, tv_show: 6, album: 7, music: 0, book: 3 };
  vi.mocked(fetch).mockImplementation(async (input) => {
    if (isCountOnlyUrl(input)) {
      return new Response(JSON.stringify({ error: "Too Many Requests" }), { status: 429 });
    }
    return new Response(JSON.stringify({ rows: [], total: 4 }));
  });
  render(<SearchClient {...searchProps(resultFor("?type=movie", 12), "movie", counts)} />);

  fireEvent.click(screen.getByRole("button", { name: "想看" }));
  await advanceSearchDebounce();

  expect(screen.getByRole("tab", { name: /电影/ })).toHaveTextContent("—");
  expect(vi.mocked(fetch).mock.calls.filter(([input]) => isCountOnlyUrl(input))).toHaveLength(1);
  expect(vi.mocked(fetch).mock.calls.filter(([input]) => isListUrl(input)).length).toBeGreaterThanOrEqual(1);
  expect(screen.getByText(/找到 4/)).toBeInTheDocument();
});

test("Postgres 57014 on counts shows dashes without retrying", async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 12, tv_show: 6, album: 7, music: 0, book: 3 };
  vi.mocked(fetch).mockImplementation(async (input) => {
    if (isCountOnlyUrl(input)) {
      return new Response(JSON.stringify({ code: "57014", error: "Unable to load media" }), { status: 503 });
    }
    return new Response(JSON.stringify({ rows: [], total: 2 }));
  });
  render(<SearchClient {...searchProps(resultFor("?type=movie", 12), "movie", counts)} />);

  fireEvent.click(screen.getByRole("button", { name: "想看" }));
  await advanceSearchDebounce();

  expect(screen.getByRole("tab", { name: /电影/ })).toHaveTextContent("—");
  expect(vi.mocked(fetch).mock.calls.filter(([input]) => isCountOnlyUrl(input))).toHaveLength(1);
});

test("stale count responses are ignored after a newer filter change", async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 12, tv_show: 6, album: 7, music: 0, book: 3 };
  let resolveFirst: ((value: Response) => void) | undefined;
  let countOnlyCalls = 0;
  vi.mocked(fetch).mockImplementation(async (input) => {
    if (isCountOnlyUrl(input)) {
      countOnlyCalls += 1;
      if (countOnlyCalls === 1) {
        return await new Promise<Response>((resolve) => {
          resolveFirst = resolve;
        });
      }
      return new Response(JSON.stringify({ counts: { movie: 1, tv_show: 0, album: 0, music: 0, book: 0 } }));
    }
    return new Response(JSON.stringify({ rows: [], total: 1 }));
  });
  render(<SearchClient {...searchProps(resultFor("?type=movie", 12), "movie", counts)} />);

  fireEvent.click(screen.getByRole("button", { name: "想看" }));
  await advanceSearchDebounce();
  expect(countOnlyCalls).toBe(1);

  fireEvent.click(screen.getByRole("button", { name: "已看" }));
  await advanceSearchDebounce();
  expect(countOnlyCalls).toBe(2);

  await act(async () => {
    resolveFirst?.(
      new Response(JSON.stringify({ counts: { movie: 99, tv_show: 99, album: 99, music: 99, book: 99 } })),
    );
    await Promise.resolve();
  });

  expect(screen.getByRole("tab", { name: /电影/ })).toHaveTextContent("1");
  expect(screen.getByRole("tab", { name: /电影/ })).not.toHaveTextContent("99");
});

test("arrow keys move among selectable category tabs", async () => {
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 12, tv_show: 6, album: 0, music: 1, book: 0 };
  mockCountsAndResults(counts);
  render(<SearchClient {...searchProps(resultFor("?type=movie", 12), "movie", counts)} />);

  const movie = screen.getByRole("tab", { name: /电影/ });
  expect(screen.getByRole("tab", { name: /歌曲/ })).not.toBeDisabled();
  movie.focus();
  const tablist = screen.getByRole("tablist", { name: "按分类查看搜索结果" });
  fireEvent.keyDown(tablist, { key: "ArrowRight" });
  await waitFor(() => {
    expect(new URLSearchParams(window.location.search).get("type")).toBe("tv_show");
  });
  fireEvent.keyDown(tablist, { key: "ArrowRight" });
  await waitFor(() => {
    expect(new URLSearchParams(window.location.search).get("type")).toBe("music");
  });
  fireEvent.keyDown(tablist, { key: "ArrowLeft" });
  await waitFor(() => {
    expect(new URLSearchParams(window.location.search).get("type")).toBe("tv_show");
  });
});

test("filter panel no longer exposes a duplicate type multi-select", async () => {
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 1, tv_show: 0, album: 0, music: 0, book: 0 };
  mockCountsAndResults(counts);
  render(<SearchClient {...searchProps(resultFor("?type=movie", 1), "movie", counts)} />);

  expect(screen.queryByRole("group", { name: "分类" })).not.toBeInTheDocument();
  expect(screen.getByRole("tablist", { name: "按分类查看搜索结果" })).toBeInTheDocument();
  expect(screen.getByRole("group", { name: "人物" })).toBeInTheDocument();
  await act(async () => {});
});

test("即将上映建议去掉 type 后按新计数重选，不回落到首屏分类", async () => {
  window.history.replaceState(null, "", "/search?q=没有&type=book");
  const initialCounts = { movie: 0, tv_show: 0, album: 0, music: 0, book: 0 };
  mockCountsAndResults({ movie: 8, tv_show: 2, album: 0, music: 0, book: 0 });
  render(<SearchClient {...searchProps(resultFor("?q=没有&type=book", 0), "book", initialCounts)} />);

  fireEvent.click(within(await screen.findByRole("status")).getByRole("button", { name: "即将上映" }));

  await waitFor(() => {
    const params = new URLSearchParams(window.location.search);
    expect(params.get("status")).toBe("upcoming");
    expect(params.get("type")).toBe("movie");
    expect(params.has("q")).toBe(false);
  });
  expect(screen.getByRole("tab", { name: /电影/ })).toHaveAttribute("aria-selected", "true");
});

test("翻页时保留当前分类卡片，不立刻换成骨架屏", async () => {
  const pageOneCard: MediaCard = {
    id: "movie-1",
    title: "第一页电影",
    type: "movies",
    dbType: "movie",
    status: "watched",
    date: "2024-01-01",
    rating: 8,
    genres: [],
    languages: [],
    cover_url: "",
  };
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 62, tv_show: 0, album: 0, music: 0, book: 0 };
  Element.prototype.scrollIntoView = vi.fn();
  let resolvePageTwo: ((value: Response) => void) | undefined;
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.searchParams.get("count") === "only") {
      return new Response(JSON.stringify({ counts: { movie: 62, tv_show: 0, album: 0, music: 0, book: 0 } }));
    }
    if (url.searchParams.get("offset") === "30") {
      return await new Promise<Response>((resolve) => {
        resolvePageTwo = resolve;
      });
    }
    return new Response(JSON.stringify({ rows: [pageOneCard], total: 62 }));
  });
  render(
    <SearchClient
      {...searchProps(
        { rows: [pageOneCard], total: 62, error: null, key: buildMediaSearchQuery(new URLSearchParams("type=movie")) },
        "movie",
        counts,
      )}
    />,
  );

  expect(screen.getByText("第一页电影")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "下一页" }));
  // 翻页加载中仍保留旧卡片，不会铺满一页骨架。
  expect(screen.getByText("第一页电影")).toBeInTheDocument();
  expect(screen.getAllByText("第一页电影")).toHaveLength(1);
  expect(document.querySelectorAll(".search-media-card").length).toBe(1);
  expect(new URLSearchParams(window.location.search).get("page")).toBe("2");

  await waitFor(() => {
    expect(resolvePageTwo).toBeTypeOf("function");
  });
  await act(async () => {
    resolvePageTwo?.(new Response(JSON.stringify({ rows: [], total: 62 })));
  });
});

test("无 type 的 page=2 在同步前按第 1 页展示，不显示第 2 页区间", async () => {
  window.history.replaceState(null, "", "/search?page=2");
  const counts = { movie: 62, tv_show: 0, album: 0, music: 0, book: 0 };
  mockCountsAndResults(counts);
  render(<SearchClient {...searchProps(resultFor("?type=movie", 62), "movie", counts, true)} />);

  expect(screen.queryByText(/31–60/)).not.toBeInTheDocument();
  await waitFor(() => {
    const params = new URLSearchParams(window.location.search);
    expect(params.get("type")).toBe("movie");
    expect(params.has("page")).toBe(false);
  });
});
