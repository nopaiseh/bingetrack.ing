import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import HideOnAdmin from "@/components/HideOnAdmin";
import IdleSession from "@/components/IdleSession";
import { ACTIVITY_REPORT_INTERVAL, IDLE_SESSION_KEY, IDLE_TIMEOUT } from "@/lib/auth/idle";
import { SIGNED_IN_EVENT, isSameSitePath, logoutEverywhere, reportIdleActivity } from "@/lib/auth/use-idle-session";

const getAuthBrowser = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth/browser", () => ({ getAuthBrowser }));
vi.mock("@/lib/auth/location", () => ({
  replaceDocument: (url: string) => replace(url),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/manage",
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}));

const fetchMock = vi.fn<(input?: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
  async () => new Response(null, { status: 204 }),
);

function sessionResponse(signedIn: boolean, owner = false) {
  return new Response(JSON.stringify({ signedIn, owner }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function signedInSession() {
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(true);
    if (String(input).includes("/auth/logout")) return new Response(null, { status: 204 });
    return new Response(null, { status: 204 });
  });
}

beforeEach(() => {
  getAuthBrowser.mockReset();
  fetchMock.mockReset();
  replace.mockReset();
  localStorage.clear();
  sessionStorage.clear();
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(false);
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("空闲计时挂在根布局，且不静态引入 supabase 或 session-cookie", () => {
  const layout = readFileSync(join(process.cwd(), "app/layout.tsx"), "utf8");
  const idleAt = layout.indexOf("<IdleSession");
  const hideAt = layout.indexOf("<HideOnAdmin");
  expect(idleAt).toBeGreaterThan(-1);
  expect(hideAt).toBeGreaterThan(idleAt);
  expect(layout.slice(idleAt, hideAt)).not.toMatch(/HideOnAdmin/);

  const hook = readFileSync(join(process.cwd(), "lib/auth/use-idle-session.ts"), "utf8");
  const component = readFileSync(join(process.cwd(), "components/IdleSession.tsx"), "utf8");
  const imports = hook
    .split("\n")
    .filter((line) => /^\s*import\s/.test(line))
    .join("\n");
  expect(imports).not.toMatch(/browser|@supabase\/|session-cookie/);
  expect(component).not.toMatch(/@supabase\/|lib\/auth\/browser|document\.cookie/);
  expect(hook).toMatch(/fetchSessionStatus|\/auth\/session/);
  expect(hook).not.toMatch(/document\.cookie|hasSupabaseAuthCookie|onAuthStateChange/);
  expect(component).toMatch(/\/auth\/session/);
});

test("匿名访客不开始空闲计时，也不上报活动", async () => {
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "/auth/session",
    expect.objectContaining({ method: "GET", credentials: "same-origin" }),
  );
  expect(getAuthBrowser).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalledWith("/auth/activity", expect.anything());
});

test("管理页卸掉导航后仍会在 30 分钟后经服务端登出", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  signedInSession();
  render(
    <>
      <IdleSession />
      <HideOnAdmin>
        <p>公开导航</p>
      </HideOnAdmin>
    </>,
  );
  expect(screen.queryByText("公开导航")).not.toBeInTheDocument();

  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(getAuthBrowser).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalledWith("/auth/activity", expect.anything());

  await act(async () => {
    vi.advanceTimersByTime(IDLE_TIMEOUT);
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "/auth/logout",
    expect.objectContaining({ method: "POST", credentials: "same-origin" }),
  );
  expect(replace).toHaveBeenCalledWith("/");
});

test("活动上报最多每分钟一次，并且只在已登录时发送", async () => {
  const start = Date.parse("2026-01-01T00:00:00Z");
  expect(await reportIdleActivity(IDLE_SESSION_KEY, 0, start)).toBe("ok");
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith(
    "/auth/activity",
    expect.objectContaining({ method: "POST", credentials: "same-origin" }),
  );
  expect(await reportIdleActivity(IDLE_SESSION_KEY, start, start + ACTIVITY_REPORT_INTERVAL - 1)).toBe("throttled");
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(await reportIdleActivity(IDLE_SESSION_KEY, start, start + ACTIVITY_REPORT_INTERVAL)).toBe("ok");
  expect(fetchMock).toHaveBeenCalledTimes(2);

  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(start);
  fetchMock.mockClear();
  signedInSession();
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

  await act(async () => {
    window.dispatchEvent(new Event("pointerdown"));
  });
  expect(fetchMock).toHaveBeenCalledWith("/auth/activity", expect.objectContaining({ method: "POST" }));

  const activityCalls = () => fetchMock.mock.calls.filter((call) => String(call[0]).includes("/auth/activity")).length;
  const afterFirst = activityCalls();
  await act(async () => {
    window.dispatchEvent(new Event("keydown"));
    window.dispatchEvent(new Event("focus"));
  });
  expect(activityCalls()).toBe(afterFirst);

  await act(async () => {
    vi.advanceTimersByTime(ACTIVITY_REPORT_INTERVAL);
    window.dispatchEvent(new Event("scroll"));
  });
  expect(activityCalls()).toBe(afterFirst + 1);
});

test("未登录时挂载，登录信号之后才开始计时和上报", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("/auth/activity"))).toBe(false);

  fetchMock.mockClear();
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/activity")) return new Response(null, { status: 204 });
    return new Response(null, { status: 204 });
  });
  await act(async () => {
    window.dispatchEvent(new Event(SIGNED_IN_EVENT));
    await Promise.resolve();
    await Promise.resolve();
  });
  await act(async () => {
    window.dispatchEvent(new Event("pointerdown"));
    await Promise.resolve();
  });
  expect(fetchMock).toHaveBeenCalledWith("/auth/activity", expect.objectContaining({ method: "POST" }));
});

