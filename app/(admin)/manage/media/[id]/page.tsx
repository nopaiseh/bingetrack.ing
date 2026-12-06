import BackToList from "../../BackToList";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth/server";
import { isMediaId } from "@/lib/functions/media-id";
import { readEditableMedia } from "@/lib/admin/read-media";
import { mediaTypes } from "@/lib/admin/media-form";
import { readParent, readImpact, readSiblings, type Sibling } from "@/lib/admin/media-context";
import { readSeriesStructure } from "@/lib/admin/series-structure";
import { readAlbumStructure } from "@/lib/admin/album-structure";
import { MEDIA_TYPE_DEFINITIONS } from "@/lib/media-types";
import MediaForm from "../MediaForm";
import StatusModal from "../../StatusModal";
import SeriesWorkspace from "../series/SeriesWorkspace";
import AlbumWorkspace from "../album/AlbumWorkspace";
import { formatCount } from "../series/shared";

/** 载入完整编辑资料；电视节目走剧集工作台，专辑走曲目工作台，季集／曲目只在结构栏中新增。 */
export default async function EditMediaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; add?: string; n?: string }>;
}) {
  const { db } = await requireOwner();
  const { id } = await params;
  if (!isMediaId(id)) notFound();
  const item = await readEditableMedia(db, id);
  if (!item || !Object.hasOwn(mediaTypes, item.type)) notFound();
  const [parent, impact, siblings, structure, albumStructure] = await Promise.all([
    readParent(db, item.parent_id ?? ""),
    readImpact(db, id, item.type),
    readSiblings(db, item.type, item.parent_id, item.number, item.disc_number),
    readSeriesStructure(db, { id, type: item.type, parent_id: item.parent_id }),
    readAlbumStructure(db, { id, type: item.type, parent_id: item.parent_id }),
  ]);
  const grandparent =
    parent?.type === "tv_season" ? await db.from("tv_seasons").select("series_id").eq("id", parent.id).single() : null;
  if (grandparent?.error) throw new Error("无法读取电视节目资料。");
  const ancestor = grandparent?.data ? await readParent(db, grandparent.data.series_id) : undefined;
  const { saved, add, n } = await searchParams;
  const rootType = ancestor
    ? "tv_show"
    : parent?.type === "album" || item.type === "album" || item.type === "music"
      ? "album"
      : (parent?.type ?? item.type);
  const unit = item.type === "tv_season" ? "季" : item.type === "music" ? "首" : "集";
  /** 渲染前后条目链接；没有相邻条目时保留占位，避免按钮位置跳动。 */
  const siblingLink = (sibling: Sibling | undefined, direction: "previous" | "next") => {
    const label = direction === "previous" ? `上一${unit}` : `下一${unit}`;
    const icon =
      direction === "previous" ? "i-material-symbols-chevron-left-rounded" : "i-material-symbols-chevron-right-rounded";
    const align = direction === "previous" ? "" : "flex-row-reverse text-right";
    if (!sibling)
      return (
        <span
          className={`surface-muted flex min-w-0 items-center gap-2 rounded-2xl border border-white/10 px-4 py-3 text-sm text-neutral-500 opacity-60 ${align}`}
          aria-disabled="true"
        >
          <span className={`${icon} size-5 shrink-0`} aria-hidden="true" />
          没有{label}
        </span>
      );
    return (
      <Link
        href={`/manage/media/${sibling.id}?type=${item.type}`}
        rel={direction === "previous" ? "prev" : "next"}
        className={`surface-panel group flex min-w-0 items-center gap-2 rounded-2xl px-4 py-3 transition-colors hover:bg-white/5 ${align}`}
      >
        <span
          className={`${icon} size-5 shrink-0 text-fg-muted group-hover:text-[var(--accent-hover)]`}
          aria-hidden="true"
        />
        <span un-min="w-0">
          <span un-block="~" un-text="xs fg-muted">
            {label} · {sibling.season != null && `第 ${sibling.season} 季 `}第 {sibling.number} {unit}
          </span>
          <span
            un-block="~"
            un-text="sm white"
            un-font="medium"
            un-truncate="~"
            un-group-hover="text-[var(--accent-hover)]"
          >
            {sibling.title}
          </span>
        </span>
      </Link>
    );
  };
  const season = structure?.seasons.find((entry) => entry.id === structure.expandedSeasonId);
  const facts = albumStructure
    ? item.type === "album"
      ? `${formatCount(albumStructure.trackCount ?? 0)} 首`
      : [`第 ${formatCount(item.number ?? 0)} 首`, item.release_date].filter(Boolean).join(" · ")
    : !structure
      ? null
      : item.type === "tv_show"
        ? `${formatCount(structure.seasons.length)} 季 · ${formatCount(structure.totalEpisodes)} 集`
        : item.type === "tv_season"
          ? `第 ${item.number} 季 · ${formatCount(season?.episodeCount ?? 0)} 集`
          : [season && `第 ${season.number} 季`, `第 ${formatCount(item.number ?? 0)} 集`, item.release_date]
              .filter(Boolean)
              .join(" · ");
  const publicLink =
    item.type === "movie"
      ? { href: `/movies/${id}`, label: "公开页面" }
      : item.type === "tv_show"
        ? { href: `/shows/${id}`, label: "公开页面" }
        : item.type === "tv_season" && parent
          ? { href: `/shows/${parent.id}/seasons/${id}`, label: "公开季页面" }
          : item.type === "tv_episode" && parent && ancestor
            ? { href: `/shows/${ancestor.id}/seasons/${parent.id}`, label: "公开季页面" }
            : item.type === "album"
              ? { href: `/albums/${id}`, label: "公开页面" }
              : item.type === "music"
                ? { href: `/music/${id}`, label: "公开歌曲页面" }
                : item.type === "book" && MEDIA_TYPE_DEFINITIONS.book.enabled
                  ? { href: `/books/${id}`, label: "公开页面" }
                  : null;
  const header = (
    <nav aria-label="面包屑">
      <ol un-flex="~ wrap" un-items="center" un-gap="1.5" un-text="sm fg-secondary">
        <li>内容</li>
        <li aria-hidden="true">/</li>
        <li>
          <BackToList category={rootType} label={mediaTypes[rootType as keyof typeof mediaTypes]} className="" />
        </li>
        {ancestor && (
          <>
            <li aria-hidden="true">/</li>
            <li>
              <Link href={`/manage/media/${ancestor.id}?type=tv_show`} un-break="words" un-hover="text-fg">
                {ancestor.name}
              </Link>
            </li>
          </>
        )}
        {parent && (
          <>
            <li aria-hidden="true">/</li>
            <li>
              <Link href={`/manage/media/${parent.id}?type=${parent.type}`} un-break="words" un-hover="text-fg">
                {parent.name}
              </Link>
            </li>
          </>
        )}
        <li aria-hidden="true">/</li>
        <li>编辑{mediaTypes[item.type]}</li>
      </ol>
    </nav>
  );
  const body = (
    <>
      {(siblings.previous || siblings.next) && (
        <nav aria-label={`相邻${mediaTypes[item.type as keyof typeof mediaTypes]}`} un-grid="~ cols-2" un-gap="3">
          {siblingLink(siblings.previous, "previous")}
          {siblingLink(siblings.next, "next")}
        </nav>
      )}
      {saved === "1" && <StatusModal key={n} message="保存成功，公开页面缓存已更新。" />}
      <MediaForm
        key={JSON.stringify(item)}
        item={item}
        parent={parent}
        ancestorName={ancestor?.name}
        impact={impact}
        publicHref={publicLink?.href}
        publicLabel={publicLink?.label}
        meta={item.type === "movie" ? null : facts}
      />
    </>
  );

  if (albumStructure && (item.type === "album" || item.type === "music")) {
    return (
      <div className="admin-edit-page">
        <AlbumWorkspace
          structure={albumStructure}
          current={{ type: item.type, id }}
          header={header}
          initialAdd={add === "track" || add === "music"}
        >
          {body}
        </AlbumWorkspace>
      </div>
    );
  }

  if (!structure || item.type === "movie")
    return (
      <section className="admin-edit-page" un-space="y-6">
        {header}
        {body}
      </section>
    );
  return (
    <div className="admin-edit-page">
      <SeriesWorkspace
        structure={structure}
        current={{ type: item.type as "tv_show" | "tv_season" | "tv_episode", id }}
        header={header}
        initialAdd={add === "season" || add === "episode" ? add : undefined}
      >
        {body}
      </SeriesWorkspace>
    </div>
  );
}
