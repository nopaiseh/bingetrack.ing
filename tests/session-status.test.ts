// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fetchSessionStatus, fetchSessionStatusWithRetry } from "@/lib/auth/session-status";

const fetchMock = vi.fn<(input?: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("成功时只采纳 boolean 的 signedIn/owner", async () => {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ signedIn: true, owner: true, access_token: "leak" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
  await expect(fetchSessionStatus()).resolves.toEqual({ signedIn: true, owner: true });
  expect(fetchMock).toHaveBeenCalledWith(
    "/auth/session",
    expect.objectContaining({ method: "GET", credentials: "same-origin", cache: "no-store" }),
  );
});

test("非 2xx、非法 JSON 或网络错误时返回 null，不伪装成未登录", async () => {
  fetchMock.mockResolvedValue(new Response("nope", { status: 500 }));
  await expect(fetchSessionStatus()).resolves.toBeNull();

  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ signedIn: "yes", owner: 1 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
  await expect(fetchSessionStatus()).resolves.toEqual({ signedIn: false, owner: false });

  fetchMock.mockRejectedValue(new Error("offline"));
  await expect(fetchSessionStatus()).resolves.toBeNull();
});

test("fetchSessionStatusWithRetry 在短暂失败后仍能拿到摘要", async () => {
  vi.useFakeTimers();
  fetchMock.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(
    new Response(JSON.stringify({ signedIn: true, owner: false }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );

  const pending = fetchSessionStatusWithRetry();
  await vi.runAllTimersAsync();
  await expect(pending).resolves.toEqual({ signedIn: true, owner: false });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
