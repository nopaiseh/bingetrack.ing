import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

vi.mock("@/lib/functions/search-options", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/functions/search-options")>()),
  fetchSearchOptionsServer: vi
    .fn()
    .mockResolvedValue({ genres: ["剧情", "喜剧"], regions: [], languages: [], years: [] }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/functions/cached-media", () => ({ searchCachedMedia: vi.fn() }));
vi.mock("@/lib/functions/media-repo", () => ({ searchMediaServer: vi.fn() }));
vi.mock("@/lib/report-error", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/report-error")>();
  return { ...actual, reportHandledError: vi.fn() };
});
vi.mock("@/app/search/SearchClient", () => ({ default: () => null }));

import SearchPage, { generateMetadata } from "@/app/search/page";
import { searchCachedMedia } from "@/lib/functions/cached-media";
import { searchMediaServer } from "@/lib/functions/media-repo";
import type { FetchMediaListOptions } from "@/lib/types";

type InitialResult = { rows: unknown[]; total: number; error: string | null; key: string };

/** 渲染搜索页服务端组件并取出传给客户端组件的首屏结果。 */
async function renderSearch(query: Record<string, string>) {
  const element = (await SearchPage({ searchParams: Promise.resolve(query) })) as ReactElement<{
    initialResult: InitialResult;
    initialCategory: string;
    initialAutoPicked: boolean;
  }>;
  return element.props;
}

/** 计数请求（limit=1）按 type 返回不同总数；正式列表返回 total=4。 */
function mockSearchWithCounts(totals: Partial<Record<string, number>> = {}) {
  vi.mocked(searchMediaServer).mockImplementation(async (opts: FetchMediaListOptions = {}) => {
    if (opts.limit === 1) {
      const type = String(opts.type ?? "");
      return { rows: [], total: totals[type] ?? 1 };
    }
    return { rows: [], total: 4 };
  });
}

describe("SearchPage", () => {
  beforeEach(() => {
    vi.mocked(searchCachedMedia).mockReset().mockResolvedValue({ rows: [], total: 3 });
    vi.mocked(searchMediaServer).mockReset();
    mockSearchWithCounts({ movie: 5, tv_show: 2, album: 1, music: 0, book: 1 });
  });

  it("无 type 时按计数选默认分类并直接查询该类，不查混合结果", async () => {
    const props = await renderSearch({ q: "星光" });
    expect(props.initialAutoPicked).toBe(true);
    expect(props.initialCategory).toBe("movie");
    expect(props.initialResult.total).toBe(4);
    expect(props.initialResult.key).toContain("type=movie");
    expect(props.initialResult.key).not.toMatch(/type=movie,/);
    // 5 次计数 + 1 次正式列表
    expect(searchMediaServer).toHaveBeenCalled();
    expect(searchCachedMedia).not.toHaveBeenCalled();
    const listCalls = vi.mocked(searchMediaServer).mock.calls.filter(([opts]) => (opts?.limit ?? 30) !== 1);
    expect(listCalls).toHaveLength(1);
    expect(listCalls[0]?.[0]?.type).toBe("movie");
  });

  it("无 type 且带 page 时自动选类并重置到第 1 页查询", async () => {
    const props = await renderSearch({ page: "2" });
    expect(props.initialAutoPicked).toBe(true);
    expect(props.initialCategory).toBe("movie");
    expect(props.initialResult.key).toContain("type=movie");
    expect(props.initialResult.key).toMatch(/offset=0/);
    expect(props.initialResult.key).not.toMatch(/offset=30/);
    const listCalls = vi.mocked(searchMediaServer).mock.calls.filter(([opts]) => (opts?.limit ?? 30) !== 1);
    expect(listCalls).toHaveLength(0);
    expect(searchCachedMedia).toHaveBeenCalled();
  });

  it("已有单一 type 时不再改选，仍拉取各类计数", async () => {
    const props = await renderSearch({ type: "tv_show" });
    expect(props.initialAutoPicked).toBe(false);
    expect(props.initialCategory).toBe("tv_show");
    expect(props.initialResult.key).toContain("type=tv_show");
  });

  it("type=movie,series 视为无合法 type，改选默认分类", async () => {
    const props = await renderSearch({ type: "movie,series" });
    expect(props.initialAutoPicked).toBe(true);
    expect(props.initialCategory).toBe("movie");
    expect(props.initialResult.key).toMatch(/(^|&)type=movie(&|$)/);
    expect(props.initialResult.key).not.toContain("series");
  });

  it("只缓存无关键词且筛选值均为已知选项的查询", async () => {
    const props = await renderSearch({ genre: "剧情" });
    expect(props.initialResult.total).toBe(3);
    expect(searchCachedMedia).toHaveBeenCalledTimes(1);
    const listCalls = vi.mocked(searchMediaServer).mock.calls.filter(([opts]) => (opts?.limit ?? 30) !== 1);
    expect(listCalls).toHaveLength(0);
  });

  it("关键词绕过数据缓存", async () => {
    expect((await renderSearch({ q: "星光" })).initialResult.total).toBe(4);
    expect(searchCachedMedia).not.toHaveBeenCalled();
  });

  it("类型、地区或语言含未知值时返回 404，不查询数据库", async () => {
    const queries: Record<string, string>[] = [
      { genre: "不存在的类型" },
      { genre: "剧情,不存在的类型" },
      { region: "火星" },
    ];
    for (const query of queries) {
      await expect(renderSearch(query), JSON.stringify(query)).rejects.toThrow("NOT_FOUND");
    }
    expect(searchCachedMedia).not.toHaveBeenCalled();
    expect(searchMediaServer).not.toHaveBeenCalled();
  });

  it.each(["director", "actor"] as const)(
    "旧 type=%s 视为未知分类并 404（人物改用 creditRole）",
    /* 不做兼容重定向：type 中的导演／演员不再合法。 */ async (role) => {
      await expect(renderSearch({ q: "测试", type: role })).rejects.toThrow("NOT_FOUND");
      expect(searchCachedMedia).not.toHaveBeenCalled();
      expect(searchMediaServer).not.toHaveBeenCalled();
    },
  );

  it("翻页、年份范围与多选组合绕过数据缓存，缓存键数量保持有界", async () => {
    const queries: Record<string, string>[] = [
      { genre: "剧情", page: "2", type: "movie" },
      { startYear: "2020", type: "movie" },
      { endYear: "2020", type: "movie" },
      { genre: "剧情,喜剧", type: "movie" },
    ];
    for (const query of queries) {
      expect((await renderSearch(query)).initialResult.total, JSON.stringify(query)).toBe(4);
    }
    expect(searchCachedMedia).not.toHaveBeenCalled();
  });

  it("无参数搜索页可索引，任意查询参数则为 noindex 且允许跟随", async () => {
    await expect(generateMetadata({ searchParams: Promise.resolve({}) })).resolves.toEqual({
      robots: { index: true, follow: true },
      alternates: { canonical: "/search" },
    });
    const queries: Record<string, string | string[]>[] = [
      { genre: "剧情" },
      { q: "" },
      { region: "中国", language: "汉语" },
      { page: "2" },
      { genre: ["剧情", "喜剧"] },
    ];
    for (const query of queries) {
      await expect(generateMetadata({ searchParams: Promise.resolve(query) })).resolves.toEqual({
        robots: { index: false, follow: true },
      });
    }
  });
});
