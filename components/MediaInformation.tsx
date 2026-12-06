import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import MediaBackLink, { DefaultMediaBackLink } from "./MediaBackLink";
import { Media, SeasonInfo } from "@/lib/types";
import { formatRuntime } from "@/lib/format-runtime";
import { isUpcomingDate } from "@/lib/upcoming";
import SearchTag from "./SearchTag";
import { ratingTierLabel } from "./MediaRatingBadge";
import SeasonRow from "./SeasonRow";
import SectionHeader from "./SectionHeader";
import ClampedCopy from "./ClampedCopy";
import LetterTile from "./LetterTile";
import { resolveWatchStatus, WATCH_STATUSES } from "./watch-status";
import { alternateTitleLabel } from "@/lib/alternate-title-label";
import { normalizeToPublicMediaType, publicMediaTypeLabel } from "@/lib/media-types";

/** 页头时长写成「2 小时 45 分」，和事实区的完整分钟写法分开。 */
function heroRuntime(runtime: number | null | undefined): string | null {
  return formatRuntime(runtime)?.replaceAll("分钟", "分") ?? null;
}

/** 元信息行里的年份。完整日期只取年；剧集的年份区间保留短横。 */
function releaseYearLabel(media: Media, releaseDateLabel?: string): string {
  if (releaseDateLabel && /^\d{4}/.test(releaseDateLabel) && !/^\d{4}-\d{2}-\d{2}/.test(releaseDateLabel)) {
    return releaseDateLabel.replace(/\s*-\s*/g, "–");
  }
  const year = String(media.release_year || media.date || "").match(/\d{4}/)?.[0] ?? "";
  return year;
}

/** 事实格里的上映日：有完整日期就用日期，否则用调用方传入的区间。 */
function releaseFact(media: Media, releaseDateLabel?: string): string {
  if (releaseDateLabel?.trim()) return releaseDateLabel.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(media.date)) return media.date.slice(0, 10);
  return releaseYearLabel(media, releaseDateLabel) || "—";
}

/** 海报。没有封面时用标题首字，不依赖后端的主色字段。 */
function MediaPoster({ media }: { media: Media }) {
  return (
    <div
      data-poster
      un-relative="~"
      un-overflow="hidden"
      un-aspect="2/3"
      un-w="full"
      un-rounded="xl"
      un-shadow="[0_12px_30px_-16px_rgba(0,0,0,0.8)]"
    >
      {media.cover_url ? (
        <Image
          src={media.cover_url}
          alt=""
          fill
          sizes="(max-width: 639px) 64px, 96px"
          un-object="cover"
          preload
          fetchPriority="high"
        />
      ) : (
        <LetterTile title={media.title} decorative />
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="card-pad" un-bg="[var(--surface-panel)]">
      <dt un-text="sm fg-muted">{label}</dt>
      <dd un-flex="~" un-items="center" un-min="h-11" un-m="t-1" un-text="sm fg" un-leading="5">
        {children}
      </dd>
    </div>
  );
}

function SideRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div un-grid="~ cols-[3.5rem_minmax(0,1fr)]" un-items="start" un-gap="3">
      <dt un-p="t-2" un-text="sm fg-muted">
        {label}
      </dt>
      <dd un-flex="~ wrap" un-gap="2" un-min="w-0">
        {children}
      </dd>
    </div>
  );
}

/** 演员名链到人物搜索；角色只作说明，不进链接的查询词。 */
function castHref(name: string) {
  return `/search?${new URLSearchParams({ q: name, creditRole: "actor" }).toString()}`;
}

function directorHref(name: string) {
  return `/search?${new URLSearchParams({ q: name, creditRole: "director" }).toString()}`;
}

