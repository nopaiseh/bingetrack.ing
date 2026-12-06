import "server-only";

import * as Sentry from "@sentry/nextjs";

import { sha1HexUtf8 } from "@/lib/auth/hibp-sha1.server";
import { isCommonPassword } from "@/lib/auth/password-blocklist.server";

/** NIST 单因素下限；与本地 config.toml / 生产控制台 Minimum password length 对齐。 */
export const MIN_PASSWORD_LENGTH = 15;
/** 字符数上限（Unicode 码点）；与 bcrypt 72 字节上限并用。 */
export const MAX_PASSWORD_CHARS = 64;
/** bcrypt 有效输入上限（UTF-8 字节）；超出明确拒绝，不静默截断。 */
export const MAX_PASSWORD_BYTES = 72;

/** HIBP range API 超时；超时 fail-open 并打 Sentry warning。 */
export const HIBP_TIMEOUT_MS = 1500;

const HIBP_RANGE_URL = "https://api.pwnedpasswords.com/range/";

/** 默认拒绝的站名／品牌上下文词（小写）。 */
const DEFAULT_CONTEXT_TOKENS = ["bingetrack", "binge"] as const;

export type PasswordIssueCode =
  | "too_short"
  | "too_long"
  | "repetitive"
  | "sequential"
  | "contextual"
  | "common"
  | "breached"
  | "same_as_current"
  | "reauth_required"
  | "weak_password";

export type PasswordIssue = { code: PasswordIssueCode };

export type PasswordContext = {
  /** 站长邮箱；本地部分（@ 前）会作为上下文词拒绝。 */
  email?: string | null;
  /** 额外上下文词（已小写更佳）；会与默认站名词合并。 */
  extraContextTokens?: readonly string[];
};

/** 错误码 → 简短中文文案（不泄露判定细节以外的信息）。 */
export const PASSWORD_MESSAGES: Record<PasswordIssueCode, string> = {
  too_short: "密码至少需要 15 个字符。建议用密码管理器生成，或用几个词组成的短句。",
  too_long: "密码太长了：最多 64 个字符（含中文时更少）。",
  repetitive: "密码不能是同一个字符的重复。",
  sequential: "密码不能是连续的数字、字母或键盘顺序。",
  contextual: "密码不能包含邮箱名或网站名。",
  common: "这个密码太常见，很容易被猜到，请换一个。",
  breached: "这个密码出现在已公开的泄露数据中，请换一个从未在别处用过的密码。",
  same_as_current: "新密码不能与当前密码相同。",
  reauth_required: "为了安全，修改密码前需要重新验证身份。",
  weak_password: "密码强度不符合要求，请按上面的提示修改。",
};

export function passwordMessage(code: PasswordIssueCode): string {
  return PASSWORD_MESSAGES[code];
}

/** 按 Unicode 码点计数（NFKC 后）；不 trim、不折叠空格。 */
export function passwordCharCount(password: string): number {
  return [...password.normalize("NFKC")].length;
}

/** 原始 UTF-8 字节数（bcrypt／GoTrue 实际哈希的输入，不做 NFKC）。 */
export function passwordUtf8ByteLength(password: string): number {
  return Buffer.byteLength(password, "utf8");
}

function isRepetitive(normalized: string): boolean {
  const chars = [...normalized];
  if (chars.length === 0) return false;
  const first = chars[0]!;
  return chars.every((ch) => ch === first);
}

/** 数字／字母／常见键盘行（含反向）的连续串，用于顺序检测。 */
const SEQUENCE_SOURCES = [
  "0123456789",
  "abcdefghijklmnopqrstuvwxyz",
  "qwertyuiopasdfghjklzxcvbnm",
  "qwertzuiopasdfghjklyxcvbnm",
  "azertyuiopqsdfghjklmwxcvbn",
  "1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p",
] as const;

/** haystack 至少覆盖最大口令长度，避免超长纯数字／字母顺序漏检。 */
function buildSequenceHaystacks(): string[] {
  const haystacks: string[] = [];
  for (const source of SEQUENCE_SOURCES) {
    const repeats = Math.ceil(MAX_PASSWORD_CHARS / source.length) + 1;
    const forward = source.repeat(repeats);
    const reverse = [...source].reverse().join("").repeat(repeats);
    haystacks.push(forward, reverse);
  }
  return haystacks;
}

const SEQUENCE_HAYSTACKS = buildSequenceHaystacks();

function isSequential(normalizedLower: string): boolean {
  if (normalizedLower.length < MIN_PASSWORD_LENGTH) return false;
  return SEQUENCE_HAYSTACKS.some((haystack) => haystack.includes(normalizedLower));
}

