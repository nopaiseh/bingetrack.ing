import Image from "next/image";
import Link from "next/link";
import LetterTile from "@/components/LetterTile";
import { roleLabel, type RelatedMedia } from "@/lib/admin/credits";

/** 关联作品按年表逐行排列：年份、封面、标题与所属节目、角色。同一年的连续作品只在第一行显示年份。
 * 演员没填角色名时显示「未填角色」，方便在这里发现缺漏；showRoles 只在人物兼任多种职务时开启，避免每行重复「演员」。 */
export default function FilmographyRow({
  media,
  roles = [],
  characters = [],
  showYear,
  showRoles,
}: {
  media: RelatedMedia;
  roles?: string[];
  characters?: string[];
  showYear: boolean;
  showRoles?: boolean;
}) {
  const context = media.tv_seasons
    ? `${media.tv_seasons.parent?.title ?? "未知电视节目"} · 第 ${media.tv_seasons.season_number} 季`
    : media.tv_episodes
      ? `${media.tv_episodes.parent?.series?.title ?? "未知电视节目"} · 第 ${media.tv_episodes.parent?.season_number ?? "?"} 季 · 第 ${media.tv_episodes.episode_number} 集`
      : null;
  const character =
    characters.length > 0 ? (
      <span un-text="fg-secondary">饰 {characters.join("、")}</span>
    ) : roles.includes("actor") ? (
      <span className="surface-muted" un-p="x-2.5 y-0.5" un-text="xs fg-muted" un-border="~ white/10" un-rounded="full">
        未填角色
      </span>
    ) : null;
  const roleText =
    showRoles && roles.length > 0 ? <span un-text="xs fg-muted">{roles.map(roleLabel).join("、")}</span> : null;
  return (
    <li
      className="group"
      un-grid="~ cols-[3rem_2rem_minmax(0,1fr)]"
      un-relative="~"
      un-items="center"
      un-gap="x-4"
      un-p="x-4 y-3"
      un-transition="colors"
      un-sm="grid-cols-[3.5rem_2rem_minmax(0,1fr)_minmax(0,14rem)] px-5"
      un-hover="bg-white/5"
    >
      <span un-text="base white" un-font="mono" title={media.release_date ?? undefined}>
        {showYear ? (media.release_date?.slice(0, 4) ?? "—") : ""}
      </span>
      {media.cover_url ? (
        <Image
          src={media.cover_url}
          alt=""
          width={32}
          height={48}
          un-object="cover"
          un-w="8"
          un-h="12"
          un-rounded="~"
        />
      ) : (
        <span un-relative="~" un-overflow="hidden" un-w="8" un-h="12" un-rounded="~">
          <LetterTile title={media.title} decorative />
        </span>
      )}
      <div un-min="w-0">
        <Link
          href={`/manage/media/${media.id}`}
          un-block="~"
          un-text="white"
          un-font="medium"
          un-break="words"
          un-transition="colors"
          un-after="absolute inset-0"
          un-group-hover="text-[var(--accent-hover)]"
        >
          {media.title}
        </Link>
        {(media.alternate_title || context) && (
          <p un-text="xs fg-muted" un-break="words">
            {[media.alternate_title, context].filter(Boolean).join(" · ")}
          </p>
        )}
        {(character || roleText) && (
          <p un-flex="~ wrap" un-items="center" un-gap="2" un-m="t-1" un-text="sm" un-sm="hidden">
            {roleText}
            {character}
          </p>
        )}
      </div>
      <p
        un-hidden="~"
        un-flex="col"
        un-items="end"
        un-gap="1"
        un-min="w-0"
        un-text="right sm"
        un-break="words"
        un-sm="flex"
      >
        {roleText}
        {character}
      </p>
    </li>
  );
}
