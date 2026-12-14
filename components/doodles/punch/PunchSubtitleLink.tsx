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

/** Visible / accessible label for the header memorial link. */
export const PUNCH_SUBTITLE_LABEL = "★ RIP PUNCH · 了解更多 ›";

type PunchSubtitleLinkProps = {
  href: string;
  className?: string;
};

/**
 * Header memorial line: whole control links to the Punch story.
 * Visually ~10px; the ≥24px tap target extends downward so it does not
 * overlap the home link or grow the header lockup past the navbar panel.
 */
export default function PunchSubtitleLink({ href, className }: PunchSubtitleLinkProps) {
  return (
    <Link
      href={href}
      aria-label={PUNCH_SUBTITLE_LABEL}
      className={`focus-ring punch-subtitle-link ${className ?? ""}`.trim()}
      style={LINK_STYLE}
      un-inline-flex="~"
      un-relative="~"
      un-z="1"
      un-items="start"
      un-min="h-6"
      un-p="t-0.5"
      un-m="b--3"
      un-text="[0.625rem]"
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
