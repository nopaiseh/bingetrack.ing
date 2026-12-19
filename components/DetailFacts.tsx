import type { ReactNode } from "react";
import MediaRatingBadge from "./MediaRatingBadge";

/** 共用事实格，保留词条语义、触控空间与窄屏自然换行。 */
export function DetailFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="detail-fact card-pad" un-bg="[var(--surface-panel)]">
      <dt un-text="sm fg-muted">{label}</dt>
      <dd un-flex="~ wrap" un-items="center" un-min="h-11 w-0" un-m="t-1" un-text="sm fg" un-leading="5">
        {children}
      </dd>
    </div>
  );
}

/** 详情页比目录卡片的评分更醒目，但沿用同一套十级评分与未评分语义。 */
export function DetailRating({ rating }: { rating: number | null | undefined }) {
  return <MediaRatingBadge rating={rating} size="lg" className="detail-rating" />;
}
