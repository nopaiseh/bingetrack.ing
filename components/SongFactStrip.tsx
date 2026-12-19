import { DetailFact, DetailRating } from "@/components/DetailFacts";
import { formatTrackDuration } from "@/lib/album-display";
import { listenStatusLabel } from "@/lib/listen-status";
import type { SongDetail } from "@/lib/types/song";

function releaseFact(releaseDate: string | null): string {
  if (!releaseDate?.trim()) return "—";
  const trimmed = releaseDate.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const year = trimmed.match(/\d{4}/)?.[0];
  return year ?? "—";
}

/** 歌曲事实条：发行／时长／状态／我的评分，样式对齐影视详情。 */
export default function SongFactStrip({ song }: { song: SongDetail }) {
  const duration = formatTrackDuration(song.duration_seconds);
  const status = listenStatusLabel(song.tracking?.status ?? null);
  const rating = song.tracking?.rating ?? null;

  return (
    <dl
      un-grid="~ cols-2"
      un-gap="px"
      un-overflow="hidden"
      un-bg="[var(--border)]"
      un-border="~ [var(--border)]"
      un-rounded="2xl"
      un-sm="grid-cols-4"
    >
      <DetailFact label="发行">
        <span un-font="mono">{releaseFact(song.release_date)}</span>
      </DetailFact>
      <DetailFact label="时长">{duration ? <span un-font="mono">{duration}</span> : "—"}</DetailFact>
      <DetailFact label="状态">{status ?? "—"}</DetailFact>
      <DetailFact label="我的评分">
        <DetailRating rating={rating} />
      </DetailFact>
    </dl>
  );
}
