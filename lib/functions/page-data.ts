import { findDbErrorFields, reportHandledError } from "@/lib/report-error";
import { skipFullRouteCacheForDegrade } from "@/lib/functions/cache-degrade";
import { MediaRepositoryError } from "@/lib/functions/media-repo/shared";
import { isStatementTimeoutError } from "@/lib/functions/retry";

/** PostgREST：关系未进 schema cache（PGRST205）或函数缺失（PGRST202）。 */
const MISSING_SCHEMA_CACHE_CODES = new Set(["PGRST205", "PGRST202"]);

/** 构建期可降级的精确 PostgREST 码（连接／schema／JWT 类，不含业务查询错误）。 */
const BUILD_DEGRADE_PGRST_CODES = new Set(["PGRST000", "PGRST001", "PGRST002", "PGRST003", "PGRST202", "PGRST205"]);

/** Node／undici 传输层错误码（按 code 字段匹配，不用文案里的 network）。 */
const TRANSPORT_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "ECONNRESET",
  "EAI_AGAIN",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
]);

/** 首页等区块并行上限：冷渲染时避免 15–25 路查询同时打满 Postgres 触发 57014。 */
export const PAGE_SECTION_CONCURRENCY = 3;

/** 判断当前是否处于 `next build` 预渲染阶段。 */
function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/**
 * 识别「迁移尚未落地／schema cache 未刷新」类错误（假夹具用 `{ code: "PGRST205" }` 即可）。
 * 沿 MediaRepositoryError.cause 链查找 code。
 */
export function isMissingSchemaCacheError(error: unknown): boolean {
  const code = findDbErrorFields(error)?.code;
  return code != null && MISSING_SCHEMA_CACHE_CODES.has(code);
}

/** SQLSTATE／PostgREST code 是否在构建期降级允许列表内。 */
function isAllowlistedDbCode(code: string | undefined): boolean {
  if (!code) return false;
  if (code === "57014") return true;
  // 08xxx 连接异常；53xxx 资源不足；57P0x 运维干预（停库／崩溃／暂不可连）。
  if (/^08/.test(code) || /^53/.test(code) || /^57P0/.test(code)) return true;
  return BUILD_DEGRADE_PGRST_CODES.has(code);
}

/** HTTP 层：传输未完成（0）、限流（429）、服务端故障（5xx）。 */
function isAllowlistedHttpStatus(httpStatus: number | undefined): boolean {
  if (httpStatus == null || !Number.isFinite(httpStatus)) return false;
  if (httpStatus === 0 || httpStatus === 429) return true;
  return httpStatus >= 500 && httpStatus <= 599;
}

/**
 * 合并 code／httpStatus 判定：只要带了非空库侧 code，就只看 code 白名单。
 * 避免 PostgREST 把 XX000／42P17 等映射成 HTTP 500 后，5xx 把编程缺陷误判为可降级。
 * 无 code 时才回退到 httpStatus 0／429／5xx。
 */
function matchesAllowlistedCodeOrHttpStatus(code: string | undefined, httpStatus: number | undefined): boolean {
  if (code != null && code.trim() !== "") {
    return isAllowlistedDbCode(code);
  }
  return isAllowlistedHttpStatus(httpStatus);
}

/**
 * 传输层失败：只认错误 type／code／已知 undici「fetch failed」／socket hang up，
 * 不用裸 `/network/` 正则（避免误吞业务错误消息里偶然出现的 “network”）。
 */
function isTransportLevelError(error: unknown, depth = 0): boolean {
  if (!error || depth > 4) return false;

  if (typeof error === "string") {
    const trimmed = error.trim();
    if (TRANSPORT_ERROR_CODES.has(trimmed.toUpperCase())) return true;
    return /fetch failed|socket hang up/i.test(trimmed);
  }
  if (typeof error !== "object") return false;

  const err = error as {
    name?: unknown;
    code?: unknown;
    errno?: unknown;
    message?: unknown;
    cause?: unknown;
    error?: unknown;
  };

  const code = typeof err.code === "string" ? err.code : typeof err.errno === "string" ? err.errno : "";
  if (code && TRANSPORT_ERROR_CODES.has(code.toUpperCase())) return true;

  const name = typeof err.name === "string" ? err.name : "";
  const message = typeof err.message === "string" ? err.message : "";
  // undici：TypeError: fetch failed；PostgREST 包装后 message 也可能是 "TypeError: fetch failed"。
  if (name === "TypeError" && /fetch failed/i.test(message)) return true;
  if (/fetch failed|socket hang up/i.test(message)) return true;

  if (err.cause && isTransportLevelError(err.cause, depth + 1)) return true;
  if (err.error && isTransportLevelError(err.error, depth + 1)) return true;
  return false;
}

/**
 * 错误是否命中构建期降级允许列表。
 * MediaRepositoryError 只根据其 cause 判定，避免把任意仓库包装错误一律吞掉。
 */
