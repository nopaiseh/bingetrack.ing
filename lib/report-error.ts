import * as Sentry from "@sentry/nextjs";
import { isStatementTimeoutError } from "@/lib/functions/retry";

/**
 * 用户可预期的输入／确认类错误码（如确认标题不符、字段校验）。
 * 管理端写入动作降级返回界面时不要上报 Sentry；其余数据库与未知错误仍须上报。
 */
export function isExpectedValidationCode(code?: string | null): boolean {
  return code === "22023";
}

/** Postgres statement_timeout：统一 fingerprint，一次突发合并成一条 issue。 */
export const POSTGRES_57014_FINGERPRINT = "postgres-57014";

/**
 * 是否像写路径（Server Action／非 GET）：写路径 57014 保持 error，只把读路径降为 warning。
 */
export function isWritePathForTimeout(
  transaction?: string | null,
  requestUrl?: string | null,
  method?: string | null,
): boolean {
  const tx = (transaction || "").trim();
  if (/^(POST|PUT|PATCH|DELETE)\b/i.test(tx)) return true;
  const m = (method || "").trim().toUpperCase();
  if (m && m !== "GET" && m !== "HEAD" && m !== "OPTIONS") return true;
  // 管理端 Server Action 常挂在 /manage 下；无方法时按路径保守视为写。
  const raw = (requestUrl || tx).trim();
  let path = raw.replace(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+/i, "");
  try {
    if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
  } catch {
    // keep path
  }
  if (/^\/manage(?:\/|$)/i.test(path)) return true;
  return false;
}

/**
 * 从 Sentry 事务名／请求 URL 抽出低基数路由键（去掉动态 UUID／查询串）。
 * 例：`GET /`、`GET /shows/[id]/seasons/[seasonId]`。
 */
export function routeKeyForFingerprint(transaction?: string | null, requestUrl?: string | null): string {
  const raw = (transaction || requestUrl || "").trim();
  if (!raw) return "unknown";
  // 去掉 HTTP 方法前缀与协议主机。
  let path = raw.replace(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+/i, "");
  try {
    if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
  } catch {
    // 保留原串继续清洗
  }
  const q = path.indexOf("?");
  if (q >= 0) path = path.slice(0, q);
  // Next RSC／分段路径收成页面路由。
  path = path.replace(/\/index\.segments\/.*$/i, "/").replace(/\.segments\/.*$/i, "");
  path = path.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[id]");
  if (!path.startsWith("/")) path = `/${path}`;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path || "/";
}

/** 用户输入导致的可预期 Postgres 冲突：唯一约束、外键约束。不上报 Sentry，界面错误文案不变。 */
const EXPECTED_DB_ERROR_CODES = ["23505", "23503"] as const;

export function isExpectedDbError(code?: string | null): boolean {
  return code != null && (EXPECTED_DB_ERROR_CODES as readonly string[]).includes(code);
}

/** 上报／挂到错误上的库侧文案最大长度，避免回显过长用户参数。 */
const DB_TEXT_MAX = 300;

/** PostgREST／Postgres 错误上常见的可诊断字段（不含请求体或用户数据）。 */
export type DbErrorFields = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
  /**
   * HTTP 状态码（来自 PostgREST 响应；低基数，可作 Sentry tag）。
   * 刻意不用 `status`：`isTransientError` 会沿 cause 链读 `.status` 并误加重试。
   */
  httpStatus?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** 去掉空白；空串视为无内容；超长截断。 */
function clipDbText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.length > DB_TEXT_MAX ? trimmed.slice(0, DB_TEXT_MAX) : trimmed;
}

/** details 可为 null（库侧显式空）；空串／纯空白视为无；超长截断。 */
function clipDbDetails(value: unknown): string | null | undefined {
  if (value === null) return null;
  return clipDbText(value);
}

/** 判断是否像 PostgREST／Postgres 错误对象（有 code／details／hint／httpStatus／dbMessage 之一）。 */
function hasDbErrorShape(value: unknown): value is DbErrorFields & Record<string, unknown> {
  if (!isRecord(value)) return false;
  return (
    typeof value.code === "string" ||
    typeof value.details === "string" ||
    typeof value.hint === "string" ||
    typeof value.httpStatus === "number" ||
    typeof value.dbMessage === "string"
  );
}

/** 库侧原文：优先 dbMessage；MediaRepositoryError 不用包装 Error.message；规范化 cause 用空 dbMessage 挡住合成文案。 */
function pickDbMessage(value: Record<string, unknown>): string | undefined {
  if ("dbMessage" in value) return clipDbText(value.dbMessage);
  if (value.name === "MediaRepositoryError") return undefined;
  return clipDbText(value.message);
}

