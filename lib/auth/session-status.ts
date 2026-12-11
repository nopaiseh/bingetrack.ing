/** `/auth/session` 的客户端摘要。不含令牌或用户标识。 */
export type SessionStatus = {
  signedIn: boolean;
  owner: boolean;
};

/**
 * 向服务端查询当前是否已登录、是否站长。
 * 返回 `null` 表示请求失败（网络或非 2xx），调用方应重试，不要当成已登出。
 */
export async function fetchSessionStatus(): Promise<SessionStatus | null> {
  try {
    const response = await fetch("/auth/session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object") return null;
    const body = data as Record<string, unknown>;
    return {
      signedIn: body.signedIn === true,
      owner: body.owner === true,
    };
  } catch {
    return null;
  }
}

const RETRY_DELAYS_MS = [400, 800, 1600] as const;

/** 短暂网络抖动时多试几次；仍失败则返回 null。 */
export async function fetchSessionStatusWithRetry(
  isCancelled?: () => boolean,
): Promise<SessionStatus | null> {
  for (let attempt = 0; ; attempt++) {
    const status = await fetchSessionStatus();
    if (status) return status;
    if (isCancelled?.() || attempt >= RETRY_DELAYS_MS.length) return null;
    const delay = RETRY_DELAYS_MS[attempt]!;
    await new Promise((resolve) => window.setTimeout(resolve, delay));
    if (isCancelled?.()) return null;
  }
}
