import { SkeletonBlock } from "@/components/LoadingSkeletons";

/** 人物页加载骨架。 */
export default function Loading() {
  return (
    <div un-relative="~" un-text="fg" aria-busy="true" aria-label="正在加载人物">
      <div className="page-top" un-container="~" un-max="w-7xl" un-p="x-4 b-8" un-m="x-auto" un-sm="px-6" un-lg="px-8">
        <SkeletonBlock className="mb-6 h-10 w-36 rounded-xl" />
        <div un-flex="~" un-items="center" un-gap="4" un-sm="gap-5">
          <SkeletonBlock className="aspect-square w-20 shrink-0 rounded-full sm:w-24" />
          <SkeletonBlock className="h-10 w-48 max-w-md rounded-lg" />
        </div>
      </div>
      <div
        className="section-stack page-bottom"
        un-container="~"
        un-max="w-7xl"
        un-p="x-4"
        un-m="x-auto"
        un-sm="px-6"
        un-lg="px-8"
      >
        <SkeletonBlock className="h-7 w-20 rounded" />
        <div className="card-gap" un-grid="~ cols-3" un-sm="grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <SkeletonBlock key={index} className="aspect-2/3 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}
