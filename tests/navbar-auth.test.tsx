import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Navbar from "@/components/Navbar";
import { SIGNED_IN_EVENT } from "@/lib/auth/use-idle-session";

const createPasskeyCeremonyClient = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
const replaceDocument = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth/passkey-ceremony", () => ({ createPasskeyCeremonyClient }));
vi.mock("@/lib/auth/location", () => ({
  replaceDocument: (url: string) => replaceDocument(url),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace, refresh, push }),
}));

const fetchMock = vi.fn<(input?: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function sessionResponse(signedIn: boolean, owner = false) {
  return new Response(JSON.stringify({ signedIn, owner }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  createPasskeyCeremonyClient.mockReset();
  replace.mockReset();
  refresh.mockReset();
  push.mockReset();
  replaceDocument.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(false);
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", fetchMock);
  window.history.pushState({}, "", "/");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("公开导航源码不静态引入 supabase，也不再把 session-cookie 当登录依据", () => {
  const hook = readFileSync(join(process.cwd(), "lib/auth/use-navbar-auth.ts"), "utf8");
  const navbar = readFileSync(join(process.cwd(), "components/Navbar.tsx"), "utf8");
  const imports = hook
    .split("\n")
    .filter((line) => /^\s*import\s/.test(line))
    .join("\n");
  expect(imports).not.toMatch(/browser|@supabase\/|session-cookie|passkey-ceremony/);
  expect(navbar).not.toMatch(/@supabase\/|lib\/auth\/browser|passkey-ceremony/);
  expect(hook).toMatch(/import\(\s*["']\.\/passkey-ceremony["']\s*\)/);
  expect(hook).toMatch(/fetchSessionStatus|\/auth\/session/);
  expect(hook).toMatch(/\/auth\/passkey/);
  expect(hook).not.toMatch(/document\.cookie|hasSupabaseAuthCookie|onAuthStateChange|watchIdleSession|refreshSession/);
});

test("匿名访客通过 /auth/session 判定未登录，不加载认证客户端", async () => {
  const user = userEvent.setup();
  const signInWithPasskey = vi.fn(async () => ({ data: { user: null }, error: { code: "passkey_disabled" } }));
  createPasskeyCeremonyClient.mockReturnValue({
    auth: { signInWithPasskey },
  });

  render(<Navbar />);
  expect(screen.getByRole("button", { name: "登录" })).toBeInTheDocument();
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      "/auth/session",
      expect.objectContaining({ method: "GET", credentials: "same-origin" }),
    ),
  );
  expect(createPasskeyCeremonyClient).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "登录" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Passkey 登录尚未启用，请先完成站点配置。");
  expect(createPasskeyCeremonyClient).toHaveBeenCalled();
  expect(signInWithPasskey).toHaveBeenCalledOnce();
});

test("authError 不依赖认证客户端", async () => {
  window.history.pushState({}, "", "/?authError=access");
  render(<Navbar />);
  expect(await screen.findByRole("alert")).toHaveTextContent("此账号没有管理权限。");
  expect(createPasskeyCeremonyClient).not.toHaveBeenCalled();
});

test("活动补记失败的 authError 说明要重试", async () => {
  window.history.pushState({}, "", "/?authError=activity");
  render(<Navbar />);
  expect(await screen.findByRole("alert")).toHaveTextContent("登录已完成，但空闲保护未能启动，请重试。");
  expect(createPasskeyCeremonyClient).not.toHaveBeenCalled();
});

test("会话摘要显示已登录站长时看到管理和退出", async () => {
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(true, true);
    return new Response(null, { status: 204 });
  });

  render(<Navbar />);
  await waitFor(() => expect(screen.getByRole("button", { name: "退出" })).toBeInTheDocument());
  expect(screen.queryByRole("button", { name: "登录" })).not.toBeInTheDocument();
  let manageLinks: HTMLElement[] = [];
  await waitFor(() => {
    manageLinks = screen.getAllByRole("link", { name: "管理" });
    expect(manageLinks).toHaveLength(2);
  });
  for (const link of manageLinks) expect(link).toHaveAttribute("href", "/manage");
  expect(createPasskeyCeremonyClient).not.toHaveBeenCalled();
});

test("Passkey 返回用户但缺少令牌时不进入管理区", async () => {
  const user = userEvent.setup();
  createPasskeyCeremonyClient.mockReturnValue({
    auth: {
      signInWithPasskey: vi.fn(async () => ({
        data: { user: { id: "owner-1" }, session: null },
        error: null,
      })),
    },
  });

  render(<Navbar />);
  await waitFor(() => expect(screen.getByRole("button", { name: "登录" })).toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: "登录" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("未完成 Passkey 验证，请重试或使用已绑定凭证的设备。");
  expect(replace).not.toHaveBeenCalled();
  expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("/auth/passkey"))).toBe(false);
});

test("Passkey 成功后把令牌交给 /auth/passkey，再上报活动并查询 /auth/session，然后进入管理区", async () => {
  const user = userEvent.setup();
  let sessionCalls = 0;
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) {
      sessionCalls += 1;
      return sessionResponse(sessionCalls > 1, sessionCalls > 1);
    }
    if (String(input).includes("/auth/passkey")) return new Response(null, { status: 204 });
    if (String(input).includes("/auth/activity")) return new Response(null, { status: 204 });
    return new Response(null, { status: 204 });
  });
  createPasskeyCeremonyClient.mockReturnValue({
    auth: {
      signInWithPasskey: vi.fn(async () => ({
        data: {
          user: { id: "owner-1" },
          session: { access_token: "access", refresh_token: "refresh" },
        },
        error: null,
      })),
    },
  });

  const signedIn = vi.fn();
  window.addEventListener(SIGNED_IN_EVENT, signedIn);
  render(<Navbar />);
  await waitFor(() => expect(screen.getByRole("button", { name: "登录" })).toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: "登录" }));

  await waitFor(() => expect(replace).toHaveBeenCalledWith("/manage"));
  const passkeyCall = fetchMock.mock.calls.findIndex((call) => String(call[0]).includes("/auth/passkey"));
  expect(passkeyCall).toBeGreaterThan(-1);
  expect(fetchMock.mock.calls[passkeyCall]?.[1]).toEqual(
    expect.objectContaining({
      method: "POST",
      credentials: "same-origin",
      body: JSON.stringify({ access_token: "access", refresh_token: "refresh" }),
    }),
  );
  const activityCall = fetchMock.mock.calls.findIndex((call) => String(call[0]).includes("/auth/activity"));
  expect(activityCall).toBeGreaterThan(-1);
  expect(fetchMock.mock.invocationCallOrder[passkeyCall]!).toBeLessThan(
    fetchMock.mock.invocationCallOrder[activityCall]!,
  );
  await waitFor(() => expect(screen.getByRole("button", { name: "退出" })).toBeInTheDocument());
  expect(signedIn).toHaveBeenCalled();
  expect(sessionCalls).toBeGreaterThanOrEqual(2);
  window.removeEventListener(SIGNED_IN_EVENT, signedIn);
});

