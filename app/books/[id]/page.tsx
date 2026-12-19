import { notFound } from "next/navigation";
import { Suspense } from "react";
import BookInformation from "@/components/BookInformation";
import RelatedSeriesSection from "@/components/RelatedSeriesSection";
import { RelatedMediaLoadingSkeleton } from "@/components/LoadingSkeletons";
import { getCachedBookMeta, getCachedMediaById } from "@/lib/functions/cached-media";
import { handlePageDataError } from "@/lib/functions/page-data";
import type { Metadata } from "next";
import { buildMediaJsonLd, buildMediaMetadata, serializeJsonLd } from "@/lib/seo/media";

// 按需生成；只靠保存时的 revalidateTag 失效，不定时重建。
export const revalidate = false;

/** 构建时不枚举详情 ID，访问时按需生成。 */
export function generateStaticParams() {
  return [];
}

/** 用缓存的图书详情生成页面与分享元数据；无记录或类型不符时返回未找到标题。 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const book = await getCachedMediaById(id);
  if (!book || book.type !== "books") return { title: "图书未找到" };
  return buildMediaMetadata(book);
}

/** 读取带缓存的图书出版社／页数；运行期查库失败抛出，仅构建期降级。 */
async function loadBookMeta(id: string): Promise<{ publisher: string | null; pageCount: number | null }> {
  try {
    return await getCachedBookMeta(id);
  } catch (error) {
    await handlePageDataError("book meta", error);
    return { publisher: null, pageCount: null };
  }
}

/** 并行读取各作品系列的相关图书，按系列分组展示横向卡片列表。 */
async function RelatedBooks({ seriesNames, currentId }: { seriesNames: string[]; currentId: string }) {
  return RelatedSeriesSection({ seriesNames, currentId, type: "book" });
}

/** 读取图书详情；缺失或类型不符时 404。展示作者、出版社、页数与三态阅读状态，无进度条。 */
export default async function BookDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [book, meta] = await Promise.all([getCachedMediaById(id), loadBookMeta(id)]);
  if (!book) notFound();
  if (book.type !== "books") notFound();

  const jsonLd = buildMediaJsonLd(book);

  return (
    <div un-relative="~" un-text="fg" un-font="sans" un-selection="bg-[var(--accent-soft)] text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <BookInformation
        media={book}
        publisher={meta.publisher}
        pageCount={meta.pageCount}
        relatedContent={
          book.series && book.series.length > 0 ? (
            <Suspense fallback={<RelatedMediaLoadingSkeleton />}>
              <RelatedBooks seriesNames={book.series} currentId={book.id} />
            </Suspense>
          ) : null
        }
      />
    </div>
  );
}