/** 窄屏先露四位，其余用复选框展开，不用脚本；宽屏全部展示。 */
function CastRoster({ media }: { media: Media }) {
  const casts = media.casts ?? [];
  if (casts.length === 0) return <p un-text="sm fg-muted">-</p>;

  return (
    <div className="cast-roster">
      <ul className="card-gap" un-grid="~ cols-1" un-sm="grid-cols-2" un-lg="grid-cols-4">
        {casts.map(
          /* 一张演员卡片：首字头像、姓名，有角色时附注饰演。 */ (name, index) => {
            const character = media.characters?.[index];
            return (
              <li key={`${name}-${index}`} className="cast-card" un-min="w-0">
                <Link
                  href={castHref(name)}
                  className="surface-panel"
                  un-flex="~"
                  un-items="center"
                  un-gap="3"
                  un-min="h-11"
                  un-p="x-3 y-2.5"
                  un-rounded="2xl"
                  un-transition="colors"
                  un-hover="bg-[var(--surface-3)]"
                >
                  <LetterTile title={name} avatar />
                  <span un-min="w-0">
                    <span un-block="~" un-text="sm fg" un-font="semibold" un-truncate="~">
                      {character ? `${name} ` : name}
                    </span>
                    {character ? (
                      <span un-block="~" un-text="sm fg-muted" un-truncate="~">
                        饰 {character}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            );
          },
        )}
      </ul>
      {casts.length > 4 ? (
        <div className="cast-more-toggle" un-m="t-3" un-sm="mt-0">
          <input id="cast-more" type="checkbox" className="cast-more" un-sr-only="~" />
          <label
            htmlFor="cast-more"
            un-inline-flex="~"
            un-items="center"
            un-min="h-10"
            un-text="sm [var(--accent-hover)]"
            un-font="medium"
            un-cursor="pointer"
          >
            <span className="cast-more-closed">查看全部 {casts.length} 位</span>
            <span className="cast-more-open">收起</span>
          </label>
        </div>
      ) : null}
    </div>
  );
}

/** 组合页头、事实、简介、演员和季列表。页头与搜索页同一套标题，左侧是小海报或首字块。 */
export default function MediaInformation({
  media,
  seasons,
  relatedContent,
  releaseDateLabel,
  displayStatus,
}: {
  media: Media;
  seasons: SeasonInfo[] | null;
  relatedContent?: ReactNode;
  releaseDateLabel?: string;
  displayStatus?: string;
}) {
  const yearLabel = releaseYearLabel(media, releaseDateLabel);
  const runtimeLabel = heroRuntime(media.runtime);
  const publicType = normalizeToPublicMediaType(media.type);
  if (!publicType) throw new Error(`Unknown media type for detail: ${media.type ?? "(empty)"}`);
  const typeLabel = publicMediaTypeLabel(publicType);
  const status = displayStatus ?? media.status;
  const statusConfig = resolveWatchStatus(status) ?? WATCH_STATUSES.want_to_watch;
  // 与搜索卡一致：已看、在看优先；还没看且日期在今天或之后，用即将上映代替想看。
  const upcoming = statusConfig.id !== "watched" && statusConfig.id !== "watching" && isUpcomingDate(media.date);
  const score = media.rating == null ? null : Number(media.rating).toFixed(1);
  const tier = ratingTierLabel(media.rating);
  const alternate = media.alternate_title && media.alternate_title !== media.title ? media.alternate_title : null;
  const altLabel = alternateTitleLabel({ languages: media.languages, regions: media.regions });
  const metaItems = [
    yearLabel ? (
      <span key="year" un-text="fg-secondary" un-font="mono">
        {yearLabel}
      </span>
    ) : null,
    <span key="type">{typeLabel}</span>,
    runtimeLabel ? <span key="runtime">{runtimeLabel}</span> : null,
    upcoming ? (
      <span
        key="upcoming"
        un-inline-flex="~"
        un-items="center"
        un-p="x-2.5 y-0.5"
        un-text="[var(--accent-hover)]"
        un-font="medium"
        un-bg="[var(--accent-soft)]"
        un-border="~ [var(--accent-border)]"
        un-rounded="full"
        aria-label="即将上映"
      >
        即将上映
      </span>
    ) : (
      <span key="status" className={`font-medium ${statusConfig.textClass}`}>
        {statusConfig.label}
      </span>
    ),
  ].filter((item) => item != null);

  return (
    <>
      <header
        className="page-top"
        un-container="~"
        un-max="w-7xl"
        un-p="x-4 b-8"
        un-m="x-auto"
        un-sm="px-6"
        un-lg="px-8"
      >
        <Suspense fallback={<DefaultMediaBackLink type={publicType} />}>
          <MediaBackLink type={publicType} />
        </Suspense>

        <div un-flex="~" un-items="start" un-gap="4" un-sm="gap-5">
          <div un-shrink="0" un-w="16" un-sm="w-24">
            <MediaPoster media={media} />
          </div>
          <div un-flex="1" un-min="w-0">
            <h1 un-text="balance 3xl fg" un-font="semibold" un-tracking="tight" un-break="words" un-sm="text-4xl">
              {media.title}
            </h1>
            {alternate ? (
              <p un-m="t-1" un-text="sm fg-secondary">
                <span un-text="fg-muted">{altLabel}</span> {alternate}
              </p>
            ) : null}
            <p un-flex="~ wrap" un-items="center" un-gap="x-2 y-1" un-m="t-2" un-text="sm fg-muted">
              {metaItems.flatMap((item, index) =>
                index === 0
                  ? [item]
                  : [
                      <span key={`dot-${index}`} aria-hidden="true" un-text="fg-subtle">
                        ·
                      </span>,
                      item,
                    ],
              )}
            </p>
          </div>
        </div>
      </header>

      <div className="page-bottom" un-container="~" un-max="w-7xl" un-p="x-4" un-m="x-auto" un-sm="px-6" un-lg="px-8">
        <dl
          un-grid="~ cols-2"
          un-gap="px"
          un-overflow="hidden"
          un-bg="[var(--border)]"
          un-border="~ [var(--border)]"
          un-rounded="2xl"
          un-sm="grid-cols-4"
        >
          <Fact label="上映">
            <span un-font="mono">{releaseFact(media, releaseDateLabel)}</span>
          </Fact>
          <Fact label="导演">
            {media.directors && media.directors.length > 0 ? (
              <span un-flex="wrap" un-inline-flex="~" un-items="center" un-gap="x-1">
                {media.directors.map(
                  /* 导演名可以搜到此人的作品；扩大点击区域，字重与颜色不变。 */ (name, index) => (
                    <span key={name} un-inline-flex="~" un-items="center">
                      {index > 0 ? "、" : ""}
                      <Link
                        href={directorHref(name)}
                        un-inline-flex="~"
                        un-items="center"
                        un-min="h-11 w-6"
                        un-underline-offset="4"
                        un-hover="text-[var(--accent-hover)] underline"
                      >
                        {name}
                      </Link>
                    </span>
                  ),
                )}
              </span>
            ) : (
              "—"
            )}
          </Fact>
          <Fact label="地区 / 语言">{[...(media.regions ?? []), ...(media.languages ?? [])].join(" · ") || "—"}</Fact>
          <Fact label="我的评分">
            {score == null ? (
              <span un-text="fg-secondary">未评分</span>
            ) : (
              <span un-inline-flex="~" un-items="baseline" un-gap="2">
                <span un-text="sm" un-font="mono">
                  {score}
                </span>
                {tier ? <span un-text="sm fg-muted">{tier}</span> : null}
              </span>
            )}
          </Fact>
        </dl>

        <div
          className="section-top"
          un-grid="~"
          un-items="start"
          un-gap="8"
          un-lg="grid-cols-[minmax(0,1fr)_18rem] gap-10"
        >
          <section>
            <SectionHeader title="剧情简介" />
            <ClampedCopy
              text={media.summary || "暂无简介。"}
              persistClamp
              expandLabel="展开全文 ↓"
              collapseLabel="收起全文 ↑"
            />
          </section>

          <aside className="surface-panel card-pad" un-rounded="2xl">
            <dl un-space="y-4">
              {media.series && media.series.length > 0 ? (
                <SideRow label="系列">
                  {media.series.map((name) => (
                    <SearchTag key={name} label={name} category="series" />
                  ))}
                </SideRow>
              ) : null}
              <SideRow label="类型">
                {media.genres?.length ? (
                  media.genres.map((name) => <SearchTag key={name} label={name} category="genre" />)
                ) : (
                  <span un-p="t-2" un-text="sm fg-muted">
                    —
                  </span>
                )}
              </SideRow>
              <SideRow label="地区">
                {media.regions?.length ? (
                  media.regions.map((name) => <SearchTag key={name} label={name} category="region" />)
                ) : (
                  <span un-p="t-2" un-text="sm fg-muted">
                    —
                  </span>
                )}
              </SideRow>
              <SideRow label="语言">
                {media.languages?.length ? (
                  media.languages.map((name) => <SearchTag key={name} label={name} category="language" />)
                ) : (
                  <span un-p="t-2" un-text="sm fg-muted">
                    —
                  </span>
                )}
              </SideRow>
              <SideRow label={altLabel}>
                <span un-p="t-2" un-text="sm fg">
                  {media.alternate_title?.trim() || media.title}
                </span>
              </SideRow>
            </dl>
          </aside>
        </div>

        <section className="section-top" aria-label="演员">
          <SectionHeader title="演员" meta={(media.casts?.length ?? 0) > 0 ? media.casts?.length : undefined} />
          <CastRoster media={media} />
        </section>

        {seasons ? <SeasonRow seriesId={media.id} seasons={seasons} /> : null}
        {relatedContent ? (
          <div className="section-top" un-empty="hidden">
            {relatedContent}
          </div>
        ) : null}
      </div>
    </>
  );
}
