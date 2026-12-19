"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SeasonInfo } from "@/lib/types";

const COMPACT_SEASON_THRESHOLD = 8;

function CompactSeasonNavigation({
  seriesId,
  seasonId,
  seasons,
}: {
  seriesId: string;
  seasonId: string;
  seasons: SeasonInfo[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(seasonId);
  const index = seasons.findIndex((season) => season.id === seasonId);
  const previous = index > 0 ? seasons[index - 1] : null;
  const next = index >= 0 && index < seasons.length - 1 ? seasons[index + 1] : null;
  const href = (id: string) => `/shows/${seriesId}/seasons/${id}`;
  return (
    <nav aria-label="选择季度" className="season-compact-navigation">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (selected !== seasonId && seasons.some((season) => season.id === selected)) router.push(href(selected));
        }}
      >
        <select
          aria-label="选择季度"
          className="surface-control focus-ring"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          {seasons.map((season) => (
            <option key={season.id} value={season.id}>
              第 {season.seasonNumber} 季{season.title ? ` · ${season.title}` : ""}
            </option>
          ))}
        </select>
        <button type="submit" className="surface-control focus-ring" disabled={selected === seasonId}>
          前往
        </button>
      </form>
      <div className="season-compact-arrows">
        {previous ? (
          <Link
            href={href(previous.id)}
            prefetch={false}
            className="surface-control focus-ring"
            aria-label={`上一季：第 ${previous.seasonNumber} 季`}
          >
            ← 上一季
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={href(next.id)}
            prefetch={false}
            className="surface-control focus-ring"
            aria-label={`下一季：第 ${next.seasonNumber} 季`}
          >
            下一季 →
          </Link>
        ) : (
          <span />
        )}
      </div>
    </nav>
  );
}

/**
 * 季详情头部的全宽季度导航条（跨页链接，不是 tab）。
 * 少量季使用横滑导航；长篇作品使用下拉选择与前后季链接。
 */
export default function SeasonTabList({
  seriesId,
  seasonId,
  seasons,
}: {
  seriesId: string;
  seasonId: string;
  seasons: SeasonInfo[];
}) {
  const listRef = useRef<HTMLElement>(null);
  const currentRef = useRef<HTMLAnchorElement>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const current = currentRef.current;
    if (!list || !current) return;
    const target = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
    list.scrollLeft = Math.max(0, target);
  }, [seasonId]);

  if (seasons.length <= 1) return null;
  if (seasons.length > COMPACT_SEASON_THRESHOLD)
    return <CompactSeasonNavigation key={seasonId} seriesId={seriesId} seasonId={seasonId} seasons={seasons} />;

  return (
    <div className="season-tab-scroller" un-relative="~" un-min="w-0" un-m="t-4">
      <nav
        ref={listRef}
        aria-label="选择季度"
        className="no-scrollbar"
        un-flex="~"
        un-overflow="x-auto"
        un-min="w-0"
        un-border="b white/10"
      >
        {seasons.map((season) => {
          const current = season.id === seasonId;
          return (
            <Link
              key={season.id}
              ref={current ? currentRef : undefined}
              aria-current={current ? "page" : undefined}
              href={`/shows/${seriesId}/seasons/${season.id}`}
              className={`inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm whitespace-nowrap -mb-px transition-colors ${
                current
                  ? "border-[var(--accent)] text-[var(--accent-light)]"
                  : "border-transparent text-fg-muted hover:text-fg"
              }`}
            >
              第 {season.seasonNumber} 季
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
