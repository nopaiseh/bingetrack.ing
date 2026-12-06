"use client";

import AnimatedNumber from "@/components/AnimatedNumber";

/** 展示媒体类别标题、总数量、观看进度和平均评分；评分为 null 时显示「暂无评分」。 */
export default function CategoryHeaderCards({
  year,
  categoryName,
  watchedCount,
  totalCount,
  watchedPercent,
  avgRating,
  avgRatingPercent,
}: {
  year: string;
  categoryName: string;
  watchedCount: number;
  totalCount: number;
  watchedPercent: number;
  avgRating: number | null;
  avgRatingPercent: number;
}) {
  const safeWatched = Number.isFinite(watchedCount) ? watchedCount : 0;
  const safeTotal = Number.isFinite(totalCount) ? totalCount : 0;
  const safePercent = Number.isFinite(watchedPercent) ? watchedPercent : 0;
  const safeRatingPercent = Number.isFinite(avgRatingPercent) ? avgRatingPercent : 0;
  const hasRating = avgRating != null && Number.isFinite(avgRating);

  return (
    <div un-grid="~ cols-1" un-gap="4" un-md="grid-cols-2 gap-6" un-lg="grid-cols-4">
      <div
        className="surface-card"
        un-flex="~ col"
        un-justify="center"
        un-col="span-1"
        un-p="4"
        un-rounded="2xl"
        un-sm="p-5"
        un-lg="col-span-3 p-6"
      >
        <div un-flex="~" un-items="center" un-justify="between" un-m="b-4" un-text="fg-secondary">
          <h3 un-text="lg" un-font="semibold">
            {year} {categoryName} 阅览进度
          </h3>
        </div>
        <div>
          <div un-flex="~" un-items="baseline" un-gap="2" un-m="b-2">
            <span un-text="4xl white" un-font="mono">
              <AnimatedNumber value={safeWatched} />
            </span>
            <span un-text="sm fg-secondary" un-font="medium">
              / <AnimatedNumber value={safeTotal} /> 部 (已看 / 总数)
            </span>
          </div>
          <div className="progress-track" un-overflow="hidden" un-w="full" un-h="2" un-rounded="full">
            <div
              className="progress-fill"
              un-h="full"
              un-rounded="full"
              style={{
                width: `${safePercent}%`,
                transition: "width 1s cubic-bezier(0.4, 0, 0.2, 1)",
              }}
            />
          </div>
        </div>
      </div>

      <div
        className="surface-card"
        un-flex="~ col"
        un-justify="center"
        un-col="span-1"
        un-p="4"
        un-rounded="2xl"
        un-sm="p-5"
        un-lg="p-6"
      >
        <div un-flex="~" un-items="center" un-justify="between" un-m="b-4" un-text="fg-secondary">
          <h3 un-text="lg" un-font="semibold">
            平均{categoryName}评分
          </h3>
        </div>
        <div>
          {hasRating ? (
            <>
              <div un-flex="~" un-items="baseline" un-gap="2" un-m="b-2">
                <span un-text="4xl white" un-font="mono">
                  <AnimatedNumber value={avgRating} decimals={1} />
                </span>
                <span un-text="sm fg-secondary" un-font="medium">
                  / 10
                </span>
              </div>
              <div className="progress-track" un-overflow="hidden" un-w="full" un-h="2" un-rounded="full">
                <div
                  className="progress-fill"
                  un-h="full"
                  un-rounded="full"
                  style={{
                    width: `${safeRatingPercent}%`,
                    transition: "width 1s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                />
              </div>
            </>
          ) : (
            <p un-text="2xl fg-muted" un-font="medium" un-sm="text-3xl">
              暂无评分
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
