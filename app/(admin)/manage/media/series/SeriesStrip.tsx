"use client";
import Link from "next/link";
import { useId, useRef } from "react";
import type { SeriesStructure } from "@/lib/admin/series-structure";
import { JUMP_THRESHOLD, StatusDot, JumpNumberField, useCenterCurrent, useSafeNavigate } from "../structure-shared";
import { formatCount, mediaHref, statusLabels, type CurrentItem, type QuickAddKind } from "./shared";

/** 手机与平板的剧集结构：季从底部面板选择，单集横向滚动，季数与集数多少都不会撑破版面。 */
export default function SeriesStrip({
  structure,
  current,
  onAdd,
}: {
  structure: SeriesStructure;
  current: CurrentItem;
  onAdd: (kind: QuickAddKind) => void;
}) {
  const go = useSafeNavigate();
  const strip = useCenterCurrent("x", current.id);
  const sheet = useRef<HTMLDialogElement>(null);
  const sheetHeading = useId();
  const { show, seasons, episodes, expandedSeasonId, nextEpisode } = structure;
  const expanded = seasons.find((season) => season.id === expandedSeasonId);

  function jumpToEpisode(value: string) {
    const target = episodes.find((episode) => episode.number === Number(value));
    if (target) go(mediaHref("tv_episode", target.id));
  }
  function jumpToSeason(value: string) {
    const target = seasons.find((season) => season.number === Number(value));
    if (target) {
      sheet.current?.close();
      go(mediaHref("tv_season", target.id));
    }
  }

  return (
    <section aria-label="剧集结构" className="surface-panel" un-p="3" un-space="y-2.5" un-rounded="2xl" un-lg="hidden">
      {expanded ? (
        <button
          type="button"
          onClick={() => sheet.current?.showModal()}
          className="!justify-start !gap-2.5 !px-3"
          un-w="full"
        >
          <span
            className="text-[11px]"
            un-p="x-2 y-px"
            un-text="amber-300"
            un-font="mono semibold"
            un-bg="amber-500/10"
            un-border="~ amber-500/25"
            un-rounded="full"
          >
            S{expanded.number}
          </span>
          <span un-truncate="~">{expanded.title}</span>
          <span un-text="xs fg-muted" un-font="mono normal" un-truncate="~">
            {formatCount(expanded.episodeCount)} 集 · 共 {formatCount(seasons.length)} 季
          </span>
          <span
            className="i-material-symbols-expand-more-rounded"
            un-shrink="0"
            un-size="4.5"
            un-m="l-auto"
            un-text="fg-muted"
            aria-hidden="true"
          />
        </button>
      ) : (
        <div un-flex="~" un-items="center" un-justify="between" un-gap="3">
          <p un-text="sm fg-muted">还没有季。</p>
          <button type="button" onClick={() => onAdd("season")} className="admin-add">
            <span className="i-material-symbols-add-rounded" un-size="4.5" aria-hidden="true" />
            新增第 {formatCount(structure.nextSeasonNumber)} 季
          </button>
        </div>
      )}

      {episodes.length > 0 && (
        <div
          ref={strip}
          un-flex="~"
          un-relative="~"
          un-gap="1.5"
          un-overflow="x-auto"
          un-p="x-3 b-1"
          un-m="x--3"
          aria-label={`第 ${expanded?.number ?? ""} 季单集`}
        >
          {episodes.map((episode) => {
            const selected = current.type === "tv_episode" && current.id === episode.id;
            return (
              <Link
                key={episode.id}
                href={mediaHref("tv_episode", episode.id)}
                aria-current={selected ? "page" : undefined}
                aria-label={`第 ${episode.number} 集：${episode.title}（${episode.watched ? "看过" : "没看过"}）`}
                className={`relative inline-flex h-11 min-w-12 shrink-0 items-center justify-center rounded-[10px] border px-2.5 font-mono text-[13px] ${selected ? "border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-light)]" : "border-white/12 bg-white/5 text-fg-secondary"}`}
              >
                {episode.number}
                {episode.watched && (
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

      {expanded && nextEpisode && (
        <div un-flex="~" un-gap="2">
          {episodes.length > JUMP_THRESHOLD && (
            <label un-flex="1" un-min="w-0">
              <span className="sr-only">跳到集号，按回车打开</span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                placeholder="跳到集号"
                enterKeyHint="go"
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    jumpToEpisode(event.currentTarget.value);
                  }
                }}
                className="!text-[13px]"
                un-font="mono"
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => onAdd("episode")}
            className={`admin-add !min-h-11 ${episodes.length > JUMP_THRESHOLD ? "" : "w-full"}`}
          >
            <span className="i-material-symbols-add-rounded" un-size="4.5" aria-hidden="true" />第{" "}
            {formatCount(nextEpisode.number)} 集
          </button>
        </div>
      )}

      <dialog ref={sheet} aria-labelledby={sheetHeading} className="admin-sheet">
        <span un-self="center" un-shrink="0" un-w="10" un-h="1" un-bg="white/25" un-rounded="full" aria-hidden="true" />
        <div un-flex="~" un-items="center" un-justify="between" un-gap="3">
          <div un-min="w-0">
            <h2 id={sheetHeading} un-text="lg white" un-font="semibold">
              选择季
            </h2>
            <p un-text="xs fg-muted" un-font="mono" un-truncate="~">
              {show.title} · {formatCount(seasons.length)} 季 · {formatCount(structure.totalEpisodes)} 集
            </p>
          </div>
          <button type="button" aria-label="关闭" onClick={() => sheet.current?.close()} className="!w-11 !px-0">
            <span className="i-material-symbols-close-rounded" un-size="5" aria-hidden="true" />
          </button>
        </div>
        {seasons.length > 8 && (
          <JumpNumberField
            label="输入季号，按回车打开"
            placeholder="输入季号"
            className="font-mono"
            onJump={(value) => jumpToSeason(value)}
          />
        )}
        <ul un-flex="1" un-overflow="y-auto" un-min="h-0" un-space="y-0.5">
          {[...seasons].reverse().map((season) => {
            const selected = season.id === expandedSeasonId;
            return (
              <li key={season.id}>
                <Link
                  href={mediaHref("tv_season", season.id)}
                  onClick={() => sheet.current?.close()}
                  aria-current={selected ? "true" : undefined}
                  className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 text-sm ${selected ? "border-[var(--accent-border)] bg-[var(--accent-soft)] font-medium text-[var(--accent-light)]" : "border-transparent text-white"}`}
                >
                  <span
                    className="text-[11px]"
                    un-min="w-9"
                    un-p="x-2 y-px"
                    un-text="center amber-300"
                    un-font="mono semibold"
                    un-bg="amber-500/10"
                    un-border="~ amber-500/25"
                    un-rounded="full"
                  >
                    S{season.number}
                  </span>
                  <span un-truncate="~">{season.title}</span>
                  <span un-m="l-auto" un-text="xs fg-muted" un-font="mono" un-whitespace="nowrap">
                    {formatCount(season.episodeCount)} 集 · {statusLabels[season.status]}
                  </span>
                  <StatusDot status={season.status} />
                </Link>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => {
            sheet.current?.close();
            onAdd("season");
          }}
          className="admin-add !min-h-11"
          un-w="full"
        >
          <span className="i-material-symbols-add-rounded" un-size="4.5" aria-hidden="true" />
          新增第 {formatCount(structure.nextSeasonNumber)} 季
        </button>
      </dialog>
    </section>
  );
}
