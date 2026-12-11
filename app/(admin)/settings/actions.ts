"use server";

import { generateAdminMagicLink } from "@/lib/auth/admin-session";
import { buildAgentConfirmUrl } from "@/lib/auth/confirm-params";
import { requireOwner } from "@/lib/auth/server";
import { SITE_URL } from "@/lib/site";

export type AgentLinkResult = { url?: string; error?: string };

export type PasskeyKey = {
  id: string;
  friendly_name?: string;
  created_at: string;
  last_used_at?: string;
};

export type PasskeyKeysResult = { keys?: PasskeyKey[]; error?: string };

export type PasskeyRegistrationChallenge = {
  challengeId?: string;
  options?: unknown;
  error?: string;
};

export type PasskeyAuthenticationChallenge = {
  challengeId?: string;
  options?: unknown;
  error?: string;
};

type OwnerDb = Awaited<ReturnType<typeof requireOwner>>;

/**
 * 为已通过 Passkey 认证的站长生成一条用完即焚的一次性登录链接，
 * 供 Grok Bot 云端浏览器直接打开并进入 /manage。
 * 凭证放在 URL # fragment，不会随请求发到服务器。
 */
export async function createAgentLoginLink(): Promise<AgentLinkResult> {
  // 身份校验放在 try 之外，保证未登录时的重定向正常抛出。
  const { user } = await requireOwner();
  const email = user.email?.trim() || process.env.OWNER_EMAIL?.trim();
  if (!email) {
    return { error: "请先在服务端环境变量中配置 SUPABASE_SECRET_KEY。" };
  }

  try {
    const link = await generateAdminMagicLink(email);
    if (!link.ok) {
      return {
        error:
          link.reason === "missing_config"
            ? "请先在服务端环境变量中配置 SUPABASE_SECRET_KEY。"
            : "生成一次性登录链接失败，请检查 SUPABASE_SECRET_KEY 配置。",
      };
    }
    const origin = new URL(SITE_URL).origin;
    return { url: buildAgentConfirmUrl(origin, link.hashedToken) };
  } catch {
    return { error: "生成一次性登录链接失败，请稍后重试。" };
  }
}

async function listKeys(db: OwnerDb["db"]): Promise<PasskeyKeysResult> {
  const { data, error } = await db.auth.passkey.list();
  if (error) return { error: "无法读取凭证，请确认 Supabase 已启用 Passkey。" };
  return { keys: data ?? [] };
}

/** 刷新当前站长的 Passkey 列表。 */
export async function listPasskeys(): Promise<PasskeyKeysResult> {
  const { db } = await requireOwner();
  try {
    return await listKeys(db);
  } catch {
    return { error: "无法读取凭证，请重试。" };
  }
}

/** 开始注册：返回 WebAuthn 创建选项；浏览器自行 credentials.create。 */
export async function beginPasskeyRegistration(): Promise<PasskeyRegistrationChallenge> {
  const { db } = await requireOwner();
  try {
    const { data, error } = await db.auth.passkey.startRegistration();
    if (error || !data) return { error: "无法开始注册，请重试。" };
    return { challengeId: data.challenge_id, options: data.options };
  } catch {
    return { error: "无法开始注册，请重试。" };
  }
}

/** 校验浏览器返回的注册凭证并刷新列表。 */
export async function finishPasskeyRegistration(input: {
  challengeId: string;
  credential: unknown;
}): Promise<PasskeyKeysResult> {
  const challengeId = typeof input.challengeId === "string" ? input.challengeId.trim() : "";
  if (!challengeId || input.credential == null) return { error: "注册参数无效。" };
  const { db } = await requireOwner();
  try {
    const { error } = await db.auth.passkey.verifyRegistration({
      challengeId,
      credential: input.credential as never,
    });
    if (error) return { error: "注册未完成，请重试。" };
    return await listKeys(db);
  } catch {
    return { error: "注册未完成，请重试。" };
  }
}

/** 重命名本人凭证；名称 1–120 字符。 */
export async function renamePasskey(input: { passkeyId: string; friendlyName: string }): Promise<PasskeyKeysResult> {
  const passkeyId = typeof input.passkeyId === "string" ? input.passkeyId.trim() : "";
  const friendlyName = typeof input.friendlyName === "string" ? input.friendlyName.trim() : "";
  if (!passkeyId) return { error: "凭证无效。" };
  if (!friendlyName || friendlyName.length > 120) return { error: "凭证名称应为 1–120 个字符。" };

  const { db } = await requireOwner();
  try {
    const owned = await db.auth.passkey.list();
    if (owned.error) return { error: "无法读取凭证，请重试。" };
    if (!(owned.data ?? []).some((key) => key.id === passkeyId)) {
      return { error: "只能修改本人凭证。" };
    }
    const { error } = await db.auth.passkey.update({ passkeyId, friendlyName });
    if (error) return { error: "重命名失败，请重试。" };
    return await listKeys(db);
  } catch {
    return { error: "重命名失败，请重试。" };
  }
}

/** 开始重新验证：删除前必须再过一次 Passkey。 */
export async function beginPasskeyReauthentication(): Promise<PasskeyAuthenticationChallenge> {
  const { db } = await requireOwner();
  try {
    const { data, error } = await db.auth.passkey.startAuthentication();
    if (error || !data) return { error: "无法开始验证，请重试。" };
    return { challengeId: data.challenge_id, options: data.options };
  } catch {
    return { error: "无法开始验证，请重试。" };
  }
}

/**
 * 校验重新验证凭证后删除指定 Passkey。
 * 必须仍是同一站长，且至少保留另一枚凭证。
 */
export async function deletePasskeyAfterReauth(input: {
  challengeId: string;
  credential: unknown;
  passkeyId: string;
}): Promise<PasskeyKeysResult> {
  const challengeId = typeof input.challengeId === "string" ? input.challengeId.trim() : "";
  const passkeyId = typeof input.passkeyId === "string" ? input.passkeyId.trim() : "";
  if (!challengeId || !passkeyId || input.credential == null) return { error: "删除参数无效。" };

  const { db, user } = await requireOwner();
  try {
    const verified = await db.auth.passkey.verifyAuthentication({
      challengeId,
      credential: input.credential as never,
    });
    if (verified.error || verified.data?.user?.id !== user.id) {
      return { error: "身份验证失败，凭证未更改。" };
    }

    const owned = await db.auth.passkey.list();
    if (owned.error) return { error: "无法读取凭证，请重试。" };
    const keys = owned.data ?? [];
    if (keys.length < 2) return { error: "请先添加备用凭证，再移除这个凭证。" };
    if (!keys.some((key) => key.id === passkeyId)) return { error: "只能删除本人凭证。" };

    const { error } = await db.auth.passkey.delete({ passkeyId });
    if (error) return { error: "删除失败，请重试。" };
    return await listKeys(db);
  } catch {
    return { error: "删除失败，请重试。" };
  }
}
