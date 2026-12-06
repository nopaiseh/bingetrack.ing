/** 按传入样式渲染带微光波浪动效的统一占位块。 */
export function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div className={`shimmer-wave rounded-xl ${className}`} />;
}

/** 模拟海报卡片的图片、两行标题及辅助信息布局，与真实卡片尺寸完全对齐防抖。 */
function PosterSkeleton() {
  return (
    <div
      className="surface-card"
      un-flex="~ none col"
      un-shrink="0"
      un-overflow="hidden"
      un-w="40"
      un-rounded="xl"
      un-sm="w-48"
    >
      <div
        un-flex="~"
        un-relative="~"
        un-items="center"
        un-justify="center"
        un-overflow="hidden"
        un-aspect="2/3"
        un-w="full"
        un-bg="white/4"
      >
        <SkeletonBlock className="absolute inset-0 rounded-none bg-transparent" />
        <span
          className="i-material-symbols-image-outline-rounded"
          un-inline-block="~"
          un-size="8"
          un-text="white/15"
          un-drop="shadow"
          aria-hidden="true"
        />
      </div>
      <div un-flex="~ col" un-gap="1.5" un-p="x-3 y-2.5">
        <div un-flex="~ col" un-gap="1.5" un-min="h-10">
          <SkeletonBlock className="h-4 w-4/5 rounded-md" />
          <SkeletonBlock className="h-4 w-2/5 rounded-md" />
        </div>
        <div un-flex="~" un-items="center" un-justify="between" un-p="t-0.5">
          <SkeletonBlock className="h-2.5 w-9 rounded-md" />
          <div un-flex="~" un-items="center" un-gap="1">
            <span
              className="i-material-symbols-star-rounded"
              un-inline-block="~"
              un-size="3"
              un-text="amber-400/20"
              aria-hidden="true"
            />
            <SkeletonBlock className="h-2.5 w-6 rounded-md" />
          </div>
        </div>
        <div un-flex="~" un-items="center" un-gap="1.5" un-overflow="hidden" un-w="full" un-min="h-6">
          <SkeletonBlock className="h-5 w-11 shrink-0 rounded-md" />
          <SkeletonBlock className="h-5 w-11 shrink-0 rounded-md" />
          <SkeletonBlock className="h-5 w-10 shrink-0 rounded-md" />
        </div>
      </div>
    </div>
  );
}

/** 为一个媒体横向列表提供标题栏和六张海报骨架。 */
export function PosterRowSkeleton() {
  return (
    <section un-overflow="hidden" un-space="y-5">
      <div un-flex="~" un-items="center" un-justify="between" un-p="b-3" un-border="b white/10">
        <SkeletonBlock className="h-6 w-28" />
        <SkeletonBlock className="h-4 w-16" />
      </div>
      <div un-flex="~" un-gap="4">
        {Array.from(
          { length: 6 },
          /* 为横向列表生成一张带索引键的海报骨架。 */ (_, index) => (
            <PosterSkeleton key={index} />
          ),
        )}
      </div>
    </section>
  );
}

/** 为媒体目录展示四项统计和两排海报占位。 */
export function CatalogLoadingSkeleton() {
  return (
    <section
      className="page-top page-bottom"
      un-container="~"
      un-max="w-7xl"
      un-p="x-4"
      un-m="x-auto"
      un-sm="px-6"
      un-lg="px-8"
      aria-label="正在加载媒体目录"
    >
      <div className="section-bottom card-gap" un-grid="~ cols-2" un-lg="grid-cols-4">
        {Array.from(
          { length: 4 },
          /* 为一项目录统计渲染标签和数字占位。 */ (_, index) => (
            <div key={index} className="surface-card card-pad" un-space="y-3" un-rounded="2xl">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-9 w-16" />
            </div>
          ),
        )}
      </div>
      <div className="section-stack">
        <PosterRowSkeleton />
        <PosterRowSkeleton />
      </div>
    </section>
  );
}

/** 为首页标题、统计、图表和媒体列表展示加载骨架。 */
export function HomeLoadingSkeleton() {
  return (
    <section
      className="page-top page-bottom"
      un-flex="~ col"
      un-container="~"
      un-gap="6"
      un-max="w-7xl"
      un-p="x-4"
      un-m="x-auto"
      un-sm="px-6"
      un-lg="px-8"
      aria-label="正在加载首页"
    >
      <SkeletonBlock className="h-14 w-72 max-w-full" />
      <div un-grid="~ cols-1" un-gap="4" un-md="grid-cols-2" un-lg="grid-cols-3">
        {Array.from(
          { length: 3 },
          /* 为首页统计区域生成一个占位块。 */ (_, index) => (
            <SkeletonBlock key={index} className="h-40" />
          ),
        )}
      </div>
      <div un-grid="~ cols-1" un-gap="4" un-md="grid-cols-2">
        <SkeletonBlock className="h-72" />
        <SkeletonBlock className="h-72" />
      </div>
      <PosterRowSkeleton />
    </section>
  );
}

