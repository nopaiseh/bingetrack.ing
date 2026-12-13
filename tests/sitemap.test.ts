import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const connection = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("next/server", () => ({
  connection: () => connection(),
}));
vi.mock("@/lib/functions/cached-media", () => ({ getCachedSitemapMediaEntries: vi.fn() }));

import sitemap from "@/app/sitemap";
import { getCachedSitemapMediaEntries } from "@/lib/functions/cached-media";
import { SITE_URL } from "@/lib/site";

describe("sitemap", () => {
  beforeEach(() => {
    vi.mocked(getCachedSitemapMediaEntries).mockReset();
    connection.mockClear();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("固定页面不含搜索页，并附上媒体、歌曲与人物地址", async () => {
    vi.mocked(getCachedSitemapMediaEntries).mockResolvedValue([
      { path: "/movies/abc" },
      { path: "/music/song-1" },
      { path: "/people/person-1" },
    ]);
    const urls = (await sitemap()).map(/* 只比较地址，忽略更新频率和优先级。 */ (entry) => entry.url);
    expect(urls).toEqual([
      `${SITE_URL}`,
      `${SITE_URL}/movies`,
      `${SITE_URL}/shows`,
      `${SITE_URL}/albums`,
      `${SITE_URL}/books`,
      `${SITE_URL}/doodles/punch`,
      `${SITE_URL}/movies/abc`,
      `${SITE_URL}/music/song-1`,
      `${SITE_URL}/people/person-1`,
    ]);
    expect(connection).not.toHaveBeenCalled();
  });

  it("构建期 schema cache 缺失时退回的固定页面仍不含搜索页", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(getCachedSitemapMediaEntries).mockRejectedValue({
      code: "PGRST205",
      message: "Could not find the table 'public.v_media_cards' in the schema cache",
    });
    const urls = (await sitemap()).map(/* 只比较地址。 */ (entry) => entry.url);
    expect(urls).toEqual([
      `${SITE_URL}`,
      `${SITE_URL}/movies`,
      `${SITE_URL}/shows`,
      `${SITE_URL}/albums`,
      `${SITE_URL}/books`,
      `${SITE_URL}/doodles/punch`,
    ]);
    expect(warn).toHaveBeenCalled();
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("构建期 57014 时退回固定页面并 connection() 退出 Full Route Cache，不阻断构建", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(getCachedSitemapMediaEntries).mockRejectedValue({
      code: "57014",
      message: "canceling statement due to statement timeout",
    });
    const urls = (await sitemap()).map(/* 只比较地址。 */ (entry) => entry.url);
    expect(urls).toEqual([
      `${SITE_URL}`,
      `${SITE_URL}/movies`,
      `${SITE_URL}/shows`,
      `${SITE_URL}/albums`,
      `${SITE_URL}/books`,
      `${SITE_URL}/doodles/punch`,
    ]);
    expect(warn).toHaveBeenCalled();
    expect(String(warn.mock.calls[0]?.[0])).toContain("[build-degrade]");
    // 必须 opt out：sitemap revalidate=false，否则会把仅含固定页的空地图写入静态产物。
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("运行期媒体查询失败时重新抛出，避免永久缓存空站点地图", async () => {
    vi.mocked(getCachedSitemapMediaEntries).mockRejectedValue(new Error("db"));
    await expect(sitemap()).rejects.toThrow("db");
    expect(connection).not.toHaveBeenCalled();
  });
});