function matchesBuildDegradeAllowlist(error: unknown, depth = 0): boolean {
  if (!error || depth > 4) return false;
  if (error instanceof MediaRepositoryError) {
    return matchesBuildDegradeAllowlist(error.cause, depth + 1);
  }
  if (isStatementTimeoutError(error)) return true;
  if (isTransportLevelError(error)) return true;

  if (typeof error === "object") {
    const err = error as { code?: unknown; httpStatus?: unknown; cause?: unknown; error?: unknown };
    const code = typeof err.code === "string" ? err.code : undefined;
    const httpStatus = typeof err.httpStatus === "number" ? err.httpStatus : undefined;
    if (code != null || httpStatus != null) {
      if (matchesAllowlistedCodeOrHttpStatus(code, httpStatus)) return true;
      // 本层已有明确 code／httpStatus 但不在白名单：不再被同层 5xx 放过；仍可沿 cause 继续查。
    }
  }

  // findDbErrorFields 沿 cause 取第一组库侧字段；有 code 时 code 优先于 httpStatus。
  const fields = findDbErrorFields(error);
  if (fields && (fields.code != null || fields.httpStatus != null)) {
    if (matchesAllowlistedCodeOrHttpStatus(fields.code, fields.httpStatus)) return true;
  }

  if (typeof error === "object") {
    const err = error as { cause?: unknown; error?: unknown };
    if (err.cause && matchesBuildDegradeAllowlist(err.cause, depth + 1)) return true;
    if (err.error && matchesBuildDegradeAllowlist(err.error, depth + 1)) return true;
  }
  return false;
}

/**
 * 构建期可降级错误（白名单）：语句超时、连接／资源／运维类 SQLSTATE、
 * PGRST000–003／202／205、HTTP 0／429／5xx，以及按 type／code 识别的传输层失败。
 * MediaRepositoryError 仅当其 cause 命中白名单时降级（避免吞掉 42703 等编程缺陷）。
 */
export function isBuildTimePageDataError(error: unknown): boolean {
  return matchesBuildDegradeAllowlist(error);
}

/** 构建期降级日志前缀，便于在 `next build` 输出里过滤。 */
const BUILD_DEGRADE_LOG_PREFIX = "[build-degrade]";

/**
 * 页面数据加载失败时的统一处理：
 * - 构建期对白名单内的超时／连接／schema／传输错误降级为空数据并 console.warn，
 *   并 connection() 退出 Full Route Cache（避免把空 sitemap／元数据写入 ISR）；
 * - 其它错误一律重新抛出；运行期抛出，由 ISR／onRequestError 处理。
 */
export async function handlePageDataError(page: string, error: unknown): Promise<void> {
  if (!isBuildPhase() || !isBuildTimePageDataError(error)) throw error;
  console.warn(
    `${BUILD_DEGRADE_LOG_PREFIX} Database error while fetching ${page} during build, falling back to empty content:`,
    error,
  );
  await skipFullRouteCacheForDegrade();
}

export type PageSection<T> = {
  label: string;
  load: () => Promise<T>;
  fallback: T;
};

/**
 * 以固定并发跑一组异步任务，保留输入顺序。
 * 用于页面区块加载，避免 Promise.allSettled 无上限打满数据库。
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

/**
 * 有限并发加载互不依赖的区块（内部仍产出 allSettled 语义）。
 * - 构建期：白名单内的数据库／超时／不可达失败用 fallback + console.warn，并 connection() 退出 Full Route Cache；
 *   非白名单错误（如 42703）仍重新抛出。
 * - 运行期全部失败：抛出（保留 ISR 旧页）；部分失败：失败块用 fallback 并 connection() 退出 Full Route Cache。
 */
export async function loadSettledSections<const T extends readonly unknown[]>(
  page: string,
  sections: { [K in keyof T]: PageSection<T[K]> },
  concurrency: number = PAGE_SECTION_CONCURRENCY,
): Promise<{ [K in keyof T]: T[K] }> {
  const settled = await mapWithConcurrency(sections, concurrency, async (section) => {
    try {
      return { status: "fulfilled" as const, value: await section.load() };
    } catch (reason) {
      return { status: "rejected" as const, reason };
    }
  });

  if (isBuildPhase()) {
    for (const result of settled) {
      if (result.status === "rejected" && !isBuildTimePageDataError(result.reason)) {
        throw result.reason;
      }
    }
  }

  const allFailed = settled.every((result) => result.status === "rejected");

  if (allFailed) {
    const first = settled[0];
    const reason = first.status === "rejected" ? first.reason : new Error(`Failed to fetch ${page}`);
    if (isBuildPhase()) {
      console.warn(
        `${BUILD_DEGRADE_LOG_PREFIX} Database error while fetching ${page} during build, falling back to empty content:`,
        reason,
      );
      await skipFullRouteCacheForDegrade();
      return sections.map((section) => section.fallback) as { [K in keyof T]: T[K] };
    }
    reportHandledError(`Failed to fetch ${page}:`, reason);
    throw reason;
  }

  let anyFailed = false;
  const values = settled.map((result, index) => {
    const section = sections[index];
    if (result.status === "fulfilled") return result.value;
    anyFailed = true;
    if (isBuildPhase()) {
      console.warn(
        `${BUILD_DEGRADE_LOG_PREFIX} Database error while fetching ${page} ${section.label} during build, falling back to empty content:`,
        result.reason,
      );
    } else {
      reportHandledError(`Failed to fetch ${page} ${section.label}:`, result.reason);
    }
    return section.fallback;
  });

  if (anyFailed) {
    await skipFullRouteCacheForDegrade();
  }

  return values as { [K in keyof T]: T[K] };
}
