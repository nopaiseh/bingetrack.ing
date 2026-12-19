"use client";

import type { DistributionItem, MediaDistribution } from "@/lib/types";

/** 展示一个分布维度的名称和占比条，数据为空时显示暂无数据。 */
function DistributionCard({ title, icon, items }: { title: string; icon: string; items: DistributionItem[] }) {
  return (
    <div className="surface-card" un-h="full" un-p="4" un-rounded="2xl" un-sm="p-5" un-lg="p-6">
      <div un-flex="~" un-items="center" un-gap="3" un-h="8" un-m="b-5" un-text="sm fg-secondary">
        <div
          className="surface-raised"
          un-flex="~"
          un-items="center"
          un-justify="center"
          un-shrink="0"
          un-size="8"
          un-rounded="lg"
          un-shadow="[0_4px_10px_rgba(0,0,0,0.1)]"
        >
          <span className={`${icon} size-4 inline-block text-[var(--accent)]`} aria-hidden="true" />
        </div>
        <span un-text="fg-secondary" un-font="medium" un-tracking="wide">
          {title}
        </span>
      </div>
      <div un-flex="~ col" un-gap="3">
        {items.map((item) => (
          <div key={item.name} className="dashboard-distribution-row">
            <div un-flex="~ wrap" un-justify="between" un-gap="2">
              <span un-min="w-0" un-text="sm fg-secondary" un-break="words">
                {item.name}
              </span>
              <span un-text="xs fg" un-font="mono">
                {item.count} · {item.percent}%
              </span>
            </div>
            <div className="dashboard-chart-track" aria-hidden="true">
              <span className="dashboard-chart-bar" style={{ width: `${Math.max(0, Math.min(100, item.percent))}%` }} />
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <span un-p="y-6" un-text="center sm fg-muted">
            暂无数据
          </span>
        )}
      </div>
    </div>
  );
}

/** 将地区、语言和类型三个维度分别展示为前五名分布卡片。 */
export default function DistributionTop5Cards({
  distribution,
  regionTitle = "影视产地分布 Top 5",
}: {
  distribution: MediaDistribution;
  /** 地区维度标题；音乐／图书用「产地分布 Top 5」。 */
  regionTitle?: string;
}) {
  return (
    <section aria-label="收录作品分布" un-space="y-3">
      <p un-text="xs fg-secondary">各维度按标签计数；多标签作品可贡献多次计数，占比以该维度全部标签计数为分母。</p>
      <div un-grid="~ cols-1" un-items="stretch" un-gap="4" un-md="grid-cols-2 gap-6" un-lg="grid-cols-3">
        <DistributionCard title={regionTitle} icon="i-material-symbols-public-rounded" items={distribution.regions} />
        <DistributionCard
          title="主要语言 Top 5"
          icon="i-material-symbols-translate-rounded"
          items={distribution.languages}
        />
        <DistributionCard
          title="主要类型 Top 5"
          icon="i-material-symbols-more-horiz-rounded"
          items={distribution.genres}
        />
      </div>
    </section>
  );
}
