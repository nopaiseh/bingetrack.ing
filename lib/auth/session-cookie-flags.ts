import "server-only";

type CookieOptions = {
  path?: string;
  domain?: string;
  maxAge?: number;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: boolean | "lax" | "strict" | "none";
  priority?: "low" | "medium" | "high";
  partitioned?: boolean;
  [key: string]: unknown;
};

/**
 * 强制会话 Cookie 标志：HttpOnly + Secure + SameSite=Lax。
 * 覆盖 Supabase SSR 默认的 httpOnly:false；SameSite 保持 Lax（Strict 会打断外链进入后的登录态）。
 * localhost 也用 Secure：Chrome 把 localhost 当安全上下文，且与活动 Cookie 策略一致。
 */
export function withAuthSessionCookieFlags<T extends CookieOptions | undefined>(
  options: T,
): (T extends undefined ? CookieOptions : T) & {
  httpOnly: true;
  secure: true;
  sameSite: "lax";
} {
  const base = { ...(options ?? {}) } as CookieOptions;
  return {
    ...base,
    httpOnly: true,
    secure: true,
    sameSite: "lax",
  } as (T extends undefined ? CookieOptions : T) & {
    httpOnly: true;
    secure: true;
    sameSite: "lax";
  };
}
