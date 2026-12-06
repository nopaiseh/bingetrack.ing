"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import HoverPrefetchLink from "@/components/HoverPrefetchLink";
import LetterTile from "@/components/LetterTile";
import type { UpcomingRelease } from "@/lib/types";
import { daysUntil, pickUpcoming, sgtDateKey } from "@/lib/upcoming";

interface UpcomingHeroProps {
  items: UpcomingRelease[];
  // 服务端渲染当天的新加坡日期，作为水合前的“今天”；页面缓存跨过午夜时，水合后换成当前的新加坡日期。
  renderedOn?: string;
}

// 最多轮播十条，每条停留 30 秒；进度条动画结束即切到下一条。
const MAX_ITEMS = 10;
const ROTATE_SECONDS = 30;

const KIND_LABELS: Record<UpcomingRelease["kind"], { badge: string; verb: string; cta: string }> = {
  movie: { badge: "即将上映", verb: "上映", cta: "查看影片" },
  episode: { badge: "即将播出", verb: "播出", cta: "查看本季" },
};

/** 每分钟检查一次日期，并在页面重新可见时立即检查，让跨过午夜的页面自动刷新倒计时。 */
function subscribeToToday(onChange: () => void) {
  const timer = window.setInterval(onChange, 60_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** 读取新加坡当天的日期键。 */
function getToday() {
  return sgtDateKey();
}

/** 订阅系统“减少动态效果”偏好。 */
function subscribeToReducedMotion(onChange: () => void) {
  const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** 读取系统是否要求减少动态效果；不支持 matchMedia 的环境视为不要求。 */
function getReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** 订阅标签页可见性变化。 */
function subscribeToVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** 读取当前标签页是否被隐藏。 */
function getHidden() {
  return document.hidden;
}

/** 将 YYYY-MM-DD 格式化为“10月9日 周五”，不在今年时补上年份。 */
function formatReleaseDate(releaseDate: string, today: string): string {
  const sameYear = releaseDate.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("zh-CN", {
    ...(sameYear ? {} : { year: "numeric" }),
    month: "long",
    day: "numeric",
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(`${releaseDate}T00:00:00Z`));
}

/** 将剩余天数转换为展示文案：今天、明天或 N 天。 */
function countdownParts(days: number): { value: string; unit: string } {
  if (days <= 0) return { value: "今天", unit: "" };
  if (days === 1) return { value: "明天", unit: "" };
  return { value: String(days), unit: "天" };
}

/** 首页倒计时展台：左侧文案 + 右侧大海报，落在站点画布上；没有未来条目时整块隐藏。 */
export default function UpcomingHero({ items, renderedOn }: UpcomingHeroProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // 用户手动暂停；悬停或键盘焦点停留在展台内时临时暂停。
  const [userPaused, setUserPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  // 记录触摸起点，用于手机上左右滑动切换。
  const touchStartX = useRef<number | null>(null);
  const today = useSyncExternalStore(subscribeToToday, getToday, () => renderedOn ?? getToday());
  const reducedMotion = useSyncExternalStore(subscribeToReducedMotion, getReducedMotion, () => false);
  const hidden = useSyncExternalStore(subscribeToVisibility, getHidden, () => false);

  const upcomingList = pickUpcoming(items ?? [], today, MAX_ITEMS);
  const currentItem = upcomingList.find((item) => item.id === selectedId) ?? upcomingList[0];
  const activeIndex = currentItem ? upcomingList.findIndex((item) => item.id === currentItem.id) : -1;

  if (!currentItem) {
    return null;
  }

  // 减少动态效果时不自动轮播；否则在用户暂停、交互中或标签页隐藏时停住进度条。
  const canRotate = upcomingList.length > 1 && !reducedMotion;
  const rotationPaused = userPaused || interacting || hidden;
  /** 按偏移量循环切换条目，首尾相接。 */
  const step = (offset: number) =>
    setSelectedId(upcomingList[(activeIndex + offset + upcomingList.length) % upcomingList.length].id);
  const hasMultiple = upcomingList.length > 1;
  const labels = KIND_LABELS[currentItem.kind];
  const days = daysUntil(currentItem.releaseDate, today);
  const countdown = countdownParts(days);
  const releaseDateLabel = formatReleaseDate(currentItem.releaseDate, today);
  // 有海报时用锐利封面，否则用字块；展台直接落在站点画布上，无虚化底图。
  const hasCover = Boolean(currentItem.cover_url);
  // 仅首帧海报抢 LCP。
  const prioritizePoster = activeIndex === 0;

  return (
    <section
      aria-label="即将上映倒计时"
      aria-roledescription="轮播"
      data-testid="upcoming-hero"
      className="upcoming-hero"
      un-relative="~"
      un-overflow="hidden"
      un-w="full"
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocus={() => setInteracting(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setInteracting(false);
      }}
    >
      <div
        className="page-top"
        un-container="~"
        un-relative="~"
        un-z="10"
        un-max="w-7xl"
        un-p="x-4"
        un-m="x-auto"
        un-sm="px-6"
        un-lg="px-8"
      >
        {/* 桌面贴齐海报本体（不含进度条）；手机不强制同高，避免大片空白。 */}
        <div
          un-grid="~"
          un-items="start"
          un-gap="6"
          un-sm="gap-8"
          un-lg="grid-cols-[minmax(0,1fr)_auto] gap-10"
          un-xl="gap-14"
        >
          {/* 左侧三段：顶栏徽标／日期、中部片名简介、底部倒计时与 CTA。 */}
          <div
            id="upcoming-panel"
            key={`panel-${currentItem.id}`}
            role="group"
            aria-roledescription="条目"
            aria-label={hasMultiple ? `第 ${activeIndex + 1} 条，共 ${upcomingList.length} 条` : undefined}
            aria-live={canRotate && !rotationPaused ? "off" : "polite"}
            className="upcoming-hero-copy animate-spotlight-fade"
            un-flex="~ col"
            un-order="2"
            un-w="full"
            un-min="w-0"
            un-lg="order-1"
          >
            <div un-flex="~ wrap" un-items="center" un-gap="3" un-shrink="0">
              <span
                un-inline-flex="~"
                un-items="center"
                un-gap="1.5"
                un-p="x-3 y-1"
                un-text="xs [var(--accent-light)]"
                un-font="semibold"
                un-tracking="wider"
                un-bg="[var(--accent-soft)]"
                un-border="~ [var(--accent-border)]"
                un-rounded="full"
              >
                <span un-size="1.5" un-bg="[var(--accent)]" un-rounded="full" un-animate="pulse" />
                {labels.badge}
              </span>
              <span un-text="xs fg-secondary" un-font="mono">
                {releaseDateLabel}
              </span>
              {currentItem.languages.length > 0 && (
                <span un-text="xs fg-secondary">{currentItem.languages.slice(0, 2).join(" / ")}</span>
              )}
            </div>

            <div className="upcoming-hero-copy-body" un-flex="~ 1 col" un-p="y-4" un-sm="py-5" un-lg="py-6">
              <h2
                un-shrink="0"
                un-text="balance 3xl white"
                un-font="display bold"
                un-tracking="tight"
                un-line-clamp="2"
                un-sm="text-4xl"
                un-lg="text-5xl"
                un-xl="text-6xl"
                un-max-sm="leading-tight"
                title={currentItem.title}
              >
                {currentItem.title}
              </h2>

              {currentItem.subtitle && (
                <p
                  un-shrink="0"
                  un-m="t-2"
                  un-text="sm [var(--accent-light)]"
                  un-font="medium"
                  un-line-clamp="1"
                  un-sm="text-base"
                >
                  {currentItem.subtitle}
                </p>
              )}

              {currentItem.genres.length > 0 && (
                <div
                  className="upcoming-hero-genres"
                  un-flex="~ wrap"
                  un-items="center"
                  un-gap="2"
                  un-shrink="0"
                  un-m="t-3"
                >
                  {currentItem.genres.map((genre) => (
                    <span
                      key={genre}
                      className="surface-inline"
                      un-inline-flex="~"
                      un-items="center"
                      un-p="x-3 y-1"
                      un-text="xs fg"
                      un-font="medium"
                      un-rounded="full"
                    >
                      {genre}
                    </span>
                  ))}
                </div>
              )}

              {currentItem.summary && (
                <p
                  className="upcoming-hero-summary"
                  un-min="h-0"
                  un-m="t-4"
                  un-text="sm fg-secondary"
                  un-font="normal"
                  un-leading="relaxed"
                >
                  {currentItem.summary}
                </p>
              )}
            </div>

            <div un-flex="~ wrap" un-items="center" un-gap="x-6 y-3" un-shrink="0" un-m="t-1" un-sm="mt-0">
              <p un-flex="~" un-items="baseline" un-gap="2">
                <span un-sr-only="~">
                  {days <= 1 ? `${countdown.value}${labels.verb}` : `距${labels.verb}还有 ${days} 天`}
                </span>
                {days > 1 && (
                  <span un-text="sm fg-secondary" aria-hidden="true">
                    距{labels.verb}
                  </span>
                )}
                <span
                  un-text="4xl white"
                  un-font="mono black"
                  un-leading="none"
                  un-tabular="nums"
                  un-sm="text-5xl"
                  aria-hidden="true"
                >
                  {countdown.value}
                </span>
                <span un-text="sm fg-secondary" aria-hidden="true">
                  {countdown.unit || labels.verb}
                </span>
              </p>
              <HoverPrefetchLink
                href={currentItem.href}
                className="button-accent group inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-bold focus-ring active:scale-[0.98]"
              >
                <span>{labels.cta}</span>
                <span
                  className="i-material-symbols-arrow-forward-rounded"
                  un-size="4"
                  un-transition="transform"
                  un-group-hover="translate-x-1"
                  aria-hidden="true"
                />
              </HoverPrefetchLink>
            </div>
          </div>

          {/* 右侧大海报 + 轮播控件；宽度见 globals.css --upcoming-poster-width，与左栏高度同源。 */}
          <div
            className="upcoming-hero-poster-col"
            un-flex="~ col"
            un-gap="3"
            un-order="1"
            un-shrink="0"
            un-m="x-auto"
            un-lg="order-2 mx-0"
            onTouchStart={(event) => {
              touchStartX.current = event.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(event) => {
              const startX = touchStartX.current;
              touchStartX.current = null;
              const endX = event.changedTouches[0]?.clientX;
              if (!hasMultiple || startX == null || endX == null || Math.abs(endX - startX) < 50) return;
              step(endX < startX ? 1 : -1);
            }}
          >
            <div key={`poster-${currentItem.id}`} un-relative="~" un-aspect="[2/3]" un-w="full">
              <HoverPrefetchLink
                href={currentItem.href}
                aria-label={`查看《${currentItem.title}》详情`}
                className="group/poster upcoming-hero-poster relative block h-full w-full overflow-hidden rounded-2xl focus-ring"
              >
                {hasCover ? (
                  <Image
                    src={currentItem.cover_url}
                    alt=""
                    fill
                    preload={prioritizePoster}
                    fetchPriority={prioritizePoster ? "high" : "auto"}
                    un-object="cover"
                    sizes="(max-width: 640px) 216px, (max-width: 1024px) 240px, 320px"
                  />
                ) : (
                  <LetterTile title={currentItem.title} decorative className="h-full w-full rounded-2xl" />
                )}
              </HoverPrefetchLink>
              {hasMultiple && (
                <>
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label="上一条"
                    className="surface-panel focus-ring"
                    un-flex="~"
                    un-absolute="~"
                    un-top="1/2"
                    un-left="1.5"
                    un-z="10"
                    un-items="center"
                    un-justify="center"
                    un-size="10"
                    un-text="fg-secondary"
                    un-rounded="full"
                    un-shadow="lg black/40"
                    un-transition="all"
                    un-duration="200"
                    un-cursor="pointer"
                    un-translate-y="-1/2"
                    un-hover="bg-white/15 text-white"
                    un-active="scale-95"
                  >
                    <span className="i-material-symbols-chevron-left-rounded" un-size="6" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label="下一条"
                    className="surface-panel focus-ring"
                    un-flex="~"
                    un-absolute="~"
                    un-top="1/2"
                    un-right="1.5"
                    un-z="10"
                    un-items="center"
                    un-justify="center"
                    un-size="10"
                    un-text="fg-secondary"
                    un-rounded="full"
                    un-shadow="lg black/40"
                    un-transition="all"
                    un-duration="200"
                    un-cursor="pointer"
                    un-translate-y="-1/2"
                    un-hover="bg-white/15 text-white"
                    un-active="scale-95"
                  >
                    <span className="i-material-symbols-chevron-right-rounded" un-size="6" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {hasMultiple && (
              <div un-flex="~" un-items="center" un-justify="center" un-gap="3">
                {canRotate && (
                  <button
                    type="button"
                    onClick={() => setUserPaused((paused) => !paused)}
                    aria-label={userPaused ? "继续自动切换" : "暂停自动切换"}
                    className="focus-ring"
                    un-flex="~"
                    un-items="center"
                    un-justify="center"
                    un-shrink="0"
                    un-size="8"
                    un-text="fg-secondary"
                    un-rounded="full"
                    un-transition="colors"
                    un-cursor="pointer"
                    un-hover="bg-white/10 text-white"
                  >
                    <span
                      className={`${userPaused ? "i-material-symbols-play-arrow-rounded" : "i-material-symbols-pause-rounded"} size-5`}
                      aria-hidden="true"
                    />
                  </button>
                )}
                <div un-flex="~" un-items="center" un-gap="1.5">
                  {upcomingList.map((media, idx) => {
                    const isActive = idx === activeIndex;
                    const thumbDays = daysUntil(media.releaseDate, today);
                    const dayLabel = thumbDays <= 0 ? "今天" : thumbDays === 1 ? "明天" : `${thumbDays} 天`;
                    return (
                      <button
                        key={media.id}
                        type="button"
                        aria-label={`切换展台为 ${media.title}（${dayLabel}）`}
                        aria-current={isActive ? "true" : undefined}
                        onClick={() => setSelectedId(media.id)}
                        className="group focus-ring"
                        un-flex="~"
                        un-items="center"
                        un-h="6"
                        un-rounded="xs"
                        un-cursor="pointer"
                      >
                        <span
                          className={`relative block h-1 overflow-hidden rounded-full transition-all duration-300 group-hover:bg-white/40 ${isActive ? "bg-white/40" : "bg-white/20"} ${upcomingList.length > 6 ? "w-4 sm:w-6" : "w-6 sm:w-9"}`}
                        >
                          {isActive &&
                            (canRotate ? (
                              <span
                                key={`progress-${media.id}`}
                                data-testid="upcoming-progress"
                                className="animate-upcoming-progress"
                                un-absolute="~"
                                un-inset="y-0"
                                un-left="0"
                                un-bg="[var(--accent)]"
                                un-rounded="full"
                                un-shadow="[0_0_8px_var(--accent-glow)]"
                                style={{
                                  animationDuration: `${ROTATE_SECONDS}s`,
                                  animationPlayState: rotationPaused ? "paused" : "running",
                                }}
                                onAnimationEnd={() => step(1)}
                              />
                            ) : (
                              <span un-absolute="~" un-inset="0" un-bg="[var(--accent)]" un-rounded="full" />
                            ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
