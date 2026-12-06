import type { ReactElement } from "react";
import { READ_STATUS_DISPLAY, resolveWatchStatus } from "@/components/watch-status";
import { listenStatusLabel } from "@/lib/listen-status";

export type MediaCardStatusKind = "watch" | "book" | "listen";

interface StatusBadgeConfig {
  label: string;
  dotClass: string;
  pulse?: boolean;
  borderClass: string;
  textClass: string;
}

/** 解析观看／阅读／收听状态值，返回与全站一致的红绿灯样式；未记录状态返回 null。 */
export function getStatusBadgeConfig(
  status: string | null | undefined,
  kind: MediaCardStatusKind = "watch",
): StatusBadgeConfig | null {
  const config = resolveWatchStatus(status);
  if (!config) return null;
  const bookLabel =
    kind === "book" && (status === "watched" || status === "want_to_watch" || status === "in_progress")
      ? READ_STATUS_DISPLAY[status]
      : null;
  const listenLabel = kind === "listen" ? listenStatusLabel(status) : null;
  return {
    label: bookLabel ?? listenLabel ?? config.label,
    dotClass: config.dotClass,
    ...(config.pulse ? { pulse: true } : {}),
    borderClass: config.borderClass,
    textClass: config.textClass,
  };
}

/** 渲染卡片右上角的红绿灯状态微光徽标（完成=绿，进行中=黄，想要=强调色）。 */
export default function MediaCardStatusBadge({
  status,
  className = "",
  placement = "overlay",
  kind = "watch",
}: {
  status?: string | null;
  className?: string;
  /** overlay 盖在海报角上；inline 跟在年份后面，给搜索海报网格用。 */
  placement?: "overlay" | "inline";
  /** book：想读／在读／读过；listen：想听／在听／听过；其余用观看文案。 */
  kind?: MediaCardStatusKind;
}): ReactElement | null {
  const config = getStatusBadgeConfig(status, kind);
  if (!config) return null;
  const ariaKind = kind === "book" ? "阅读状态" : kind === "listen" ? "收听状态" : "观看状态";
  return (
    <div
      data-testid="media-card-status-badge"
      className={`pointer-events-none inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium ${
        placement === "overlay"
          ? "absolute top-2 right-2 z-10 bg-[var(--canvas)] transition-opacity duration-300"
          : "bg-transparent"
      } ${config.borderClass} ${config.textClass} ${className}`}
      aria-label={`${ariaKind}：${config.label}`}
      title={config.label}
    >
      {config.pulse ? (
        <span un-flex="~" un-relative="~" un-size="1.5">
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
          <span className={`relative inline-flex size-1.5 rounded-full ${config.dotClass}`} />
        </span>
      ) : (
        <span className={`inline-block size-1.5 rounded-full ${config.dotClass}`} />
      )}
      <span>{config.label}</span>
    </div>
  );
}