test("活动上报第一次 401 后重试成功，会进入管理区", async () => {
  const user = userEvent.setup();
  let activityPosts = 0;
  let signedIn = false;
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(signedIn, signedIn);
    if (String(input).includes("/auth/passkey")) return new Response(null, { status: 204 });
    if (String(input).includes("/auth/activity")) {
      activityPosts += 1;
      if (activityPosts === 1) return new Response("Unauthorized", { status: 401 });
      signedIn = true;
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 204 });
  });
  createPasskeyCeremonyClient.mockReturnValue({
    auth: {
      signInWithPasskey: vi.fn(async () => ({
        data: {
          user: { id: "owner-1" },
          session: { access_token: "access", refresh_token: "refresh" },
        },
        error: null,
      })),
    },
  });

  render(<Navbar />);
  await waitFor(() => expect(screen.getByRole("button", { name: "登录" })).toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: "登录" }));

  await waitFor(() => expect(replace).toHaveBeenCalledWith("/manage"));
  expect(activityPosts).toBe(2);
  expect(replaceDocument).not.toHaveBeenCalled();
});

test("活动上报持续 401 时说明失败原因并登出，不进入管理区", async () => {
  const user = userEvent.setup();
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(false);
    if (String(input).includes("/auth/passkey")) return new Response(null, { status: 204 });
    if (String(input).includes("/auth/activity")) return new Response("Unauthorized", { status: 401 });
    if (String(input).includes("/auth/logout")) return new Response(null, { status: 204 });
    return new Response(null, { status: 204 });
  });
  createPasskeyCeremonyClient.mockReturnValue({
    auth: {
      signInWithPasskey: vi.fn(async () => ({
        data: {
          user: { id: "owner-1" },
          session: { access_token: "access", refresh_token: "refresh" },
        },
        error: null,
      })),
    },
  });

  render(<Navbar />);
  await user.click(screen.getByRole("button", { name: "登录" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("登录已完成，但空闲保护未能启动，请重试。");
  await waitFor(() => expect(replaceDocument).toHaveBeenCalledWith("/?authError=activity"));
  expect(fetchMock).toHaveBeenCalledWith("/auth/logout", expect.objectContaining({ method: "POST" }));
  expect(replace).not.toHaveBeenCalled();
});

test("活动上报非 401 失败时仍同步导航栏并发出登录信号，不进管理区", async () => {
  const user = userEvent.setup();
  const signedIn = vi.fn();
  window.addEventListener(SIGNED_IN_EVENT, signedIn);
  let sessionSignedIn = false;
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) return sessionResponse(sessionSignedIn, sessionSignedIn);
    if (String(input).includes("/auth/passkey")) {
      sessionSignedIn = true;
      return new Response(null, { status: 204 });
    }
    if (String(input).includes("/auth/activity")) return new Response("unavailable", { status: 503 });
    return new Response(null, { status: 204 });
  });
  createPasskeyCeremonyClient.mockReturnValue({
    auth: {
      signInWithPasskey: vi.fn(async () => ({
        data: {
          user: { id: "owner-1" },
          session: { access_token: "access", refresh_token: "refresh" },
        },
        error: null,
      })),
    },
  });

  render(<Navbar />);
  await waitFor(() => expect(screen.getByRole("button", { name: "登录" })).toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: "登录" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("登录已完成，但空闲保护未能启动，请重试。");
  await waitFor(() => expect(screen.getByRole("button", { name: "退出" })).toBeInTheDocument());
  expect(signedIn).toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
  expect(replaceDocument).not.toHaveBeenCalled();
  window.removeEventListener(SIGNED_IN_EVENT, signedIn);
});

