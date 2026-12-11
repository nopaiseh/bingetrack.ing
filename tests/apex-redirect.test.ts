// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { hostnameFromHostHeader, isApexHostname, redirectApexToWww, WWW_ORIGIN } from "@/lib/apex-redirect";
import { HSTS_HEADER_VALUE } from "@/lib/csp";
import { config as proxyConfig, proxy } from "@/proxy";

const ctx = vi.hoisted(() => ({
  getClaims: vi.fn(),
  createServerClient: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => ctx.createServerClient(...args),
}));

function requestAt(url: string, host?: string) {
  const headers = host === undefined ? undefined : { host };
  return new NextRequest(url, headers ? { headers } : undefined);
}

describe("hostnameFromHostHeader / isApexHostname", () => {
  it("识别裸域，忽略大小写与端口", () => {
    expect(hostnameFromHostHeader("bingetrack.ing")).toBe("bingetrack.ing");
    expect(hostnameFromHostHeader("BINGETRACK.ING")).toBe("bingetrack.ing");
    expect(hostnameFromHostHeader("bingetrack.ing:443")).toBe("bingetrack.ing");
    expect(hostnameFromHostHeader(" Bingetrack.ING:8080 ")).toBe("bingetrack.ing");
    expect(isApexHostname(hostnameFromHostHeader("bingetrack.ing:443"))).toBe(true);
  });

  it("不把 www、预览、localhost 或后缀仿冒当成裸域", () => {
    for (const host of [
      "www.bingetrack.ing",
      "www.bingetrack.ing:443",
      "localhost",
      "localhost:3000",
      "127.0.0.1",
      "bingetrack-ing-git-main-nopaiseh-team.vercel.app",
      "bingetrack.ing.evil.com",
      "evilbingetrack.ing",
      "",
      null,
      undefined,
    ]) {
      expect(isApexHostname(hostnameFromHostHeader(host))).toBe(false);
    }
  });
});

describe("redirectApexToWww", () => {
  it("裸域 308 到 www，保留 path 与 query，并带完整 HSTS", () => {
    const response = redirectApexToWww(requestAt("https://bingetrack.ing/movies/abc?x=1&y=2"));
    expect(response).not.toBeNull();
    expect(response!.status).toBe(308);
    expect(response!.headers.get("location")).toBe(`${WWW_ORIGIN}/movies/abc?x=1&y=2`);
    expect(response!.headers.get("strict-transport-security")).toBe(HSTS_HEADER_VALUE);
  });

  it("根路径也跳转", () => {
    const response = redirectApexToWww(requestAt("https://bingetrack.ing/"));
    expect(response!.status).toBe(308);
    expect(response!.headers.get("location")).toBe(`${WWW_ORIGIN}/`);
  });

  it("Host 为大写或带端口时仍跳转", () => {
    const upper = redirectApexToWww(requestAt("https://bingetrack.ing/auth/confirm", "BINGETRACK.ING"));
    expect(upper!.status).toBe(308);
    expect(upper!.headers.get("location")).toBe(`${WWW_ORIGIN}/auth/confirm`);
    expect(upper!.headers.get("strict-transport-security")).toBe(HSTS_HEADER_VALUE);

    const withPort = redirectApexToWww(requestAt("https://bingetrack.ing/manage", "bingetrack.ing:443"));
    expect(withPort!.status).toBe(308);
    expect(withPort!.headers.get("location")).toBe(`${WWW_ORIGIN}/manage`);
  });

  it("www、预览、localhost 不跳转", () => {
    expect(redirectApexToWww(requestAt("https://www.bingetrack.ing/"))).toBeNull();
    expect(redirectApexToWww(requestAt("https://bingetrack-ing-git-main-nopaiseh-team.vercel.app/"))).toBeNull();
    expect(redirectApexToWww(requestAt("http://localhost:3000/"))).toBeNull();
  });

  it("协议相对路径 // 不会跳出 www（避免 open redirect）", () => {
    const response = redirectApexToWww(requestAt("https://bingetrack.ing//evil.example/phish?x=1"));
    expect(response).not.toBeNull();
    expect(response!.status).toBe(308);
    const location = response!.headers.get("location")!;
    expect(location.startsWith(WWW_ORIGIN)).toBe(true);
    expect(new URL(location).host).toBe("www.bingetrack.ing");
    expect(location).toBe(`${WWW_ORIGIN}//evil.example/phish?x=1`);
    expect(response!.headers.get("strict-transport-security")).toBe(HSTS_HEADER_VALUE);
  });
});

describe("proxy 裸域早退", () => {
  beforeEach(() => {
    ctx.getClaims.mockReset();
    ctx.createServerClient.mockReset();
    ctx.createServerClient.mockReturnValue({
      auth: { getClaims: ctx.getClaims, signOut: vi.fn() },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("apex 请求在鉴权之前 308，且不创建 Supabase 客户端", async () => {
    const response = await proxy(requestAt("https://bingetrack.ing/manage?tab=1"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(`${WWW_ORIGIN}/manage?tab=1`);
    expect(response.headers.get("strict-transport-security")).toBe(HSTS_HEADER_VALUE);
    expect(ctx.createServerClient).not.toHaveBeenCalled();
    expect(ctx.getClaims).not.toHaveBeenCalled();
  });

  it("www 管理路径仍走原逻辑（会创建 Supabase）", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    ctx.getClaims.mockResolvedValue({ data: { claims: null }, error: null });
    const response = await proxy(requestAt("https://www.bingetrack.ing/manage"));
    expect(response.status).not.toBe(308);
    expect(ctx.createServerClient).toHaveBeenCalled();
  });

  it("apex 上 /_next/static 也 308 到 www 并带完整 HSTS", async () => {
    const response = await proxy(requestAt("https://bingetrack.ing/_next/static/x.js"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(`${WWW_ORIGIN}/_next/static/x.js`);
    expect(response.headers.get("strict-transport-security")).toBe(HSTS_HEADER_VALUE);
    expect(ctx.createServerClient).not.toHaveBeenCalled();
  });
});

describe("proxy matcher apex host", () => {
  it("has.host value 转义了点号（Next 再包成 ^…$）", () => {
    const apex = proxyConfig.matcher.find(
      (entry): entry is { source: string; has: { type: string; value: string }[] } =>
        typeof entry === "object" && entry !== null && "has" in entry,
    );
    expect(apex).toBeTruthy();
    expect(apex!.source).toBe("/:path*");
    expect(apex!.has).toEqual([{ type: "host", value: "bingetrack\\.ing" }]);
    // 未转义时 RegExp(`^${value}$`) 会把 `.` 当任意字符；转义后只匹配字面点。
    expect(new RegExp(`^${apex!.has[0]!.value}$`).test("bingetrack.ing")).toBe(true);
    expect(new RegExp(`^${apex!.has[0]!.value}$`).test("bingetrackXing")).toBe(false);
  });
});
