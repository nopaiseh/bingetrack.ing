import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, afterEach, expect, test, vi } from "vitest";
import { useSyncExternalStore } from "react";
import SearchClient from "@/app/search/SearchClient";
import { SEARCH_REQUEST_DEBOUNCE_MS } from "@/components/search/search-category-tabs";
import { buildMediaSearchQuery } from "@/lib/api/search-state";
import type { MediaCard } from "@/lib/types";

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

// 模拟 Next.js 对 History API 的同步：写入地址后通知订阅者读取新参数。
beforeEach(
  /* 在每次测试前模拟 History API 的通知行为，并替换全局 fetch。 */ () => {
    for (const method of ["pushState", "replaceState"] as const) {
      const original = window.history[method].bind(window.history);
      vi.spyOn(window.history, method).mockImplementation(
        /* 保留原始地址写入操作，再发送 popstate 通知组件同步参数。 */ (...args) => {
          original(...args);
          window.dispatchEvent(new PopStateEvent("popstate"));
        },
      );
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ rows: [], total: 5 }))),
    );
  },
);
afterEach(
  /* 恢复测试替换的全局变量。 */ () => {
    vi.unstubAllGlobals();
  },
);

const options = { genres: [], regions: [], languages: [], years: [] };

const emptyCounts = { movie: 5, tv_show: 2, album: 1, music: 0, book: 1 } as const;
function searchProps(
  initialResult: { rows: MediaCard[]; total: number; error: string | null; key: string },
  category: "movie" | "tv_show" | "album" | "music" | "book" = "movie",
  counts: Record<string, number | null> = emptyCounts,
) {
  return {
    initialOptions: options,
    initialResult,
    initialCategory: category,
    initialAutoPicked: false,
    initialCounts: counts as typeof emptyCounts,
  };
}
/** 构造带指定 URL 查询键的空首屏结果，并提供可分页的固定总数。 */
const resultFor = (search: string, total = 62) => ({
  rows: [],
  total,
  error: null,
  key: buildMediaSearchQuery(new URLSearchParams(search)),
});

test(
  "hydrating or remounting page two preserves its URL without another media request",
  /* 验证第二页首屏挂载及再次挂载都保留地址；分类计数请求除外。 */ async () => {
    vi.useFakeTimers();
    try {
      window.history.replaceState(null, "", "/search?q=电影&type=movie&page=2");
      const props = searchProps(resultFor(window.location.search));
      const view = render(<SearchClient {...props} />);
      await act(/* 推进模拟时间，让首轮挂载的防抖任务完成。 */ () => vi.advanceTimersByTimeAsync(500));
      expect(new URLSearchParams(window.location.search).get("page")).toBe("2");
      const mediaCalls = () =>
        vi.mocked(fetch).mock.calls.filter((call) => {
          const url = new URL(String(call[0]), "http://localhost");
          return url.searchParams.get("count") !== "only";
        });
      expect(mediaCalls()).toHaveLength(0);
      view.unmount();
      render(<SearchClient {...props} />);
      await act(/* 推进模拟时间，让重新挂载后的防抖任务完成。 */ () => vi.advanceTimersByTimeAsync(500));
      expect(new URLSearchParams(window.location.search).get("page")).toBe("2");
      expect(mediaCalls()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  },
);

test(
  "editing the query resets pagination and requests the new URL",
  /* 验证修改搜索词会清除旧页码，并为新查询发起媒体请求。 */ async () => {
    window.history.replaceState(null, "", "/search?type=movie&page=2");
    render(<SearchClient {...searchProps(resultFor(window.location.search))} />);
    fireEvent.change(screen.getByRole("textbox", { name: "搜索媒体" }), { target: { value: "王家卫" } });
    await waitFor(
      /* 等待新关键词的媒体请求。 */ () => {
        const mediaCall = vi.mocked(fetch).mock.calls.find((call) => {
          const url = new URL(String(call[0]), "http://localhost");
          return url.searchParams.get("q") === "王家卫" && url.searchParams.get("count") !== "only";
        });
        expect(mediaCall).toBeTruthy();
      },
    );
    expect(new URLSearchParams(window.location.search).has("page")).toBe(false);
    await screen.findByText("找到 5 部作品");
  },
);

test(
  "history restoration updates the query without deleting its page",
  /* 验证历史地址恢复时输入词同步更新，同时保留历史页码。 */ async () => {
    window.history.replaceState(null, "", "/search?q=新&type=movie&page=1");
    // total 需足够支撑第 2 页，避免加载完成后被纠回第 1 页。
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = new URL(String(input), "http://localhost");
      if (url.searchParams.get("count") === "only") {
        return new Response(JSON.stringify({ counts: { movie: 62, tv_show: 0, album: 0, music: 0, book: 0 } }));
      }
      return new Response(JSON.stringify({ rows: [], total: 62 }));
    });
    render(<SearchClient {...searchProps(resultFor(window.location.search))} />);
    act(
      /* 在 React 更新边界内恢复旧搜索词和第二页地址。 */ () => {
        window.history.replaceState(null, "", "/search?q=旧&type=movie&page=2");
      },
    );
    await waitFor(
      /* 等待历史地址变化触发的媒体请求。 */ () => {
        const mediaCall = vi.mocked(fetch).mock.calls.find((call) => {
          const url = new URL(String(call[0]), "http://localhost");
          return url.searchParams.get("q") === "旧" && url.searchParams.get("count") !== "only";
        });
        expect(mediaCall).toBeTruthy();
      },
    );
    expect(screen.getByRole("textbox", { name: "搜索媒体" })).toHaveValue("旧");
    expect(new URLSearchParams(window.location.search).get("page")).toBe("2");
    await screen.findByText("找到 62 部作品");
  },
);

