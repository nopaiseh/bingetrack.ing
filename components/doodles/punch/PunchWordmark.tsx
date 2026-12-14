import type { DoodleWordmarkProps } from "@/lib/doodles/types";

/** Small gold star that replaces the tittle of the i (design B2 星点相伴). */
function StarTittle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={className} aria-hidden="true" focusable="false">
      <path fill="#E8B84A" d="M6 0.6 7.35 4.2 11.2 4.35 8.2 6.9 9.2 10.7 6 8.7 2.8 10.7 3.8 6.9 0.8 4.35 4.65 4.2Z" />
    </svg>
  );
}

/** Tiny orange plush face that replaces the period before "ing". */
function PlushDot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="7.25" fill="#E8722B" />
      <circle cx="5.6" cy="7.1" r="1.15" fill="#2A1810" />
      <circle cx="10.4" cy="7.1" r="1.15" fill="#2A1810" />
      <path d="M5.8 10.1 Q8 11.6 10.2 10.1" fill="none" stroke="#2A1810" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

/** Dotless ı with an absolutely positioned gold star as the tittle. */
function StarredI({ starClassName }: { starClassName: string }) {
  return (
    <span un-relative="~" un-inline-block="~" un-leading="none">
      {/* U+0131 Latin small letter dotless i — star sits where the tittle would be. */}
      ı
      <StarTittle
        className={`pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-[70%] ${starClassName}`}
      />
    </span>
  );
}

/** Non-link memorial line for the footer (years kept; no nested anchors). */
function PlainSubtitle() {
  return (
    <span
      aria-hidden="true"
      un-text="[0.625rem] fg-subtle"
      un-font="mono medium"
      un-tracking="wider"
      un-uppercase="~"
      un-whitespace="nowrap"
    >
      RIP PUNCH · 2025–2026
    </span>
  );
}

/**
 * Punch memorial wordmark (design B2): star on the i, plush-face period, warm "ing",
 * plus an optional quiet RIP line. Accessible name stays "bingetrack.ing".
 *
 * Header uses `subtitle="none"` and a sibling `PunchSubtitleLink` so the memorial
 * line is not nested inside the home `<a>`. Footer keeps `subtitle="plain"`.
 */
export default function PunchWordmark({ variant = "public", className, subtitle = "plain" }: DoodleWordmarkProps) {
  if (variant === "admin") {
    // No truncate: the absolute star tittle paints above the glyph and must not clip.
    return (
      <span className={className} un-text="sm" un-font="mono medium" un-tracking="tight" un-overflow="visible">
        <span un-sr-only="~">bingetrack.ing</span>
        <span aria-hidden="true" un-inline-flex="~" un-items="baseline" un-whitespace="nowrap" un-overflow="visible">
          b
          <StarredI starClassName="size-2.5" />
          ngetrack
          <PlushDot className="mx-0.5 size-3 translate-y-[0.05em] shrink-0" />
          <span un-text="[var(--accent)]">ing</span>
        </span>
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
      <span un-sr-only="~">bingetrack.ing</span>
      <span
        aria-hidden="true"
        un-inline-flex="~"
        un-items="baseline"
        un-whitespace="nowrap"
        un-text="xl fg"
        un-font="mono light"
        un-tracking="tight"
      >
        b
        <StarredI starClassName="size-3" />
        ngetrack
        <PlushDot className="mx-0.5 size-3.5 translate-y-[0.05em] shrink-0" />
        <span un-text="[var(--accent)]" un-font="medium">
          ing
        </span>
      </span>
      {showPlainSubtitle ? <PlainSubtitle /> : null}
    </span>
  );
}
