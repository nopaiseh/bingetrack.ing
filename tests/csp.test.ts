import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildAdminContentSecurityPolicy,
  DOODLE_BOOT_SCRIPT_SHA256,
  buildContentSecurityPolicy,
  HSTS_HEADER_VALUE,
  isAdminCspPath,
  shouldApplyAdminNonceCsp,
  supabaseConnectOrigin,
  NAV_LAYOUT_BOOT_SCRIPT_SHA256,
} from "@/lib/csp";
import { NAV_LAYOUT_BOOT_SCRIPT } from "@/lib/nav-breakpoint";
import { DOODLE_BOOT_SCRIPT } from "@/lib/doodles/boot-script";

describe("supabaseConnectOrigin", () => {
  it("只放行本项目的 HTTPS Supabase 源", () => {
    expect(supabaseConnectOrigin("https://abc.supabase.co", false)).toBe("https://abc.supabase.co");
  });

  it("本地 HTTP 回环地址仅在开发模式放行", () => {
    expect(supabaseConnectOrigin("http://127.0.0.1:54321", true)).toBe("http://127.0.0.1:54321");
    expect(supabaseConnectOrigin("http://127.0.0.1:54321", false)).toBe("https://*.supabase.co");
    expect(supabaseConnectOrigin("http://example.com", true)).toBe("https://*.supabase.co");
  });

  it("未配置或无效时回退到托管域名通配", () => {
    expect(supabaseConnectOrigin(undefined, false)).toBe("https://*.supabase.co");
    expect(supabaseConnectOrigin("not a url", false)).toBe("https://*.supabase.co");
  });
});

describe("isAdminCspPath", () => {
  it("只匹配 /manage、/settings、/auth 及其子路径", () => {
    expect(isAdminCspPath("/manage")).toBe(true);
    expect(isAdminCspPath("/manage/media/1")).toBe(true);
    expect(isAdminCspPath("/settings")).toBe(true);
    expect(isAdminCspPath("/settings/passkeys")).toBe(true);
    expect(isAdminCspPath("/auth/confirm")).toBe(true);
    expect(isAdminCspPath("/auth/logout")).toBe(true);
    expect(isAdminCspPath("/")).toBe(false);
    expect(isAdminCspPath("/search")).toBe(false);
    expect(isAdminCspPath("/movies/1")).toBe(false);
    expect(isAdminCspPath("/management")).toBe(false);
    expect(isAdminCspPath("/authorize")).toBe(false);
  });
});

describe("shouldApplyAdminNonceCsp", () => {
  it("对已知管理／认证路由下发 nonce CSP", () => {
    expect(shouldApplyAdminNonceCsp("/manage")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/manage/media/new")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/manage/media/50000000-0000-4000-8000-000000000001")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/manage/reports")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/manage/reports/similar-people")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/manage/references/people")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/manage/references/people/new")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/settings")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/auth/confirm")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/auth/confirm/verify")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/auth/logout")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/auth/agent-login")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/auth/dev-login")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/auth/activity")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/auth/session")).toBe(true);
    expect(shouldApplyAdminNonceCsp("/auth/passkey")).toBe(true);
  });

  it("前缀下未匹配路径不用 nonce CSP，以免静态 404 脚本被拦", () => {
    expect(shouldApplyAdminNonceCsp("/manage/not-a-real-section")).toBe(false);
    expect(shouldApplyAdminNonceCsp("/manage/media")).toBe(false);
    expect(shouldApplyAdminNonceCsp("/manage/references")).toBe(false);
    expect(shouldApplyAdminNonceCsp("/settings/nope")).toBe(false);
    expect(shouldApplyAdminNonceCsp("/auth")).toBe(false);
    expect(shouldApplyAdminNonceCsp("/auth/unknown")).toBe(false);
    expect(shouldApplyAdminNonceCsp("/auth/confirm/extra")).toBe(false);
    expect(shouldApplyAdminNonceCsp("/auth/logout/extra")).toBe(false);
    expect(shouldApplyAdminNonceCsp("/")).toBe(false);
    expect(shouldApplyAdminNonceCsp("/search")).toBe(false);
  });
});

