/** 后台一次性链接只接受这两种类型；其余类型一律视为无效，不调用验证。 */
const CONFIRM_TYPES = ["magiclink", "invite"] as const;

export type ConfirmType = (typeof CONFIRM_TYPES)[number];

function isConfirmType(value: string): value is ConfirmType {
  return (CONFIRM_TYPES as readonly string[]).includes(value);
}

export type ConfirmNext = "/settings" | "/manage";

export type ConfirmQuery = { ok: true; tokenHash: string; type: ConfirmType; next: ConfirmNext } | { ok: false };

type QueryValue = string | string[] | null | undefined;

/** 与 URLSearchParams.get 一样只取第一个值，并忽略空白。 */
function firstValue(value: QueryValue): string | null {
  const picked = Array.isArray(value) ? value[0] : value;
  if (typeof picked !== "string") return null;
  const trimmed = picked.trim();
  return trimmed ? trimmed : null;
}

/**
 * 回跳只允许精确的 /manage。其他值（包括外部地址、协议相对路径和 /settings 以外的站内路径）
 * 都落到 /settings，避免把一次性登录做成开放重定向。
 */
export function safeConfirmNext(next: string | null): ConfirmNext {
  return next === "/manage" ? "/manage" : "/settings";
}

/** 查询串里是否出现了凭证字段（合法与否另判）。 */
export function hasConfirmCredentials(input: { token_hash?: QueryValue; type?: QueryValue }): boolean {
  return Boolean(firstValue(input.token_hash) || firstValue(input.type));
}

/** 从查询串或表单字段读取一次性凭证。类型或 token 不合法时不返回可验证的数据。 */
export function readConfirmQuery(input: {
  token_hash?: QueryValue;
  type?: QueryValue;
  next?: QueryValue;
}): ConfirmQuery {
  const tokenHash = firstValue(input.token_hash);
  const type = firstValue(input.type);
  if (!tokenHash || !type || !isConfirmType(type)) return { ok: false };
  return { ok: true, tokenHash, type, next: safeConfirmNext(firstValue(input.next)) };
}

/** 从 location.hash（可带或不带 #）读取一次性凭证。 */
export function readConfirmHash(hash: string): ConfirmQuery {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw.trim()) return { ok: false };
  const params = new URLSearchParams(raw);
  return readConfirmQuery({
    token_hash: params.get("token_hash"),
    type: params.get("type"),
    next: params.get("next"),
  });
}

/**
 * Agent 一次性登录链接：凭证放在 # fragment，不进查询串，
 * 因此不会随请求发到服务器、不会进 Referer、也不会被链接预览机器人消耗。
 */
export function buildAgentConfirmUrl(origin: string, hashedToken: string): string {
  const url = new URL("/auth/confirm", origin);
  const fragment = new URLSearchParams({
    token_hash: hashedToken,
    type: "magiclink",
    next: "/manage",
  });
  url.hash = fragment.toString();
  return url.toString();
}
