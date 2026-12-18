import { Suspense } from "react";
import MediaBackLink, { DefaultMediaBackLink } from "@/components/MediaBackLink";
import SearchTag from "@/components/SearchTag";
import { ownershipLabel, type OwnershipStatus } from "@/lib/album-display";
import { listenStatusLabel } from "@/lib/listen-status";
import DetailHero from "@/components/DetailHero";
import { DetailRating } from "@/components/DetailFacts";
import type { Media } from "@/lib/types";

/** 专辑详情展台：方封面、元信息、评分和已评曲目数。 */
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

      <DetailHero title={media.title} coverUrl={media.cover_url} square>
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
        {media.rating != null ? (
          <div className="detail-album-rating">
            <span un-text="sm fg-muted">我的评分</span>
            <DetailRating rating={media.rating} />
            {ratedCount > 0 ? <span un-text="sm fg-muted">（{ratedCount} 首已评）</span> : null}
          </div>
        ) : null}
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
      </DetailHero>
    </header>
  );
}
