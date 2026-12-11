// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
}));
vi.mock("@vercel/firewall", () => ({
  checkRateLimit: vi.fn(),
}));

const authCtx = vi.hoisted(() => ({
  getClaims: vi.fn(),
  setAll: vi.fn(),
}));

vi.mock("@supabase/ssr", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@supabase/ssr")>();
  return {
    ...actual,
    createServerClient: (_url: string, _key: string, options: { cookies: { setAll: typeof authCtx.setAll } }) => {
      authCtx.setAll = options.cookies.setAll;
      return { auth: { getClaims: authCtx.getClaims } };
    },
  };
});

vi.mock("@/lib/functions/search-options", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/functions/search-options")>()),
  fetchSearchOptionsServer: vi
    .fn()
    .mockResolvedValue({ genres: ["剧情"], regions: ["日本"], languages: ["日语"], years: [] }),
}));
vi.mock("@/lib/functions/media-repo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/functions/media-repo")>();
  return {
    ...actual,
    searchMediaServer: vi.fn(),
    countMediaCategoriesServer: vi.fn(),
  };
});

import * as Sentry from "@sentry/nextjs";
import { checkRateLimit } from "@vercel/firewall";
import { GET } from "@/app/api/media/route";
import { resetMediaRateLimitFailureReportForTests } from "@/lib/api/media-rate-limit";
import { fetchSearchOptionsServer } from "@/lib/functions/search-options";
import { MediaRepositoryError, countMediaCategoriesServer, searchMediaServer } from "@/lib/functions/media-repo";
import { SEARCH_DB_TYPES } from "@/lib/media-types";

const get = (query: string, init?: RequestInit) =>
  GET(new Request(`https://www.bingetrack.ing/api/media?${query}`, init));

const FAKE_ACCESS_TOKEN = "fake-access-token";
const SESSION_COOKIE = `sb-testdbref-auth-token=${encodeURIComponent(
  JSON.stringify({ access_token: FAKE_ACCESS_TOKEN, refresh_token: "fake-refresh" }),
)}`;

