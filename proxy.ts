import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { redirectApexToWww } from "@/lib/apex-redirect";
import {
  ACTIVITY_COOKIE,
  clearedActivityCookieOptions,
  skipsIdleEnforcement,
  verifyActivityCookie,
} from "@/lib/auth/activity-cookie";
import { isSupabaseAuthSessionCookie } from "@/lib/auth/session-cookie";
import { withAuthSessionCookieFlags } from "@/lib/auth/session-cookie-flags";
import { buildAdminContentSecurityPolicy, shouldApplyAdminNonceCsp } from "@/lib/csp";
import { isMediaId } from "@/lib/functions/media-id";
import { PUBLIC_DETAIL_PATH_PATTERN, PUBLIC_SEASON_PATH_PATTERN } from "@/lib/media-types";
import { sentryIngestOrigin } from "@/lib/sentry-dsn";

const DETAIL_PATH = PUBLIC_DETAIL_PATH_PATTERN;
const SEASON_PATH = PUBLIC_SEASON_PATH_PATTERN;

type AdminCsp = {
  nonce: string;
  header: string;
};

/** 生成 CSP nonce，并写成 Next 能从请求 CSP 头解析的形态。 */
function createCspNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}

/** 本请求唯一的管理区 CSP：nonce 与 header 成对生成，经 x-nonce 传给下游。 */
function createAdminCsp(): AdminCsp {
  const nonce = createCspNonce();
  return {
    nonce,
    header: buildAdminContentSecurityPolicy({
      nonce,
      isDevelopment: process.env.NODE_ENV === "development",
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      sentryOrigin: sentryIngestOrigin(),
    }),
  };
}

/**
 * 管理区请求：把同一份 nonce CSP 挂到下游请求与响应。
 * 请求头里的 CSP 供 Next 解析 nonce；x-nonce 供应用读取，与 CSP 中的 nonce 一致。
 * 响应头只在这里写一次 CSP，避免与末尾再次 set 不一致。
 */
function nextWithAdminCsp(request: NextRequest, adminCsp: AdminCsp): NextResponse {
  const headers = new Headers(request.headers);
  headers.set("x-nonce", adminCsp.nonce);
  headers.set("Content-Security-Policy", adminCsp.header);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", adminCsp.header);
  return response;
}

