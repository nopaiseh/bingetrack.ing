const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * 浏览器只需访问本项目的 Supabase 源：生产只接受 HTTPS；本地 Supabase 使用 HTTP 回环端口，仅开发模式允许。
 * 未配置或无效时回退到 Supabase 托管域名通配，保证构建不中断。
 */
export function supabaseConnectOrigin(supabaseUrl: string | undefined, isDevelopment: boolean): string {
  try {
    const url = new URL(supabaseUrl ?? "");
    if (url.protocol === "https:") return url.origin;
    if (isDevelopment && LOOPBACK_HOSTS.includes(url.hostname)) return url.origin;
  } catch {
    /* 使用下方回退值。 */
  }
  return "https://*.supabase.co";
}

/**
 * 根布局 THEME_INIT_SCRIPT 的 SHA-256（base64）。
 * 变更主题脚本后跑测试；失败时用 Node createHash 更新此常量。
 */
export const THEME_INIT_SCRIPT_SHA256 = "xsLYYf2DqdRoXLkC8g8LV5HDbSoY2nKnU6RitzsDqbM=";

/**
 * 根布局 NAV_LAYOUT_BOOT_SCRIPT 的 SHA-256（base64）。
 * 与主题脚本分开输出，避免拼进同一段内联脚本后管理区 hash 失效。
 */
export const NAV_LAYOUT_BOOT_SCRIPT_SHA256 = "LqYZ8pEKFhak9DVIYWNqMPwUMMKdCDYbx4Q6WIpOEEI=";

/** /manage、/settings、/auth 前缀：会话刷新与私有缓存；nonce CSP 另见 shouldApplyAdminNonceCsp。 */
export function isAdminCspPath(pathname: string): boolean {
  return (
    pathname === "/manage" ||
    pathname.startsWith("/manage/") ||
    pathname === "/settings" ||
    pathname.startsWith("/settings/") ||
    pathname === "/auth" ||
    pathname.startsWith("/auth/")
  );
}

/** 认证区确有 page／route 的路径（含 confirm 的 verify POST）；多出来的段会落到静态 404。 */
const AUTH_NONCE_CSP_PATHS = new Set([
  "/auth/confirm",
  "/auth/confirm/verify",
  "/auth/logout",
  "/auth/agent-login",
  "/auth/dev-login",
  "/auth/activity",
  "/auth/session",
  "/auth/passkey",
]);

/**
 * 仅对确有路由处理器的管理／认证路径下发 nonce CSP。
 * 前缀下未匹配的地址会落到预渲染的全局 not-found；若仍带 nonce+strict-dynamic，脚本无 nonce 会被全部拦截。
 * 对这些 404 保留 next.config 的公开 CSP。真实页面里 notFound() 仍在动态请求中渲染，可拿到 nonce。
 */
export function shouldApplyAdminNonceCsp(pathname: string): boolean {
  if (pathname === "/manage") return true;
  if (pathname.startsWith("/manage/")) {
    const parts = pathname.split("/").filter(Boolean);
    // /manage/media/:id|/new、/manage/reports、/manage/reports/:report、
    // /manage/references/:kind、/manage/references/:kind/:id
    if (parts[1] === "media") return parts.length === 3;
    if (parts[1] === "reports") return parts.length === 2 || parts.length === 3;
    if (parts[1] === "references") return parts.length === 3 || parts.length === 4;
    return false;
  }
  if (pathname === "/settings") return true;
  if (pathname.startsWith("/settings/")) return false;
  return AUTH_NONCE_CSP_PATHS.has(pathname);
}

type CspOptions = {
  isDevelopment: boolean;
  supabaseUrl?: string;
  sentryOrigin?: string;
};

/** 公开页与管理区共用的非 script-src 指令。 */
function commonCspTail(options: CspOptions): string[] {
  const { isDevelopment, supabaseUrl, sentryOrigin } = options;
  return [
    // React 不输出 onclick 这类内联事件属性；禁止它们可挡住 <img onerror=…> 一类注入，不影响 ISR。
    "script-src-attr 'none'",
    // UnoCSS / React 仍会写 style=""；去掉 'unsafe-inline' 会大面积破版，管理区与公开页都保留。
    "style-src 'self' 'unsafe-inline'",
    // TMDB 海报；音乐封面存 CAA／iTunes 规范 URL，浏览器加载 CAA 时常经 archive.org 重定向；图书封面来自 Open Library／Google Books。
    "img-src 'self' data: blob: https://image.tmdb.org https://*.mzstatic.com https://coverartarchive.org https://archive.org https://*.archive.org https://covers.openlibrary.org https://books.google.com https://books.googleusercontent.com",
    "font-src 'self' data:",
    ["connect-src 'self'", supabaseConnectOrigin(supabaseUrl, isDevelopment), sentryOrigin].filter(Boolean).join(" "),
    "upgrade-insecure-requests",
  ];
}

const CSP_PREFIX = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
] as const;

/**
 * 公开页 CSP。script-src 保留 'unsafe-inline'：改用 nonce 需要每个页面按请求渲染，会失去 ISR 与静态缓存，
 * 且 Next.js 的内联 RSC 数据脚本也依赖它；内联事件属性则单独用 script-src-attr 禁止。
 */
export function buildContentSecurityPolicy(options: CspOptions): string {
  const { isDevelopment } = options;
  return [
    ...CSP_PREFIX,
    `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    ...commonCspTail(options),
  ].join("; ");
}

/**
 * 管理区与认证页 CSP：按请求 nonce + 'strict-dynamic'，script-src 不含 'unsafe-inline'。
 * 根布局主题脚本用固定 sha256 放行；Next 运行时脚本由请求头里的 nonce 自动挂上。
 */
export function buildAdminContentSecurityPolicy(options: CspOptions & { nonce: string }): string {
  const { isDevelopment, nonce } = options;
  if (!nonce || /[\s;]/.test(nonce)) {
    throw new Error("CSP nonce must be a non-empty token without whitespace or semicolons");
  }
  return [
    ...CSP_PREFIX,
    [
      "script-src",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      `'sha256-${THEME_INIT_SCRIPT_SHA256}'`,
      `'sha256-${NAV_LAYOUT_BOOT_SCRIPT_SHA256}'`,
      isDevelopment ? "'unsafe-eval'" : "",
    ]
      .filter(Boolean)
      .join(" "),
    ...commonCspTail(options),
  ].join("; ");
}

/** 生产 HSTS：至少一年，含子域，并申请 preload。 */
export const HSTS_HEADER_VALUE = "max-age=31536000; includeSubDomains; preload";
