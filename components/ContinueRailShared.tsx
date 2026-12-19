"use client";

import { useState } from "react";
import Image from "next/image";
import LetterTile from "@/components/LetterTile";
import { RAIL_POSTER_SIZES } from "@/lib/poster-image-sizes";

/** 首页继续横滑栏共用的封面组件（支持 2:3 影视／图书与 1:1 专辑，失败自动降级首字色块）。 */
export function RailCover({
  src,
  title,
  aspect = "2/3",
  eager = false,
}: {
  src: string | null;
  title: string;
  aspect?: "2/3" | "square";
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = failed ? null : src;
  const aspectClass = aspect === "square" ? "aspect-square" : "aspect-2/3";

  if (!resolvedSrc) {
    return (
      <div className={`relative w-full overflow-hidden ${aspectClass}`} data-poster-fallback="">
        <LetterTile title={title} decorative className="h-full w-full" />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden ${aspectClass} ${aspect === "square" ? "bg-black/20" : "image-placeholder"}`}
    >
      <Image
        src={resolvedSrc}
        alt=""
        fill
        sizes={RAIL_POSTER_SIZES}
        un-object="cover"
        loading={eager ? "eager" : "lazy"}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

/** 首页继续横滑栏共用的卡片标题样式。 */
export function RailCardTitle({ title }: { title: string }) {
  return (
    <h3
      un-min="h-10"
      un-text="sm fg"
      un-font="semibold"
      un-leading="5"
      un-line-clamp="2"
      un-transition="colors"
      un-duration="300"
      un-group-hover="text-[var(--accent-hover)]"
      title={title}
    >
      {title}
    </h3>
  );
}

/** 首页继续横滑栏共用的进度条（已看集数／已听曲目数）。 */
export function RailProgressBar({ watched, total, label }: { watched: number; total: number; label: string }) {
  const percent = total <= 0 ? 0 : Math.min(100, Math.max(0, Math.round((watched / total) * 100)));
  const max = total > 0 ? total : 1;
  const now = total <= 0 ? 0 : Math.min(total, Math.max(0, watched));

  return (
    <div
      className="progress-track"
      un-overflow="hidden"
      un-h="1"
      un-rounded="full"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={now}
      aria-label={label}
    >
      <div className="progress-fill" un-h="full" un-rounded="full" style={{ width: `${percent}%` }} />
    </div>
  );
}
