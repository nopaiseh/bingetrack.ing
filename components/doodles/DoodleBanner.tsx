"use client";

import { useDoodle } from "@/components/doodles/DoodleProvider";
import { resolveBannerHref } from "@/lib/doodles/safe-urls";
import Link from "next/link";
import { useEffect, useRef } from "react";

/** Approximate banner block height + gap under the fixed nav (matches py-2 + text-sm + close). */
const BANNER_OFFSET = "2.75rem";

/** Accessible, dismissible doodle banner. Hidden until client resolve + not dismissed. */
export default function DoodleBanner() {
  const { doodle, ready, bannerDismissed, dismissBanner } = useDoodle();
  const banner = doodle?.banner;
  const visible = Boolean(ready && banner && !bannerDismissed);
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
      // Banner sits below the nav; reserve its height so page-top content clears it.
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
  const linkLabel = banner.linkLabel ?? resolvedHref?.href ?? undefined;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="站点主题提示"
      className="surface-panel"
      un-fixed="~"
      un-inset="x-0"
      un-top="[calc(var(--nav-top)+var(--nav-bar)+0.35rem)]"
      un-z="40"
      un-m="x-auto"
      un-p="x-3 y-2"
      un-max="w-7xl"
      un-flex="~"
      un-items="center"
      un-justify="between"
      un-gap="3"
      un-text="sm fg"
      un-rounded="xl"
      un-pointer-events="auto"
      un-sm="px-4"
      style={{ width: "calc(100% - 2rem)" }}
    >
      <p un-m="0" un-flex="~ 1 wrap" un-items="center" un-gap="x-2 y-1">
        <span>{banner.text}</span>
        {resolvedHref && linkLabel ? (
          resolvedHref.kind === "internal" ? (
            <Link
              href={resolvedHref.href}
              className="focus-ring"
              un-text="[var(--accent-hover)]"
              un-underline="~"
              un-rounded="sm"
            >
              {linkLabel}
            </Link>
          ) : (
            <a
              href={resolvedHref.href}
              className="focus-ring"
              un-text="[var(--accent-hover)]"
              un-underline="~"
              un-rounded="sm"
              rel="noreferrer"
              target="_blank"
            >
              {linkLabel}
            </a>
          )
        ) : null}
      </p>
      <button
        type="button"
        onClick={dismissBanner}
        aria-label="关闭提示"
        className="focus-ring tap-target-expand"
        un-flex="~"
        un-items="center"
        un-justify="center"
        un-shrink="0"
        un-size="8"
        un-text="fg-secondary"
        un-rounded="full"
        un-cursor="pointer"
        un-hover="text-white bg-white/5"
      >
        <span className="i-material-symbols-close-rounded" un-size="4.5" aria-hidden="true" />
      </button>
    </div>
  );
}
