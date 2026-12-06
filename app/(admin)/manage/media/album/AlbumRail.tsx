"use client";
import Link from "next/link";
import LetterTile from "@/components/LetterTile";
import type { AlbumStructure } from "@/lib/admin/album-structure";
import {
  JUMP_THRESHOLD,
  StatusDot,
  centerInside,
  JumpNumberField,
  useCenterCurrent,
  useSafeNavigate,
} from "../structure-shared";
import {
  albumMediaHref,
  formatCount,
  formatSeconds,
  listenStatusLabels,
  trackLabel,
  type AlbumCurrentItem,
} from "./shared";

/** 桌面编辑页右侧曲目结构栏：贴在页头下跟随滚动，是新增曲目的入口。 */
export default function AlbumRail({
  structure,
  current,
  onAdd,
}: {
  structure: AlbumStructure;
  current: AlbumCurrentItem;
  onAdd: () => void;
}) {
  const go = useSafeNavigate();
  const scroller = useCenterCurrent("y", current.id);
  const { album, tracks, trackCount, nextTrackNumber } = structure;

  function jump(value: string, open: boolean) {
    const target = tracks.find((track) => track.number === Number(value));
    if (!target) return;
    centerInside(
      scroller.current,
      scroller.current?.querySelector<HTMLElement>(`[data-track="${target.id}"]`) ?? null,
      "y",
    );
    if (open) go(albumMediaHref("music", target.id));
  }

  return (
    <aside
      aria-label="曲目结构"
      className="admin-rail-panel surface-panel"
      un-hidden="~"
      un-flex="col"
      un-gap="3"
      un-min="w-0"
      un-p="4"
      un-rounded="2xl"
      un-lg="sticky top-4 flex"
    >
      <div un-flex="~" un-items="center" un-justify="between" un-p="x-1">
        <p un-text="xs fg-subtle" un-tracking="wider">
          曲目结构
        </p>
        <p className="text-[11px]" un-text="fg-subtle" un-font="mono">
          {formatCount(trackCount ?? 0)} 首
        </p>
      </div>
      <Link
        href={albumMediaHref("album", album.id)}
        aria-current={current.type === "album" ? "page" : undefined}
        className={`flex items-center gap-3 rounded-xl border p-2 transition-colors ${current.type === "album" ? "border-[var(--accent-border)] bg-[var(--accent-soft)]" : "border-white/10 bg-white/[0.04] hover:bg-white/[0.07]"}`}
      >
        {album.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={album.coverUrl}
            alt=""
            width={36}
            height={36}
            un-shrink="0"
            un-object="cover"
            un-size="9"
            un-rounded="md"
          />
        ) : (
          <span un-relative="~" un-shrink="0" un-overflow="hidden" un-size="9" un-rounded="md">
            <LetterTile title={album.title} decorative />
          </span>
        )}
        <span un-flex="1" un-min="w-0">
          <span un-block="~" un-text="white" un-font="semibold" un-truncate="~">
            {album.title}
          </span>
          <span un-flex="~" un-items="center" un-gap="1.5" un-m="t-1">
            <span
              className="text-[11px]"
              un-p="x-2 y-px"
              un-text="emerald-300"
              un-font="semibold"
              un-bg="emerald-500/10"
              un-border="~ emerald-500/25"
              un-rounded="full"
            >
              专辑
            </span>
            <span un-text="xs fg-muted" un-font="mono">
              {listenStatusLabels[album.status]}
              {album.rating != null ? ` · ${album.rating.toFixed(1)}` : ""}
            </span>
          </span>
        </span>
      </Link>

      {tracks.length > JUMP_THRESHOLD && (
        <JumpNumberField
          label="跳到曲序，按回车打开"
          placeholder="跳到曲序"
          onJump={jump}
          scrollOnChange
          withSearchIcon
        />
      )}

      <div ref={scroller} un-flex="1" un-relative="~" un-overflow="y-auto" un-min="h-0">
        {!tracks.length && (
          <p un-p="x-2.5 y-2" un-text="sm fg-muted">
            还没有曲目，先新增第 1 首。
          </p>
        )}
        <ul un-space="y-0.5">
          {tracks.map((track) => {
            const selected = current.type === "music" && current.id === track.id;
            return (
              <li key={track.id}>
                <Link
                  href={albumMediaHref("music", track.id)}
                  data-track={track.id}
                  aria-current={selected ? "page" : undefined}
                  className={`flex min-h-9 items-center gap-2.5 rounded-lg border px-2.5 text-[13px] transition-colors ${selected ? "border-[var(--accent-border)] bg-[var(--accent-soft)] font-medium text-[var(--accent-light)]" : "border-transparent text-fg-secondary hover:bg-white/5 hover:text-white"}`}
                >
                  <span
                    className={`min-w-6 font-mono text-xs ${selected ? "text-[var(--accent-light)]" : "text-fg-muted"}`}
                  >
                    {trackLabel(track.number)}
                  </span>
                  <span un-flex="1" un-min="w-0" un-truncate="~">
                    {track.title}
                  </span>
                  <span className="text-[11px]" un-text="fg-muted" un-font="mono">
                    {formatSeconds(track.durationSeconds)}
                  </span>
                  {!track.hasLanguages ? (
                    <span
                      un-shrink="0"
                      un-size="1.5"
                      un-bg="[var(--warn)]"
                      un-rounded="full"
                      title="未设语言"
                      role="img"
                      aria-label="未设语言"
                    />
                  ) : null}
                  <StatusDot status={track.listened ? "watched" : "want_to_watch"} />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <button type="button" onClick={onAdd} className="admin-add !justify-start">
        <span className="i-material-symbols-add-rounded" un-size="4.5" aria-hidden="true" />
        新增第 {formatCount(nextTrackNumber)} 首
      </button>
      <p className="text-[11px]" un-flex="~ wrap" un-gap="x-3.5 y-1.5" un-p="x-1" un-text="fg-muted" aria-hidden="true">
        <span un-inline-flex="~" un-items="center" un-gap="1.5">
          <StatusDot status="watched" />
          听过
        </span>
        <span un-inline-flex="~" un-items="center" un-gap="1.5">
          <StatusDot status="want_to_watch" />
          没听过
        </span>
        <span un-inline-flex="~" un-items="center" un-gap="1.5">
          <span un-shrink="0" un-size="1.5" un-bg="[var(--warn)]" un-rounded="full" />
          未设语言
        </span>
      </p>
    </aside>
  );
}
