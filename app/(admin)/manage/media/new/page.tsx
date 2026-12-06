import BackToList from "../../BackToList";
import { requireOwner } from "@/lib/auth/server";
import { mediaTypes, type ManagedMediaType } from "@/lib/admin/media-form";
import { isMediaId } from "@/lib/functions/media-id";
import { readParent } from "@/lib/admin/media-context";
import MediaForm from "../MediaForm";

/** 从上级页面进入时预填类型和父条目，保存时仍在数据库验证关系。 */
export default async function NewMediaPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; parent?: string }>;
}) {
  const { db } = await requireOwner();
  const params = await searchParams;
  const hasType = Boolean(params.type && Object.hasOwn(mediaTypes, params.type));
  const type = hasType ? (params.type as ManagedMediaType) : "movie";
  const parent = await readParent(db, isMediaId(params.parent) ? params.parent : "");
  let nextNumber: number | undefined;
  if (parent && (type === "tv_season" || type === "tv_episode")) {
    const season = type === "tv_season";
    const column = season ? "season_number" : "episode_number";
    const { data, error } = await db
      .from(season ? "tv_seasons" : "tv_episodes")
      .select(column)
      .eq(season ? "series_id" : "season_id", parent.id)
      .order(column, { ascending: false })
      .limit(1);
    if (error) throw new Error("无法读取编号建议。");
    nextNumber = Math.min(100000, ((data as unknown as Record<string, number>[])?.[0]?.[column] ?? 0) + 1);
  } else if (parent && type === "music" && parent.type === "album") {
    const { data, error } = await db
      .from("album_tracks")
      .select("track_number")
      .eq("album_id", parent.id)
      .order("track_number", { ascending: false })
      .limit(1);
    if (error) throw new Error("无法读取编号建议。");
    nextNumber = Math.min(100000, ((data as unknown as { track_number: number }[])?.[0]?.track_number ?? 0) + 1);
  }
  return (
    <section className="admin-edit-page" un-space="y-6">
      <nav aria-label="面包屑">
        <ol un-flex="~ wrap" un-items="center" un-gap="1.5" un-text="sm fg-secondary">
          <li>内容</li>
          <li aria-hidden="true">/</li>
          <li>
            <BackToList category={type} label={mediaTypes[type]} className="" />
          </li>
          <li aria-hidden="true">/</li>
          <li>新增</li>
        </ol>
      </nav>
      <MediaForm initialType={type} lockType={hasType} parent={parent} nextNumber={nextNumber} />
    </section>
  );
}