function contextTokens(ctx: PasswordContext = {}): string[] {
  const tokens = new Set<string>();
  for (const token of DEFAULT_CONTEXT_TOKENS) tokens.add(token);
  for (const token of ctx.extraContextTokens ?? []) {
    const normalized = token.normalize("NFKC").toLowerCase().trim();
    if (normalized.length >= 2) tokens.add(normalized);
  }
  const email = ctx.email?.normalize("NFKC").trim();
  if (email) {
    const local = email.split("@")[0]?.toLowerCase() ?? "";
    if (local.length >= 2) tokens.add(local);
  }
  return [...tokens];
}

function hasContextualToken(normalizedLower: string, ctx: PasswordContext): boolean {
  return contextTokens(ctx).some((token) => normalizedLower.includes(token));
}

/**
 * 本地校验（长度／字节／全同／顺序／上下文／词表）。
 * 纯同步；词表命中依赖 server-only 模块。前端即时提示应只复用长度类检查，勿调用词表。
 */
export function checkPasswordLocal(password: string, ctx: PasswordContext = {}): PasswordIssue[] {
  const normalized = password.normalize("NFKC");
  const issues: PasswordIssue[] = [];
  const chars = [...normalized];
  const charCount = chars.length;
  // bcrypt／GoTrue 哈希原始 UTF-8；兼容字符 NFKC 后可能变短，必须同时卡 raw 与 NFKC 字节。
  const rawBytes = Buffer.byteLength(password, "utf8");
  const nfkcBytes = Buffer.byteLength(normalized, "utf8");

  if (charCount < MIN_PASSWORD_LENGTH) {
    issues.push({ code: "too_short" });
  }
  if (charCount > MAX_PASSWORD_CHARS || rawBytes > MAX_PASSWORD_BYTES || nfkcBytes > MAX_PASSWORD_BYTES) {
    issues.push({ code: "too_long" });
  }

  // 长度不合格时仍可报告形态问题，便于一次展示；权威入口只取首个错误。
  if (charCount > 0 && isRepetitive(normalized)) {
    issues.push({ code: "repetitive" });
  }

  const lower = normalized.toLowerCase();
  if (isSequential(lower)) {
    issues.push({ code: "sequential" });
  }
  if (hasContextualToken(lower, ctx)) {
    issues.push({ code: "contextual" });
  }
  if (isCommonPassword(password)) {
    issues.push({ code: "common" });
  }

  return issues;
}

export type BreachCheckResult = "breached" | "ok" | "unavailable";

/**
 * HIBP Pwned Passwords range API（k-匿名）：只发送 SHA-1 前 5 位 hex，带 Add-Padding。
 * 超时／网络错误 fail-open（`unavailable`），并打 Sentry warning `password_hibp_unavailable`
 * （不含密码、完整哈希或前缀）。SHA-1 用纯 JS 实现（见 hibp-sha1.server.ts），
 * 避免 CodeQL 将「password → createHash(sha1)」误判为弱口令存储。
 */
export async function checkPasswordBreached(password: string): Promise<BreachCheckResult> {
  // 对「将提交给 GoTrue 的原始口令」做 HIBP，不用 NFKC，以免与落库哈希不一致而漏检。
  const sha1 = sha1HexUtf8(password).toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HIBP_TIMEOUT_MS);

  try {
    const response = await fetch(`${HIBP_RANGE_URL}${prefix}`, {
      method: "GET",
      headers: {
        "Add-Padding": "true",
        "User-Agent": "bingetrack.ing-password-policy",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      reportHibpUnavailable();
      return "unavailable";
    }

    const body = await response.text();
    for (const line of body.split("\n")) {
      const [hashSuffix, countRaw] = line.trim().split(":");
      if (!hashSuffix || hashSuffix.toUpperCase() !== suffix) continue;
      const count = Number.parseInt(countRaw ?? "0", 10);
      if (Number.isFinite(count) && count >= 1) return "breached";
      return "ok";
    }
    return "ok";
  } catch {
    reportHibpUnavailable();
    return "unavailable";
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sentry warning：固定文案，不附带任何密码派生数据。
 * 独立 scope + 清空面包屑，避免默认 HTTP breadcrumb 里的 HIBP range 前缀被一并上报。
 */
function reportHibpUnavailable(): void {
  Sentry.withScope((scope) => {
    scope.clearBreadcrumbs();
    scope.setLevel("warning");
    scope.setTag("code", "password_hibp_unavailable");
    Sentry.captureMessage("password_hibp_unavailable");
  });
}

/**
 * 后端唯一入口：本地规则 → HIBP；返回首个错误码。
 * HIBP `unavailable` 视为通过（fail-open）。
 */
export async function assertPasswordAcceptable(
  password: string,
  ctx: PasswordContext = {},
): Promise<{ ok: true } | { ok: false; code: PasswordIssueCode }> {
  const local = checkPasswordLocal(password, ctx);
  if (local[0]) return { ok: false, code: local[0].code };

  const breach = await checkPasswordBreached(password);
  if (breach === "breached") return { ok: false, code: "breached" };
  return { ok: true };
}
