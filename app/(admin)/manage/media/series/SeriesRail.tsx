"use client";
import Image from "next/image";
import Link from "next/link";
import LetterTile from "@/components/LetterTile";
import type { SeriesStructure } from "@/lib/admin/series-structure";
import {
  JUMP_THRESHOLD,
  StatusDot,
  centerInside,
  JumpNumberField,
  useCenterCurrent,
  useSafeNavigate,
} from "../structure-shared";
import { episodeLabel, formatCount, mediaHref, statusLabels, type CurrentItem, type QuickAddKind } from "./shared";

/** 季数不多时以树形展开，超过后改用下拉选择，避免季列表把单集挤出视野。 */
const TREE_LIMIT = 8;

export { JUMP_THRESHOLD, StatusDot, centerInside };

/** 桌面编辑页右侧的剧集结构栏：贴在页头下并跟随滚动，是新增季与单集的唯一入口。 */
export default function SeriesRail({
  structure,
  current,
  onAdd,
}: {
  structure: SeriesStructure;
  current: CurrentItem;
  onAdd: (kind: QuickAddKind) => void;
}) {
  const go = useSafeNavigate();
  const scroller = useCenterCurrent("y", current.id);
  const { show, seasons, episodes, expandedSeasonId, nextEpisode } = structure;
  const expanded = seasons.find((season) => season.id === expandedSeasonId);
  const tree = seasons.length <= TREE_LIMIT;

  /** 输入时滚到对应集，按回车打开。 */
  function jump(value: string, open: boolean) {
    const target = episodes.find((episode) => episode.number === Number(value));
    if (!target) return;
    centerInside(
      scroller.current,
      scroller.current?.querySelector<HTMLElement>(`[data-episode="${target.id}"]`) ?? null,
      "y",
    );
    if (open) go(mediaHref("tv_episode", target.id));
  }

  const episodeList = episodes.length ? (
    <ul un-space="y-0.5">
      {episodes.map((episode) => {
        const selected = current.type === "tv_episode" && current.id === episode.id;
        return (
          <li key={episode.id}>
            <Link
              href={mediaHref("tv_episode", episode.id)}
              data-episode={episode.id}
              aria-current={selected ? "page" : undefined}
              className={`flex min-h-9 items-center gap-2.5 rounded-lg border px-2.5 text-[13px] transition-colors ${selected ? "border-[var(--accent-border)] bg-[var(--accent-soft)] font-medium text-[var(--accent-light)]" : "border-transparent text-fg-secondary hover:bg-white/5 hover:text-white"}`}
            >
              <span
                className={`min-w-6 font-mono text-xs ${selected ? "text-[var(--accent-light)]" : "text-fg-muted"}`}
              >
                {episodeLabel(episode.number)}
              </span>
              <span un-flex="1" un-min="w-0" un-truncate="~">
                {episode.title}
              </span>
              <StatusDot status={episode.watched ? "watched" : "want_to_watch"} />
            </Link>
          </li>
        );
      })}
    </ul>
  ) : (
    <p un-p="x-2.5 y-2" un-text="xs fg-muted">
      这一季还没有单集。
    </p>
  );

  return (
    <aside
      aria-label="剧集结构"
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
          剧集结构
        </p>
        <p className="text-[11px]" un-text="fg-subtle" un-font="mono">
          {formatCount(seasons.length)} 季 · {formatCount(structure.totalEpisodes)} 集
        </p>
      </div>
      <Link
        href={mediaHref("tv_show", show.id)}
        aria-current={current.type === "tv_show" ? "page" : undefined}
        className={`flex items-center gap-3 rounded-xl border p-2 transition-colors ${current.type === "tv_show" ? "border-[var(--accent-border)] bg-[var(--accent-soft)]" : "border-white/10 bg-white/[0.04] hover:bg-white/[0.07]"}`}
      >
        {show.coverUrl ? (
          <Image
            src={show.coverUrl}
            alt=""
            width={36}
            height={54}
            un-shrink="0"
            un-object="cover"
            un-w="9"
            un-h="[54px]"
            un-rounded="md"
          />
        ) : (
          <span un-relative="~" un-shrink="0" un-overflow="hidden" un-w="9" un-h="[54px]" un-rounded="md">
            <LetterTile title={show.title} decorative />
          </span>
        )}
        <span un-flex="1" un-min="w-0">
          <span un-block="~" un-text="white" un-font="semibold" un-truncate="~">
            {show.title}
          </span>
          <span un-flex="~" un-items="center" un-gap="1.5" un-m="t-1">
            <span
              className="text-[11px]"
              un-p="x-2 y-px"
              un-text="sky-300"
              un-font="semibold"
              un-bg="sky-500/10"
              un-border="~ sky-500/25"
              un-rounded="full"
            >
              电视节目
            </span>
            <span un-text="xs fg-muted" un-font="mono">
              {statusLabels[show.status]}
              {show.rating != null ? ` · ${show.rating.toFixed(1)}` : ""}
            </span>
          </span>
        </span>
      </Link>

      {!tree && expanded && (
        <div un-flex="~" un-gap="2">
          <label un-flex="1" un-min="w-0">
            <span className="sr-only">选择季</span>
            <select
              value={expanded.id}
              onChange={(event) => go(mediaHref("tv_season", event.target.value))}
              className="!text-[13px]"
              un-font="mono"
            >
              {seasons.map((season) => (
                <option key={season.id} value={season.id}>
                  S{season.number} · 第 {season.number} 季 · {formatCount(season.episodeCount)} 集
                </option>
              ))}
            </select>
          </label>
          <Link
            href={mediaHref("tv_season", expanded.id)}
            aria-label={`编辑第 ${expanded.number} 季`}
            aria-current={current.type === "tv_season" ? "page" : undefined}
            className={`admin-button !w-11 !px-0 ${current.type === "tv_season" ? "!border-[var(--accent-border)] !bg-[var(--accent-soft)] text-[var(--accent-light)]" : ""}`}
          >
            <span className="i-material-symbols-edit-rounded" un-size="4.5" aria-hidden="true" />
          </Link>
        </div>
      )}
      {episodes.length > JUMP_THRESHOLD && (
        <JumpNumberField
          label="跳到集号，按回车打开"
          placeholder="跳到集号"
          onJump={jump}
          scrollOnChange
          withSearchIcon
        />
      )}

      <div ref={scroller} un-flex="1" un-relative="~" un-overflow="y-auto" un-min="h-0">
        {!seasons.length && (
          <p un-p="x-2.5 y-2" un-text="sm fg-muted">
            还没有季，先新增第 1 季。
          </p>
        )}
        {tree ? (
          <ul un-space="y-0.5">
            {seasons.map((season) => {
              const open = season.id === expandedSeasonId;
              const selected = current.type === "tv_season" && current.id === season.id;
              return (
                <li key={season.id}>
                  <Link
                    href={mediaHref("tv_season", season.id)}
                    aria-current={selected ? "page" : undefined}
                    aria-expanded={open}
                    className={`flex min-h-11 items-center gap-2.5 rounded-xl border px-2.5 text-sm font-medium transition-colors ${selected ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-light)]" : "border-transparent text-white hover:bg-white/5"}`}
                  >
                    <span
                      className={`${open ? "i-material-symbols-expand-more-rounded text-amber-300" : "i-material-symbols-chevron-right-rounded text-fg-muted"} size-4 shrink-0`}
                      aria-hidden="true"
                    />
                    <span
                      className="text-[11px]"
                      un-p="x-2 y-px"
                      un-text="amber-300"
                      un-font="mono semibold"
                      un-bg="amber-500/10"
                      un-border="~ amber-500/25"
                      un-rounded="full"
                    >
                      S{season.number}
                    </span>
                    <span un-truncate="~">{season.title}</span>
                    <span un-m="l-auto" un-text="xs fg-muted" un-font="mono normal" un-whitespace="nowrap">
                      {formatCount(season.episodeCount)} 集 · {statusLabels[season.status]}
                    </span>
                  </Link>
                  {open && (
                    <div un-p="l-3" un-m="y-1 l-[1.125rem]" un-border="l amber-500/25">
                      {episodeList}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          episodeList
        )}
      </div>

      {expanded && nextEpisode && (
        <button type="button" onClick={() => onAdd("episode")} className="admin-add !justify-start">
          <span className="i-material-symbols-add-rounded" un-size="4.5" aria-hidden="true" />
          新增第 {formatCount(nextEpisode.number)} 集
          <span un-m="l-auto" un-text="xs [var(--accent-light)]/80" un-font="normal">
            第 {expanded.number} 季
          </span>
        </button>
      )}
      <div un-p="t-3" un-border="t white/10">
        <button type="button" onClick={() => onAdd("season")} className="admin-add !justify-start" un-w="full">
          <span className="i-material-symbols-add-rounded" un-size="4.5" aria-hidden="true" />
          新增第 {formatCount(structure.nextSeasonNumber)} 季
        </button>
      </div>
      <p className="text-[11px]" un-flex="~" un-gap="3.5" un-p="x-1" un-text="fg-muted" aria-hidden="true">
        <span un-inline-flex="~" un-items="center" un-gap="1.5">
          <StatusDot status="watched" />
          看过
        </span>
        <span un-inline-flex="~" un-items="center" un-gap="1.5">
          <StatusDot status="watching" />
          在看
        </span>
        <span un-inline-flex="~" un-items="center" un-gap="1.5">
          <StatusDot status="want_to_watch" />
          没看过
        </span>
      </p>
    </aside>
  );
}
