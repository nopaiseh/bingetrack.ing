import { notFound } from "next/navigation";
import type { Metadata } from "next";
import SongAlbumsSection from "@/components/SongAlbumsSection";
import SongCreditsSection from "@/components/SongCreditsSection";
import SongDetailHeader from "@/components/SongDetailHeader";
import SongFactStrip from "@/components/SongFactStrip";
import SongRelatedSection from "@/components/SongRelatedSection";
import { getCachedSongDetail } from "@/lib/functions/cached-media";
import { buildSongJsonLd, buildSongMetadata, serializeJsonLd } from "@/lib/seo/media";

// 按需生成；只靠保存时的 revalidateTag 失效，不定时重建。
export const revalidate = false;

/** 构建时不枚举歌曲 ID，访问时按需生成。 */
export function generateStaticParams() {
  return [];
}

/** 用缓存的歌曲详情生成元数据。 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const song = await getCachedSongDetail(id);
  if (!song) return { title: "歌曲未找到" };
  return buildSongMetadata(song);
}

/** 歌曲详情方案 C：左栏页头／事实／演职／相关；右栏 sticky 专辑面板。无短评。 */
export default async function SongDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const song = await getCachedSongDetail(id);
  if (!song) notFound();

  const albumSong = { id: song.id, title: song.title, duration_seconds: song.duration_seconds };
  const jsonLd = buildSongJsonLd(song);

  return (
    <div un-relative="~" un-text="fg" un-font="sans" un-selection="bg-[var(--accent-soft)] text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <div
        className="page-top page-bottom"
        un-container="~"
        un-max="w-7xl"
        un-p="x-4"
        un-m="x-auto"
        un-sm="px-6"
        un-lg="px-8"
      >
        {/* 窄屏纵向：页头→事实→演职→专辑→相关；宽屏两列，专辑 sticky 在右。 */}
        <div className="section-stack" un-lg="grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-x-10">
          <div className="section-stack" un-min="w-0" un-lg="col-start-1 row-start-1">
            <SongDetailHeader song={song} />
            <SongFactStrip song={song} />
            <SongCreditsSection credits={song.credits} currentSongId={song.id} />
          </div>
          <aside un-lg="col-start-2 row-span-2 row-start-1 sticky top-[var(--nav-offset)] self-start">
            <SongAlbumsSection albums={song.albums} song={albumSong} />
          </aside>
          <div un-min="w-0" un-lg="col-start-1 row-start-2" un-empty="hidden">
            <SongRelatedSection related={song.related} currentSongId={song.id} />
          </div>
        </div>
      </div>
    </div>
  );
}
