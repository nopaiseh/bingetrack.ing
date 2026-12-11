import { NextResponse } from "next/server";
import { getAuthServer } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" } as const;

type SessionBody = { signedIn: boolean; owner: boolean };

function json(body: SessionBody, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { ...PRIVATE_HEADERS },
  });
}

function methodNotAllowed() {
  return new NextResponse(null, { status: 405, headers: { Allow: "GET", ...PRIVATE_HEADERS } });
}

/** 非 GET 不读会话。 */
export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const HEAD = methodNotAllowed;
export const OPTIONS = methodNotAllowed;

/**
 * 给导航栏和空闲计时用的会话摘要。
 * 只返回 signedIn / owner，不返回令牌、用户 id、邮箱或 Cookie 值。
 * 公开页面仍走 ISR；本接口由客户端按需请求。
 */
export async function GET() {
  const db = await getAuthServer();
  const claims = await db.auth.getClaims();
  if (claims.error || !claims.data?.claims) {
    return json({ signedIn: false, owner: false });
  }

  const owner = await db.rpc("is_site_owner");
  return json({
    signedIn: true,
    owner: !owner.error && owner.data === true,
  });
}
