import { PosterRowSkeleton, SkeletonBlock } from "@/components/LoadingSkeletons";

/** 专辑目录加载骨架：五项统计 + 三排方封面横向列表。 */
export default function Loading() {
  return (
    <>
      <h1 un-sr-only="~">专辑</h1>
      <div un-relative="~" un-min="h-[60vh]" un-text="fg" aria-busy="true" aria-label="正在加载专辑">
        <div
          className="page-top page-bottom"
          un-container="~"
          un-relative="~"
          un-z="1"
          un-w="full"
          un-max="w-7xl"
          un-p="x-4"
          un-m="x-auto"
          un-sm="px-6"
          un-lg="px-8"
        >
          <div className="section-bottom card-gap" un-grid="~ cols-2" un-md="grid-cols-3" un-lg="grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => (
              <div
                key={index}
                className={`surface-card space-y-3 rounded-xl card-pad ${index === 4 ? "max-md:col-span-2" : ""}`}
              >
                <SkeletonBlock className="h-3 w-24" />
                <SkeletonBlock className="h-8 w-14" />
              </div>
            ))}
          </div>
          <div className="section-stack">
            <PosterRowSkeleton />
            <PosterRowSkeleton />
            <PosterRowSkeleton />
          </div>
        </div>
      </div>
    </>
  );
}
