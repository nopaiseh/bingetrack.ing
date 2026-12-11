import { findDbErrorFields, reportHandledError } from "@/lib/report-error";
import { skipFullRouteCacheForDegrade } from "@/lib/functions/cache-degrade";
import { MediaRepositoryError } from "@/lib/functions/media-repo/shared";
import { isStatementTimeoutError } from "@/lib/functions/retry";

/** PostgREST：关系未进 schema cache（PGRST205）或函数缺失（PGRST202）。 */
const MISSING_SCHEMA_CACHE_CODES = new Set(["PGRST205", "PGRST202"]);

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

/** 识别库不可达／传输层失败（构建期 Supabase 连不上时常见）。 */
function isUnreachableDbError(error: unknown, depth = 0): boolean {
  if (!error || depth > 4) return false;
  if (typeof error === "string") {
    return /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN|socket hang up|network/i.test(error);
  }
  if (typeof error !== "object") return false;

  const err = error as { code?: unknown; message?: unknown; cause?: unknown; error?: unknown };
  const code = typeof err.code === "string" ? err.code : "";
  if (/^(ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN)$/i.test(code)) return true;
  const message = typeof err.message === "string" ? err.message : "";
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|socket hang up|network/i.test(message)) {
    return true;
  }
  if (err.cause && isUnreachableDbError(err.cause, depth + 1)) return true;
  if (err.error && isUnreachableDbError(err.error, depth + 1)) return true;
  return false;
}

/**
 * 构建期可降级的页面数据错误：缺 schema、语句超时、带库侧字段的错误、
 * 仓库包装错误，以及库不可达的网络错误。其它未知错误仍上抛，避免吞掉编程缺陷。
 */
export function isBuildTimePageDataError(error: unknown): boolean {
  if (isMissingSchemaCacheError(error)) return true;
  if (isStatementTimeoutError(error)) return true;
  if (findDbErrorFields(error) != null) return true;
  if (error instanceof MediaRepositoryError) return true;
  return isUnreachableDbError(error);
}

/**
 * 页面数据加载失败时的统一处理：
 * - 构建期对数据库／schema／超时／不可达错误降级为空数据并 console.warn，
 *   并 connection() 退出 Full Route Cache（避免把空 sitemap／元数据写入 ISR）；
 * - 其它错误一律重新抛出；运行期抛出，由 ISR／onRequestError 处理。
 */
export async function handlePageDataError(page: string, error: unknown): Promise<void> {
  if (!isBuildPhase() || !isBuildTimePageDataError(error)) throw error;
  console.warn(`Database error while fetching ${page} during build, falling back to empty content:`, error);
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
 * - 构建期：数据库／schema／超时／不可达失败用 fallback + console.warn，并 connection() 退出 Full Route Cache；
 *   非数据库类错误仍重新抛出。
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
      console.warn(`Database error while fetching ${page} during build, falling back to empty content:`, reason);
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
        `Database error while fetching ${page} ${section.label} during build, falling back to empty content:`,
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
