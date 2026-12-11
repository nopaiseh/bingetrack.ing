import { combineChunks, createServerClient, parseCookieHeader, stringFromBase64URL } from "@supabase/ssr";
import { checkRateLimit } from "@vercel/firewall";
import { NextResponse } from "next/server";
import { hasSupabaseAuthCookie, isSupabaseAuthSessionCookie } from "@/lib/auth/session-cookie";
import { reportHandledError } from "@/lib/report-error";

/**
 * 分类计数（`count=only`）与列表请求各自的防火墙规则 ID 与窗口；
 * 真正限流阈值在 Vercel 防火墙控制台配置（此处 `limit` 仅作文档参考，`windowSeconds` 用于 `Retry-After`）。
 */
export const MEDIA_RATE_LIMITS = {
  count: { id: "media-count", windowSeconds: 60, limit: 20 },
  list: { id: "media-list", windowSeconds: 60, limit: 60 },
} as const;

/**
 * 其余公开 API 与非生产认证入口的防火墙规则 ID 与 `Retry-After` 窗口；
 * 真正阈值须在 Vercel 防火墙控制台新建同名规则后生效（建议 60s 内：top-media 60、season-episodes 60、agent-login 10），
 * 控制台未建规则前 SDK 返回 `not-found` 并放行。
 */
export const EXTRA_RATE_LIMITS = {
  topMedia: { id: "top-media", windowSeconds: 60 },
  seasonEpisodes: { id: "season-episodes", windowSeconds: 60 },
  agentLogin: { id: "agent-login", windowSeconds: 60 },
} as const;

export type RateLimitRule = {
  readonly id: string;
  readonly windowSeconds: number;
};

const RATE_LIMIT_TIMEOUT_MS = 1000;
const FAILURE_REPORT_INTERVAL_MS = 60_000;
const BASE64_PREFIX = "base64-";
const SESSION_STORAGE_KEY = /^sb-.+-auth-token$/;

/** 进程内 fail-open 上报节流：每分钟最多一条。 */
let lastFailureReportAt = 0;

/** 测试用：重置 fail-open 上报节流时钟。 */
export function resetMediaRateLimitFailureReportForTests() {
  lastFailureReportAt = 0;
}

/** 从请求头取客户端 IP；优先 `x-real-ip`（与 @vercel/firewall 默认一致），再回落到 `x-forwarded-for` 首段。 */
export function clientIpFromRequest(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

/** 解码 `@supabase/ssr` 写入的会话 Cookie（可选 `base64-` 前缀），读出 access_token。 */
function accessTokenFromSessionValue(raw: string): string | null {
  let jsonText = raw;
  if (raw.startsWith(BASE64_PREFIX)) {
    try {
      jsonText = stringFromBase64URL(raw.slice(BASE64_PREFIX.length));
    } catch {
      return null;
    }
  }
  try {
    const parsed = JSON.parse(jsonText) as { access_token?: unknown };
    return typeof parsed.access_token === "string" && parsed.access_token.length > 0 ? parsed.access_token : null;
  } catch {
    return null;
  }
}

/**
 * 从 `sb-*-auth-token`（含分片）只读取出 access_token，不经过 getSession／refresh。
 * 找不到或解析失败返回 null。
 */
export async function accessTokenFromRequestCookies(request: Request): Promise<string | null> {
  const cookieHeader = request.headers.get("cookie") ?? "";
  if (!hasSupabaseAuthCookie(cookieHeader)) return null;

  const jar = parseCookieHeader(cookieHeader);
  const byName = new Map(jar.map((cookie) => [cookie.name, cookie.value]));
  const bases = new Set<string>();
  for (const { name } of jar) {
    if (!isSupabaseAuthSessionCookie(name)) continue;
    const base = name.replace(/\.\d+$/, "");
    if (SESSION_STORAGE_KEY.test(base)) bases.add(base);
  }

  for (const key of bases) {
    const raw = await combineChunks(key, (name) => byName.get(name) ?? null);
    if (!raw) continue;
    const token = accessTokenFromSessionValue(raw);
    if (token) return token;
  }
  return null;
}

/**
 * 仅在有会话 Cookie 时，把 Cookie 里的 access_token 传给 `getClaims(jwt)` 本地验签取 `sub`。
 * 显式传 JWT，避免无参 getClaims → getSession 触发刷新；客户端不挂会话 Cookie，setAll 为空操作。
 */
async function userIdFromSessionClaims(request: Request): Promise<string | null> {
  const accessToken = await accessTokenFromRequestCookies(request);
  if (!accessToken) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const db = createServerClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    cookies: {
      getAll: () => [],
      setAll: () => {
        // 故意不写：限流路径不得刷新会话或下发 Set-Cookie。
      },
    },
  });

  try {
    const { data, error } = await db.auth.getClaims(accessToken);
    if (error) return null;
    const sub = data?.claims?.sub;
    return typeof sub === "string" && sub.length > 0 ? sub : null;
  } catch {
    return null;
  }
}

