"use client";

import { useDoodle } from "@/components/doodles/DoodleProvider";
import { resolveBannerHref } from "@/lib/doodles/safe-urls";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** Fallback pill height + gap under the fixed nav (~28px + 8px). */
const BANNER_OFFSET = "2.25rem";

/** Gold star accent used by the Punch wordmark. */
const STAR_GOLD = "#E8B84A";

const PILL_STYLE: CSSProperties = {
  borderColor: "#E8722B",
  height: "28px",
};

/**
 * Render banner copy with a gold leading ★ and accent “了解更多” when present.
 * The whole string stays in the accessible name of the surrounding link.
 */
function BannerPillLabel({ text }: { text: string }): ReactNode {
  const match = /^(★)\s*(.*?)\s*·\s*(了解更多)$/u.exec(text);
  if (!match) return text;
  const [, star, body, cta] = match;
  // Keep spaces inside the colored spans so the link accessible name stays
  // "★ 谨此纪念 Punch · 了解更多" (not collapsed across element boundaries).
  return (
    <>
      <span style={{ color: STAR_GOLD }}>{`${star} `}</span>
      <span>{`${body} · `}</span>
      <span style={{ color: "var(--accent)" }}>{cta}</span>
    </>
  );
}

/** Centered non-dismissible doodle notice pill. Hidden until client resolve. */
export default function DoodleBanner() {
  const { doodle, ready } = useDoodle();
  const banner = doodle?.banner;
  const visible = Boolean(ready && banner);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!visible) {
      root.style.removeProperty("--doodle-banner-offset");
      return;
    }

    const apply = () => {
      const el = rootRef.current;
      if (!el) {
        root.style.setProperty("--doodle-banner-offset", BANNER_OFFSET);
        return;
      }
      // Pill sits below the nav; reserve its height so page-top content clears it.
      const height = el.getBoundingClientRect().height;
      root.style.setProperty("--doodle-banner-offset", `${Math.ceil(height + 8)}px`);
    };

    apply();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(apply) : null;
    if (rootRef.current && observer) observer.observe(rootRef.current);
    window.addEventListener("resize", apply);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", apply);
      root.style.removeProperty("--doodle-banner-offset");
    };
  }, [visible]);

  if (!visible || !banner) return null;

  const resolvedHref = resolveBannerHref(banner.href);
  if (!resolvedHref) return null;

  const pill =
    resolvedHref.kind === "internal" ? (
      <Link
        href={resolvedHref.href}
        className="focus-ring surface-panel"
        style={PILL_STYLE}
        un-flex="~"
        un-items="center"
        un-justify="center"
        un-p="x-3"
        un-text="xs fg"
        un-rounded="full"
        un-whitespace="nowrap"
        un-max="w-full"
        un-decoration="none"
        un-shrink="0"
      >
        <BannerPillLabel text={banner.text} />
      </Link>
    ) : (
      <a
        href={resolvedHref.href}
        className="focus-ring surface-panel"
        style={PILL_STYLE}
        un-flex="~"
        un-items="center"
        un-justify="center"
        un-p="x-3"
        un-text="xs fg"
        un-rounded="full"
        un-whitespace="nowrap"
        un-max="w-full"
        un-decoration="none"
        un-shrink="0"
        rel="noreferrer"
        target="_blank"
      >
        <BannerPillLabel text={banner.text} />
      </a>
    );

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="站点主题提示"
      un-fixed="~"
      un-inset="x-0"
      un-top="[calc(var(--nav-top)+var(--nav-bar)+0.35rem)]"
      un-z="40"
      un-flex="~"
      un-justify="center"
      un-pointer-events="none"
    >
      <div un-pointer-events="auto">{pill}</div>
    </div>
  );
}
