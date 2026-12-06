"use client";

import AnimatedNumber from "@/components/AnimatedNumber";
import { parseRuntimeParts } from "@/lib/format-runtime";

/** 将完成比例四舍五入为百分数并限制在 0 到 100；总数非正时返回 0。 */
function percent(value: number, total: number) {
  if (total <= 0) return 0;
  return Math.min(Math.max(Math.round((value / total) * 100), 0), 100);
}

/** 渲染拆分后的天、小时、分钟及对应动画数字；全 0 时兜底展示 0 分钟。 */
function RuntimeValue({ runtime }: { runtime: number }) {
  const { days, hours, minutes } = parseRuntimeParts(runtime);
  const isZero = days === 0 && hours === 0 && minutes === 0;

  return (
    <div un-flex="~ wrap" un-items="baseline" un-gap="x-2.5 y-1" un-m="b-2">
      {days > 0 && (
        <span un-inline-flex="~" un-items="baseline" un-gap="1">
          <span
            un-text="3xl white"
            un-font="mono"
            un-tracking="tighter"
            un-sm="text-4xl"
            un-lg="text-4xl"
            un-xl="text-5xl"
          >
            <AnimatedNumber value={days} />
          </span>
          <span un-text="fg-subtle sm" un-font="medium" un-sm="text-base">
            天
          </span>
        </span>
      )}
      {hours > 0 && (
        <span un-inline-flex="~" un-items="baseline" un-gap="1">
          <span
            un-text="3xl white"
            un-font="mono"
            un-tracking="tighter"
            un-sm="text-4xl"
            un-lg="text-4xl"
            un-xl="text-5xl"
          >
            <AnimatedNumber value={hours} />
          </span>
          <span un-text="fg-subtle sm" un-font="medium" un-sm="text-base">
            小时
          </span>
        </span>
      )}
      {(minutes > 0 || isZero) && (
        <span un-inline-flex="~" un-items="baseline" un-gap="1">
          <span
            un-text="3xl white"
            un-font="mono"
            un-tracking="tighter"
            un-sm="text-4xl"
            un-lg="text-4xl"
            un-xl="text-5xl"
          >
            <AnimatedNumber value={minutes} />
          </span>
          <span un-text="fg-subtle sm" un-font="medium" un-sm="text-base">
            分钟
          </span>
        </span>
      )}
    </div>
  );
}

/** 把观看分钟数换算为天、小时、分钟，展示已看、待看时长和完成比例。 */
export default function MediaRuntimeCards({
  watchedRuntime,
  unwatchedRuntime,
  totalRuntime,
}: {
  watchedRuntime: number;
  unwatchedRuntime: number;
  totalRuntime: number;
}) {
  const completionPercent = percent(watchedRuntime, totalRuntime);

  return (
    <div un-grid="~ cols-1" un-gap="4" un-md="grid-cols-2 gap-6" un-lg="grid-cols-3">
      <div
        className="surface-card"
        un-flex="~ col"
        un-justify="between"
        un-p="4"
        un-rounded="2xl"
        un-sm="p-5"
        un-lg="p-6"
      >
        <div>
          <div un-flex="~" un-items="center" un-gap="2" un-m="b-2" un-text="sm fg-muted">
            <div className="stat-icon" un-flex="~" un-items="center" un-justify="center" un-p="2" un-rounded="lg">
              <span
                className="i-material-symbols-play-circle-outline-rounded"
                un-inline-block="~"
                un-size="4"
                aria-hidden="true"
              />
            </div>
            <span un-text="sm fg-secondary" un-font="bold" un-tracking="wide">
              已看总时长
            </span>
          </div>
          <RuntimeValue runtime={watchedRuntime} />
        </div>
        <p un-p="t-4" un-m="t-4" un-text="xs fg-subtle" un-border="t white/10">
          倾注在光影与故事里的专注时光
        </p>
      </div>

      <div
        className="surface-card"
        un-flex="~ col"
        un-justify="between"
        un-p="4"
        un-rounded="2xl"
        un-sm="p-5"
        un-lg="p-6"
      >
        <div>
          <div un-flex="~" un-items="center" un-gap="2" un-m="b-2" un-text="sm fg-muted">
            <div className="stat-icon" un-flex="~" un-items="center" un-justify="center" un-p="2" un-rounded="lg">
              <span className="i-material-symbols-layers-rounded" un-inline-block="~" un-size="4" aria-hidden="true" />
            </div>
            <span un-text="sm fg-secondary" un-font="bold" un-tracking="wide">
              待看总时长
            </span>
          </div>
          <RuntimeValue runtime={unwatchedRuntime} />
        </div>
        <p un-p="t-4" un-m="t-4" un-text="xs fg-subtle" un-border="t white/10">
          等待翻开的精彩篇章
        </p>
      </div>

      <div
        className="surface-card"
        un-flex="~ col"
        un-justify="between"
        un-p="4"
        un-rounded="2xl"
        un-sm="p-5"
        un-lg="p-6"
      >
        <div>
          <div un-flex="~" un-items="center" un-gap="2" un-m="b-2" un-text="sm fg-muted">
            <div className="stat-icon" un-flex="~" un-items="center" un-justify="center" un-p="2" un-rounded="lg">
              <span
                className="i-material-symbols-pie-chart-outline-rounded"
                un-inline-block="~"
                un-size="4"
                aria-hidden="true"
              />
            </div>
            <span un-text="sm fg-secondary" un-font="bold" un-tracking="wide">
              完成进度
            </span>
          </div>
          <div un-flex="~" un-items="baseline" un-gap="2" un-m="b-2">
            <span
              un-text="3xl [var(--accent-light)]"
              un-font="mono"
              un-tracking="tighter"
              un-sm="text-4xl"
              un-lg="text-4xl"
              un-xl="text-5xl"
            >
              <AnimatedNumber value={completionPercent} />%
            </span>
            <span un-text="fg-subtle sm" un-font="medium" un-sm="text-base">
              已完成
            </span>
          </div>
        </div>
        <div un-p="t-4" un-m="t-4" un-border="t white/10">
          <div className="progress-track" un-overflow="hidden" un-w="full" un-h="2" un-rounded="full">
            <div className="progress-fill" un-h="full" un-rounded="full" style={{ width: `${completionPercent}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}
