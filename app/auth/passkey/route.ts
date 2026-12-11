import { NextResponse, type NextRequest } from "next/server";
import { writeActivityCookie } from "@/lib/auth/activity-store";
import { getAuthServer } from "@/lib/auth/server";
import { isStrictSiteOrigin } from "@/lib/auth/site-origin";

export const dynamic = "force-dynamic";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" } as const;

function text(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE_HEADERS },
  });
}

function methodNotAllowed() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST", ...PRIVATE_HEADERS } });
}

/** 非 POST 不写会话。 */
export const GET = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const HEAD = methodNotAllowed;
export const OPTIONS = methodNotAllowed;

type PasskeySessionBody = {
  access_token?: unknown;
  refresh_token?: unknown;
};

/**
 * 浏览器 Passkey 仪式完成后，把令牌交给服务端 setSession。
 * Cookie 由服务端适配器写成 HttpOnly + Secure + SameSite=Lax。
 */
export async function POST(request: NextRequest) {
  if (!isStrictSiteOrigin(request)) {
    return text("Forbidden", 403);
  }

  let body: PasskeySessionBody;
  try {
    body = (await request.json()) as PasskeySessionBody;
  } catch {
    return text("Bad Request", 400);
  }

  const access_token = typeof body.access_token === "string" ? body.access_token.trim() : "";
  const refresh_token = typeof body.refresh_token === "string" ? body.refresh_token.trim() : "";
  if (!access_token || !refresh_token) {
    return text("Bad Request", 400);
  }

  const db = await getAuthServer();
  const { data, error } = await db.auth.setSession({ access_token, refresh_token });
  if (error || !data.session) {
    return text("Unauthorized", 401);
  }

  // 刷新一次，尽量让活动补记读到带时间戳的 amr。
  await db.auth.refreshSession().catch(() => null);

  const userId = data.user?.id ?? data.session.user?.id;
  if (userId) await writeActivityCookie(userId);

  return new NextResponse(null, { status: 204, headers: PRIVATE_HEADERS });
}
