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

  // One home link holds the mark and wordmark. The mark is taken out of flow so
  // the focus ring stays on that line and does not enclose the sibling memorial
  // link, while the mark itself is shifted to the two-line lockup's center.
  return (
    <span
      un-inline-flex="~"
      un-flex="col"
      un-items="start"
      un-shrink="0"
      un-min="w-0"
      className="brand-subtitle-lockup [--brand-mark-size:34px] sm:[--brand-mark-size:2.5rem]"
    >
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
        <span un-relative="~" un-shrink="0" un-self="stretch" style={{ width: "var(--brand-mark-size)" }}>
          <span un-absolute="~" un-left="0" style={{ top: "50%", transform: "translateY(calc(-50% + 7px))" }}>
            {mark}
          </span>
        </span>
        {wordmark}
      </Link>
      <span
        un-flex="~"
        un-items="center"
        style={{ marginLeft: "calc(var(--brand-mark-size) + 0.625rem)", marginTop: "0.125rem" }}
      >
        <SubtitleLink href={subtitleHref} />
      </span>
    </span>
  );
}
