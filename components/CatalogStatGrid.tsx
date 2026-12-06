import Link from "next/link";

export interface CatalogStat {
  label: string;
  /** null 表示统计暂不可用（查询失败降级），显示「暂不可用」而非 0。 */
  value: number | null;
  href: string;
}

/** 去掉数量为 0 的统计；null（暂不可用）保留。全是 0 时保留第一张总览，避免目录顶部空白。 */
export function visibleCatalogStats(items: CatalogStat[]): CatalogStat[] {
  const visible = items.filter((item) => item.value === null || item.value > 0);
  return visible.length > 0 ? visible : items.slice(0, 1);
}

/** 按可见张数选择列数，避免 5 张里藏一张 0 之后，桌面端还留着一条空列。 */
function gridClass(count: number): string {
  if (count >= 5) return "grid-cols-2 md:grid-cols-3 lg:grid-cols-5";
  if (count === 3) return "grid-cols-2 sm:grid-cols-3";
  if (count === 1) return "grid-cols-1 sm:grid-cols-2";
  return "grid-cols-2 lg:grid-cols-4";
}

/** 两列布局下，奇数的最后一张拉满一行，不再单独占半格。 */
function orphanClass(count: number): string {
  if (count % 2 === 0 || count <= 1) return "";
  return count >= 5 ? "max-md:col-span-2" : "max-sm:col-span-2";
}

/** 电影和电视目录共用的统计卡片。数量为 0 的项不渲染；null 显示「暂不可用」且不可点。 */
export default function CatalogStatGrid({ items }: { items: CatalogStat[] }) {
  const visible = visibleCatalogStats(items);
  const mutedTotal = visible.length === 1 && (visible[0].value ?? 0) <= 0 && visible[0].value !== null;

  return (
    <div className={`section-bottom card-gap grid ${gridClass(visible.length)}`}>
      {visible.map(
        /* 一项统计：有数量时可点进对应列表；不可用或全零时只作说明。 */ (stat, index) => {
          const span = index === visible.length - 1 ? orphanClass(visible.length) : "";
          const unavailable = stat.value === null;
          const muted = mutedTotal || unavailable;
          const body = (
            <>
              <div un-flex="~" un-items="center" un-justify="between" un-m="b-1.5">
                <h2
                  un-text="xs fg-secondary"
                  un-font="medium"
                  un-tracking="widest"
                  un-uppercase="~"
                  un-transition="colors"
                  un-group-hover="text-fg"
                >
                  {stat.label}
                </h2>
                {!muted && (
                  <span
                    className="i-material-symbols-arrow-outward-rounded"
                    un-size="3.5"
                    un-text="fg-subtle"
                    un-transition="all"
                    un-duration="200"
                    un-group-hover="-translate-y-0.5 translate-x-0.5 text-[var(--accent)]"
                    aria-hidden="true"
                  />
                )}
              </div>
              <p
                className={`tracking-tight transition-colors ${
                  unavailable
                    ? "text-base text-fg-secondary sm:text-lg"
                    : "font-mono text-2xl text-white group-hover:text-[var(--accent-hover)] sm:text-3xl"
                }`}
              >
                {unavailable ? "暂不可用" : stat.value}
              </p>
            </>
          );
          const className = `surface-card group flex flex-col justify-between rounded-xl card-pad ${span} ${
            muted ? "opacity-80" : "interactive-card cursor-pointer transition-all duration-300 hover:scale-[1.02]"
          }`;

          if (muted) {
            return (
              <div key={stat.label} className={className}>
                {body}
              </div>
            );
          }

          return (
            <Link key={stat.label} href={stat.href} className={className}>
              {body}
            </Link>
          );
        },
      )}
    </div>
  );
}