test("挂载时较慢的未登录摘要不会覆盖随后的 Passkey 刷新", async () => {
  const user = userEvent.setup();
  let resolveMount: ((value: Response) => void) | undefined;
  const mountSession = new Promise<Response>((resolve) => {
    resolveMount = resolve;
  });
  let sessionCalls = 0;
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes("/auth/session")) {
      sessionCalls += 1;
      if (sessionCalls === 1) return mountSession;
      return sessionResponse(true, true);
    }
    if (String(input).includes("/auth/passkey")) return new Response(null, { status: 204 });
    if (String(input).includes("/auth/activity")) return new Response(null, { status: 204 });
    return new Response(null, { status: 204 });
  });
  createPasskeyCeremonyClient.mockReturnValue({
    auth: {
      signInWithPasskey: vi.fn(async () => ({
        data: {
          user: { id: "owner-1" },
          session: { access_token: "access", refresh_token: "refresh" },
        },
        error: null,
      })),
    },
  });

  render(<Navbar />);
  expect(screen.getByRole("button", { name: "登录" })).toBeInTheDocument();
  const click = user.click(screen.getByRole("button", { name: "登录" }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/manage"));
  await waitFor(() => expect(screen.getByRole("button", { name: "退出" })).toBeInTheDocument());
  resolveMount?.(sessionResponse(false));
  await click;
  await waitFor(() => expect(screen.getByRole("button", { name: "退出" })).toBeInTheDocument());
  expect(screen.queryByRole("button", { name: "登录" })).not.toBeInTheDocument();
});
