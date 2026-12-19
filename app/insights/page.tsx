import "./taste.css";
import Link from "next/link";
import TasteCharts from "@/components/insights/TasteCharts";
import { buildPageSocialMetadata } from "@/lib/seo/page";
import { getCachedTasteProfiles } from "@/lib/functions/taste-repo";
import { buildTasteProfile, parseTasteType, parseTasteYear, TASTE_TYPES } from "@/lib/functions/taste-profile";
import { reportHandledError } from "@/lib/report-error";

export const metadata = {
  ...buildPageSocialMetadata("品味分析", "探索个人媒体评分分布、类型偏好与发行年代。", "/insights"),
  alternates: { canonical: "/insights" },
};

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[]; year?: string | string[] }>;
}) {
  const params = await searchParams;
  const type = parseTasteType(params.type);
  const year = parseTasteYear(params.year);
  const profiles = await getCachedTasteProfiles(type).catch((error: unknown) => {
    reportHandledError("Taste profile unavailable:", error);
    return null;
  });
  const profile = profiles ? (year ? (profiles.years[year] ?? buildTasteProfile([])) : profiles.allTime) : null;
  const years = Object.keys(profiles?.years ?? {}).sort((left, right) => Number(right) - Number(left));
  if (year && !years.includes(year)) years.unshift(year);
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
        href="/"
        className="focus-ring"
        un-inline-flex="~"
        un-items="center"
        un-min="h-11"
        un-text="sm fg-secondary"
      >
        ← 媒体全景
      </Link>
      <section className="surface-panel taste-panel">
        <h1 un-text="3xl fg" un-font="semibold" un-sm="text-4xl">
          品味分析
        </h1>
        <p un-text="sm fg-secondary" un-m="t-2">
          仅统计已完成且有评分的公开作品。剧集按整部平均评分，专辑与单曲独立统计；年份为作品首个发行年份。
        </p>
        <form action="/insights" method="get" className="taste-filters">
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
          <label>
            <span un-text="sm fg-secondary">发行年份</span>
            <select className="surface-control focus-ring taste-select" name="year" defaultValue={year ?? ""}>
              <option value="">全时段</option>
              {years.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="surface-control focus-ring taste-submit">
            应用筛选
          </button>
        </form>
      </section>
      <Link
        href={`/insights/connections?type=${type}`}
        prefetch={false}
        className="surface-control focus-ring taste-submit"
        un-inline-flex="~"
        un-items="center"
        un-self="start"
      >
        人物与系列 →
      </Link>
      <Link
        href={year ? `/insights/wrapped?year=${year}` : "/insights/wrapped"}
        prefetch={false}
        className="surface-control focus-ring taste-submit"
        un-inline-flex="~"
        un-items="center"
        un-self="start"
      >
        Bingetrack Wrapped →
      </Link>
      {profile ? (
        <TasteCharts profile={profile} allTime={!year} />
      ) : (
        <section className="surface-card taste-panel" role="alert">
          <h2 un-text="lg fg" un-font="semibold">
            品味分析暂不可用
          </h2>
          <p un-text="sm fg-secondary" un-m="t-2">
            本次统计未完整加载，请稍后重试。
          </p>
        </section>
      )}
    </div>
  );
}
