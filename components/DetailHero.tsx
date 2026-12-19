import Image from "next/image";
import type { ReactNode } from "react";
import LetterTile from "./LetterTile";

/** 匹配 globals.css 中 .detail-hero 的三档封面宽度。 */
const DETAIL_COVER_SIZES = "(min-width: 1024px) 160px, (min-width: 640px) 128px, 80px";

/** 五类媒体共享的紧凑详情展台；封面仅加载一次，不使用剧照背景。 */
export default function DetailHero({
  title,
  coverUrl,
  square = false,
  children,
}: {
  title: string;
  coverUrl: string | null | undefined;
  square?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="detail-hero">
      <div
        data-poster
        className="detail-hero-cover"
        un-relative="~"
        un-overflow="hidden"
        data-shape={square ? "square" : "portrait"}
        un-w="full"
        un-rounded="xl"
      >
        {coverUrl ? (
          <Image src={coverUrl} alt="" fill sizes={DETAIL_COVER_SIZES} un-object="cover" preload fetchPriority="high" />
        ) : (
          <LetterTile title={title} decorative />
        )}
      </div>
      <div className="detail-hero-copy">
        <h1 un-text="balance 2xl fg" un-font="semibold" un-tracking="tight" un-break="words" un-sm="text-4xl">
          {title}
        </h1>
        {children}
      </div>
    </div>
  );
}
