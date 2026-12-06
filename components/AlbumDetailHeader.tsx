import Image from "next/image";
import { Suspense } from "react";
import MediaBackLink, { DefaultMediaBackLink } from "@/components/MediaBackLink";
import LetterTile from "@/components/LetterTile";
import SearchTag from "@/components/SearchTag";
import { ownershipLabel, type OwnershipStatus } from "@/lib/album-display";
import { listenStatusLabel } from "@/lib/listen-status";
import { ratingTierLabel } from "@/components/MediaRatingBadge";
import type { Media } from "@/lib/types";

function SquarePoster({ title, coverUrl }: { title: string; coverUrl: string }) {
  return (
    <div
      data-poster
      un-relative="~"
      un-overflow="hidden"
      un-aspect="square"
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

/** 方案 C 详情页头：小方封面 + 标题 + 元信息行（艺人、年、厂牌、曲目数、均分与已评数、拥有权）。 */
export default function AlbumDetailHeader({
  media,
  artists,
  trackCount,
  label,
  ratedCount,
  ownership,
}: {
  media: Media;
  artists: readonly string[];
  trackCount: number | null;
  label: string | null;
  ratedCount: number;
  ownership: OwnershipStatus | null;
}) {
  const year = String(media.release_year || media.date || "").match(/\d{4}/)?.[0] ?? "";
  const score = media.rating == null ? null : Number(media.rating).toFixed(1);
  const tier = ratingTierLabel(media.rating);
  const ownLabel = ownershipLabel(ownership);
  const listenLabel = listenStatusLabel(media.status);
  const artistLine = artists.filter(Boolean).join("、");
  const alternate = media.alternate_title && media.alternate_title !== media.title ? media.alternate_title : null;
  const languages = media.languages ?? [];
  const regions = media.regions ?? [];
  const hasTaxonomyTags = languages.length > 0 || regions.length > 0;

  const metaItems = [
    artistLine ? <span key="artist">{artistLine}</span> : null,
    year ? (
      <span key="year" un-text="fg-secondary" un-font="mono">
        {year}
      </span>
    ) : null,
    label ? <span key="label">{label}</span> : null,
    trackCount != null ? (
      <span key="tracks" un-font="mono">
        {trackCount} 首
      </span>
    ) : null,
    score != null ? (
      <span key="score" un-inline-flex="~" un-items="baseline" un-gap="1.5">
        <span un-text="fg" un-font="mono">
          {score}
        </span>
        {tier ? <span un-text="fg-muted">{tier}</span> : null}
        {ratedCount > 0 ? <span un-text="fg-muted">（{ratedCount} 首已评）</span> : null}
      </span>
    ) : null,
    ownLabel ? (
      <span key="own" un-text="[var(--accent-hover)]" un-font="medium">
        {ownLabel}
      </span>
    ) : null,
    listenLabel ? (
      <span key="listen" un-text="fg-secondary" un-font="medium">
        {listenLabel}
      </span>
    ) : null,
  ].filter((item) => item != null);

  return (
    <header className="page-top" un-container="~" un-max="w-7xl" un-p="x-4 b-8" un-m="x-auto" un-sm="px-6" un-lg="px-8">
      <Suspense fallback={<DefaultMediaBackLink type="albums" />}>
        <MediaBackLink type="albums" />
      </Suspense>

      <div un-flex="~" un-items="start" un-gap="4" un-sm="gap-5">
        <div un-shrink="0" un-w="16" un-sm="w-24">
          <SquarePoster title={media.title} coverUrl={media.cover_url} />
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
          {hasTaxonomyTags ? (
            <div un-flex="~ wrap" un-gap="2" un-m="t-3" aria-label="地区与语言">
              {regions.map((name) => (
                <SearchTag key={`region-${name}`} label={name} category="region" />
              ))}
              {languages.map((name) => (
                <SearchTag key={`language-${name}`} label={name} category="language" />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