/** 为媒体详情的标题、事实格和简介展示加载骨架。 */
export function DetailLoadingSkeleton() {
  return (
    <section aria-label="正在加载媒体详情">
      {/* 页头 → 首块固定 32px（pb-8）；底边只用 page-bottom（勿叠 py-8，Uno 工具类会盖掉 @layer）。 */}
      <div className="page-top" un-container="~" un-max="w-7xl" un-p="x-4 b-8" un-m="x-auto" un-sm="px-6" un-lg="px-8">
        <SkeletonBlock className="mb-6 h-10 w-36 rounded-xl" />
        <div un-flex="~" un-items="start" un-gap="4" un-sm="gap-5">
          <SkeletonBlock className="aspect-2/3 w-16 shrink-0 sm:w-24" />
          <div un-flex="1" un-min="w-0" un-p="t-1" un-space="y-3">
            <SkeletonBlock className="h-9 w-3/4 max-w-xl" />
            <SkeletonBlock className="h-4 w-40" />
          </div>
        </div>
      </div>
      <div
        className="page-bottom"
        un-container="~"
        un-max="w-7xl"
        un-p="x-4"
        un-m="x-auto"
        un-space="y-6"
        un-sm="px-6"
        un-lg="px-8"
      >
        <div un-grid="~ cols-2" un-gap="px" un-sm="grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <SkeletonBlock key={index} className="h-16" />
          ))}
        </div>
        <SkeletonBlock className="h-40 w-full" />
      </div>
    </section>
  );
}

/** 在相关媒体尚未加载时展示一排海报骨架。底边距由外层 page-bottom 承担，这里不再叠 pb。 */
export function RelatedMediaLoadingSkeleton() {
  return <PosterRowSkeleton />;
}

/** 为后台管理页面提供头部、表单与条目列表骨架。 */
export function AdminLoadingSkeleton() {
  return (
    // 在管理外框的内容区内渲染，外框已提供边距，这里不再加容器与留白。
    <section aria-label="正在加载管理后台">
      <div un-flex="~ wrap" un-items="center" un-justify="between" un-gap="4" un-m="b-6">
        <div un-space="y-2">
          <SkeletonBlock className="h-4 w-24" />
          <SkeletonBlock className="h-8 w-40" />
          <SkeletonBlock className="h-4 w-64 max-w-full" />
        </div>
        <SkeletonBlock className="h-10 w-28 rounded-xl" />
      </div>

      <div
        className="surface-panel"
        un-grid="~ cols-[minmax(0,1fr)_auto]"
        un-items="end"
        un-gap="3"
        un-p="4"
        un-m="b-6"
        un-rounded="2xl"
        un-sm="p-6"
      >
        <SkeletonBlock className="h-11 w-full rounded-xl" />
        <SkeletonBlock className="h-11 w-20 rounded-xl" />
      </div>

      <div className="surface-panel" un-overflow="hidden" un-divide="y white/10" un-rounded="2xl">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} un-flex="~ col" un-gap="3" un-p="5" un-sm="flex-row items-center justify-between px-6">
            <div un-flex="~" un-items="center" un-gap="4" un-min="w-0">
              <SkeletonBlock className="h-16 w-11 shrink-0 rounded-md" />
              <div un-min="w-0" un-space="y-2">
                <SkeletonBlock className="h-5 w-48 max-w-full" />
                <SkeletonBlock className="h-3 w-32" />
              </div>
            </div>
            <SkeletonBlock className="h-6 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** 为电视节目分季详情页面提供无海报头部、统计与分集列表骨架。 */
export function SeasonDetailLoadingSkeleton() {
  return (
    <div className="page-top page-bottom" un-min="h-screen">
      <section
        un-container="~"
        un-max="w-7xl"
        un-p="x-4"
        un-m="x-auto"
        un-space="y-6"
        un-sm="px-6"
        un-lg="px-8"
        aria-label="正在加载本季单集"
      >
        <SkeletonBlock className="h-10 w-44" />
        <div
          className="surface-panel"
          un-min="w-0"
          un-p="x-5 t-5 b-6"
          un-space="y-4"
          un-rounded="3xl"
          un-sm="p-6"
          un-lg="p-8"
        >
          <SkeletonBlock className="h-4 w-40" />
          <SkeletonBlock className="h-12 w-64 max-w-full" />
          <SkeletonBlock className="h-4 w-44" />
          <SkeletonBlock className="h-11 w-full" />
          <SkeletonBlock className="mt-2 h-20 w-full" />
        </div>
        <div className="card-gap" un-grid="~ cols-2" un-lg="grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <SkeletonBlock key={index} className="h-24" />
          ))}
        </div>
        <SkeletonBlock className="h-16 w-full" />
        <div un-space="y-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="surface-card"
              un-flex="~ col"
              un-overflow="hidden"
              un-rounded="2xl"
              un-sm="h-64 flex-row"
            >
              <SkeletonBlock className="aspect-video w-full shrink-0 rounded-none sm:aspect-auto sm:h-full sm:w-80 md:w-96" />
              <div un-flex="1" un-p="5" un-space="y-3">
                <SkeletonBlock className="h-5 w-2/5" />
                <SkeletonBlock className="h-3 w-1/3" />
                <SkeletonBlock className="h-4 w-full" />
                <SkeletonBlock className="h-4 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
