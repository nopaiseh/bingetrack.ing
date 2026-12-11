import { NextResponse } from "next/server";
import { enforceMediaRateLimit } from "@/lib/api/media-rate-limit";
import { countMediaCategoriesServer, searchMediaServer } from "@/lib/functions/media-repo";
import { ApiValidationError, parseCountMode, parseMediaSearchParams } from "@/lib/api/media-params";
import { fetchSearchOptionsServer, hasOnlyKnownTagFilters } from "@/lib/functions/search-options";
import { reportHandledError } from "@/lib/report-error";

const MEDIA_CACHE_CONTROL = "public, s-maxage=30, stale-while-revalidate=120";

/**
 * 校验搜索参数（类型／地区／语言须为现有选项）。
 * 默认返回卡片与总数；`count=only` 时经 `buildCategoryCountQuery` 并行返回五类精确总数（不拉行、不 enrichment）。
 * 入口经 `@vercel/firewall` 限流（计数／列表分规则）；超限 429（带 Retry-After）。
 * 成功响应设 30 秒共享缓存；参数错误 400、查询失败 503，错误响应设 no-store。
 */
export async function GET(request: Request) {
  const limited = await enforceMediaRateLimit(request);
  if (limited) return limited;

  try {
    const searchParams = new URL(request.url).searchParams;
    const countOnly = parseCountMode(searchParams);
    const params = parseMediaSearchParams(searchParams);
    // 只在带类型／地区／语言筛选时读取选项（数据缓存），未知值与搜索页一样视为无效条件。
    if (
      (params.genre || params.region || params.language) &&
      !hasOnlyKnownTagFilters(params, await fetchSearchOptionsServer())
    ) {
      throw new ApiValidationError("Unknown genre, region or language");
    }
    if (countOnly) {
      const counts = await countMediaCategoriesServer(searchParams);
      return NextResponse.json(
        { counts },
        {
          headers: { "Cache-Control": MEDIA_CACHE_CONTROL },
        },
      );
    }
    const results = await searchMediaServer(params);
    return NextResponse.json(results, {
      headers: { "Cache-Control": MEDIA_CACHE_CONTROL },
    });
  } catch (err) {
    if (err instanceof ApiValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    reportHandledError("Media API request failed:", err);
    return NextResponse.json(
      { error: "Unable to load media" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
