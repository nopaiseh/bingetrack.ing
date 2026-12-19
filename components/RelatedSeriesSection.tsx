import MediaRow from "@/components/MediaRow";
import { getRelatedBySeries } from "@/lib/functions/media-repo";
import type { DbMediaType } from "@/lib/media-types";

type RowDbMediaType = Extract<DbMediaType, "movie" | "tv_show" | "book" | "album">;

/** 并行读取各作品系列的其他条目，按系列分组展示横向卡片列表（开启「第 N 部」角标）。 */
export default async function RelatedSeriesSection({
  seriesNames,
  currentId,
  type,
}: {
  seriesNames: string[];
  currentId: string;
  type?: RowDbMediaType;
}) {
  const relatedGroups = await Promise.all(
    seriesNames.map(async (seriesName) => ({
      seriesName,
      items: await getRelatedBySeries(seriesName, currentId),
    })),
  );
  // 系列里没有其他条目时不渲染任何节点，外层留白容器随之隐藏。
  const groups = relatedGroups.filter(({ items }) => items.length > 0);
  if (groups.length === 0) return null;

  return (
    <div className="section-stack">
      {groups.map(({ seriesName, items }) => (
        <MediaRow key={seriesName} title={`《${seriesName}》系列`} items={items} type={type} showSeriesPosition />
      ))}
    </div>
  );
}
