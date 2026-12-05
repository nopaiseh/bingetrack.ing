// @vitest-environment node
/**
 * 用真实 supabase-js + 假 fetch 统计请求次数，确认计数路径在网关文案下
 * 不会触发应用层 withRetry（与 main 上 HEAD 计数行为一致）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const state = vi.hoisted(() => ({
  client: null as SupabaseClient | null,
  fetchMock: null as ReturnType<typeof vi.fn> | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/public-server", () => ({
  getSupabasePublicServer: () => {
    if (!state.client) throw new Error("test client not initialized");
    return state.client;
  },
}));
vi.mock("@/lib/functions/retry", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/functions/retry")>();
  return {
    ...actual,
    // 若误加重试，缩短等待以免拖慢套件；正常路径 shouldRetry=false 不会 sleep。
    withRetry: <T>(fn: () => Promise<T>, options?: Parameters<typeof actual.withRetry>[1]) =>
      actual.withRetry(fn, { initialDelayMs: 1, maxDelayMs: 1, ...options }),
  };
});

import { countMediaServer, searchMediaServer } from "@/lib/functions/media-repo";

const SUPABASE_URL = "http://media-count-retry.test";
const ANON_KEY = "test-anon-key";

function gatewayResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ message, code: "", details: "", hint: "" }), {
    status,
    statusText: message,
    headers: {
      "Content-Type": "application/json",
      // 让 postgrest-js 对 503 的底层重试不等待 1s/2s/4s
      "Retry-After": "0",
    },
  });
}

function okListResponse(): Response {
  return new Response(JSON.stringify([{ id: "m1", type: "movie", title: "Ok" }]), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Range": "0-0/1",
    },
  });
}

function isCountRequest(url: string, init?: RequestInit): boolean {
  const prefer = new Headers(init?.headers).get("Prefer") ?? "";
  if (!prefer.includes("count=exact")) return false;
  try {
    const parsed = new URL(url);
    return parsed.searchParams.get("select") === "id" && parsed.searchParams.get("limit") === "0";
  } catch {
    return url.includes("limit=0");
  }
}

describe("media count path request counts (supabase-js + fake fetch)", () => {
  beforeEach(() => {
    state.fetchMock = vi.fn();
    state.client = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: state.fetchMock as unknown as typeof fetch },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    state.client = null;
    state.fetchMock = null;
    vi.restoreAllMocks();
  });

  it.each([
    [429, "Too Many Requests", 1],
    [504, "upstream request timeout", 1],
    [502, "Bad Gateway", 1],
    // 表路径 GET：postgrest-js 对 503 底层重试至多 3 次 → 共 4 次（与 main HEAD 一致）
    [503, "Service Unavailable", 4],
  ] as const)(
    "countMediaServer http %s %s → %s fetch(es), no app-level retry",
    async (status, message, expectedFetches) => {
      state.fetchMock!.mockImplementation(async () => gatewayResponse(status, message));

      await expect(countMediaServer({ type: "movie" })).rejects.toMatchObject({
        name: "MediaRepositoryError",
        operation: "count media",
        httpStatus: status,
        dbMessage: message,
      });
      expect(state.fetchMock).toHaveBeenCalledTimes(expectedFetches);
    },
  );

  it("searchMediaServer list+count: count 429 keeps total fetches at 2 (matches main)", async () => {
    state.fetchMock!.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (isCountRequest(url, init)) return gatewayResponse(429, "Too Many Requests");
      return okListResponse();
    });

    await expect(searchMediaServer({ type: "movie", limit: 10 })).rejects.toMatchObject({
      name: "MediaRepositoryError",
      operation: "count media",
      httpStatus: 429,
      dbMessage: "Too Many Requests",
    });
    // 1 次列表 + 1 次计数；计数失败不触发 withRetry 重跑整组
    expect(state.fetchMock).toHaveBeenCalledTimes(2);
  });

  it("searchMediaServer data 502 still app-retries (list path unchanged)", async () => {
    let dataAttempts = 0;
    state.fetchMock!.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (isCountRequest(url, init)) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json", "Content-Range": "*/0" },
        });
      }
      dataAttempts += 1;
      return gatewayResponse(502, "Bad Gateway");
    });

    await expect(searchMediaServer({ type: "movie", limit: 10 })).rejects.toMatchObject({
      name: "MediaRepositoryError",
      operation: "fetch media list",
      httpStatus: 502,
    });
    // 默认 maxRetries=2 → 数据查询 3 次；每次并行仍会打计数
    expect(dataAttempts).toBe(3);
    expect(state.fetchMock!.mock.calls.length).toBeGreaterThanOrEqual(6);
  });
});
