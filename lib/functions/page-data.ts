import { findDbErrorFields, reportHandledError } from "@/lib/report-error";
import { skipFullRouteCacheForDegrade } from "@/lib/functions/cache-degrade";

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

/**
 * 页面数据加载失败时的统一处理：
 * - 构建期仅对 PGRST205／PGRST202（缺视图／缺函数）降级为空数据并 console.warn，避免应用先于迁移部署时阻断构建；
 * - 其它错误一律重新抛出（构建期也不吞）；运行期抛出，由 ISR／onRequestError 处理。
 */
export function handlePageDataError(page: string, error: unknown): void {
  if (!isBuildPhase() || !isMissingSchemaCacheError(error)) throw error;
  console.warn(`Missing schema object while fetching ${page} during build, falling back to empty content:`, error);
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
 * - 构建期：仅 PGRST205／PGRST202 用 fallback + console.warn；其它失败重新抛出。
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
      if (result.status === "rejected" && !isMissingSchemaCacheError(result.reason)) {
        throw result.reason;
      }
    }
  }

  const allFailed = settled.every((result) => result.status === "rejected");

  if (allFailed) {
    const first = settled[0];
    const reason = first.status === "rejected" ? first.reason : new Error(`Failed to fetch ${page}`);
    if (isBuildPhase()) {
      console.warn(`Missing schema object while fetching ${page} during build, falling back to empty content:`, reason);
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
        `Missing schema object while fetching ${page} ${section.label} during build, falling back to empty content:`,
        result.reason,
      );
    } else {
      reportHandledError(`Failed to fetch ${page} ${section.label}:`, result.reason);
    }
    return section.fallback;
  });

  if (anyFailed && !isBuildPhase()) {
    await skipFullRouteCacheForDegrade();
  }

  return values as { [K in keyof T]: T[K] };
}
