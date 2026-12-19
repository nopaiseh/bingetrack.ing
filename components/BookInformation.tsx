import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import MediaBackLink, { DefaultMediaBackLink } from "@/components/MediaBackLink";
import ClampedCopy from "@/components/ClampedCopy";
import ReadStatusSegment from "@/components/ReadStatusSegment";
import SearchTag from "@/components/SearchTag";
import SectionHeader from "@/components/SectionHeader";
import DetailHero from "@/components/DetailHero";
import { DetailFact, DetailRating } from "@/components/DetailFacts";
import type { Media } from "@/lib/types";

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
      <DetailFact key="date" label="出版">
        <span un-font="mono">{/^\d{4}-\d{2}-\d{2}/.test(media.date) ? media.date.slice(0, 10) : year || "—"}</span>
      </DetailFact>
    ) : null,
    authors.length > 0 ? (
      <DetailFact key="authors" label="作者">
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
      </DetailFact>
    ) : null,
    publisherLabel ? (
      <DetailFact key="publisher" label="出版社">
        {publisherLabel}
      </DetailFact>
    ) : null,
    pages != null ? (
      <DetailFact key="pages" label="页数">
        <span un-font="mono">{pages}</span>
      </DetailFact>
    ) : null,
    <DetailFact key="rating" label="我的评分">
      <DetailRating rating={media.rating} />
    </DetailFact>,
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

        <DetailHero title={media.title} coverUrl={media.cover_url}>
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
        </DetailHero>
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
              fullWidth
              desktopLines={10}
              expandLabel="展开全文 ↓"
              collapseLabel="收起全文 ↑"
            />
          </section>

          <aside aria-label="作品资料" className="surface-panel card-pad detail-side-panel" un-rounded="2xl">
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
