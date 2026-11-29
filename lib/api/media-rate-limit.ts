import { checkRateLimit } from "@vercel/firewall";
import { NextResponse } from "next/server";
import { getAuthServer } from "@/lib/auth/server";
import { reportHandledError } from "@/lib/report-error";

/** 分类计数（`count=only`）与列表请求各自的防火墙规则 ID／窗口／上限；规则本身在 Vercel 防火墙配置。 */
export const MEDIA_RATE_LIMITS = {
  count: { id: "media-count", windowSeconds: 60, limit: 20 },
  list: { id: "media-list", windowSeconds: 60, limit: 60 },
} as const;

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

/** 已登录用用户 ID，未登录用 IP；鉴权失败时退回 IP，避免限流本身阻断公开搜索。 */
export async function mediaRateLimitKey(request: Request): Promise<string> {
  try {
    const db = await getAuthServer();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (user?.id) return user.id;
  } catch {
    // 鉴权不可用时按匿名处理。
  }
  return clientIpFromRequest(request);
}

/** `count=only` 走计数规则，其余走列表规则。 */
export function mediaRateLimitRule(searchParams: URLSearchParams) {
  return searchParams.get("count") === "only" ? MEDIA_RATE_LIMITS.count : MEDIA_RATE_LIMITS.list;
}

/**
 * 调用 Vercel Firewall `checkRateLimit`；超限返回 429（带 Retry-After），SDK 抛错时 fail-open 并上报 Sentry。
 * 放行时返回 `null`。
 */
export async function enforceMediaRateLimit(request: Request): Promise<NextResponse | null> {
  const rule = mediaRateLimitRule(new URL(request.url).searchParams);
  try {
    const rateLimitKey = await mediaRateLimitKey(request);
    const { rateLimited } = await checkRateLimit(rule.id, { request, rateLimitKey });
    if (!rateLimited) return null;
    return NextResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: { "Retry-After": String(rule.windowSeconds) },
      },
    );
  } catch (error) {
    reportHandledError("Media API rate limit check failed:", error);
    return null;
  }
}
