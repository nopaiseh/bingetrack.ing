import { reportHandledError } from "@/lib/report-error";
import { skipFullRouteCacheForDegrade } from "@/lib/functions/cache-degrade";

/** 判断当前是否处于 `next build` 预渲染阶段。 */
function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/**
 * 页面数据加载失败时的统一处理：构建期记录后降级为空数据，避免数据库不可用阻断构建；
 * 运行期重新抛出，让 ISR 继续提供上一次成功生成的页面，并由 Sentry 的 onRequestError 上报。
 */
export function handlePageDataError(page: string, error: unknown): void {
  if (!isBuildPhase()) throw error;
  console.error(`Failed to fetch ${page} data during build, falling back to empty content:`, error);
}

export type PageSection<T> = {
  label: string;
  load: () => Promise<T>;
  fallback: T;
};

/**
 * 并行加载互不依赖的区块（Promise.allSettled）。
 * - 全部失败：运行期抛出（保留 ISR 旧页）；构建期用 fallback。
 * - 部分失败：失败块用 fallback；运行期上报并 connection() 退出 Full Route Cache。
 */
export async function loadSettledSections<const T extends readonly unknown[]>(
  page: string,
  sections: { [K in keyof T]: PageSection<T[K]> },
): Promise<{ [K in keyof T]: T[K] }> {
  const settled = await Promise.allSettled(sections.map((section) => section.load()));
  const allFailed = settled.every((result) => result.status === "rejected");

  if (allFailed) {
    const first = settled[0];
    const reason = first.status === "rejected" ? first.reason : new Error(`Failed to fetch ${page}`);
    if (isBuildPhase()) {
      console.error(`Failed to fetch ${page} data during build, falling back to empty content:`, reason);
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
      console.error(
        `Failed to fetch ${page} ${section.label} during build, falling back to empty content:`,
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
