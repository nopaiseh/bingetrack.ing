import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import MediaBackLink, { DefaultMediaBackLink } from "@/components/MediaBackLink";
import ClampedCopy from "@/components/ClampedCopy";
import LetterTile from "@/components/LetterTile";
import ReadStatusSegment from "@/components/ReadStatusSegment";
import SearchTag from "@/components/SearchTag";
import SectionHeader from "@/components/SectionHeader";
import { ratingTierLabel } from "@/components/MediaRatingBadge";
import type { Media } from "@/lib/types";

function BookPoster({ title, coverUrl }: { title: string; coverUrl: string }) {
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
      {coverUrl ? (
        <Image
          src={coverUrl}
          alt=""
          fill
          sizes="(max-width: 639px) 64px, 96px"
          un-object="cover"
          preload
          fetchPriority="high"
        />
      ) : (
        <LetterTile title={title} decorative />
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="card-pad" un-bg="[var(--surface-panel)]">
      <dt un-text="sm fg-muted">{label}</dt>
      <dd un-m="t-1" un-text="sm fg">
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

function authorHref(name: string) {
  return `/search?${new URLSearchParams({ q: name, creditRole: "author" }).toString()}`;
}

/** 图书详情：封面／首字块、三态阅读状态、作者／出版社／页数等字段；无进度条。 */
export default function BookInformation({
  media,
  publisher,
  pageCount,
  relatedContent,
}: {
  media: Media;
  publisher?: string | null;
  pageCount?: number | null;
  /** 同系列相关作品等异步区块，放在简介与侧栏下方。 */
  relatedContent?: ReactNode;
}) {
  const year = String(media.release_year || media.date || "").match(/\d{4}/)?.[0] ?? "";
  const score = media.rating == null ? null : Number(media.rating).toFixed(1);
  const tier = ratingTierLabel(media.rating);
  const alternate = media.alternate_title && media.alternate_title !== media.title ? media.alternate_title : null;
  const authors = (media.authors ?? []).filter(Boolean);
  const publisherLabel = publisher?.trim() || null;
  const pages = pageCount != null && pageCount > 0 ? pageCount : null;

  const metaItems = [
    authors.length > 0 ? (
      <span key="authors" un-flex="wrap" un-inline-flex="~" un-gap="x-1">
        {authors.map((name, index) => (
          <span key={`${name}-${index}`}>
            {index > 0 ? "、" : ""}
            <Link href={authorHref(name)} un-underline-offset="4" un-hover="text-[var(--accent-hover)] underline">
              {name}
            </Link>
          </span>
        ))}
      </span>
    ) : null,
    year ? (
      <span key="year" un-text="fg-secondary" un-font="mono">
        {year}
      </span>
    ) : null,
    publisherLabel ? <span key="publisher">{publisherLabel}</span> : null,
    pages != null ? (
      <span key="pages" un-font="mono">
        {pages} 页
      </span>
    ) : null,
    <span key="type">图书</span>,
  ].filter((item) => item != null);

  const factItems = [
    year || media.date ? (
      <Fact key="date" label="出版">
        <span un-font="mono">{/^\d{4}-\d{2}-\d{2}/.test(media.date) ? media.date.slice(0, 10) : year || "—"}</span>
      </Fact>
    ) : null,
    authors.length > 0 ? (
      <Fact key="authors" label="作者">
        <span un-flex="wrap" un-inline-flex="~" un-gap="x-1">
          {authors.map((name, index) => (
            <span key={`${name}-${index}`}>
              {index > 0 ? "、" : ""}
              <Link href={authorHref(name)} un-underline-offset="4" un-hover="text-[var(--accent-hover)] underline">
                {name}
              </Link>
            </span>
          ))}
        </span>
      </Fact>
    ) : null,
    publisherLabel ? (
      <Fact key="publisher" label="出版社">
        {publisherLabel}
      </Fact>
    ) : null,
    pages != null ? (
      <Fact key="pages" label="页数">
        <span un-font="mono">{pages}</span>
      </Fact>
    ) : null,
    <Fact key="rating" label="我的评分">
      {score == null ? (
        <span un-text="fg-secondary">未评分</span>
      ) : (
        <span un-inline-flex="~" un-items="baseline" un-gap="2">
          <span un-text="base" un-font="mono">
            {score}
          </span>
          {tier ? <span un-text="sm fg-muted">{tier}</span> : null}
        </span>
      )}
    </Fact>,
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
        <Suspense fallback={<DefaultMediaBackLink type="books" />}>
          <MediaBackLink type="books" />
        </Suspense>

        <div un-flex="~" un-items="start" un-gap="4" un-sm="gap-5">
          <div un-shrink="0" un-w="16" un-sm="w-24">
            <BookPoster title={media.title} coverUrl={media.cover_url} />
          </div>
          <div un-flex="1" un-min="w-0">
            <h1 un-text="balance 3xl fg" un-font="semibold" un-tracking="tight" un-break="words" un-sm="text-4xl">
              {media.title}
            </h1>
            {alternate ? (
              <p un-m="t-1" un-text="sm fg-secondary">
                {alternate}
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
            <div un-m="t-4">
              <ReadStatusSegment status={media.status} />
            </div>
          </div>
        </div>
      </header>

      <div className="page-bottom" un-container="~" un-max="w-7xl" un-p="x-4" un-m="x-auto" un-sm="px-6" un-lg="px-8">
        {factItems.length > 0 ? (
          <dl
            className={`grid gap-px overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--border)] ${
              factItems.length >= 5
                ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
                : factItems.length === 4
                  ? "grid-cols-2 sm:grid-cols-4"
                  : "grid-cols-2 sm:grid-cols-3"
            }`}
          >
            {factItems}
          </dl>
        ) : null}

        <div
          className="section-top"
          un-grid="~"
          un-items="start"
          un-gap="8"
          un-lg="grid-cols-[minmax(0,1fr)_18rem] gap-10"
        >
          <section>
            <SectionHeader title="简介" />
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
              {media.genres?.length ? (
                <SideRow label="类型">
                  {media.genres.map((name) => (
                    <SearchTag key={name} label={name} category="genre" />
                  ))}
                </SideRow>
              ) : null}
              {media.languages?.length ? (
                <SideRow label="语言">
                  {media.languages.map((name) => (
                    <SearchTag key={name} label={name} category="language" />
                  ))}
                </SideRow>
              ) : null}
              {(alternate || media.title) && (
                <SideRow label="原名">
                  <span un-p="t-2" un-text="sm fg">
                    {alternate || media.title}
                  </span>
                </SideRow>
              )}
            </dl>
          </aside>
        </div>

        {relatedContent ? (
          <div className="section-top" un-empty="hidden">
            {relatedContent}
          </div>
        ) : null}
      </div>
    </>
  );
}