test("活动上报返回 401 时立即经服务端登出", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(true);
    if (String(input).includes("/auth/activity")) return new Response("Unauthorized", { status: 401 });
    return new Response(null, { status: 204 });
  });
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  await act(async () => {
    window.dispatchEvent(new Event("pointerdown"));
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "/auth/logout",
    expect.objectContaining({ method: "POST", credentials: "same-origin" }),
  );
  expect(replace).toHaveBeenCalledWith("/");
});

test("新标签页继续共享本地空闲截止，不因首次武装而重置", async () => {
  vi.useFakeTimers();
  const start = Date.parse("2026-01-01T00:00:00Z");
  vi.setSystemTime(start);
  const prior = start - 25 * 60 * 1000;
  localStorage.setItem(`bingetrack:activity:v1:${IDLE_SESSION_KEY}`, String(prior));
  signedInSession();
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(Number(localStorage.getItem(`bingetrack:activity:v1:${IDLE_SESSION_KEY}`))).toBe(prior);

  await act(async () => {
    vi.advanceTimersByTime(IDLE_TIMEOUT - 25 * 60 * 1000 - 1000);
  });
  expect(replace).not.toHaveBeenCalled();
  await act(async () => {
    vi.advanceTimersByTime(2000);
  });
  expect(fetchMock).toHaveBeenCalledWith("/auth/logout", expect.objectContaining({ method: "POST" }));
  expect(replace).toHaveBeenCalledWith("/");
});

test("确认未登录时清掉本地空闲记录，避免同标签再登录沿用旧期限", async () => {
  localStorage.setItem(`bingetrack:activity:v1:${IDLE_SESSION_KEY}`, String(Date.now() - 10 * 60 * 1000));
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(false);
    return new Response(null, { status: 204 });
  });
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(localStorage.getItem(`bingetrack:activity:v1:${IDLE_SESSION_KEY}`)).toBeNull();
});

test("本机空闲记录已过期时先探测 /auth/activity，401 则登出", async () => {
  vi.useFakeTimers();
  const start = Date.parse("2026-01-01T00:00:00Z");
  vi.setSystemTime(start);
  localStorage.setItem(`bingetrack:activity:v1:${IDLE_SESSION_KEY}`, String(start - IDLE_TIMEOUT));
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(true);
    if (String(input).includes("/auth/activity")) return new Response("Unauthorized", { status: 401 });
    return new Response(null, { status: 204 });
  });
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(fetchMock).toHaveBeenCalledWith("/auth/activity", expect.objectContaining({ method: "POST" }));
  expect(fetchMock).toHaveBeenCalledWith("/auth/logout", expect.objectContaining({ method: "POST" }));
  expect(replace).toHaveBeenCalledWith("/");
});

