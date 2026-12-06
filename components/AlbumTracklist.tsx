import Link from "next/link";
import MediaRatingBadge from "@/components/MediaRatingBadge";
import { MUSIC_GENRE_CHIP_CLASS } from "@/components/MusicCardBody";
import { formatTrackDuration } from "@/lib/album-display";
import { publicPathForDbType } from "@/lib/media-types";
import type { AlbumTrack } from "@/lib/types/album";
import { listenStatusLabel } from "@/lib/listen-status";

function joinNames(names: readonly string[]): string {
  return names.filter(Boolean).join("、") || "—";
}

/** 库无排序字段：按名称（zh）排序后展示。 */
export function sortedTrackGenres(genres: readonly string[]): string[] {
  return [...genres].sort((a, b) => a.localeCompare(b, "zh"));
}

function GenreChips({ genres }: { genres: readonly string[] }) {
  const sorted = sortedTrackGenres(genres);
  if (sorted.length === 0) return null;
  return (
    <div un-flex="~ wrap" un-items="center" un-gap="1" aria-label={`类型：${sorted.join("、")}`}>
      {sorted.map((name) => (
        <span key={name} title={name} className={`${MUSIC_GENRE_CHIP_CLASS} max-w-[8rem]`}>
          {name}
        </span>
      ))}
    </div>
  );
}

/** 专辑曲目表：桌面完整列含「类型」；手机把类型芯片收到曲名下，无类型时手机不占位。曲名链到歌曲详情。 */
export default function AlbumTracklist({
  tracks,
  albumId,
}: {
  tracks: readonly AlbumTrack[];
  /** 用于歌曲详情的 from= 返回专辑。 */
  albumId?: string;
}) {
  if (tracks.length === 0) {
    return (
      <div un-p="x-6 y-12" un-text="center" un-border="~ dashed [var(--border)]" un-rounded="2xl">
        <p un-text="sm fg-muted">这张专辑还没有曲目。</p>
      </div>
    );
  }

  return (
    <div un-overflow="x-auto" un-border="~ [var(--border)]" un-rounded="2xl">
      <table un-w="full" un-min="w-0" un-text="left sm" un-border="collapse">
        <caption un-sr-only="~">曲目列表</caption>
        <thead un-text="fg-muted" un-bg="[var(--surface-panel)]" un-border="b [var(--border)]">
          <tr>
            <th scope="col" un-w="10" un-p="x-3 y-3" un-font="medium" un-sm="px-4">
              #
            </th>
            <th scope="col" un-p="x-3 y-3" un-font="medium" un-sm="px-4">
              曲目
            </th>
            <th scope="col" un-hidden="~" un-p="x-3 y-3" un-font="medium" un-sm="table-cell px-4">
              类型
            </th>
            <th scope="col" un-hidden="~" un-p="x-3 y-3" un-font="medium" un-md="table-cell px-4">
              演唱
            </th>
            <th scope="col" un-hidden="~" un-p="x-3 y-3" un-font="medium" un-lg="table-cell px-4">
              作词
            </th>
            <th scope="col" un-hidden="~" un-p="x-3 y-3" un-font="medium" un-lg="table-cell px-4">
              作曲
            </th>
            <th scope="col" un-w="16" un-p="x-3 y-3" un-font="medium" un-sm="px-4">
              时长
            </th>
            <th scope="col" un-w="16" un-p="x-3 y-3" un-font="medium" un-sm="px-4">
              状态
            </th>
            <th scope="col" un-w="20" un-p="x-3 y-3" un-font="medium" un-sm="px-4">
              评分
            </th>
          </tr>
        </thead>
        <tbody>
          {tracks.map((track) => {
            const duration = formatTrackDuration(track.durationSeconds);
            const status = listenStatusLabel(track.status);
            const creditsLine = [
              track.lyricists.length ? `词 ${joinNames(track.lyricists)}` : null,
              track.composers.length ? `曲 ${joinNames(track.composers)}` : null,
            ]
              .filter(Boolean)
              .join(" · ");
            const genres = track.genres ?? [];
            const hasGenres = genres.length > 0;

            const songHref = publicPathForDbType("music", track.id);
            const songLink =
              songHref && albumId ? `${songHref}?from=${encodeURIComponent(`/albums/${albumId}`)}` : songHref;

            return (
              <tr key={track.id} un-border="b [var(--border)]" un-hover="bg-white/[0.03]" un-last="border-b-0">
                <td un-p="x-3 y-3" un-text="fg-muted" un-font="mono" un-align="top" un-sm="px-4">
                  {track.trackNumber ?? "—"}
                </td>
                <td un-min="w-0" un-p="x-3 y-3" un-align="top" un-sm="px-4">
                  <div un-text="fg" un-font="medium">
                    {songLink ? (
                      <Link
                        href={songLink}
                        className="focus-ring"
                        un-rounded="~"
                        un-underline-offset="4"
                        un-hover="underline"
                      >
                        {track.title}
                      </Link>
                    ) : (
                      track.title
                    )}
                  </div>
                  <div un-m="t-0.5" un-text="xs fg-muted" un-md="hidden">
                    {joinNames(track.singers)}
                  </div>
                  {hasGenres ? (
                    <div un-m="t-1" un-sm="hidden">
                      <GenreChips genres={genres} />
                    </div>
                  ) : null}
                  {creditsLine ? (
                    <div un-m="t-0.5" un-text="xs fg-subtle" un-lg="hidden">
                      {creditsLine}
                    </div>
                  ) : null}
                </td>
                <td un-hidden="~" un-p="x-3 y-3" un-align="top" un-sm="table-cell px-4">
                  {hasGenres ? <GenreChips genres={genres} /> : <span un-text="fg-subtle">—</span>}
                </td>
                <td
                  un-hidden="~"
                  un-min="w-0"
                  un-p="x-3 y-3"
                  un-text="fg-secondary"
                  un-align="top"
                  un-md="table-cell px-4"
                >
                  {joinNames(track.singers)}
                </td>
                <td
                  un-hidden="~"
                  un-min="w-0"
                  un-p="x-3 y-3"
                  un-text="fg-secondary"
                  un-align="top"
                  un-lg="table-cell px-4"
                >
                  {joinNames(track.lyricists)}
                </td>
                <td
                  un-hidden="~"
                  un-min="w-0"
                  un-p="x-3 y-3"
                  un-text="fg-secondary"
                  un-align="top"
                  un-lg="table-cell px-4"
                >
                  {joinNames(track.composers)}
                </td>
                <td un-p="x-3 y-3" un-text="fg-secondary" un-font="mono" un-align="top" un-sm="px-4">
                  {duration ?? "—"}
                </td>
                <td un-p="x-3 y-3" un-text="fg-secondary" un-align="top" un-sm="px-4">
                  {status ?? "—"}
                </td>
                <td un-p="x-3 y-3" un-align="top" un-sm="px-4">
                  {track.rating != null ? (
                    <MediaRatingBadge rating={track.rating} size="sm" showTier={false} />
                  ) : (
                    <span un-text="fg-subtle">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
