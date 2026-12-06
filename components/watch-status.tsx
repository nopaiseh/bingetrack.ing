import type { ReactNode } from "react";

export type WatchStatusId = "watched" | "watching" | "want_to_watch" | "in_progress";

export interface WatchStatus {
  id: WatchStatusId;
  label: "已看" | "在看" | "想看" | "在读" | "读过" | "想读";
  dotClass: string;
  borderClass: string;
  textClass: string;
  surfaceClass: string;
  pulse?: boolean;
  icon: string;
}

/** 公开页面共用的观看／阅读状态：文案和颜色只在这里定义。 */
export const WATCH_STATUSES: Record<WatchStatusId, WatchStatus> = {
  watched: {
    id: "watched",
    label: "已看",
    dotClass: "bg-[var(--ok)]",
    borderClass: "border-[color-mix(in_srgb,var(--ok)_45%,var(--border))]",
    textClass: "text-[var(--ok)]",
    surfaceClass: "bg-[var(--ok-soft)]",
    icon: "i-material-symbols-check-circle-rounded",
  },
  watching: {
    id: "watching",
    label: "在看",
    dotClass: "bg-[var(--warn)]",
    borderClass: "border-[color-mix(in_srgb,var(--warn)_45%,var(--border))]",
    textClass: "text-[var(--warn)]",
    surfaceClass: "bg-[var(--warn-soft)]",
    pulse: true,
    icon: "i-material-symbols-play-circle-outline-rounded",
  },
  want_to_watch: {
    id: "want_to_watch",
    label: "想看",
    dotClass: "bg-[var(--accent)]",
    borderClass: "border-[var(--accent-border)]",
    textClass: "text-[var(--accent-hover)]",
    surfaceClass: "bg-[var(--accent-soft)]",
    icon: "i-material-symbols-bookmark-outline-rounded",
  },
  in_progress: {
    id: "in_progress",
    label: "在读",
    dotClass: "bg-[var(--warn)]",
    borderClass: "border-[color-mix(in_srgb,var(--warn)_45%,var(--border))]",
    textClass: "text-[var(--warn)]",
    surfaceClass: "bg-[var(--warn-soft)]",
    pulse: true,
    icon: "i-material-symbols-menu-book-outline-rounded",
  },
};

/** 图书卡片／详情用的阅读状态文案（同 DB 值，展示动词不同）。 */
export const READ_STATUS_DISPLAY: Record<"watched" | "want_to_watch" | "in_progress", string> = {
  watched: "读过",
  want_to_watch: "想读",
  in_progress: "在读",
};

const DB_STATUS_IDS = new Set<string>(Object.keys(WATCH_STATUSES));

/** 只认数据库枚举（watched / watching / want_to_watch / in_progress）；未记录和未知值返回 null。 */
export function resolveWatchStatus(status: string | null | undefined): WatchStatus | null {
  if (!status) return null;
  const id = status.trim();
  if (!DB_STATUS_IDS.has(id)) return null;
  return WATCH_STATUSES[id as WatchStatusId];
}

function StatusMark({ status }: { status: WatchStatus }): ReactNode {
  if (status.pulse) {
    return (
      <span un-flex="~" un-relative="~" un-size="2" aria-hidden="true">
        <span
          un-inline-flex="~"
          un-absolute="~"
          un-w="full"
          un-h="full"
          un-bg="[var(--warn)]"
          un-rounded="full"
          un-opacity="75"
          un-duration="1000"
          un-animate="ping"
        />
        <span className={`relative inline-flex size-2 rounded-full ${status.dotClass}`} />
      </span>
    );
  }
  return <span className={`${status.icon} inline-block size-3.5`} aria-hidden="true" />;
}

/** 详情、季列表和单集行共用的状态胶囊。卡片角标仍用定位过的 MediaCardStatusBadge。 */
export function WatchStatusBadge({
  status,
  fallback = null,
  className = "",
}: {
  status?: string | null;
  fallback?: WatchStatusId | null;
  className?: string;
}) {
  const config = resolveWatchStatus(status) ?? (fallback ? WATCH_STATUSES[fallback] : null);
  if (!config) return null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium ${config.borderClass} ${config.surfaceClass} ${config.textClass} ${className}`}
      aria-label={`观看状态：${config.label}`}
    >
      <StatusMark status={config} />
      {config.label}
    </span>
  );
}
