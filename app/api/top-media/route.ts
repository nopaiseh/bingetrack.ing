import { NextResponse } from "next/server";
import { EXTRA_RATE_LIMITS, enforceRateLimitRule } from "@/lib/api/media-rate-limit";
import { getCachedTopMediaServer } from "@/lib/functions/cached-media";
import { ApiValidationError, parseTopMediaParams } from "@/lib/api/media-params";
import { reportHandledError } from "@/lib/report-error";

/** 校验榜单类型、年份与数量并返回排名结果，设置 60 秒共享缓存；入口经 Vercel Firewall 限流，参数错误返回 400，查询失败返回 503。 */
export async function GET(request: Request) {
  const limited = await enforceRateLimitRule(request, EXTRA_RATE_LIMITS.topMedia);
  if (limited) return limited;

  try {
    const { type, year, limit } = parseTopMediaParams(new URL(request.url).searchParams);
    const items = await getCachedTopMediaServer(type, year, limit);
    return NextResponse.json(items, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (error) {
    if (error instanceof ApiValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    reportHandledError("Top media API request failed:", error);
    return NextResponse.json(
      { error: "Unable to load top media" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
