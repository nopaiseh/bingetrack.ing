import type { MediaCard } from "@/lib/types";
import MediaRatingBadge from "./MediaRatingBadge";

/** 与 MediaCardBody 类型芯片同一套样式（音乐卡片方案 A）。 */
export const MUSIC_GENRE_CHIP_CLASS =
  "inline-flex min-h-5 shrink items-center truncate rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-xs font-medium tracking-wide text-fg-secondary transition-all duration-300 group-hover:border-[var(--accent-border)] group-hover:bg-[var(--accent-soft)] group-hover:text-fg";

export function musicCardYear(item: Pick<MediaCard, "date" | "release_year">): string {
  if (item.date) return item.date.substring(0, 4);
  if (item.release_year) return String(item.release_year).slice(0, 4);
  return "未知";
}

/** 类型优先，再补一个语言，卡片上最多三个标签（与影视 MediaCardBody 一致）。 */
export function musicCardGenreTags(item: Pick<MediaCard, "genres" | "languages">): string[] {
  return [...(item.genres ?? []).slice(0, 3), ...(item.languages ?? []).slice(0, 1)].slice(0, 3);
}

/** 搜索页与 /albums 横向行共用的音乐卡正文：标题、艺人、年+评分、类型／语言行。 */
export default function MusicCardBody({
  item,
  headingLevel = 3,
  /** 无艺人时显示「—」（目录行）；搜索页无艺人则不占行。 */
  artistFallback = "omit",
}: {
  item: MediaCard;
  headingLevel?: 2 | 3;
  artistFallback?: "omit" | "dash";
}) {
  const Title = headingLevel === 2 ? "h2" : "h3";
  const title = item.title.trim() || "未命名";
  const artist = (item.artists ?? []).map((name) => name.trim()).find(Boolean) ?? null;
  const tags = musicCardGenreTags(item);

  return (
    <div un-flex="~ col" un-gap="1.5" un-grow="~" un-min="w-0" un-p="x-3 y-2.5">
      <Title
        className="font-display line-clamp-2 min-h-10 text-sm font-bold leading-5 text-white transition-colors duration-300 group-hover:text-[var(--accent-hover)]"
        title={title}
      >
        {title}
      </Title>
      {artist ? (
        <p un-text="xs fg-muted" un-truncate="~" title={artist}>
          {artist}
        </p>
      ) : artistFallback === "dash" ? (
        <p un-text="xs fg-subtle" un-truncate="~">
          —
        </p>
      ) : null}
      <div un-flex="~" un-items="center" un-justify="between" un-gap="1.5" un-min="w-0" un-text="xs">
        <span un-shrink="0" un-text="fg-secondary" un-font="medium" un-whitespace="nowrap">
          {musicCardYear(item)}
        </span>
        <MediaRatingBadge rating={item.rating} size="sm" showTier={item.rating != null} />
      </div>
      <div
        un-flex="~"
        un-items="center"
        un-gap="1.5"
        un-overflow="hidden"
        un-w="full"
        un-min="h-6"
        aria-label={tags.length ? `类型与语言：${tags.join("、")}` : undefined}
      >
        {tags.map((tag, index) => (
          <span key={`${tag}-${index}`} title={tag} className={MUSIC_GENRE_CHIP_CLASS}>
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}