/** 从对象上只拷贝 code／message／details／hint／httpStatus，避免把其它属性（如请求上下文）带进 Sentry。 */
export function pickDbErrorFields(value: unknown): DbErrorFields | null {
  if (!hasDbErrorShape(value)) return null;
  return {
    code: typeof value.code === "string" && value.code.trim() ? value.code : undefined,
    message: pickDbMessage(value),
    details: clipDbDetails(value.details),
    hint: value.hint === null ? null : clipDbText(value.hint),
    httpStatus: typeof value.httpStatus === "number" ? value.httpStatus : undefined,
  };
}

/**
 * 将纯 PostgREST 错误对象收成 Error，并挂上 code／message／details／hint／httpStatus，
 * 以便 `Error.cause` 链能被 Sentry 展示；已是 Error 或非数据库形状时原样返回。
 * 注意：cause 上绝不挂 `.status`，以免 `isTransientError` 误判加重试。
 */
export function normalizeDbErrorCause(cause: unknown): unknown {
  if (cause == null || cause instanceof Error) return cause;
  const fields = pickDbErrorFields(cause);
  if (!fields) return cause;
  const err = new Error(
    fields.message ?? fields.code ?? (fields.httpStatus != null ? `HTTP ${fields.httpStatus}` : "Database error"),
  );
  err.name = fields.code ?? "PostgrestError";
  // 跳过 undefined／message：message 已写入 Error.message；空 dbMessage 阻止误用合成文案。
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && key !== "message") Object.assign(err, { [key]: value });
  }
  Object.assign(err, { dbMessage: fields.message ?? "" });
  return err;
}

/**
 * 把 PostgREST 响应上的 HTTP 状态并入错误 cause（只保留可诊断字段，不含请求体／用户数据）。
 * 字段名为 `httpStatus`（不是 `status`），避免 withRetry／isTransientError 沿 cause 链误加重试。
 */
export function attachDbErrorStatus(error: unknown, httpStatus: number | undefined): unknown {
  if (httpStatus == null || !Number.isFinite(httpStatus)) return error;
  const fields = pickDbErrorFields(error);
  const message =
    fields?.message ??
    clipDbText(
      error instanceof Error
        ? error.message
        : isRecord(error) && typeof error.message === "string"
          ? error.message
          : undefined,
    );
  return {
    ...(fields ?? {}),
    ...(message != null && fields?.message == null ? { message } : {}),
    httpStatus,
  };
}

/** 沿 cause／error 链查找第一组数据库错误字段（最多 6 层）。 */
export function findDbErrorFields(error: unknown): DbErrorFields | null {
  let current: unknown = error;
  for (let depth = 0; current != null && depth < 6; depth++) {
    const fields = pickDbErrorFields(current);
    if (fields) return fields;
    if (!isRecord(current)) break;
    if ("cause" in current) {
      current = current.cause;
      continue;
    }
    if ("error" in current) {
      current = current.error;
      continue;
    }
    break;
  }
  return null;
}

/** 从 MediaRepositoryError 等包装错误上读取失败的查询／操作名。 */
function findFailedQuery(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; current != null && depth < 6; depth++) {
    if (isRecord(current) && typeof current.operation === "string" && current.operation.length > 0) {
      return current.operation;
    }
    if (!isRecord(current) || !("cause" in current)) break;
    current = current.cause;
  }
  return undefined;
}

/** 记录已被降级处理、不再向上抛出的错误并上报 Sentry；向上抛出的请求错误由 onRequestError 统一上报。 */
export function reportHandledError(
  message: string,
  error: unknown,
  options?: { level?: "fatal" | "error" | "warning" | "log" | "info" | "debug" },
): void {
  console.error(message, error);
  const db = findDbErrorFields(error);
  const query = findFailedQuery(error);
  const tags: Record<string, string> = {};
  if (db?.code) tags["db.code"] = db.code;
  if (db?.httpStatus != null) tags["db.http_status"] = String(db.httpStatus);
  if (query) tags["db.query"] = query;

  const isTimeout = isStatementTimeoutError(error) || db?.code === "57014";
  // 路由指纹由 beforeSend 按 transaction／URL 精炼；此处先给统一前缀，保证捕获选项也带上。
  const fingerprint = isTimeout ? [POSTGRES_57014_FINGERPRINT, routeKeyForFingerprint()] : undefined;
  // 仅读路径 57014 降为 warning；写路径（管理端／非 GET）保持 error。
  const downgradeTimeout = isTimeout && !isWritePathForTimeout();

  Sentry.captureException(error, {
    level: options?.level ?? (downgradeTimeout ? "warning" : undefined),
    ...(fingerprint ? { fingerprint } : {}),
    extra: {
      message,
      ...(db ? { db } : {}),
      ...(query ? { query } : {}),
    },
    tags: Object.keys(tags).length > 0 ? tags : undefined,
    contexts: db
      ? {
          postgrest: {
            code: db.code ?? null,
            message: db.message ?? null,
            details: db.details ?? null,
            hint: db.hint ?? null,
            http_status: db.httpStatus ?? null,
            query: query ?? null,
          },
        }
      : undefined,
  });
}
