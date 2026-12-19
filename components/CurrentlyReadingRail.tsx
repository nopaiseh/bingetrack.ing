"use client";

import HoverPrefetchLink from "@/components/HoverPrefetchLink";
import HorizontalMediaScroller, {
  HORIZONTAL_MEDIA_CARD_CLASS,
  HORIZONTAL_MEDIA_SCROLL_BTN_TOP_POSTER,
} from "@/components/HorizontalMediaScroller";
import { continueWatchingPosterSrc } from "@/components/ContinueWatchingRail";
import { RailCardTitle, RailCover } from "@/components/ContinueRailShared";

/** 首页「在读」卡片。无页数进度。 */
export type CurrentlyReadingCard = {
  bookId: string;
  title: string;
  posterPath: string | null;
  href: string;
  authors: string[];
};

export function currentlyReadingTitle(title: string): string {
  const trimmed = title.trim();
  return trimmed || "未命名图书";
}

export function currentlyReadingAuthorsLine(authors: readonly string[]): string | null {
  const names = authors.map((name) => name.trim()).filter(Boolean);
  return names.length > 0 ? names.join("、") : null;
}

function ReadingCard({ item, eager }: { item: CurrentlyReadingCard; eager: boolean }) {
  const title = currentlyReadingTitle(item.title);
  const authors = currentlyReadingAuthorsLine(item.authors);
  return (
    <HoverPrefetchLink href={item.href} className={HORIZONTAL_MEDIA_CARD_CLASS}>
      <RailCover src={continueWatchingPosterSrc(item.posterPath)} title={title} aspect="2/3" eager={eager} />
      <div un-flex="~ col" un-gap="1.5" un-grow="~" un-min="w-0" un-p="x-3 y-3">
        <RailCardTitle title={title} />
        {authors ? (
          <p un-text="sm fg-secondary" un-leading="5" un-line-clamp="2" title={authors}>
            {authors}
          </p>
        ) : null}
      </div>
    </HoverPrefetchLink>
  );
}

/** 横向在读图书轨。没有在读条目时整段不渲染。 */
export default function CurrentlyReadingRail({ items }: { items: readonly CurrentlyReadingCard[] }) {
  if (items.length === 0) return null;

  return (
    <HorizontalMediaScroller
      title="在读"
      titleId="currently-reading-heading"
      scrollerId="currently-reading-scroller"
      scrollerLabel="在读列表"
      scrollButtonTopClass={HORIZONTAL_MEDIA_SCROLL_BTN_TOP_POSTER}
      measureKey={items.length}
    >
      {items.map((item, index) => (
        <ReadingCard key={item.bookId} item={item} eager={index === 0} />
      ))}
    </HorizontalMediaScroller>
  );
}
