import Image from "next/image";
import Link from "next/link";
import LetterTile from "@/components/LetterTile";
import { albumReleaseKindLabel, formatTrackDuration } from "@/lib/album-display";
import { publicMediaDetailPath, publicPathForDbType } from "@/lib/media-types";
import { buildAlbumPanelTracks, formatAlbumTrackNumber } from "@/lib/song/album-tracklist";
import type { SongAlbumMembership, SongDetail } from "@/lib/types/song";

function yearOf(date: string | null): string {
  return String(date ?? "").match(/\d{4}/)?.[0] ?? "";
}

function AlbumPanel({
  album,
  song,
}: {
  album: SongAlbumMembership;
  song: Pick<SongDetail, "id" | "title" | "duration_seconds">;
}) {
  const albumHref = `${publicMediaDetailPath("albums", album.id)}?from=${encodeURIComponent(`/music/${song.id}`)}`;
  const year = yearOf(album.release_date);
  const kindLabel = albumReleaseKindLabel(album.release_kind);
  const meta = [year || null, kindLabel].filter((item): item is string => Boolean(item));
  const tracks = buildAlbumPanelTracks(album, {
    id: song.id,
    title: song.title,
    duration_seconds: song.duration_seconds,
  });

  return (
    <article className="surface-panel card-pad" un-rounded="2xl">
      <div un-flex="~" un-items="start" un-gap="3">
        <Link
          href={albumHref}
          className="focus-ring"
          un-block="~"
          un-relative="~"
          un-shrink="0"
          un-overflow="hidden"
          un-aspect="square"
          un-w="14"
          un-rounded="lg"
          aria-label={`专辑《${album.title}》`}
        >
          {album.cover_url ? (
            <Image src={album.cover_url} alt="" fill sizes="56px" un-object="cover" />
          ) : (
            <LetterTile title={album.title} decorative />
          )}
        </Link>
        <div un-flex="1" un-min="w-0">
          <p un-text="xs fg-muted" un-font="medium" un-tracking="wide" un-uppercase="~">
            收录于
          </p>
          <Link
            href={albumHref}
            className="focus-ring"
            un-block="~"
            un-m="t-0.5"
            un-text="base fg"
            un-font="semibold"
            un-rounded="~"
            un-underline-offset="4"
            un-hover="underline"
          >
            {album.title}
          </Link>
          {meta.length > 0 ? (
            <p un-flex="~ wrap" un-items="center" un-gap="x-2 y-1" un-m="t-1" un-text="sm fg-muted">
              {meta.flatMap((item, index) => {
                const node = (
                  <span key={`item-${index}`} className={/^\d{4}$/.test(item) ? "font-mono" : undefined}>
                    {item}
                  </span>
                );
                if (index === 0) return [node];
                return [
                  <span key={`dot-${index}`} aria-hidden="true" un-text="fg-subtle">
                    ·
                  </span>,
                  node,
                ];
              })}
            </p>
          ) : null}
        </div>
      </div>

      {tracks.length > 0 ? (
        <ol un-m="t-4" un-divide="y [var(--border)]" un-border="t [var(--border)]" aria-label="曲目">
          {tracks.map((track) => {
            const num = formatAlbumTrackNumber(track);
            const duration = formatTrackDuration(track.duration_seconds);
            const rowClass = track.isCurrent
              ? "flex min-h-11 items-center gap-3 border-l-2 border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-sm"
              : "flex min-h-11 items-center gap-3 border-l-2 border-transparent px-3 py-1.5 text-sm";

            if (track.isCurrent) {
              return (
                <li key={track.id} className={rowClass} aria-current="true">
                  <span un-shrink="0" un-w="8" un-text="fg-muted" un-font="mono">
                    {num}
                  </span>
                  <span un-flex="1" un-min="w-0" un-text="fg" un-font="medium" un-truncate="~">
                    {track.title}
                  </span>
                  <span
                    un-inline-flex="~"
                    un-items="center"
                    un-shrink="0"
                    un-p="x-2 y-0.5"
                    un-text="xs [var(--accent-hover)]"
                    un-font="medium"
                    un-bg="[var(--accent-soft)]"
                    un-border="~ [var(--accent-border)]"
                    un-rounded="full"
                  >
                    当前
                  </span>
                  {duration ? (
                    <span un-shrink="0" un-text="fg-secondary" un-font="mono">
                      {duration}
                    </span>
                  ) : null}
                </li>
              );
            }

            const href = `${publicPathForDbType("music", track.id)}?from=${encodeURIComponent(`/music/${song.id}`)}`;
            return (
              <li key={track.id}>
                <Link
                  href={href!}
                  className={`focus-ring ${rowClass} rounded-r transition-colors hover:bg-[var(--surface-3)]`}
                >
                  <span un-shrink="0" un-w="8" un-text="fg-muted" un-font="mono">
                    {num}
                  </span>
                  <span un-flex="1" un-min="w-0" un-text="fg" un-font="medium" un-truncate="~">
                    {track.title}
                  </span>
                  {duration ? (
                    <span un-shrink="0" un-text="fg-secondary" un-font="mono">
                      {duration}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ol>
      ) : null}

      <Link
        href={albumHref}
        className="focus-ring"
        un-inline-flex="~"
        un-items="center"
        un-min="h-11"
        un-m="t-4"
        un-text="sm [var(--accent-hover)]"
        un-font="medium"
        un-underline-offset="4"
        un-hover="underline"
      >
        查看整张专辑 ›
      </Link>
    </article>
  );
}

/** 右侧／移动端专辑面板：每张收录专辑一块，内嵌曲目列表（含当前曲高亮）。 */
export default function SongAlbumsSection({
  albums,
  song,
}: {
  albums: readonly SongAlbumMembership[];
  song: Pick<SongDetail, "id" | "title" | "duration_seconds">;
}) {
  if (albums.length === 0) return null;

  return (
    <section un-space="y-4" aria-label="收录于">
      {albums.map((album) => (
        <AlbumPanel key={album.id} album={album} song={song} />
      ))}
    </section>
  );
}
