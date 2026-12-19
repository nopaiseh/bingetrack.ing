import "../taste.css";
import Link from "next/link";
import { buildPageSocialMetadata } from "@/lib/seo/page";
import { getCachedConnections } from "@/lib/functions/taste-connections-repo";
import { parseTasteType, TASTE_TYPES } from "@/lib/functions/taste-profile";
import { reportHandledError } from "@/lib/report-error";
import ConnectionsCharts from "@/components/insights/ConnectionsCharts";

export const metadata = {
  ...buildPageSocialMetadata("人物与系列", "探索已收录作品的人物评分及系列完成情况。", "/insights/connections"),
  alternates: { canonical: "/insights/connections" },
};

export default async function ConnectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  const type = parseTasteType((await searchParams).type);
  const result = await getCachedConnections(type).catch((error: unknown) => {
    reportHandledError("Taste connections unavailable:", error);
    return null;
  });
  return (
    <div
      className="page-top page-bottom section-stack"
      un-container="~"
      un-max="w-7xl"
      un-m="x-auto"
      un-p="x-4"
      un-sm="px-6"
      un-lg="px-8"
    >
      <Link
        href={`/insights?type=${type}`}
        className="focus-ring"
        un-inline-flex="~"
        un-items="center"
        un-min="h-11"
        un-text="sm fg-secondary"
      >
        ← 品味分析
      </Link>
      <section className="surface-panel taste-panel">
        <h1 un-text="3xl fg" un-font="semibold" un-sm="text-4xl">
          人物与系列
        </h1>
        <p un-text="sm fg-secondary" un-m="t-2">
          按所选媒体类型统计全部已收录作品，不按观看时间或发行年份筛选。
        </p>
        <form action="/insights/connections" method="get" className="taste-filters">
          <label>
            <span un-text="sm fg-secondary">媒体类型</span>
            <select className="surface-control focus-ring taste-select" name="type" defaultValue={type}>
              {TASTE_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="surface-control focus-ring taste-submit">
            应用筛选
          </button>
        </form>
      </section>
      {result ? (
        <ConnectionsCharts result={result} />
      ) : (
        <section className="surface-card taste-panel" role="alert">
          <h2 un-text="lg fg" un-font="semibold">
            人物与系列分析暂不可用
          </h2>
          <p un-text="sm fg-secondary" un-m="t-2">
            本次统计未完整加载，请稍后重试。
          </p>
        </section>
      )}
    </div>
  );
}
