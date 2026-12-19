// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ACTIVITY_COOKIE, readActivitySecret, signActivityCookie } from "@/lib/auth/activity-cookie";
import { DOODLE_BOOT_SCRIPT_SHA256, NAV_LAYOUT_BOOT_SCRIPT_SHA256 } from "@/lib/csp";
import { proxy } from "@/proxy";

const SECRET = "activity-secret";
const USER = "user-1";

type SetAll = (values: { name: string; value: string; options?: Record<string, unknown> }[]) => void;

const ctx = vi.hoisted(() => ({
  getClaims: vi.fn(),
  signOut: vi.fn(),
  setAll: (() => undefined) as SetAll,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: { cookies: { setAll: typeof ctx.setAll } }) => {
    ctx.setAll = options.cookies.setAll;
    return { auth: { getClaims: ctx.getClaims, signOut: ctx.signOut } };
  },
}));

function signed(at: number) {
  const key = readActivitySecret();
  if (!key) throw new Error("缺少签名密钥");
  return signActivityCookie(USER, at, key);
}

function adminRequest(path: string, activity?: string) {
  const request = new NextRequest(`https://www.bingetrack.ing${path}`);
  request.cookies.set("sb-ref-auth-token", "session");
  if (activity) request.cookies.set(ACTIVITY_COOKIE, activity);
  return request;
}

function scriptSrc(csp: string | null) {
  const match = /script-src ([^;]+)/.exec(csp ?? "");
  return match?.[1] ?? "";
}

describe("proxy 管理区 CSP", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("SUPABASE_SECRET_KEY", SECRET);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    vi.stubEnv("NODE_ENV", "production");
    ctx.getClaims.mockReset();
    ctx.signOut.mockReset();
    ctx.signOut.mockResolvedValue({ error: null });
    ctx.getClaims.mockImplementation(async () => {
      ctx.setAll([{ name: "sb-ref-auth-token", value: "refreshed", options: { path: "/" } }]);
      return { data: { claims: { sub: USER } }, error: null };
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["/manage", "/settings", "/auth/confirm"])(
    "%s 响应使用 nonce + strict-dynamic，且 script-src 无 unsafe-inline",
    async (path) => {
      const response = await proxy(adminRequest(path, signed(Date.now())));
      const csp = response.headers.get("content-security-policy");
      expect(response.status).toBe(200);
      expect(csp).toBeTruthy();
      const scripts = scriptSrc(csp);
      expect(scripts).toMatch(/'nonce-[A-Za-z0-9+/=_-]+'/);
      expect(scripts).toContain("'strict-dynamic'");
      expect(scripts).toContain(`'sha256-${NAV_LAYOUT_BOOT_SCRIPT_SHA256}'`);
      expect(scripts).toContain(`'sha256-${DOODLE_BOOT_SCRIPT_SHA256}'`);
      expect(scripts).not.toContain("'unsafe-inline'");
      expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    },
  );

  it("刷新会话后仍保留同一条管理区 CSP（nonce 前后一致，响应只带一条）", async () => {
    const response = await proxy(adminRequest("/manage", signed(Date.now())));
    const csp = response.headers.get("content-security-policy");
    expect(csp).toContain("'strict-dynamic'");
    expect(scriptSrc(csp)).not.toContain("'unsafe-inline'");
    const nonce = /'nonce-([^']+)'/.exec(scriptSrc(csp ?? ""))?.[1];
    expect(nonce).toBeTruthy();
    expect(csp).toContain(`'nonce-${nonce}'`);
    // Headers#get 合并同名头；若误设了两份不同 CSP，会含逗号。
    expect(csp?.includes(",")).toBe(false);
    expect(typeof response.headers.getSetCookie).toBe("function");
  });

  it("会话 Cookie 刷新强制 HttpOnly、Secure、SameSite=Lax", async () => {
    const response = await proxy(adminRequest("/manage", signed(Date.now())));
    const setCookies = response.headers.getSetCookie?.() ?? [];
    const session = setCookies.find((value) => value.startsWith("sb-ref-auth-token="));
    expect(session).toBeTruthy();
    expect(session!.toLowerCase()).toContain("httponly");
    expect(session!.toLowerCase()).toContain("secure");
    expect(session!.toLowerCase()).toMatch(/samesite=lax/);
  });

  it("非法详情 404 不附带管理区 nonce CSP", async () => {
    const response = await proxy(new NextRequest("https://www.bingetrack.ing/movies/not-a-uuid"));
    expect(response.status).toBe(404);
    expect(response.headers.get("content-security-policy")).toBeNull();
  });

  it.each(["/manage/not-a-real-section", "/auth", "/auth/confirm/extra"])(
    "%s 不附带 nonce CSP，留给公开 CSP 服务静态 404",
    async (path) => {
      const response = await proxy(adminRequest(path, signed(Date.now())));
      expect(response.headers.get("content-security-policy")).toBeNull();
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    },
  );
});
