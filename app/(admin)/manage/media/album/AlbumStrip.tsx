"use client";
import Link from "next/link";
import type { AlbumStructure } from "@/lib/admin/album-structure";
import { JUMP_THRESHOLD, JumpNumberField, useCenterCurrent, useSafeNavigate } from "../structure-shared";
import { albumMediaHref, formatCount, trackLabel, type AlbumCurrentItem } from "./shared";

/** 手机与平板的曲目结构：曲序横向滚动，条数再多也不会撑破版面。 */
export default function AlbumStrip({
  structure,
  current,
  onAdd,
}: {
  structure: AlbumStructure;
  current: AlbumCurrentItem;
  onAdd: () => void;
}) {
  const go = useSafeNavigate();
  const strip = useCenterCurrent("x", current.id);
  const { tracks, trackCount, nextTrackNumber } = structure;

  function jumpToTrack(value: string) {
    const target = tracks.find((track) => track.number === Number(value));
    if (target) go(albumMediaHref("music", target.id));
  }

  return (
    <section aria-label="曲目结构" className="surface-panel" un-p="3" un-space="y-2.5" un-rounded="2xl" un-lg="hidden">
      <div un-flex="~" un-items="center" un-justify="between" un-gap="3" un-p="x-1">
        <div un-min="w-0">
          <Link
            href={albumMediaHref("album", structure.album.id)}
            aria-current={current.type === "album" ? "page" : undefined}
            className={`block truncate text-sm font-medium ${current.type === "album" ? "text-[var(--accent-light)]" : "text-white"}`}
          >
            {structure.album.title}
          </Link>
          <p un-text="xs fg-muted" un-font="mono">
            {formatCount(trackCount ?? 0)} 首
          </p>
        </div>
        <button type="button" onClick={onAdd} className="admin-add" un-shrink="0">
          <span className="i-material-symbols-add-rounded" un-size="4.5" aria-hidden="true" />第{" "}
          {formatCount(nextTrackNumber)} 首
        </button>
      </div>

      {tracks.length > 0 && (
        <div
          ref={strip}
          un-flex="~"
          un-relative="~"
          un-gap="1.5"
          un-overflow="x-auto"
          un-p="x-3 b-1"
          un-m="x--3"
          aria-label="曲目"
        >
          {tracks.map((track) => {
            const selected = current.type === "music" && current.id === track.id;
            return (
              <Link
                key={track.id}
                href={albumMediaHref("music", track.id)}
                aria-current={selected ? "page" : undefined}
                aria-label={`第 ${track.number} 首：${track.title}${track.listened ? "（听过）" : ""}`}
                className={`relative inline-flex h-11 min-w-12 shrink-0 items-center justify-center rounded-[10px] border px-2.5 font-mono text-[13px] ${selected ? "border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-light)]" : "border-white/12 bg-white/5 text-fg-secondary"}`}
              >
                {trackLabel(track.number)}
                {track.listened && (
                  <span
                    un-absolute="~"
                    un-bottom="1.5"
                    un-size="1"
                    un-bg="[var(--accent-light)]"
                    un-rounded="full"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </div>
      )}

      {tracks.length > JUMP_THRESHOLD && (
        <JumpNumberField label="跳到曲序，按回车打开" placeholder="跳到曲序" onJump={(value) => jumpToTrack(value)} />
      )}
    </section>
  );
}
