import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import LetterTile from "@/components/LetterTile";
import { roleLabel, type RelatedMedia } from "@/lib/admin/credits";
import { mediaTypes } from "@/lib/admin/media-form";
import { formatRuntime } from "@/lib/format-runtime";

/** 电视节目与季的日期是首播（最早一集），电影是上映，单集是播出。 */
const dateLabels: Record<string, string> = { movie: "上映", tv_show: "首播", tv_season: "首播", tv_episode: "播出" };

/** 系列作品卡片：左侧封面、标题与所属节目，右侧日期与片长，下方放排序与移除操作。 */
export default function RelatedWork({
  media,
  roles,
  characters,
  children,
}: {
  media: RelatedMedia;
  roles?: string[];
  characters?: string[];
  children?: ReactNode;
}) {
  const context = media.tv_seasons
    ? `${media.tv_seasons.parent?.title ?? "未知电视节目"} · 第 ${media.tv_seasons.season_number} 季`
    : media.tv_episodes
      ? `${media.tv_episodes.parent?.series?.title ?? "未知电视节目"} · 第 ${media.tv_episodes.parent?.season_number ?? "?"} 季 · 第 ${media.tv_episodes.episode_number} 集`
      : null;
  const meta = [(mediaTypes as Record<string, string>)[media.type] ?? media.type, context].filter(Boolean);
  const runtime = formatRuntime(media.runtime == null ? null : Number(media.runtime));
  return (
    <article className="surface-panel" un-p="4" un-space="y-3" un-rounded="2xl">
      <div un-flex="~" un-items="start" un-gap="4" un-min="w-0">
        {media.cover_url ? (
          <Image
            src={media.cover_url}
            alt=""
            width={44}
            height={66}
            un-shrink="0"
            un-object="cover"
            un-w="11"
            un-h="16"
            un-rounded="md"
          />
        ) : (
          <span un-relative="~" un-shrink="0" un-overflow="hidden" un-w="11" un-h="16" un-rounded="md">
            <LetterTile title={media.title} decorative />
          </span>
        )}
        <div un-flex="1" un-min="w-0">
          <Link
            href={`/manage/media/${media.id}`}
            un-block="~"
            un-text="white"
            un-font="medium"
            un-break="words"
            un-hover="text-[var(--accent-hover)]"
          >
            {media.title} →
          </Link>
          {media.alternate_title && (
            <p un-text="xs fg-muted" un-break="words">
              {media.alternate_title}
            </p>
          )}
          {meta.length > 0 && (
            <p un-m="t-1" un-text="sm fg-muted">
              {meta.join(" · ")}
            </p>
          )}
          {roles && roles.length > 0 && (
            <p un-flex="~ wrap" un-items="center" un-gap="2" un-m="t-2" un-text="sm fg-secondary">
              <span un-p="x-2.5 y-0.5" un-text="xs" un-border="~ white/10" un-rounded="full">
                {roles.map(roleLabel).join("、")}
              </span>
              {characters && characters.length > 0 && <span un-text="fg-muted">饰 {characters.join("、")}</span>}
            </p>
          )}
        </div>
        <dl un-shrink="0" un-text="right">
          <dt className="text-neutral-500" un-text="xs">
            {dateLabels[media.type] ?? "日期"}
          </dt>
          <dd className={`font-mono text-sm ${media.release_date ? "text-neutral-200" : "text-neutral-500"}`}>
            {media.release_date ?? "待定"}
          </dd>
          {runtime && (
            <dd un-m="t-1" un-text="xs fg-muted" un-font="mono">
              {runtime}
            </dd>
          )}
        </dl>
      </div>
      {children}
    </article>
  );
}
