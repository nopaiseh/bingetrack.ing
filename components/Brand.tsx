"use client";

import BrandMark from "@/components/BrandMark";
import BrandWordmark from "@/components/BrandWordmark";
import { useDoodle } from "@/components/doodles/DoodleProvider";
import { isSafeSitePath } from "@/lib/doodles/safe-urls";
import type { BrandProps } from "@/lib/doodles/types";
import Link from "next/link";

/**
 * Unified logo + wordmark. Outside an active doodle window (or before hydration)
 * this is pixel-identical to the previous Navbar/Footer/ManageNav markup.
 *
 * Pass `homeHref` so Brand owns the home link. Header memorial lines use
 * `subtitle="link"` (sibling under the wordmark); footer uses `subtitle="plain"`.
 */
export default function Brand({
  variant = "public",
  markClassName,
  wordmarkClassName,
  markOnly = false,
  homeHref,
  homeLinkClassName,
  subtitle = "none",
}: BrandProps) {
  const { doodle, ready } = useDoodle();
  const active = ready ? doodle : null;
  const Mark = active?.Mark ?? BrandMark;
  const Wordmark = active?.Wordmark ?? BrandWordmark;

  // Public doodle Marks may set their own box size (e.g. Punch's larger full-body art).
  // Admin stays size-6 so ManageNav layout does not shift.
  const resolvedMarkClass =
    markClassName ??
    (variant === "admin"
      ? "size-6 shrink-0"
      : active?.Mark
        ? "shrink-0"
        : "size-6 text-white/90 group-hover:rotate-12 transition-transform duration-300");

  const subtitleHref =
    active?.subtitleLink && isSafeSitePath(active.subtitleLink.href) ? active.subtitleLink.href : null;
  const SubtitleLink = active?.subtitleLink?.Link;
  const subtitleLabel = active?.subtitleLink?.label;
  const showLinkedSubtitle =
    variant === "public" && subtitle === "link" && Boolean(subtitleHref && SubtitleLink && subtitleLabel);
  const wordmarkSubtitle = variant === "public" && subtitle === "plain" ? "plain" : "none";

  // The home link is a flex item; keep the mark from collapsing when the header is tight.
  const markClass =
    homeHref && !resolvedMarkClass.split(/\s+/).includes("shrink-0")
      ? `${resolvedMarkClass} shrink-0`
      : resolvedMarkClass;
  const mark = <Mark className={markClass} />;
  const wordmark = !markOnly ? (
    <Wordmark variant={variant} className={wordmarkClassName} subtitle={wordmarkSubtitle} />
  ) : null;

  if (!homeHref) {
    return (
      <>
        {mark}
        {wordmark}
      </>
    );
  }

  const homeLink = (
    <Link
      href={homeHref}
      className={homeLinkClassName}
      un-flex="~"
      un-items="center"
      un-gap="2.5"
      un-rounded="lg"
      un-cursor="pointer"
      un-shrink="0"
    >
      {mark}
      {wordmark}
    </Link>
  );

  if (!showLinkedSubtitle || !subtitleHref || !SubtitleLink || !subtitleLabel) {
    return homeLink;
  }

  // Match production PunchWordmark spacing (`un-gap="0.5"` = 0.125rem). The mark is
  // absolutely centered on the two-line lockup with an em nudge so its intrinsic size
  // cannot stretch row 1 and reopen the word→subtitle gap. Home focus ring still wraps
  // the lockup box (≈ mark height). Memorial tap target overflows row 2 downward.
  return (
    <span
      un-relative="~"
      un-shrink="0"
      un-min="w-0"
      className="brand-subtitle-lockup [--brand-mark-size:2.125rem] sm:[--brand-mark-size:2.5rem]"
      style={{
        display: "inline-grid",
        gridTemplateColumns: "var(--brand-mark-size) auto",
        gridTemplateRows: "auto 0.625rem",
        columnGap: "0.625rem",
        rowGap: "0.125rem",
        alignItems: "start",
      }}
    >
      <Link
        href={homeHref}
        className={homeLinkClassName}
        un-rounded="lg"
        un-cursor="pointer"
        un-shrink="0"
        style={{
          gridColumn: "1 / -1",
          gridRow: "1 / -1",
          display: "grid",
          gridTemplateColumns: "subgrid",
          gridTemplateRows: "subgrid",
          alignItems: "start",
        }}
      >
        <span
          un-shrink="0"
          style={{
            gridColumn: 1,
            gridRow: "1 / -1",
            alignSelf: "stretch",
            position: "relative",
            width: "var(--brand-mark-size)",
            // Abspos mark only — no intrinsic height that would stretch the wordmark row.
            overflow: "visible",
          }}
        >
          <span
            un-inline-flex="~"
            un-items="center"
            un-justify="center"
            style={{
              position: "absolute",
              left: 0,
              // Center on the rem/em-sized two-line lockup (scales with font; replaces +7px).
              top: "50%",
              transform: "translateY(-50%)",
              width: "var(--brand-mark-size)",
              height: "var(--brand-mark-size)",
            }}
          >
            {mark}
          </span>
        </span>
        <span style={{ gridColumn: 2, gridRow: 1 }}>{wordmark}</span>
        <span aria-hidden="true" style={{ gridColumn: 2, gridRow: 2 }} />
      </Link>
      <span
        un-z="1"
        style={{
          gridColumn: 2,
          gridRow: 2,
          position: "relative",
          height: "0.625rem",
          overflow: "visible",
        }}
      >
        <span style={{ position: "absolute", left: 0, top: 0, display: "flex" }}>
          <SubtitleLink href={subtitleHref} />
        </span>
      </span>
    </span>
  );
}