test(
  "failed search can retry the same query and recover",
  /* 模拟网络失败后恢复，验证重试保留条件。 */ async () => {
    window.history.replaceState(null, "", "/search?q=电影&type=movie");
    vi.spyOn(console, "error").mockImplementation(/* 静默预期错误。 */ () => {});
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = new URL(String(input), "http://localhost");
      if (url.searchParams.get("count") === "only") {
        return new Response(JSON.stringify({ counts: { movie: 1, tv_show: 0, album: 0, music: 0, book: 0 } }));
      }
      throw new TypeError("offline");
    });
    render(<SearchClient {...searchProps(resultFor("?q=旧&type=movie"))} />);
    fireEvent.click(await screen.findByRole("button", { name: "重试" }));
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = new URL(String(input), "http://localhost");
      if (url.searchParams.get("count") === "only") {
        return new Response(JSON.stringify({ counts: { movie: 0, tv_show: 0, album: 0, music: 0, book: 0 } }));
      }
      return new Response(JSON.stringify({ rows: [], total: 0 }));
    });
    // 重试清空 key 后会再防抖请求；恢复 mock 后等待成功结果即可。
    await screen.findByText("找到 0 部作品");
  },
);

test(
  "overlong shared query explains the limit without requesting",
  /* 超长链接不再触发无效请求，修改后可恢复。 */ async () => {
    window.history.replaceState(null, "", `/search?q=${"a".repeat(101)}&type=movie`);
    render(<SearchClient {...searchProps(resultFor(window.location.search))} />);
    expect(screen.getByRole("tooltip")).toHaveTextContent("搜索词最多 100 个字符，请缩短后再搜索。");
    expect(screen.getByRole("textbox", { name: "搜索媒体" })).toHaveAttribute("aria-invalid", "true");
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox", { name: "搜索媒体" }), { target: { value: "电影" } });
    await screen.findByText("找到 5 部作品");
  },
);

test(
  "invalid filters show actionable validation feedback",
  /* 参数错误不再误报为暂时服务故障。 */ async () => {
    window.history.replaceState(null, "", "/search?q=电影&type=movie");
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = new URL(String(input), "http://localhost");
      if (url.searchParams.get("count") === "only") {
        return new Response(JSON.stringify({ counts: { movie: 1, tv_show: 0, album: 0, music: 0, book: 0 } }));
      }
      return new Response("{}", { status: 400 });
    });
    render(<SearchClient {...searchProps(resultFor("?q=旧&type=movie"))} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("搜索条件无效");
  },
);

