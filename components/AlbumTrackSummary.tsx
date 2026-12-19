import type { AlbumTrack } from "@/lib/types/album";

/** 专辑时长仅使用已录入的曲目片长；缺失时长不能冒充完整专辑时长。 */
function durationLabel(seconds: number) {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return (
    [hours ? `${hours} 小时` : "", mins ? `${mins} 分` : "", secs ? `${secs} 秒` : ""].filter(Boolean).join(" ") ||
    "0 秒"
  );
}

export default function AlbumTrackSummary({ tracks }: { tracks: readonly AlbumTrack[] }) {
  if (!tracks.length) return null;
  const known = tracks.filter(
    (track) => track.durationSeconds != null && Number.isFinite(track.durationSeconds) && track.durationSeconds > 0,
  );
  const duration = known.reduce((total, track) => total + (track.durationSeconds ?? 0), 0);
  const heard = tracks.filter((track) => track.status === "watched").length;
  const complete = known.length === tracks.length;

  return (
    <section aria-label="专辑曲目统计" className="surface-card album-track-summary">
      <div>
        <p un-text="sm fg-secondary">{complete ? "专辑总时长" : "已知曲目时长"}</p>
        <p un-font="mono medium" un-text="lg fg">
          {known.length ? durationLabel(duration) : "暂无时长"}
        </p>
        {!complete && known.length > 0 && (
          <p un-text="xs fg-secondary">
            {known.length} / {tracks.length} 首有时长
          </p>
        )}
      </div>
      <div>
        <p un-text="sm fg-secondary">收听进度</p>
        <p un-text="lg fg" un-font="mono medium">
          {heard} / {tracks.length} 首
        </p>
        <progress aria-label="收听进度" value={heard} max={tracks.length} />
      </div>
    </section>
  );
}
