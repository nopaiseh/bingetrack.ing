"use client";

import { useDoodle } from "@/components/doodles/DoodleProvider";
import Link from "next/link";

/** Accessible, dismissible doodle banner. Hidden until client resolve + not dismissed. */
export default function DoodleBanner() {
  const { doodle, ready, bannerDismissed, dismissBanner } = useDoodle();
  const banner = doodle?.banner;

  if (!ready || !banner || bannerDismissed) return null;

  const linkLabel = banner.linkLabel ?? banner.href;
  const isInternal = banner.href?.startsWith("/") ?? false;

  return (
    <div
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
        {banner.href && linkLabel ? (
          isInternal ? (
            <Link
              href={banner.href}
              className="focus-ring"
              un-text="[var(--accent-hover)]"
              un-underline="~"
              un-rounded="sm"
            >
              {linkLabel}
            </Link>
          ) : (
            <a
              href={banner.href}
              className="focus-ring"
              un-text="[var(--accent-hover)]"
              un-underline="~"
              un-rounded="sm"
              rel={banner.href.startsWith("http") ? "noreferrer" : undefined}
              target={banner.href.startsWith("http") ? "_blank" : undefined}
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