test(
  "filter selection and sort direction are accessible",
  /* 验证切换后读屏可识别选中状态及排序方向。 */ async () => {
    window.history.replaceState(null, "", "/search?type=movie");
    render(<SearchClient {...searchProps(resultFor("?type=movie", 0))} />);
    const director = screen.getByRole("button", { name: "导演" });
    expect(director).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(director);
    expect(director).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "日期，降序" }));
    fireEvent.click(screen.getByRole("button", { name: "筛选" }));
    expect(screen.getByRole("button", { name: "收起筛选" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("combobox", { name: "开始年份" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "收起筛选" }));
    expect(screen.getByRole("button", { name: "筛选" })).toHaveAttribute("aria-expanded", "false");
    await screen.findByText(/找到/);
  },
);

test(
  "search limit tooltip only appears above 100 characters",
  /* 正常输入不占提示空间，超长输入不更新地址或发送媒体请求，缩短后隐藏提示。 */ async () => {
    window.history.replaceState(null, "", "/search?type=movie");
    render(<SearchClient {...searchProps(resultFor("?type=movie", 0))} />);
    const input = screen.getByRole("textbox", { name: "搜索媒体" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    vi.useFakeTimers();
    try {
      const mediaCallsBefore = vi.mocked(fetch).mock.calls.length;
      fireEvent.change(input, { target: { value: "a".repeat(100) } });
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
      fireEvent.change(input, { target: { value: "a".repeat(101) } });
      expect(screen.getByRole("tooltip")).toHaveTextContent("最多 100 个字符");
      await act(/* 等待防抖窗口，确认没有超长媒体请求。 */ () => vi.advanceTimersByTimeAsync(500));
      const mediaCalls = vi
        .mocked(fetch)
        .mock.calls.slice(mediaCallsBefore)
        .filter((call) => {
          const url = new URL(String(call[0]), "http://localhost");
          return url.searchParams.get("count") !== "only" && (url.searchParams.get("q")?.length ?? 0) > 100;
        });
      expect(mediaCalls).toHaveLength(0);
      expect(new URLSearchParams(window.location.search).get("q")).toBeNull();
      fireEvent.change(input, { target: { value: "a".repeat(100) } });
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  },
);

test(
  "active filter chips display status and can be cleared while keeping type tab",
  /* 验证已选标签栏展示状态，清空后保留分类标签。 */ async () => {
    window.history.replaceState(null, "", "/search?type=movie&status=want_to_watch");
    render(<SearchClient {...searchProps(resultFor("?type=movie&status=want_to_watch", 0))} />);

    expect(screen.getByText("已选条件:")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "移除分类筛选：电影" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "移除状态筛选：想看" })).toBeInTheDocument();

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "清空筛选" }));
    });
    expect(new URLSearchParams(window.location.search).get("status")).toBeNull();
    expect(new URLSearchParams(window.location.search).get("type")).toBe("movie");
    expect(screen.queryByText("已选条件:")).not.toBeInTheDocument();
  },
);

test("renders media status badge on search result cards", async () => {
  const resultWithStatus = {
    rows: [
      {
        id: "movie-1",
        title: "已看电影",
        type: "movies" as const,
        dbType: "movie" as const,
        status: "watched",
        date: "2024-01-01",
        rating: 8.5,
        genres: ["剧情"],
        languages: ["华语"],
        cover_url: "",
      },
      {
        id: "series-1",
        title: "在看剧集",
        type: "shows" as const,
        dbType: "tv_show" as const,
        status: "watching",
        date: "2024-02-01",
        rating: 9.0,
        genres: ["科幻"],
        languages: ["英语"],
        cover_url: "",
      },
      {
        id: "movie-2",
        title: "想看电影",
        type: "movies" as const,
        dbType: "movie" as const,
        status: "want_to_watch",
        date: "2024-03-01",
        rating: null,
        genres: ["动画"],
        languages: ["日语"],
        cover_url: "",
      },
    ],
    total: 3,
    error: null,
    key: buildMediaSearchQuery(new URLSearchParams("type=movie")),
  };

  window.history.replaceState(null, "", "/search?type=movie");
  render(<SearchClient {...searchProps(resultWithStatus)} />);

  await waitFor(() => {
    expect(screen.getAllByTestId("media-card-status-badge").length).toBeGreaterThan(0);
  });
  const badges = screen.getAllByTestId("media-card-status-badge");
  expect(badges[0]).toHaveTextContent("已看");
});

