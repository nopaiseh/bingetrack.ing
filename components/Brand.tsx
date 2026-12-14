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

  // In-flow 2-row lockup: mark spans both rows so the home focus ring wraps the full
  // icon, and align-self:center keeps it vertically centered on the wordmark + memorial
  // stack at any font size (replaces the old +7px translate offset). The real memorial
  // link overlays the em-sized spacer as a sibling so it stays outside the home `<a>`.
  return (
    <span
      un-inline-flex="~"
      un-flex="col"
      un-items="start"
      un-shrink="0"
      un-min="w-0"
      className="brand-subtitle-lockup [--brand-mark-size:2.125rem] sm:[--brand-mark-size:2.5rem]"
    >
      <Link
        href={homeHref}
        className={homeLinkClassName}
        un-rounded="lg"
        un-cursor="pointer"
        un-shrink="0"
        style={{
          display: "inline-grid",
          gridTemplateColumns: "var(--brand-mark-size) auto",
          gridTemplateRows: "auto auto",
          columnGap: "0.625rem",
          rowGap: "0.125em",
          alignItems: "start",
        }}
      >
        <span
          un-inline-flex="~"
          un-items="center"
          un-justify="center"
          un-shrink="0"
          style={{
            gridColumn: 1,
            gridRow: "1 / -1",
            alignSelf: "start",
            width: "var(--brand-mark-size)",
            height: "var(--brand-mark-size)",
            // Em offset (was +7px): half the memorial line so the mark stays
            // centered on the two-line lockup as root font size changes.
            // margin (not transform) so the home focus ring still encloses the icon.
            marginTop: "0.375em",
          }}
        >
          {mark}
        </span>
        <span style={{ gridColumn: 2, gridRow: 1 }}>{wordmark}</span>
        <span
          aria-hidden="true"
          style={{
            gridColumn: 2,
            gridRow: 2,
            fontSize: "0.625em",
            lineHeight: 1,
            visibility: "hidden",
            pointerEvents: "none",
            whiteSpace: "nowrap",
            userSelect: "none",
          }}
        >
          {"\u00a0"}
        </span>
      </Link>
      <span
        un-relative="~"
        un-z="1"
        style={{
          marginLeft: "calc(var(--brand-mark-size) + 0.625rem)",
          // Pull up over the home-link spacer so the memorial sits under the wordmark.
          marginTop: "calc(-0.625em - 0.125em)",
        }}
      >
        <SubtitleLink href={subtitleHref} />
      </span>
    </span>
  );
}
