import type { MetadataRoute } from "next";
import { getDoodlesWithPages } from "@/lib/doodles/registry";
import { getCachedSitemapMediaEntries } from "@/lib/functions/cached-media";
import { handlePageDataError } from "@/lib/functions/page-data";
import { ENABLED_PUBLIC_CATALOG_PATHS } from "@/lib/media-types";
import { SITE_URL } from "@/lib/site";

// 站点地图媒体路径挂 media:lists；管理端保存时按标签失效，不定时重建。
export const revalidate = false;

/** 合并固定页面和数据库中的媒体地址生成站点地图；运行期查库失败抛出，仅构建期退回固定页面。 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // 不列入 /search：无参数页由导航暴露并保持可索引，筛选组合由页面 robots 标为 noindex，避免和列表页同一优先级。
  // 目录段随 MEDIA_TYPE_DEFINITIONS.enabled 派生（当前含 /movies、/shows、/albums、/books）。
  // 歌曲／人物无顶层目录，详情路径由 getCachedSitemapMediaEntries 从库中追加（/music/<id>、/people/<id>）。
  // Doodle 专题页仅在定义了 page 时列入（与日期窗口无关，结束后仍可访问）。
  const doodleRoutes: MetadataRoute.Sitemap = getDoodlesWithPages().map((doodle) => ({
    url: `${SITE_URL}/doodles/${doodle.id}`,
    changeFrequency: "yearly" as const,
    priority: 0.4,
  }));
  const staticRoutes: MetadataRoute.Sitemap = [
    ...["", ...ENABLED_PUBLIC_CATALOG_PATHS].map(
      /* 为固定页面设置绝对地址、更新频率和优先级，首页权重最高。 */ (path) => ({
        url: `${SITE_URL}${path}`,
        changeFrequency: (path === "" ? "daily" : "weekly") as "daily" | "weekly",
        priority: path === "" ? 1 : 0.8,
      }),
    ),
    ...doodleRoutes,
  ];

  try {
    const media = await getCachedSitemapMediaEntries();
    return [
      ...staticRoutes,
      ...media.map(
        /* 将媒体相对路径转换成每周更新的站点地图条目。 */ (item) => ({
          url: `${SITE_URL}${item.path}`,
          changeFrequency: "weekly" as const,
          priority: 0.7,
        }),
      ),
    ];
  } catch (error) {
    await handlePageDataError("sitemap", error);
    return staticRoutes;
  }
}
