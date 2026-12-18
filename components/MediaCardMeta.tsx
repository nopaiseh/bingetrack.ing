import { Fragment } from "react";
import MediaRatingBadge from "./MediaRatingBadge";

/** 目录和搜索卡片共用的轻量年份、评分与类型行，保留未评分卡片的行高。 */
export default function MediaCardMeta({
  year,
  rating,
  tags,
}: {
  year: string;
  rating: number | null | undefined;
  tags: readonly string[];
}) {
  return (
    <>
      <div un-flex="~ wrap" un-items="center" un-justify="between" un-gap="1.5" un-min="w-0 h-6" un-text="xs">
        <span un-shrink="0" un-text="fg-secondary" un-font="medium" un-whitespace="nowrap">
          {year}
        </span>
        {rating != null && <MediaRatingBadge rating={rating} size="sm" showTier />}
      </div>
      <div
        className="media-card-tags"
        un-flex="~"
        un-items="center"
        un-gap="1"
        un-overflow="hidden"
        un-w="full"
        un-min="h-6"
        aria-label={tags.length ? `类型与语言：${tags.join("、")}` : undefined}
      >
        {tags.map((tag, index) => (
          <Fragment key={`${tag}-${index}`}>
            {index > 0 && (
              <span className="media-card-tag-separator" aria-hidden="true">
                ·
              </span>
            )}
            <span className="media-card-tag" title={tag}>
              {tag}
            </span>
          </Fragment>
        ))}
      </div>
    </>
  );
}