/** 详情页和季页的 loading 会先以 200 开始流式输出，notFound() 无法再改状态码，非法 ID 会被当成正常页面写入 ISR 缓存；因此在渲染前直接返回 404。 */
function rejectMalformedDetail(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;
  const id = pathname.match(DETAIL_PATH)?.[1];
  const seasonId = pathname.match(SEASON_PATH)?.[1];
  if ((id !== undefined && !isMediaId(id)) || (seasonId !== undefined && !isMediaId(seasonId))) {
    return new NextResponse("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  return null;
}

/**
 * 确认页是 page，验证是 /auth/confirm/verify 的 POST。
 * 浏览器仍提交到 /auth/confirm；在刷新会话之前改写，避免跨站提交先碰到 getClaims。
 */
function rewriteConfirmPost(request: NextRequest): NextResponse | null {
  if (request.method !== "POST" || request.nextUrl.pathname !== "/auth/confirm") return null;
  const url = request.nextUrl.clone();
  url.pathname = "/auth/confirm/verify";
  const response = NextResponse.rewrite(url);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

function headerHasToken(value: string | null, token: string) {
  if (!value) return false;
  return value.split(/[,;]/).some((part) => part.trim().toLowerCase() === token);
}

/**
 * Next 的预取和浏览器的 Speculation Rules。这些头可以伪造，所以预取只能被拒绝，不能因此放行页面。
 * `rsc` 单独出现不算预取：正式的客户端导航也会带它。
 */
function isPrefetchRequest(request: NextRequest) {
  const headers = request.headers;
  if (headers.has("next-router-prefetch") || headers.has("next-router-segment-prefetch")) return true;
  return headerHasToken(headers.get("purpose"), "prefetch") || headerHasToken(headers.get("sec-purpose"), "prefetch");
}

/** 预取没有有效活动 Cookie 时直接结束。不渲染页面，也不登出、不改 Cookie。 */
function rejectPrefetch() {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
}

/**
 * 清除 Supabase 会话和活动 Cookie，再回到首页。
 * 这里只把活动 Cookie 设为过期，不写入新的时间戳；令牌刷新产生的 Set-Cookie 也不会被带到这次重定向上。
 */
async function expireIdleSession(
  request: NextRequest,
  db: { auth: { signOut: (options: { scope: "local" }) => Promise<unknown> } },
) {
  try {
    await db.auth.signOut({ scope: "local" });
  } catch {
    // 网络失败时仍清掉浏览器里的会话 Cookie。
  }
  const redirect = NextResponse.redirect(new URL("/", request.url), 303);
  for (const cookie of request.cookies.getAll()) {
    if (!isSupabaseAuthSessionCookie(cookie.name)) continue;
    redirect.cookies.set(cookie.name, "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "lax", secure: true });
  }
  redirect.cookies.set(ACTIVITY_COOKIE, "", clearedActivityCookieOptions());
  redirect.headers.set("Cache-Control", "private, no-store");
  return redirect;
}

/** 拒绝非法节目或季 ID；只为认证及管理路径刷新会话，并在这些路径上核对空闲期限。公开页面保持原有 CDN 缓存行为。 */
export async function proxy(request: NextRequest) {
  // 裸域跳转必须最先、最便宜：不鉴权、不生成 CSP nonce，且在响应上自带完整 HSTS。
  const apexRedirect = redirectApexToWww(request);
  if (apexRedirect) return apexRedirect;

  const rejected = rejectMalformedDetail(request);
  if (rejected) return rejected;

  const confirmPost = rewriteConfirmPost(request);
  if (confirmPost) return confirmPost;

  // 本请求唯一 CSP 源：nonce 与 header 只生成一次；后续刷新 Cookie 重建响应时复用同一份。
  // 未匹配的管理区前缀走公开 CSP（静态 404）；已知路由才下发 nonce CSP。
  const adminCsp = shouldApplyAdminNonceCsp(request.nextUrl.pathname) ? createAdminCsp() : null;

  let response = adminCsp ? nextWithAdminCsp(request, adminCsp) : NextResponse.next({ request });
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      /** 把请求 Cookie 提供给 Supabase。 */
      getAll: () => request.cookies.getAll(),
      /** 将刷新后的 Cookie 同时写入下游请求与浏览器响应。活动 Cookie 不在这里写。 */
      setAll(values) {
        const forwarded = values.filter((cookie) => cookie.name !== ACTIVITY_COOKIE);
        for (const { name, value } of forwarded) request.cookies.set(name, value);
        response = adminCsp ? nextWithAdminCsp(request, adminCsp) : NextResponse.next({ request });
        for (const { name, value, options } of forwarded) {
          response.cookies.set(name, value, withAuthSessionCookieFlags(options));
        }
      },
    },
  });
  const claims = await db.auth.getClaims();
  const userId = claims?.data?.claims?.sub;
  if (typeof userId === "string" && userId && !skipsIdleEnforcement(request.method, request.nextUrl.pathname)) {
    const verdict = verifyActivityCookie(request.cookies.get(ACTIVITY_COOKIE)?.value, userId, Date.now());
    if (!verdict.ok) {
      // 预取发生在 Passkey 写下活动 Cookie 之前。若在这里登出，会把刚写上的会话 Cookie 清掉。
      if (isPrefetchRequest(request)) return rejectPrefetch();
      return expireIdleSession(request, db);
    }
  }
  response.headers.set("Cache-Control", "private, no-store");
  if (request.nextUrl.pathname === "/auth/confirm") response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

// 详情路由只匹配不是 UUID 的节目或季 ID。合法详情页不经过 proxy，继续直接命中 ISR 缓存；matcher 须为静态字面量，不能引用常量。
// 裸域用 host 条件匹配全部路径（含 `/`），www／预览不受影响，避免扩大 www 上的鉴权开销。
export const config = {
  matcher: [
    {
      // 故意包含 _next/static、_next/image、favicon 等：裸域上这些也 308 到 www，不在 apex 提供资源。
      // has.value 会被 Next 包成 ^…$ 正则，`.` 必须转义，否则会误匹配 bingetrackXing 一类主机名。
      source: "/:path*",
      has: [{ type: "host", value: "bingetrack\\.ing" }],
    },
    "/manage/:path*",
    "/settings/:path*",
    "/auth/:path*",
    "/movies/:id((?![0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:/|$))[^/]+)/:rest*",
    "/shows/:id((?![0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:/|$))[^/]+)/:rest*",
    "/albums/:id((?![0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:/|$))[^/]+)/:rest*",
    "/books/:id((?![0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:/|$))[^/]+)/:rest*",
    "/music/:id((?![0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:/|$))[^/]+)/:rest*",
    "/people/:id((?![0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:/|$))[^/]+)/:rest*",
    "/shows/:id([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/seasons/:seasonId((?![0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:/|$))[^/]+)/:rest*",
  ],
};