describe("GET /api/media", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
    resetMediaRateLimitFailureReportForTests();
    vi.mocked(searchMediaServer).mockReset().mockResolvedValue({ rows: [], total: 0 });
    vi.mocked(countMediaCategoriesServer).mockReset().mockResolvedValue({
      movie: 12,
      tv_show: 4,
      album: 7,
      book: 3,
      music: 1,
    });
    vi.mocked(fetchSearchOptionsServer).mockClear();
    vi.mocked(Sentry.captureException).mockClear();
    vi.mocked(checkRateLimit).mockReset().mockResolvedValue({ rateLimited: false });
    authCtx.getClaims.mockReset();
    authCtx.setAll = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("现有选项正常查询并允许 CDN 缓存", async () => {
    const response = await get(`genre=${encodeURIComponent("剧情")}&region=${encodeURIComponent("日本")}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=30");
    expect(searchMediaServer).toHaveBeenCalledOnce();
    expect(countMediaCategoriesServer).not.toHaveBeenCalled();
  });

  it("没有类型／地区／语言筛选时不读取选项", async () => {
    expect((await get("q=matrix")).status).toBe(200);
    expect(fetchSearchOptionsServer).not.toHaveBeenCalled();
  });

  it.each([
    `genre=${encodeURIComponent("剧情,{x}")}`,
    `region=${encodeURIComponent("火星")}`,
    `language=${encodeURIComponent('"')}`,
  ])("未知筛选值返回 400，不查询数据库：%s", async (query) => {
    const response = await get(query);
    expect(response.status).toBe(400);
    expect(searchMediaServer).not.toHaveBeenCalled();
    expect(countMediaCategoriesServer).not.toHaveBeenCalled();
  });

  it("count=only 返回五类精确总数并允许 CDN 缓存", async () => {
    const response = await get("count=only&q=%E5%A4%9C&status=watched");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=30");
    expect(body).toEqual({
      counts: {
        movie: 12,
        tv_show: 4,
        album: 7,
        book: 3,
        music: 1,
      },
    });
    expect(Object.keys(body.counts).sort()).toEqual([...SEARCH_DB_TYPES].sort());
    expect(searchMediaServer).not.toHaveBeenCalled();
    expect(countMediaCategoriesServer).toHaveBeenCalledOnce();
    const passed = vi.mocked(countMediaCategoriesServer).mock.calls[0]![0] as URLSearchParams;
    expect(passed).toBeInstanceOf(URLSearchParams);
    expect(passed.get("q")).toBe("夜");
    expect(passed.get("status")).toBe("watched");
    expect(passed.get("count")).toBe("only");
  });

  it("count=only 把筛选条件传给分类计数", async () => {
    const response = await get(
      `count=only&genre=${encodeURIComponent("剧情")}&startYear=2020&endYear=2024&upcoming=true`,
    );
    expect(response.status).toBe(200);
    const passed = vi.mocked(countMediaCategoriesServer).mock.calls[0]![0] as URLSearchParams;
    expect(passed.get("genre")).toBe("剧情");
    expect(passed.get("startYear")).toBe("2020");
    expect(passed.get("endYear")).toBe("2024");
    expect(passed.get("upcoming")).toBe("true");
  });

  it.each(["count=true", "count=1", "count=all", "count="])("非法 count 参数返回 400 且不缓存：%s", async (query) => {
    const response = await get(query);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid count" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(searchMediaServer).not.toHaveBeenCalled();
    expect(countMediaCategoriesServer).not.toHaveBeenCalled();
  });

  it("count=only 遇到未知筛选值同样 400", async () => {
    const response = await get(`count=only&region=${encodeURIComponent("火星")}`);
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(countMediaCategoriesServer).not.toHaveBeenCalled();
  });

  it("count=only 查询失败返回 503 且不缓存", async () => {
    const db = {
      code: "57014",
      message: "canceling statement due to statement timeout",
      details: null as string | null,
      hint: null as string | null,
    };
    vi.mocked(countMediaCategoriesServer).mockRejectedValue(new MediaRepositoryError("count media", db));

    const response = await get("count=only&q=test");
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({ error: "Unable to load media" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(Sentry.captureException).toHaveBeenCalledOnce();
  });

  it("数据库查询失败时 Sentry 含 PostgREST 字段，客户端响应不含", async () => {
    const db = {
      code: "42703",
      message: "column v_all_media.authors does not exist",
      details: null as string | null,
      hint: "Review the view definition.",
    };
    vi.mocked(searchMediaServer).mockRejectedValue(new MediaRepositoryError("fetch media list", db));

    const response = await get("q=test");
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({ error: "Unable to load media" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(JSON.stringify(body)).not.toContain("42703");
    expect(JSON.stringify(body)).not.toContain("does not exist");
    expect(JSON.stringify(body)).not.toContain("v_all_media");

    expect(Sentry.captureException).toHaveBeenCalledOnce();
    const [, options] = vi.mocked(Sentry.captureException).mock.calls[0]!;
    expect(options).toMatchObject({
      tags: { "db.code": "42703", "db.query": "fetch media list" },
      contexts: {
        postgrest: {
          code: "42703",
          message: "column v_all_media.authors does not exist",
          details: null,
          hint: "Review the view definition.",
          query: "fetch media list",
        },
      },
      extra: {
        message: "Media API request failed:",
        query: "fetch media list",
        db,
      },
    });
  });

  it("限流放行时继续查询；count=only 使用 media-count，匿名用 IP 作键", async () => {
    const response = await get("count=only&q=%E5%A4%9C", {
      headers: { "x-real-ip": "203.0.113.10" },
    });

    expect(response.status).toBe(200);
    expect(checkRateLimit).toHaveBeenCalledWith("media-count", {
      request: expect.any(Request),
      rateLimitKey: "203.0.113.10",
      timeout: 1000,
    });
    expect(authCtx.getClaims).not.toHaveBeenCalled();
    expect(countMediaCategoriesServer).toHaveBeenCalledOnce();
    expect(searchMediaServer).not.toHaveBeenCalled();
  });

  it("无 x-real-ip 时回退到 x-forwarded-for 首段作为限流键", async () => {
    const response = await get("q=test", {
      headers: { "x-forwarded-for": "198.51.100.7, 203.0.113.10" },
    });

    expect(response.status).toBe(200);
    expect(checkRateLimit).toHaveBeenCalledWith("media-list", {
      request: expect.any(Request),
      rateLimitKey: "198.51.100.7",
      timeout: 1000,
    });
  });

  it("带会话 Cookie 时把 access_token 传给 getClaims，以 sub 作限流键，且 setAll 为空操作", async () => {
    authCtx.getClaims.mockResolvedValue({ data: { claims: { sub: "user-fake-1" } }, error: null });

    const response = await get("q=test", {
      headers: { cookie: SESSION_COOKIE, "x-real-ip": "203.0.113.10" },
    });

    expect(response.status).toBe(200);
    expect(authCtx.getClaims).toHaveBeenCalledOnce();
    expect(authCtx.getClaims).toHaveBeenCalledWith(FAKE_ACCESS_TOKEN);
    expect(checkRateLimit).toHaveBeenCalledWith("media-list", {
      request: expect.any(Request),
      rateLimitKey: "user-fake-1",
      timeout: 1000,
    });
    // 即使客户端内部尝试刷新，限流路径的 setAll 也不得抛错或产生可观察副作用。
    expect(() =>
      authCtx.setAll([{ name: "sb-testdbref-auth-token", value: "refreshed", options: { path: "/" } }]),
    ).not.toThrow();
  });

  it("JWT 验证失败时退回 IP，不写 Cookie", async () => {
    authCtx.getClaims.mockResolvedValue({ data: null, error: new Error("jwks") });

    const response = await get("q=test", {
      headers: { cookie: SESSION_COOKIE, "x-real-ip": "203.0.113.10" },
    });

    expect(response.status).toBe(200);
    expect(authCtx.getClaims).toHaveBeenCalledOnce();
    expect(authCtx.getClaims).toHaveBeenCalledWith(FAKE_ACCESS_TOKEN);
    expect(checkRateLimit).toHaveBeenCalledWith("media-list", {
      request: expect.any(Request),
      rateLimitKey: "203.0.113.10",
      timeout: 1000,
    });
  });

  it("会话 Cookie 无法解析出 access_token 时不调用 getClaims，退回 IP", async () => {
    const response = await get("q=test", {
      headers: {
        cookie: "sb-testdbref-auth-token=not-json",
        "x-real-ip": "203.0.113.10",
      },
    });

    expect(response.status).toBe(200);
    expect(authCtx.getClaims).not.toHaveBeenCalled();
    expect(checkRateLimit).toHaveBeenCalledWith("media-list", {
      request: expect.any(Request),
      rateLimitKey: "203.0.113.10",
      timeout: 1000,
    });
  });

  it("超限返回 429，带 Retry-After 与 Cache-Control: no-store，不查询数据库", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ rateLimited: true });

    const response = await get("q=burst");
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body).toEqual({ error: "Too many requests" });
    expect(searchMediaServer).not.toHaveBeenCalled();
    expect(countMediaCategoriesServer).not.toHaveBeenCalled();
  });

  it("error=blocked 按超限返回 429 并节流上报 Sentry", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ rateLimited: true, error: "blocked" });

    const response = await get("q=blocked");

    expect(response.status).toBe(429);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(searchMediaServer).not.toHaveBeenCalled();
    expect(Sentry.captureException).toHaveBeenCalledOnce();
    expect(Sentry.captureException).toHaveBeenCalledWith(
      "blocked",
      expect.objectContaining({
        extra: { message: "Media API rate limit check failed:" },
      }),
    );

    vi.mocked(Sentry.captureException).mockClear();
    expect((await get("q=blocked-2")).status).toBe(429);
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it("非 not-found 的 error 且未超限时放行并节流上报 Sentry", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({
      rateLimited: false,
      error: "upstream-error" as unknown as "blocked",
    });

    const response = await get("q=warn");

    expect(response.status).toBe(200);
    expect(searchMediaServer).toHaveBeenCalledOnce();
    expect(Sentry.captureException).toHaveBeenCalledOnce();
    expect(Sentry.captureException).toHaveBeenCalledWith(
      "upstream-error",
      expect.objectContaining({
        extra: { message: "Media API rate limit check failed:" },
      }),
    );
  });

  it("error=not-found 放行且不上报 Sentry", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ rateLimited: false, error: "not-found" });

    const response = await get("q=ok");

    expect(response.status).toBe(200);
    expect(searchMediaServer).toHaveBeenCalledOnce();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it("SDK 报错时 fail-open：放行请求并节流上报 Sentry", async () => {
    vi.mocked(checkRateLimit).mockRejectedValue(new Error("firewall unavailable"));

    expect((await get("q=ok")).status).toBe(200);
    expect(searchMediaServer).toHaveBeenCalledOnce();
    expect(Sentry.captureException).toHaveBeenCalledOnce();
    const [, options] = vi.mocked(Sentry.captureException).mock.calls[0]!;
    expect(options).toMatchObject({
      extra: { message: "Media API rate limit check failed:" },
    });
    expect(options).not.toHaveProperty("level", "warning");

    vi.mocked(Sentry.captureException).mockClear();
    vi.mocked(searchMediaServer).mockClear();
    expect((await get("q=ok2")).status).toBe(200);
    expect(searchMediaServer).toHaveBeenCalledOnce();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it("超时（TimeoutError）按放行处理并以 warning 上报，请求继续查库", async () => {
    const timeout = new Error("The operation was aborted due to timeout");
    timeout.name = "TimeoutError";
    vi.mocked(checkRateLimit).mockRejectedValue(timeout);

    const response = await get("q=slow");

    expect(response.status).toBe(200);
    expect(searchMediaServer).toHaveBeenCalledOnce();
    expect(Sentry.captureException).toHaveBeenCalledOnce();
    expect(Sentry.captureException).toHaveBeenCalledWith(
      timeout,
      expect.objectContaining({
        level: "warning",
        extra: { message: "Media API rate limit check failed:" },
      }),
    );
    expect(checkRateLimit).toHaveBeenCalledWith("media-list", expect.objectContaining({ timeout: 1000 }));
  });
});
