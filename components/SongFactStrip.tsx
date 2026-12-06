import type { ReactNode } from "react";
import { ratingTierLabel } from "@/components/MediaRatingBadge";
import { formatTrackDuration } from "@/lib/album-display";
import { listenStatusLabel } from "@/lib/listen-status";
import type { SongDetail } from "@/lib/types/song";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="card-pad" un-bg="[var(--surface-panel)]">
      <dt un-text="sm fg-muted">{label}</dt>
      <dd un-flex="~" un-items="center" un-min="h-11 w-0" un-m="t-1" un-text="sm fg" un-leading="5">
        {children}
      </dd>
    </div>
  );
}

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
  const score = rating == null ? null : Number(rating).toFixed(1);
  const tier = ratingTierLabel(rating);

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
      <Fact label="发行">
        <span un-font="mono">{releaseFact(song.release_date)}</span>
      </Fact>
      <Fact label="时长">{duration ? <span un-font="mono">{duration}</span> : "—"}</Fact>
      <Fact label="状态">{status ?? "—"}</Fact>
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
  );
}
