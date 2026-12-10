import { BackLink } from "@/components/MediaBackLink";

/** 季页数据层超时／仓库错误时的降级页：不抛 500，保留返回节目的出口。 */
export default function SeasonUnavailable({
  seriesId,
  seriesTitle,
}: {
  seriesId: string;
  seriesTitle?: string | null;
}) {
  const backLabel = seriesTitle?.trim() ? `返回《${seriesTitle.trim()}》` : "返回节目";

  return (
    <div className="page-top page-bottom" un-text="fg">
      <div un-container="~" un-w="full" un-min="w-0" un-max="w-7xl" un-p="x-4" un-m="x-auto" un-sm="px-6" un-lg="px-8">
        <BackLink href={`/shows/${seriesId}`} label={backLabel} />

        <section
          className="surface-panel"
          un-w="full"
          un-p="8"
          un-m="t-6"
          un-text="center"
          un-border="~ red-400/20"
          un-rounded="2xl"
          un-sm="p-12"
        >
          <p un-text="sm red-400" un-font="mono bold" un-tracking="widest">
            暂时无法加载
          </p>
          <h1 un-m="t-3" un-text="2xl white" un-font="bold" un-sm="text-3xl">
            本季数据出了点问题
          </h1>
          <p un-max="w-lg" un-m="x-auto t-3" un-text="sm fg-muted" un-leading="6">
            数据服务可能暂时繁忙。你可以稍后再试，或先返回节目页查看其它内容。
          </p>
        </section>
      </div>
    </div>
  );
}
