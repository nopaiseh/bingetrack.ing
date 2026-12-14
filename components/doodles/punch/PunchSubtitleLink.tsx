import Link from "next/link";
import type { CSSProperties } from "react";

/** Gold star matching the Punch wordmark tittle. */
const STAR_GOLD = "#E8B84A";
/**
 * Light warm accent for the memorial line on dark header surfaces.
 * Contrast vs default canvas #0e0a12 and panel #16111b exceeds WCAG AA for normal text.
 * Do not use white on Punch orange (#E8722B).
 */
const LINE_ACCENT = "#F59A4A";

const LINK_STYLE: CSSProperties = {
  color: LINE_ACCENT,
};

/** Visible / accessible label (also used as an invisible layout spacer in Brand). */
export const PUNCH_SUBTITLE_LABEL = "★ RIP PUNCH · 了解更多 ›";

type PunchSubtitleLinkProps = {
  href: string;
  className?: string;
};

/**
 * Header memorial line: whole control links to the Punch story.
 * Visually ~10px; padded to a ≥24px tap target without shifting the lockup.
 */
export default function PunchSubtitleLink({ href, className }: PunchSubtitleLinkProps) {
  return (
    <Link
      href={href}
      aria-label={PUNCH_SUBTITLE_LABEL}
      className={`focus-ring punch-subtitle-link ${className ?? ""}`.trim()}
      style={LINK_STYLE}
      un-inline-flex="~"
      un-items="center"
      un-min="h-6"
      un-p="y-1"
      un-m="y--1"
      un-text="[10px]"
      un-font="mono medium"
      un-tracking="wider"
      un-uppercase="~"
      un-whitespace="nowrap"
      un-decoration="none"
      un-leading="none"
      un-rounded="sm"
    >
      <span aria-hidden="true" style={{ color: STAR_GOLD }}>
        ★{" "}
      </span>
      <span>
        RIP PUNCH · <span un-underline="~">了解更多</span>
        {" ›"}
      </span>
    </Link>
  );
}
