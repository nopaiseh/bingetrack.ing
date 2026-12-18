import type { MediaCard } from "@/lib/types";
import MediaCardMeta from "./MediaCardMeta";

/** 类型优先，再补一个语言，卡片上最多三个标签。 */
export function mediaCardTags(item: Pick<MediaCard, "genres" | "languages">): string[] {
  return [...(item.genres ?? []).slice(0, 3), ...(item.languages ?? []).slice(0, 1)].slice(0, 3);
}

/** 图书作者名按 credit_order 拼接；空则不显示作者行。 */
export function mediaCardAuthorsLine(authors: readonly string[] | null | undefined): string | null {
  const names = (authors ?? []).map((name) => name.trim()).filter(Boolean);
  return names.length > 0 ? names.join("、") : null;
}

/** 电影／图书取上映年；剧集保留跨年区间，并把连字符收成短横。 */
function mediaCardYear(item: MediaCard, dbType: "movie" | "tv_show" | "book"): string {
  if (dbType === "tv_show") {
    return String(item.release_year || (item.date ? item.date.substring(0, 4) : "未知")).replace(/\s*-\s*/g, "–");
  }
  return item.date ? item.date.substring(0, 4) : "未知";
}

/** 卡片标题、年份、评分和标签。标题固定两行高，短标题也不会把同一行的卡片挤矮。图书在标题下显示作者行。 */
export default function MediaCardBody({
  item,
  dbType,
  headingLevel = 3,
}: {
  item: MediaCard;
  /** 年份口径：剧集用跨年区间；图书另显示 authors。 */
  dbType: "movie" | "tv_show" | "book";
  /** 搜索页在 h1 下用 h2；目录行在行标题 h2 下保持 h3。 */
  headingLevel?: 2 | 3;
}) {
  const tags = mediaCardTags(item);
  const Title = headingLevel === 2 ? "h2" : "h3";
  const authorsLine = dbType === "book" ? mediaCardAuthorsLine(item.authors) : null;

  return (
    <div un-flex="~ col" un-gap="1.5" un-grow="~" un-min="w-0" un-p="x-3 y-2.5">
      <Title
        className="font-display line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-white transition-colors duration-300 group-hover:text-[var(--accent-hover)]"
        title={item.title}
      >
        {item.title}
      </Title>
      {authorsLine ? (
        <p un-text="xs fg-muted" un-truncate="~" title={authorsLine}>
          {authorsLine}
        </p>
      ) : null}

      <MediaCardMeta year={mediaCardYear(item, dbType)} rating={item.rating} tags={tags} />
    </div>
  );
}
