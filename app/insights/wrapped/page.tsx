import "../taste.css";
import "./wrapped.css";
import Link from "next/link";
import { buildPageSocialMetadata } from "@/lib/seo/page";
import { SITE_URL } from "@/lib/site";
import { getCachedWrappedArchive } from "@/lib/functions/wrapped-repo";
import { getCachedConnections } from "@/lib/functions/taste-connections-repo";
import { parseTasteYear, TASTE_TYPES } from "@/lib/functions/taste-profile";
import { buildWrappedSnapshot } from "@/lib/functions/wrapped-profile";
import { reportHandledError } from "@/lib/report-error";
import WrappedReport from "@/components/insights/WrappedReport";
import WrappedShare from "@/components/insights/WrappedShare";

const description = "按作品发行年份或全时段回顾站内的媒体收藏、最佳作品和品味画像，不记录实际观看日期。";
type Props = { searchParams: Promise<{ year?: string | string[] }> };
function pathForYear(year: string | null) {
  return year ? `/insights/wrapped?year=${year}` : "/insights/wrapped";
}

export async function generateMetadata({ searchParams }: Props) {
  const year = parseTasteYear((await searchParams).year);
  const path = pathForYear(year);
  return {
    ...buildPageSocialMetadata(
      year ? `Bingetrack Wrapped · ${year} 年发行作品` : "Bingetrack Wrapped · 媒体档案",
      description,
      path,
    ),
    alternates: { canonical: path },
  };
}

export default async function WrappedPage({ searchParams }: Props) {
  const year = parseTasteYear((await searchParams).year);
  const archive = await getCachedWrappedArchive().catch((error: unknown) => {
    reportHandledError("Wrapped archive unavailable:", error);
    return null;
  });
  const snapshot = archive ? (year ? (archive.years[year] ?? buildWrappedSnapshot([])) : archive.allTime) : null;
  const years = Object.keys(archive?.years ?? {}).sort((a, b) => Number(b) - Number(a));
  if (year && !years.includes(year)) years.unshift(year);
  const people = archive
    ? await Promise.all(
        TASTE_TYPES.filter(
          ({ value }) => (archive.allTime.types.find((group) => group.type === value)?.picks.length ?? 0) >= 3,
        ).map(async ({ value, label }) => ({
          type: value,
          label,
          data: await getCachedConnections(value).catch((error: unknown) => {
            reportHandledError("Wrapped people unavailable:", error);
            return null;
          }),
        })),
      )
    : [];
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
        href="/insights"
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
          Bingetrack Wrapped
        </h1>
        <p un-text="sm fg-secondary" un-m="t-2">
          按照作品首个发行年份回顾当前收录的作品与评分，不代表该年观看、收听或阅读的记录。
        </p>
        <form action="/insights/wrapped" method="get" className="taste-filters">
          <label>
            <span un-text="sm fg-secondary">发行年份</span>
            <select name="year" defaultValue={year ?? ""} className="surface-control focus-ring taste-select">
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
        {archive && <WrappedShare key={year ?? "all"} url={new URL(pathForYear(year), SITE_URL).toString()} />}
      </section>
      {archive && snapshot ? (
        <WrappedReport snapshot={snapshot} allTime={archive.allTime} year={year} people={people} />
      ) : (
        <section className="surface-card taste-panel" role="alert">
          <h2 un-text="lg fg" un-font="semibold">
            媒体档案暂不可用
          </h2>
          <p un-text="sm fg-secondary" un-m="t-2">
            本次统计未完整加载，请稍后重试。
          </p>
        </section>
      )}
    </div>
  );
}
