"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import DashboardYearPicker from "@/components/DashboardYearPicker";
import AnimatedNumber from "@/components/AnimatedNumber";
import type { DashboardTab } from "@/components/dashboard/dashboard-url";
import { formatCompactCount, normalizeCount } from "@/lib/format-compact-count";

/** 展示看板标题、四类数量（音乐为曲目数）、作品完成率、视图标签和年份选择器。 */
export default function DashboardIntro({
  selectedYear,
  totalMovies,
  totalSeries,
  totalTracks,
  totalBooks,
  completionPercent,
  tabs,
  tabIds,
  activeTab,
  onSelectTab,
  years,
  onSelectYear,
}: {
  selectedYear: string;
  totalMovies: number;
  totalSeries: number;
  /** 页头「音乐」按曲目数（total_tracks），与音乐标签卡片的专辑计数不同。 */
  totalTracks: number;
  totalBooks: number;
  completionPercent: number;
  tabs: readonly DashboardTab[];
  tabIds: Record<DashboardTab, string>;
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  years: Array<string | number>;
  onSelectYear: (year: string) => void;
}) {
  const totals = [
    { label: "电影", value: totalMovies },
    { label: "电视节目", value: totalSeries },
    { label: "音乐", value: totalTracks },
    { label: "图书", value: totalBooks },
    { label: "作品完成率", value: completionPercent, accent: true as const },
  ] as const;

  const tablistRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<DashboardTab, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, top: 0, height: 0 });

  useEffect(() => {
    /** 按当前选中标签的 offset 对齐滑块；断点／换行／字体变化后也重测。 */
    const syncIndicator = () => {
      const activeButton = tabRefs.current[activeTab];
      if (!activeButton) return;
      const next = {
        left: activeButton.offsetLeft,
        width: activeButton.offsetWidth,
        top: activeButton.offsetTop,
        height: activeButton.offsetHeight,
      };
      setIndicator((prev) =>
        prev.left === next.left && prev.width === next.width && prev.top === next.top && prev.height === next.height
          ? prev
          : next,
      );
    };

    syncIndicator();
    const list = tablistRef.current;
    if (!list) return;

    const observed: Element[] = [list];
    for (const tab of tabs) {
      const button = tabRefs.current[tab];
      if (button) observed.push(button);
    }

    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(syncIndicator);
    for (const node of observed) observer?.observe(node);
    window.addEventListener("resize", syncIndicator);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", syncIndicator);
    };
  }, [activeTab, tabs]);

  /** 方向键在标签间移动焦点并切换；Home／End 跳到两端。 */
  function onTabListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const key = event.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;

    event.preventDefault();
    const currentIndex = tabs.indexOf(activeTab);
    let nextIndex = currentIndex;
    if (key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    if (key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
    if (key === "Home") nextIndex = 0;
    if (key === "End") nextIndex = tabs.length - 1;

    const nextTab = tabs[nextIndex] ?? activeTab;
    onSelectTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  }

  return (
    <section
      aria-labelledby="dashboard-title"
      className="surface-panel dashboard-intro"
      data-doodle-surface="dashboard"
      un-relative="~"
      un-z="10"
      un-p="5"
      un-rounded="3xl"
      un-sm="p-6"
      un-lg="px-8 py-6"
    >
      <div un-relative="~">
        <div
          un-flex="~"
          un-items="center"
          un-gap="3"
          un-m="b-3"
          un-text="xs [var(--accent-light)]/90"
          un-font="semibold"
          un-tracking="[0.24em]"
          un-uppercase="~"
        >
          <span un-w="8" un-h="px" un-bg="[var(--accent)]" />
          <span>{selectedYear === "All Time" ? "全时段档案" : `${selectedYear} 年度档案`}</span>
        </div>

        <div un-grid="~" un-gap="6" un-lg="grid-cols-[minmax(0,1fr)_auto] items-end">
          <div un-max="w-3xl">
            <h1
              id="dashboard-title"
              un-text="3xl white"
              un-font="display bold"
              un-leading="none"
              un-sm="text-4xl leading-[2.5rem]"
              un-lg="text-5xl leading-none"
            >
              媒体全景
            </h1>
            <p un-max="w-xl" un-m="t-2" un-text="xs fg-secondary" un-leading="5" un-sm="mt-2.5 text-sm leading-6">
              收录我倾注在光影、声音与文字里的时光。
            </p>
            <Link
              href="/insights"
              prefetch={false}
              className="surface-control focus-ring"
              un-inline-flex="~"
              un-items="center"
              un-min="h-11"
              un-m="t-3"
              un-p="x-4"
              un-rounded="full"
              un-text="sm fg"
            >
              品味分析{" "}
              <span className="i-material-symbols-arrow-outward-rounded" un-size="4" un-m="l-2" aria-hidden="true" />
            </Link>
          </div>

          <dl
            un-grid="~ cols-2"
            un-gap="x-3 y-3"
            un-p="t-4"
            un-border="t white/10"
            un-sm="grid-cols-3"
            un-lg="min-w-[28rem] grid-cols-5 border-l border-t-0 pl-8 pt-0"
          >
            {totals.map((stat) => {
              const accent = "accent" in stat && stat.accent;
              const exact = normalizeCount(stat.value);
              return (
                <div key={stat.label}>
                  <dt un-text="xs fg-secondary" un-tracking="wide">
                    {stat.label}
                  </dt>
                  <dd
                    className={`mt-1 font-mono text-2xl font-normal tracking-tight sm:text-3xl ${
                      accent ? "text-[var(--accent-light)]" : "text-white"
                    }`}
                  >
                    {accent ? (
                      <>
                        <AnimatedNumber value={Number.isFinite(stat.value) ? stat.value : 0} />%
                      </>
                    ) : (
                      <span title={String(exact)} aria-label={String(exact)}>
                        {formatCompactCount(exact)}
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </div>

      <div
        un-flex="~ col"
        un-relative="~"
        un-items="start"
        un-justify="between"
        un-gap="4"
        un-p="t-4"
        un-m="t-5"
        un-border="t white/10"
        un-md="flex-row items-center"
      >
        {/* 390px 一行五标签（略减内边距）；更窄时允许换行。滑块按当前标签 offset 对齐。 */}
        <div
          ref={tablistRef}
          un-relative="~"
          un-max="w-full"
          role="tablist"
          aria-label="仪表板视图"
          onKeyDown={onTabListKeyDown}
        >
          <div
            un-flex="~ wrap"
            un-relative="~"
            un-items="center"
            un-w="full"
            un-min="w-0"
            un-p="1"
            un-bg="black/25"
            un-rounded="full"
            un-shadow="[inset_0_1px_2px_rgba(0,0,0,0.4)]"
          >
            <div
              aria-hidden="true"
              un-absolute="~"
              un-left="0"
              un-bg="white/15"
              un-rounded="full"
              un-shadow="[inset_0_1px_0_rgba(255,255,255,0.3),0_4px_14px_rgba(0,0,0,0.25)]"
              un-transition="[transform,width,height,top]"
              un-duration="300"
              un-ease="out"
              un-pointer-events="none"
              style={{
                top: indicator.height > 0 ? indicator.top : 4,
                height: indicator.height,
                width: indicator.width,
                transform: `translateX(${indicator.left}px)`,
              }}
            />

            {tabs.map((tab) => {
              const selected = activeTab === tab;
              return (
                <button
                  key={tab}
                  ref={(node) => {
                    tabRefs.current[tab] = node;
                  }}
                  type="button"
                  onClick={() => onSelectTab(tab)}
                  role="tab"
                  id={`dashboard-tab-${tabIds[tab]}`}
                  aria-controls={`dashboard-panel-${tabIds[tab]}`}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  className={`relative z-10 max-sm:min-h-10 shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium transition-colors duration-200 sm:px-5 ${
                    selected ? "text-white font-bold" : "text-fg-secondary hover:text-white"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        <DashboardYearPicker years={years} selectedYear={selectedYear} onSelect={onSelectYear} />
      </div>
    </section>
  );
}
