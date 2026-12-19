import Link from "next/link";
import type { TasteType } from "@/lib/functions/taste-profile";

type View = "taste" | "connections" | "wrapped";

/** 分析三个独立页面共用导航，只向支持对应筛选器的页面传递参数。 */
export default function InsightsNavigation({
  current,
  type,
  year,
}: {
  current: View;
  type?: TasteType;
  year?: string | null;
}) {
  const tasteParams = new URLSearchParams();
  if (type) tasteParams.set("type", type);
  if (year) tasteParams.set("year", year);
  const taste = tasteParams.toString();
  const pages = [
    { id: "taste", label: "品味分析", href: taste ? `/insights?${taste}` : "/insights" },
    {
      id: "connections",
      label: "人物与系列",
      href: type ? `/insights/connections?type=${type}` : "/insights/connections",
    },
    { id: "wrapped", label: "Bingetrack Wrapped", href: year ? `/insights/wrapped?year=${year}` : "/insights/wrapped" },
  ] as const;

  return (
    <div className="insights-topbar">
      <Link href="/" className="focus-ring insights-back">
        ← 媒体全景
      </Link>
      <nav className="insights-nav surface-panel" aria-label="分析页面">
        {pages.map(({ id, label, href }) => (
          <Link
            key={id}
            href={href}
            prefetch={false}
            aria-current={id === current ? "page" : undefined}
            className="focus-ring"
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