test("本机空闲记录已过期且探测非 2xx 时不重置时钟，随后按过期登出", async () => {
  vi.useFakeTimers();
  const start = Date.parse("2026-01-01T00:00:00Z");
  vi.setSystemTime(start);
  localStorage.setItem(`bingetrack:activity:v1:${IDLE_SESSION_KEY}`, String(start - IDLE_TIMEOUT));
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(true);
    if (String(input).includes("/auth/activity")) return new Response("unavailable", { status: 503 });
    return new Response(null, { status: 204 });
  });
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  // 若错误地 reset 了，要等满 30 分钟才会登出；立刻登出说明保留了过期本地截止。
  expect(Date.now()).toBe(start);
  expect(fetchMock).toHaveBeenCalledWith("/auth/activity", expect.objectContaining({ method: "POST" }));
  expect(fetchMock).toHaveBeenCalledWith("/auth/logout", expect.objectContaining({ method: "POST" }));
  expect(replace).toHaveBeenCalledWith("/");
});

test("本机空闲记录已过期且探测成功时重置后再计时", async () => {
  vi.useFakeTimers();
  const start = Date.parse("2026-01-01T00:00:00Z");
  vi.setSystemTime(start);
  localStorage.setItem(`bingetrack:activity:v1:${IDLE_SESSION_KEY}`, String(start - IDLE_TIMEOUT));
  signedInSession();
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(Number(localStorage.getItem(`bingetrack:activity:v1:${IDLE_SESSION_KEY}`))).toBe(start);
  await act(async () => {
    vi.advanceTimersByTime(IDLE_TIMEOUT - 1000);
  });
  expect(replace).not.toHaveBeenCalled();
  await act(async () => {
    vi.advanceTimersByTime(2000);
  });
  expect(fetchMock).toHaveBeenCalledWith("/auth/logout", expect.objectContaining({ method: "POST" }));
});

test("/auth/session 短暂失败后会重试并武装空闲计时", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  sessionStorage.clear();
  let calls = 0;
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) {
      calls += 1;
      if (calls === 1) throw new Error("offline");
      return sessionResponse(true);
    }
    return new Response(null, { status: 204 });
  });
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(400);
    await Promise.resolve();
  });
  expect(calls).toBeGreaterThanOrEqual(2);
  await act(async () => {
    vi.advanceTimersByTime(IDLE_TIMEOUT);
  });
  expect(fetchMock).toHaveBeenCalledWith("/auth/logout", expect.objectContaining({ method: "POST" }));
});

test("登出请求失败时仍清理本地会话并离开页面", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  const signOut = vi.fn(async () => ({ error: null }));
  getAuthBrowser.mockReturnValue({ auth: { signOut } });
  let sessionAsked = false;
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) {
      sessionAsked = true;
      return sessionResponse(true);
    }
    throw new Error("offline");
  });
  render(<IdleSession />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(sessionAsked).toBe(true);
  await act(async () => {
    vi.advanceTimersByTime(IDLE_TIMEOUT);
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(replace).toHaveBeenCalledWith("/");
});

test("指定站内地址登出，请求失败时仍清本地会话", async () => {
  const signOut = vi.fn(async () => ({ error: null }));
  getAuthBrowser.mockReturnValue({ auth: { signOut } });
  fetchMock.mockRejectedValue(new Error("offline"));
  logoutEverywhere("/?authError=activity");
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(replace).toHaveBeenCalledWith("/?authError=activity");

  signOut.mockClear();
  replace.mockClear();
  logoutEverywhere("//evil.example");
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(replace).toHaveBeenCalledWith("/");

  const unsafeTargets = [
    "/\\evil.example",
    "\\\\evil.example",
    "/%5Cevil.example",
    "/%2F/evil.example",
    "/%2F%2Fevil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "https://evil.example",
    "javascript:alert(1)",
  ];
  for (const target of unsafeTargets) {
    expect(isSameSitePath(target)).toBe(false);
    replace.mockClear();
    logoutEverywhere(target);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(replace).toHaveBeenCalledWith("/");
  }

  const safeTargets = ["/", "/?authError=activity", "/manage/shows?page=2"];
  for (const target of safeTargets) {
    expect(isSameSitePath(target)).toBe(true);
    replace.mockClear();
    logoutEverywhere(target);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(replace).toHaveBeenCalledWith(target);
  }
});
