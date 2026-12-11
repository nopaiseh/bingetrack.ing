/** `/auth/session` 的客户端摘要。不含令牌或用户标识。 */
export type SessionStatus = {
  signedIn: boolean;
  owner: boolean;
};

const SIGNED_OUT: SessionStatus = { signedIn: false, owner: false };

/** 向服务端查询当前是否已登录、是否站长。失败时视为未登录。 */
export async function fetchSessionStatus(): Promise<SessionStatus> {
  try {
    const response = await fetch("/auth/session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return SIGNED_OUT;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object") return SIGNED_OUT;
    const body = data as Record<string, unknown>;
    return {
      signedIn: body.signedIn === true,
      owner: body.owner === true,
    };
  } catch {
    return SIGNED_OUT;
  }
}
