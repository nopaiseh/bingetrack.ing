"use client";

import HoverPrefetchLink from "@/components/HoverPrefetchLink";
import HorizontalMediaScroller, {
  HORIZONTAL_MEDIA_CARD_CLASS,
  HORIZONTAL_MEDIA_SCROLL_BTN_TOP_SQUARE,
} from "@/components/HorizontalMediaScroller";
import { continueWatchingPosterSrc } from "@/components/ContinueWatchingRail";
import { RailCardTitle, RailCover, RailProgressBar } from "@/components/ContinueRailShared";

/** 首页「在听」卡片。 */
export type ContinueListeningCard = {
  albumId: string;
  title: string;
  posterPath: string | null;
  href: string;
  trackProgress: {
    watched: number;
    total: number;
  };
};

export function continueListeningTitle(title: string): string {
  const trimmed = title.trim();
  return trimmed || "未命名专辑";
}

export function continueListeningProgressText(progress: ContinueListeningCard["trackProgress"]): string {
  return `${progress.watched}/${progress.total} 首`;
}

export function continueListeningProgressLabel(progress: ContinueListeningCard["trackProgress"]): string {
  return `已听 ${progress.watched} 首，共 ${progress.total} 首`;
}

function ListeningCard({ item, eager }: { item: ContinueListeningCard; eager: boolean }) {
  const title = continueListeningTitle(item.title);
  const progress = item.trackProgress;
  return (
    <HoverPrefetchLink href={item.href} className={HORIZONTAL_MEDIA_CARD_CLASS}>
      <RailCover src={continueWatchingPosterSrc(item.posterPath)} title={title} aspect="square" eager={eager} />
      <div un-flex="~ col" un-gap="1.5" un-grow="~" un-min="w-0" un-p="x-3 y-3">
        <RailCardTitle title={title} />
        <div un-flex="~ col" un-gap="1.5" un-p="t-1" un-m="t-auto">
          <p un-text="sm fg-secondary">
            <span un-font="mono">{continueListeningProgressText(progress)}</span>
          </p>
          <RailProgressBar
            watched={progress.watched}
            total={progress.total}
            label={continueListeningProgressLabel(progress)}
          />
        </div>
      </div>
    </HoverPrefetchLink>
  );
}

/** 首页「在听」横滑行；无条目时不渲染。 */
export default function ContinueListeningRail({ items }: { items: readonly ContinueListeningCard[] }) {
  if (items.length === 0) return null;

  return (
    <HorizontalMediaScroller
      title="在听"
      titleId="continue-listening-heading"
      scrollerId="continue-listening-scroller"
      scrollerLabel="在听列表"
      scrollButtonTopClass={HORIZONTAL_MEDIA_SCROLL_BTN_TOP_SQUARE}
      measureKey={items.length}
    >
      {items.map((item, index) => (
        <ListeningCard key={item.albumId} item={item} eager={index === 0} />
      ))}
    </HorizontalMediaScroller>
  );
}
