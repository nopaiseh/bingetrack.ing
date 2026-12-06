import { PosterRowSkeleton, SkeletonBlock } from "@/components/LoadingSkeletons";

/** 专辑目录加载骨架：五项统计 + 三排方封面横向列表。 */
export default function Loading() {
  return (
    <>
      <h1 className="sr-only">专辑</h1>
      <div className="relative min-h-[60vh] text-fg" aria-busy="true" aria-label="正在加载专辑">
        <div className="container relative z-1 mx-auto w-full max-w-7xl px-4 page-top sm:px-6 lg:px-8 page-bottom">
          <div className="section-bottom card-gap grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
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