test("the results heading follows the committed URL query, not unsubmitted input", async () => {
  vi.useFakeTimers();
  try {
    window.history.replaceState(null, "", "/search?q=旧词&type=movie");
    render(<SearchClient {...searchProps(resultFor(window.location.search))} />);
    fireEvent.change(screen.getByRole("textbox", { name: "搜索媒体" }), { target: { value: "新词" } });
    // 防抖尚未写入地址前，标题仍对应当前结果。
    expect(screen.getByRole("heading", { name: /旧词/ })).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByRole("heading", { name: /新词/ })).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

test("无结果时给出说明、清除筛选和建议，清除按钮留在输入框内", async () => {
  window.history.replaceState(null, "", "/search?q=zzqxjw不存在&type=movie");
  vi.mocked(fetch).mockImplementation(async () => new Response(JSON.stringify({ rows: [], total: 0 })));
  render(<SearchClient {...searchProps({ ...resultFor(window.location.search, 0) })} />);

  const input = screen.getByRole("textbox", { name: "搜索媒体" });
  const clear = screen.getByRole("button", { name: "清除搜索" });
  expect(input.parentElement).toContainElement(clear);
  const empty = await screen.findByRole("status");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("没有找到");
  expect(empty).toHaveTextContent("没有匹配的作品");
  expect(empty).toHaveTextContent("电影、电视节目、音乐、图书或人物");
  expect(empty).toHaveTextContent("试试这些");
  expect(within(empty).getByRole("button", { name: "音乐" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "搜索媒体" })).toHaveAttribute(
    "placeholder",
    "搜索电影、电视节目、音乐、图书或人物...",
  );
  expect(screen.getByRole("button", { name: "清除筛选" })).toHaveClass("button-accent");

  fireEvent.click(screen.getByRole("button", { name: "清除筛选" }));
  await waitFor(() => {
    const params = new URLSearchParams(window.location.search);
    expect(params.has("q")).toBe(false);
    expect(params.get("type")).toBe("movie");
  });
});

test("无结果建议会换成对应筛选并清掉关键词", async () => {
  window.history.replaceState(null, "", "/search?q=没有这部&type=book");
  vi.mocked(fetch).mockImplementation(async () => new Response(JSON.stringify({ rows: [], total: 0 })));
  render(<SearchClient {...searchProps({ ...resultFor(window.location.search, 0) })} />);
  fireEvent.click(within(await screen.findByRole("status")).getByRole("button", { name: "电影" }));
  await waitFor(() => {
    const params = new URLSearchParams(window.location.search);
    expect(params.get("type")).toBe("movie");
    expect(params.has("q")).toBe(false);
  });
});

test("无结果时音乐建议会筛选专辑并清掉关键词", async () => {
  window.history.replaceState(null, "", "/search?q=没有这张&type=movie");
  vi.mocked(fetch).mockImplementation(async () => new Response(JSON.stringify({ rows: [], total: 0 })));
  render(<SearchClient {...searchProps({ ...resultFor(window.location.search, 0) })} />);
  fireEvent.click(within(await screen.findByRole("status")).getByRole("button", { name: "音乐" }));
  await waitFor(() => {
    const params = new URLSearchParams(window.location.search);
    expect(params.get("type")).toBe("album");
    expect(params.has("q")).toBe(false);
  });
});

test("筛选按钮展开类型和年份，收起后高级条件对读屏隐藏", async () => {
  window.history.replaceState(null, "", "/search?type=movie");
  render(<SearchClient {...searchProps(resultFor("?type=movie", 0))} />);
  const toggle = screen.getByRole("button", { name: "筛选" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("group", { name: "分类" })).not.toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /电影/ })).toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "开始年份" })).not.toBeInTheDocument();
  fireEvent.click(toggle);
  expect(screen.getByRole("button", { name: "收起筛选" })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("combobox", { name: "开始年份" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "收起筛选" }));
  expect(screen.queryByRole("combobox", { name: "开始年份" })).not.toBeInTheDocument();
  await act(async () => {});
});