describe("buildContentSecurityPolicy", () => {
  it("公开页 connect-src 只包含自身、Supabase 与 Sentry 源", () => {
    const csp = buildContentSecurityPolicy({
      isDevelopment: false,
      supabaseUrl: "https://abc.supabase.co",
      sentryOrigin: "https://o1.ingest.sentry.io",
    });
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co https://o1.ingest.sentry.io;");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("公开页 script-src 仍含 unsafe-inline，并禁止内联事件属性", () => {
    const csp = buildContentSecurityPolicy({ isDevelopment: false });
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("strict-dynamic");
    expect(csp).toContain("script-src-attr 'none';");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain(
      "img-src 'self' data: blob: https://image.tmdb.org https://*.mzstatic.com https://coverartarchive.org https://archive.org https://*.archive.org https://covers.openlibrary.org https://books.google.com https://books.googleusercontent.com;",
    );
  });

  it("开发模式允许 unsafe-eval", () => {
    expect(buildContentSecurityPolicy({ isDevelopment: true })).toContain(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    );
  });
});

describe("buildAdminContentSecurityPolicy", () => {
  const nonce = "testNonceValue012345";

  it("管理区 script-src 使用 nonce 与 strict-dynamic，且不含 unsafe-inline", () => {
    const csp = buildAdminContentSecurityPolicy({
      nonce,
      isDevelopment: false,
      supabaseUrl: "https://abc.supabase.co",
      sentryOrigin: "https://o1.ingest.sentry.io",
    });
    expect(csp).toContain(`script-src 'nonce-${nonce}' 'strict-dynamic' 'sha256-${NAV_LAYOUT_BOOT_SCRIPT_SHA256}'`);
    expect(csp).toContain(`'sha256-${DOODLE_BOOT_SCRIPT_SHA256}'`);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("script-src-attr 'none'");
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co https://o1.ingest.sentry.io;");
  });

  it("开发模式仍可为 React 调试附带 unsafe-eval", () => {
    const csp = buildAdminContentSecurityPolicy({ nonce, isDevelopment: true });
    expect(csp).toContain(
      `'nonce-${nonce}' 'strict-dynamic' 'sha256-${NAV_LAYOUT_BOOT_SCRIPT_SHA256}' 'sha256-${DOODLE_BOOT_SCRIPT_SHA256}' 'unsafe-eval'`,
    );
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });

  it("拒绝空或含空白／分号的 nonce", () => {
    expect(() => buildAdminContentSecurityPolicy({ nonce: "", isDevelopment: false })).toThrow(/nonce/);
    expect(() => buildAdminContentSecurityPolicy({ nonce: "a b", isDevelopment: false })).toThrow(/nonce/);
    expect(() => buildAdminContentSecurityPolicy({ nonce: "a;b", isDevelopment: false })).toThrow(/nonce/);
  });

  it("Doodle 首屏引导脚本 CSP hash 与 DOODLE_BOOT_SCRIPT 保持一致", () => {
    expect(createHash("sha256").update(DOODLE_BOOT_SCRIPT).digest("base64")).toBe(DOODLE_BOOT_SCRIPT_SHA256);
  });

  it("导航布局引导脚本 CSP hash 与 NAV_LAYOUT_BOOT_SCRIPT 保持一致", () => {
    expect(createHash("sha256").update(NAV_LAYOUT_BOOT_SCRIPT).digest("base64")).toBe(NAV_LAYOUT_BOOT_SCRIPT_SHA256);
  });
});

describe("HSTS_HEADER_VALUE", () => {
  it("含 preload，且 max-age 至少一年并 includeSubDomains", () => {
    expect(HSTS_HEADER_VALUE).toBe("max-age=31536000; includeSubDomains; preload");
    const maxAge = Number(/max-age=(\d+)/.exec(HSTS_HEADER_VALUE)?.[1]);
    expect(maxAge).toBeGreaterThanOrEqual(31_536_000);
    expect(HSTS_HEADER_VALUE).toContain("includeSubDomains");
    expect(HSTS_HEADER_VALUE).toContain("preload");
  });
});
