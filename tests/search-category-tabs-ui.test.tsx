import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, afterEach, expect, test, vi } from "vitest";
import { useSyncExternalStore } from "react";
import SearchClient from "@/app/search/SearchClient";
import { buildMediaSearchQuery } from "@/lib/api/search-state";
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

/** 按 type 返回不同 total；未知或失败类型可配置。 */
function mockCountsAndResults(totals: Record<string, number | "fail">) {
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = new URL(String(input), "http://localhost");
    const type = url.searchParams.get("type") || "";
    const value = totals[type];
    if (value === "fail") return new Response("{}", { status: 500 });
    const total = typeof value === "number" ? value : 0;
    return new Response(JSON.stringify({ rows: [], total }));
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

test("changing the query shows ellipsis until new counts arrive, and re-picks when current type is empty", async () => {
  window.history.replaceState(null, "", "/search?type=movie");
  const counts = { movie: 12, tv_show: 6, album: 7, music: 0, book: 3 };
  mockCountsAndResults({ movie: 0, tv_show: 9, album: 0, music: 0, book: 0 });
  render(<SearchClient {...searchProps(resultFor("?type=movie", 12), "movie", counts)} />);

  fireEvent.change(screen.getByRole("textbox", { name: "搜索媒体" }), { target: { value: "新词" } });
  await waitFor(() => {
    expect(screen.getByRole("tab", { name: /电影/ })).toHaveTextContent("…");
  });
  await waitFor(() => {
    expect(screen.getByRole("tab", { name: /电视节目/ })).toHaveTextContent("9");
  });
  await waitFor(() => {
    expect(new URLSearchParams(window.location.search).get("type")).toBe("tv_show");
  });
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