/** 已登录（本地 JWT 验过）用用户 ID，否则用 IP。 */
export async function mediaRateLimitKey(request: Request): Promise<string> {
  const userId = await userIdFromSessionClaims(request);
  if (userId) return userId;
  return clientIpFromRequest(request);
}

/** `count=only` 走计数规则，其余走列表规则。 */
export function mediaRateLimitRule(searchParams: URLSearchParams) {
  return searchParams.get("count") === "only" ? MEDIA_RATE_LIMITS.count : MEDIA_RATE_LIMITS.list;
}

/** `checkRateLimit` 超时（AbortSignal／SDK TimeoutError）：预期内的 fail-open，按 warning 上报。 */
function isRateLimitTimeoutError(error: unknown): boolean {
  return error instanceof Error && error.name === "TimeoutError";
}

/** fail-open 上报：每进程每分钟最多一条；调用方保证不把 not-found 传进来。TimeoutError 用 warning，其余保持默认 error。 */
function reportRateLimitFailure(error: unknown) {
  const now = Date.now();
  if (now - lastFailureReportAt < FAILURE_REPORT_INTERVAL_MS) return;
  lastFailureReportAt = now;
  reportHandledError(
    "Media API rate limit check failed:",
    error,
    isRateLimitTimeoutError(error) ? { level: "warning" } : undefined,
  );
}

/**
 * 按指定规则调用 Vercel Firewall `checkRateLimit`（1s 超时）；超限返回 429（Retry-After + no-store）。
 * SDK 抛错／超时时 fail-open 并节流上报；返回非 `not-found` 的 `error` 时同样节流上报，`not-found` 放行且不上报。
 */
export async function enforceRateLimitRule(
  request: Request,
  rule: RateLimitRule,
  options: { keyBy?: "sessionOrIp" | "ip"; extraHeaders?: HeadersInit } = {},
): Promise<NextResponse | null> {
  try {
    const rateLimitKey = options.keyBy === "ip" ? clientIpFromRequest(request) : await mediaRateLimitKey(request);
    const { rateLimited, error } = await checkRateLimit(rule.id, {
      request,
      rateLimitKey,
      timeout: RATE_LIMIT_TIMEOUT_MS,
    });
    if (error === "not-found") return null;
    if (error) reportRateLimitFailure(error);
    if (!rateLimited) return null;
    return NextResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: {
          "Retry-After": String(rule.windowSeconds),
          "Cache-Control": "no-store",
          ...options.extraHeaders,
        },
      },
    );
  } catch (error) {
    reportRateLimitFailure(error);
    return null;
  }
}

/**
 * 调用 Vercel Firewall `checkRateLimit`（1s 超时）；超限返回 429（Retry-After + no-store）。
 * SDK 抛错／超时时 fail-open 并节流上报；返回非 `not-found` 的 `error` 时同样节流上报，`not-found` 放行且不上报。放行时返回 `null`。
 */
export async function enforceMediaRateLimit(request: Request): Promise<NextResponse | null> {
  const rule = mediaRateLimitRule(new URL(request.url).searchParams);
  return enforceRateLimitRule(request, rule);
}