test("筛选按钮的 aria-controls 在收起和展开时都指向存在的元素", () => {
  window.history.replaceState(null, "", "/search?type=movie");
  // jsdom 默认非窄屏：桌面指向 #search-filters（高级区）。
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
    onchange: null,
  }));
  render(<SearchClient {...searchProps(resultFor("?type=movie", 0))} />);

  const collapsed = screen.getByRole("button", { name: "筛选" });
  expect(collapsed).toHaveAttribute("aria-expanded", "false");
  expect(collapsed).toHaveAttribute("aria-controls", "search-filters");
  expect(document.getElementById("search-filters")).not.toBeNull();

  fireEvent.click(collapsed);
  const expanded = screen.getByRole("button", { name: "收起筛选" });
  expect(expanded).toHaveAttribute("aria-expanded", "true");
  expect(expanded).toHaveAttribute("aria-controls", "search-filters");
  expect(document.getElementById("search-filters")).not.toBeNull();

  fireEvent.click(expanded);
  const collapsedAgain = screen.getByRole("button", { name: "筛选" });
  expect(collapsedAgain).toHaveAttribute("aria-expanded", "false");
  expect(collapsedAgain).toHaveAttribute("aria-controls", "search-filters");
});

test("窄屏下筛选按钮 aria-controls 指向整块 search-filter-panel", () => {
  window.history.replaceState(null, "", "/search?type=movie");
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width: 1023.98px"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
    onchange: null,
  }));
  render(<SearchClient {...searchProps(resultFor("?type=movie", 0))} />);

  const toggle = screen.getByRole("button", { name: "筛选" });
  expect(toggle).toHaveAttribute("aria-controls", "search-filter-panel");
  expect(document.getElementById("search-filter-panel")).not.toBeNull();
});

test("the hidden back-to-top button is removed from keyboard focus", () => {
  window.history.replaceState(null, "", "/search?type=movie");
  render(<SearchClient {...searchProps(resultFor("?type=movie"))} />);
  expect(screen.getByLabelText("返回页面顶部", { selector: "button" })).toHaveAttribute("inert");
});

test("HTTP 429 on /api/media shows friendly rate-limit feedback without console.error", async () => {
  window.history.replaceState(null, "", "/search?q=电影&type=movie");
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.searchParams.get("count") === "only") {
      return new Response(JSON.stringify({ counts: { movie: 1, tv_show: 0, album: 0, music: 0, book: 0 } }));
    }
    return new Response(JSON.stringify({ error: "Too many requests" }), { status: 429 });
  });
  render(<SearchClient {...searchProps(resultFor("?q=旧&type=movie"))} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("请求过于频繁，请稍后再试。");
  expect(errorSpy).not.toHaveBeenCalled();
  errorSpy.mockRestore();
});

test("typing coalesces keystrokes and fires media request after a single debounce window", async () => {
  vi.useFakeTimers();
  try {
    window.history.replaceState(null, "", "/search?type=movie");
    render(<SearchClient {...searchProps(resultFor(window.location.search))} />);
    const input = screen.getByRole("textbox", { name: "搜索媒体" });

    fireEvent.change(input, { target: { value: "王" } });
    fireEvent.change(input, { target: { value: "王家" } });
    fireEvent.change(input, { target: { value: "王家卫" } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SEARCH_REQUEST_DEBOUNCE_MS - 1);
    });
    expect(fetch).not.toHaveBeenCalled();

    // 单次 300ms 到达后即同步 URL 并发起列表与计数请求，无需再等第二个 300ms。
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
      await Promise.resolve();
    });
    const listCalls = vi.mocked(fetch).mock.calls.filter(([inputUrl]) => {
      const url = new URL(String(inputUrl), "http://localhost");
      return url.searchParams.get("q") === "王家卫" && url.searchParams.get("count") !== "only";
    });
    const countCalls = vi.mocked(fetch).mock.calls.filter(([inputUrl]) => {
      const url = new URL(String(inputUrl), "http://localhost");
      return url.searchParams.get("q") === "王家卫" && url.searchParams.get("count") === "only";
    });
    expect(listCalls).toHaveLength(1);
    expect(countCalls).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});
