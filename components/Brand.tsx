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

  const mark = <Mark className={resolvedMarkClass} />;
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
      un-min="w-0"
    >
      {mark}
      {wordmark}
    </Link>
  );

  if (!showLinkedSubtitle || !subtitleHref || !SubtitleLink || !subtitleLabel) {
    return homeLink;
  }

  // Reserve the subtitle row inside the home link (invisible), then overlay a sibling
  // <a> so the memorial line is not nested. Mark size matches PunchMark (34px / 40px).
  return (
    <span
      un-relative="~"
      un-inline-flex="~"
      un-items="center"
      un-gap="2.5"
      un-min="w-0"
      className="[--brand-mark-size:34px] sm:[--brand-mark-size:2.5rem]"
    >
      <Link
        href={homeHref}
        className={homeLinkClassName}
        un-flex="~"
        un-items="center"
        un-gap="2.5"
        un-rounded="lg"
        un-cursor="pointer"
        un-min="w-0"
      >
        {mark}
        <span un-inline-flex="~" un-flex="col" un-items="start" un-gap="0.5" un-leading="none" un-min="w-0">
          {wordmark}
          <span
            aria-hidden="true"
            un-inline-flex="~"
            un-items="center"
            un-min="h-6"
            un-text="[10px]"
            un-font="mono medium"
            un-tracking="wider"
            un-uppercase="~"
            un-whitespace="nowrap"
            un-pointer-events="none"
            un-select="none"
            className="invisible"
          >
            {subtitleLabel}
          </span>
        </span>
      </Link>
      <span
        un-absolute="~"
        un-bottom="0"
        un-flex="~"
        un-items="center"
        un-pointer-events="none"
        style={{ left: "calc(var(--brand-mark-size) + 0.625rem)" }}
      >
        <span un-pointer-events="auto">
          <SubtitleLink href={subtitleHref} />
        </span>
      </span>
    </span>
  );
}
