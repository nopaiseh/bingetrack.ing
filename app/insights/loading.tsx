import { SkeletonBlock } from "@/components/LoadingSkeletons";

export default function Loading() {
  return (
    <section
      className="page-top page-bottom section-stack"
      un-container="~"
      un-max="w-7xl"
      un-m="x-auto"
      un-p="x-4"
      un-sm="px-6"
      un-lg="px-8"
      aria-label="正在加载品味分析"
    >
      <SkeletonBlock className="h-10 w-28" />
      <SkeletonBlock className="h-44 w-full" />
      <div un-grid="~ cols-2" un-gap="3" un-md="grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <SkeletonBlock key={index} className="h-24" />
        ))}
      </div>
      <SkeletonBlock className="h-96 w-full" />
    </section>
  );
}
