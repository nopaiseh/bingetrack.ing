import { createServerClient } from "@supabase/ssr";
import { checkRateLimit } from "@vercel/firewall";
import { NextResponse } from "next/server";
import { hasSupabaseAuthCookie } from "@/lib/auth/session-cookie";
import { reportHandledError } from "@/lib/report-error";

/** 分类计数（`count=only`）与列表请求各自的防火墙规则 ID／窗口／上限；规则本身在 Vercel 防火墙配置。 */
export const MEDIA_RATE_LIMITS = {
  count: { id: "media-count", windowSeconds: 60, limit: 20 },
  list: { id: "media-list", windowSeconds: 60, limit: 60 },
} as const;

const RATE_LIMIT_TIMEOUT_MS = 1000;
const FAILURE_REPORT_INTERVAL_MS = 60_000;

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

/** 把 `Cookie` 头拆成 `getAll` 所需的 name／value 列表。 */
function cookiesFromHeader(cookieHeader: string): { name: string; value: string }[] {
  if (!cookieHeader) return [];
  const out: { name: string; value: string }[] = [];
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) {
      out.push({ name: trimmed, value: "" });
    } else {
      out.push({ name: trimmed.slice(0, eq), value: trimmed.slice(eq + 1) });
    }
  }
  return out;
}

/**
 * 仅在请求带 `sb-*-auth-token` 会话 Cookie 时，用与 proxy 相同的本地 `getClaims()` 验 JWT 取 `sub`。
 * `setAll` 为空操作，且关闭自动刷新，避免触发 token 刷新或写 Set-Cookie；失败则返回 null。
 */
async function userIdFromSessionClaims(request: Request): Promise<string | null> {
  const cookieHeader = request.headers.get("cookie") ?? "";
  if (!hasSupabaseAuthCookie(cookieHeader)) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const jar = cookiesFromHeader(cookieHeader);
  const db = createServerClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    cookies: {
      getAll: () => jar,
      setAll: () => {
        // 故意不写：限流路径不得刷新会话或下发 Set-Cookie。
      },
    },
  });

  try {
    const { data, error } = await db.auth.getClaims();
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

/** fail-open 上报：每进程每分钟最多一条；调用方保证不把 not-found 传进来。 */
function reportRateLimitFailure(error: unknown) {
  const now = Date.now();
  if (now - lastFailureReportAt < FAILURE_REPORT_INTERVAL_MS) return;
  lastFailureReportAt = now;
  reportHandledError("Media API rate limit check failed:", error);
}

/**
 * 调用 Vercel Firewall `checkRateLimit`（1s 超时）；超限返回 429（Retry-After + no-store）。
 * SDK 抛错／超时时 fail-open；`not-found` 放行且不上报。放行时返回 `null`。
 */
export async function enforceMediaRateLimit(request: Request): Promise<NextResponse | null> {
  const rule = mediaRateLimitRule(new URL(request.url).searchParams);
  try {
    const rateLimitKey = await mediaRateLimitKey(request);
    const { rateLimited, error } = await checkRateLimit(rule.id, {
      request,
      rateLimitKey,
      timeout: RATE_LIMIT_TIMEOUT_MS,
    });
    if (error === "not-found") return null;
    if (!rateLimited) return null;
    return NextResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: {
          "Retry-After": String(rule.windowSeconds),
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    reportRateLimitFailure(error);
    return null;
  }
}
