import type { DoodleWordmarkProps } from "@/lib/doodles/types";

/** Non-link seasonal line for the footer (no nested anchors). */
function PlainSubtitle() {
  return (
    <span
      aria-hidden="true"
      un-text="[0.625rem] fg-subtle"
      un-font="mono medium"
      un-tracking="wider"
      un-whitespace="nowrap"
    >
      圣诞快乐 · 2026
    </span>
  );
}

/**
 * Christmas 2026 wordmark: default bingetrack.ing lockup plus an optional
 * plain footer line. Header stays single-line (`subtitle="none"`); no
 * subtitleLink / dedicated doodle page.
 */
export default function ChristmasWordmark({
  variant = "public",
  className,
  subtitle = "plain",
}: DoodleWordmarkProps) {
  if (variant === "admin") {
    return (
      <span className={className} un-text="sm" un-font="mono medium" un-tracking="tight" un-truncate="~">
        bingetrack<span un-text="[var(--accent)]">.</span>ing
      </span>
    );
  }

  const showPlainSubtitle = subtitle === "plain";

  return (
    <span
      className={className}
      un-inline-flex="~"
      un-flex="col"
      un-items="start"
      un-gap="0.5"
      un-leading="none"
      un-shrink="0"
    >
      <span un-text="xl fg" un-font="mono light" un-tracking="tight">
        bingetrack
        <span un-m="x--0.5" un-text="[var(--accent)]" un-font="black">
          .
        </span>
        ing
      </span>
      {showPlainSubtitle ? <PlainSubtitle /> : null}
    </span>
  );
}
