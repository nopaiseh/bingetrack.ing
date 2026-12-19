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
      role="status"
      aria-label="正在加载人物与系列"
    >
      <div aria-hidden="true" className="section-stack">
        <SkeletonBlock className="h-10 w-28" />
        <SkeletonBlock className="h-40 w-full" />
        <SkeletonBlock className="h-64 w-full" />
        <SkeletonBlock className="h-48 w-full" />
      </div>
    </section>
  );
}
