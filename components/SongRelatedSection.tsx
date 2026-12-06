"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import LetterTile from "@/components/LetterTile";
import SectionHeader from "@/components/SectionHeader";
import { buildRelatedSongRelationLabel } from "@/lib/song/related-label";
import { publicPathForDbType } from "@/lib/media-types";
import type { RelatedSong } from "@/lib/types/song";

/** 首屏展示条数；其余用「展开全部」揭示（接口最多 12）。 */
export const RELATED_SONGS_PREVIEW_COUNT = 6;

function yearOf(date: string | null): string {
  return String(date ?? "").match(/\d{4}/)?.[0] ?? "";
}

/** 相关歌曲：两列卡片；默认前 6 首，可展开全部。 */
export default function SongRelatedSection({
  related,
  currentSongId,
}: {
  related: readonly RelatedSong[];
  currentSongId: string;
}) {
  const [expanded, setExpanded] = useState(false);

  if (related.length === 0) return null;

  const needsToggle = related.length > RELATED_SONGS_PREVIEW_COUNT;
  const visible = expanded || !needsToggle ? related : related.slice(0, RELATED_SONGS_PREVIEW_COUNT);

  return (
    <section aria-labelledby="song-related-heading">
      <SectionHeader id="song-related-heading" title="相关歌曲" />
      <ul className="card-gap" un-grid="~ cols-1" un-lg="grid-cols-2">
        {visible.map((song) => {
          const href = `${publicPathForDbType("music", song.id)}?from=${encodeURIComponent(`/music/${currentSongId}`)}`;
          const relation = buildRelatedSongRelationLabel(song.relations);
          const year = yearOf(song.release_date);
          return (
            <li key={song.id}>
              <Link
                href={href!}
                className="focus-ring surface-control interactive-control"
                un-flex="~"
                un-items="center"
                un-gap="3"
                un-min="h-11"
                un-p="2.5"
                un-rounded="xl"
              >
                <span un-relative="~" un-shrink="0" un-overflow="hidden" un-aspect="square" un-w="14" un-rounded="lg">
                  {song.cover_url ? (
                    <Image src={song.cover_url} alt="" fill sizes="56px" un-object="cover" />
                  ) : (
                    <LetterTile title={song.title} decorative />
                  )}
                </span>
                <span un-flex="1" un-min="w-0">
                  <span un-block="~" un-text="fg" un-font="medium" un-truncate="~">
                    {song.title}
                  </span>
                  <span un-flex="~ wrap" un-items="center" un-gap="x-2 y-0.5" un-m="t-0.5" un-text="xs fg-muted">
                    {relation ? <span>{relation}</span> : null}
                    {year ? <span un-font="mono">{year}</span> : null}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {needsToggle ? (
        <button
          type="button"
          un-inline-flex="~"
          un-items="center"
          un-min="h-11"
          un-m="t-3"
          un-text="sm [var(--accent-hover)]"
          un-font="medium"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "收起" : "展开全部"}
        </button>
      ) : null}
    </section>
  );
}
