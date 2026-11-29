import type { Metadata } from "next";
import type { EpisodeInfo, Media, SeasonInfo } from "@/lib/types";
import type { PersonDetail } from "@/lib/types/person";
import type { SongDetail } from "@/lib/types/song";
import { SITE_URL } from "@/lib/site";
import { tmdbImageUrl } from "@/lib/tmdb-image";
import {
  mediaDefaultDescription,
  mediaSchemaType,
  normalizeToPublicMediaType,
  publicMediaDetailPath,
} from "@/lib/media-types";

// 分享描述按显示宽度截断：汉字等全角字符计 2，拉丁字符计 1，上限约等于 160 个拉丁字符，中文因此大约停在 80 字。
const DESCRIPTION_TARGET_WIDTH = 160;
// 中文句读更密，可以多往回找一个完整分句；英文尽量停在靠近上限的位置。
const CJK_BREAK_LOOKBACK = 40;
const LATIN_BREAK_LOOKBACK = 20;
const CJK_HEAVY_RATIO = 0.3;
const CLAUSE_PUNCTUATION = new Set("。！？；，、.!?;,");
// 分享卡片和结构化数据不经过 next/image，在这里固定海报尺寸，避免引用 TMDB 原图。
const SHARE_IMAGE_SIZE = "w500";

interface DescriptionUnit {
  char: string;
  width: number;
}

/** 判断码位是否为全角或中日韩字符，这些字符在摘要里按两个拉丁字符计宽。 */
function isWideCodePoint(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2329 && code <= 0x232a) ||
    (code >= 0x2e80 && code <= 0x303e) ||
    (code >= 0x3041 && code <= 0x33ff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0xa4cf) ||
    (code >= 0xa960 && code <= 0xa97f) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe19) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff01 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x20000 && code <= 0x3fffd)
  );
}

/** 全角字符占比达到阈值时按中文简介处理，句读可以回退得更远。 */
function isCjkHeavy(units: DescriptionUnit[]): boolean {
  const visible = units.filter(
    /* 空白不参与占比，避免换行把中文简介误判成拉丁文本。 */ (unit) => !/\s/.test(unit.char),
  );
  if (visible.length === 0) return false;
  const wide = visible.filter(/* 只统计显示宽度为 2 的字符。 */ (unit) => unit.width === 2).length;
  return wide / visible.length >= CJK_HEAVY_RATIO;
}

/** 句号、逗号等分句标点可以作为截断点；小数点和千分位逗号要保留。 */
function isClausePunctuation(units: DescriptionUnit[], index: number): boolean {
  const char = units[index]?.char;
  if (!char || !CLAUSE_PUNCTUATION.has(char)) return false;
  if (char !== "." && char !== ",") return true;
  const prev = units[index - 1]?.char ?? "";
  const next = units[index + 1]?.char ?? "";
  return !(/\d/.test(prev) && /\d/.test(next));
}

/** 在上限之前寻找最近的句读，没有则退到单词边界，最后才按宽度硬切。 */
function findDescriptionCut(units: DescriptionUnit[], end: number): number {
  const lookback = isCjkHeavy(units) ? CJK_BREAK_LOOKBACK : LATIN_BREAK_LOOKBACK;
  const earliest = Math.max(0, end - lookback);

  for (let index = end - 1; index >= earliest; index -= 1) {
    if (isClausePunctuation(units, index)) return index + 1;
  }
  for (let index = end - 1; index >= earliest; index -= 1) {
    if (/\s/.test(units[index]?.char ?? "")) return index;
  }
  return end;
}

/**
 * 把简介收成适合 meta、Open Graph 和 Twitter 的长度。
 * 未超出显示宽度时原样返回；超出时停在上限前较近的句读处，只在确实截断时补省略号。
 */
export function truncateMetaDescription(input: string): string {
  const text = input.trim().replace(/\s+/g, " ");
  if (!text) return "";

  const units = [...text].map(
    /* 逐个码位记录字符和显示宽度，避免把增补汉字拆成代理项。 */ (char) => ({
      char,
      width: isWideCodePoint(char.codePointAt(0) ?? 0) ? 2 : 1,
    }),
  );

  let used = 0;
  let end = units.length;
  for (let index = 0; index < units.length; index += 1) {
    const width = units[index]?.width ?? 1;
    if (used + width > DESCRIPTION_TARGET_WIDTH) {
      end = index;
      break;
    }
    used += width;
  }
  if (end === units.length) return text;

  const kept = units
    .slice(0, findDescriptionCut(units, end))
    .map(/* 拼回截断点之前的字符。 */ (unit) => unit.char)
    .join("")
    .trimEnd();
  return `${kept}…`;
}

/** 修剪并按显示宽度截取媒体简介，缺少简介时按类型配置生成默认描述。 */
export function getMediaDescription(media: Media): string {
  const fallback = mediaDefaultDescription(media.title, media.type);
  const summary = media.summary?.trim();
  return truncateMetaDescription(summary || fallback);
}

/** 按媒体类型选取详情栏目，并对媒体 ID 编码形成规范路径。 */
function getMediaPath(media: Pick<Media, "id" | "type">): string {
  const section = normalizeToPublicMediaType(media.type);
  if (!section) throw new Error(`Unknown media type for path: ${media.type ?? "(empty)"}`);
  return publicMediaDetailPath(section, media.id);
}

/** 生成媒体标题、描述、规范地址和社交分享元数据，无海报时使用站点默认图片。 */
export function buildMediaMetadata(media: Media): Metadata {
  const description = getMediaDescription(media);
  const path = getMediaPath(media);
  const images = media.cover_url
    ? [{ url: tmdbImageUrl(media.cover_url, SHARE_IMAGE_SIZE), alt: media.title }]
    : [{ url: "/opengraph-image", alt: "bingetrack.ing 个人媒体记录平台" }];

  return {
    title: media.title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      url: path,
      title: media.title,
      description,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: media.title,
      description,
      images: images?.map(/* 从分享图片对象提取 Twitter 所需的图片地址。 */ (image) => image.url),
    },
  };
}

/** 按电影或电视节目生成 JSON-LD，并仅在存在数据时补充人员、产地、语言和时长等字段。 */
export function buildMediaJsonLd(media: Media): Record<string, unknown> {
  const section = normalizeToPublicMediaType(media.type);
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": mediaSchemaType(media.type),
    name: media.title,
    description: getMediaDescription(media),
  };
  // 单曲等尚无公开详情路由时省略 url，不回退到错误的影视路径。
  if (section) jsonLd.url = `${SITE_URL}${publicMediaDetailPath(section, media.id)}`;

  if (media.alternate_title) jsonLd.alternateName = media.alternate_title;
  if (media.cover_url) jsonLd.image = tmdbImageUrl(media.cover_url, SHARE_IMAGE_SIZE);
  if (media.date) jsonLd.datePublished = media.date;
  if (media.genres.length > 0) jsonLd.genre = media.genres;
  if (media.languages.length > 0) jsonLd.inLanguage = media.languages;
  if (media.regions?.length)
    jsonLd.countryOfOrigin = media.regions.map(
      /* 将地区名称包装为结构化数据中的 Country 对象。 */ (name) => ({ "@type": "Country", name }),
    );
  if (media.directors?.length)
    jsonLd.director = media.directors.map(
      /* 将导演姓名包装为结构化数据中的 Person 对象。 */ (name) => ({ "@type": "Person", name }),
    );
  if (media.casts?.length)
    jsonLd.actor = media.casts.map(
      /* 将演员姓名包装为结构化数据中的 Person 对象。 */ (name) => ({ "@type": "Person", name }),
    );
  if (media.authors?.length)
    jsonLd.author = media.authors.map(
      /* 图书作者按 schema.org Book 的 author 字段输出。 */ (name) => ({ "@type": "Person", name }),
    );
  if (media.artists?.length)
    jsonLd.byArtist = media.artists.map(
      /* 专辑艺人按 schema.org MusicAlbum 的 byArtist 字段输出。 */ (name) => ({
        "@type": "MusicGroup",
        name,
      }),
    );
  if (media.runtime && media.runtime > 0) jsonLd.duration = `PT${media.runtime}M`;

  return jsonLd;
}

/** 季简介优先；没有简介时说明本季可以查看单集与观看记录，超长时按句读截断。 */
function getSeasonDescription(series: Media, season: SeasonInfo): string {
  return truncateMetaDescription(season.summary?.trim() || `查看《${series.title}》${season.title}的单集与观看记录。`);
}

/** 电视节目详情路径。季页的上级节目固定在 /shows，与 TVSeries 结构化数据的地址一致。 */
function getShowPath(seriesId: string): string {
  return getMediaPath({ id: seriesId, type: "shows" });
}

/** 季详情路径，编码规则与季页规范地址相同。 */
function getSeasonPath(seriesId: string, seasonId: string): string {
  return `${getShowPath(seriesId)}/seasons/${encodeURIComponent(seasonId)}`;
}

/** 有海报时返回分享尺寸的绝对地址，没有海报时不写入结构化数据。 */
function structuredImage(url: string | null | undefined): string | undefined {
  const image = tmdbImageUrl(url, SHARE_IMAGE_SIZE);
  return image || undefined;
}

/** 把一集整理成 TVEpisode，只在有标题、别名或上映日期时写入对应字段。 */
function buildEpisodeJsonLd(episode: EpisodeInfo): Record<string, unknown> {
  const jsonLd: Record<string, unknown> = {
    "@type": "TVEpisode",
    episodeNumber: episode.episodeNumber,
  };
  const name = episode.title.trim();
  if (name) jsonLd.name = name;
  const alternateName = episode.alternateTitle?.trim();
  if (alternateName) jsonLd.alternateName = alternateName;
  if (episode.releaseDate) jsonLd.datePublished = episode.releaseDate;
  return jsonLd;
}

/**
 * 按季生成 TVSeason 结构化数据。
 * 单集名称和日期来自调用方传入的未筛选列表；缺标题或日期时省略对应字段。
 */
export function buildSeasonJsonLd(
  series: Media,
  season: SeasonInfo,
  episodes: EpisodeInfo[] = [],
): Record<string, unknown> {
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "TVSeason",
    name: season.title,
    url: `${SITE_URL}${getSeasonPath(series.id, season.id)}`,
    description: getSeasonDescription(series, season),
    seasonNumber: season.seasonNumber,
    partOfSeries: {
      "@type": "TVSeries",
      name: series.title,
      url: `${SITE_URL}${getShowPath(series.id)}`,
    },
  };

  const alternateName = season.alternateTitle?.trim();
  if (alternateName) jsonLd.alternateName = alternateName;
  const image = structuredImage(season.coverUrl || series.cover_url);
  if (image) jsonLd.image = image;
  if (Number.isFinite(season.episodeCount) && season.episodeCount >= 0) jsonLd.numberOfEpisodes = season.episodeCount;
  if (episodes.length > 0)
    jsonLd.episode = episodes.map(/* 将一集转换为 TVEpisode，没有标题或日期时省略对应字段。 */ buildEpisodeJsonLd);

  return jsonLd;
}

/** 生成季页面的规范地址与分享信息，图片依次回退到电视节目海报和站点默认图片。 */
export function buildSeasonMetadata(series: Media, season: SeasonInfo): Metadata {
  const path = getSeasonPath(series.id, season.id);
  const description = getSeasonDescription(series, season);
  const image = tmdbImageUrl(season.coverUrl || series.cover_url, SHARE_IMAGE_SIZE) || "/opengraph-image";

  return {
    title: `${series.title} · ${season.title}`,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      url: path,
      title: `${series.title} · ${season.title}`,
      description,
      images: [{ url: image, alt: `${series.title} · ${season.title}` }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${series.title} · ${season.title}`,
      description,
      images: [image],
    },
  };
}

const DEFAULT_OPENGRAPH_IMAGE = {
  url: "/opengraph-image",
  alt: "bingetrack.ing 个人媒体记录平台",
};

/** 人物页规范路径。 */
function getPersonPath(id: string): string {
  return `/people/${encodeURIComponent(id)}`;
}

/** 歌曲页规范路径。 */
function getSongPath(id: string): string {
  return `/music/${encodeURIComponent(id)}`;
}

/** 人物页默认描述。 */
function getPersonDescription(person: Pick<PersonDetail, "name">): string {
  return `查看${person.name}的影视、音乐与图书作品。`;
}

/** 歌曲页描述：有简介则按宽度截断，否则用音乐默认文案。 */
function getSongDescription(song: Pick<SongDetail, "title" | "summary">): string {
  const summary = song.summary?.trim();
  return truncateMetaDescription(summary || mediaDefaultDescription(song.title, "music"));
}

/** 将秒数转为 ISO 8601 时长（如 210 -> PT3M30S）。 */
function formatIsoDurationSeconds(seconds: number): string {
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins > 0 && secs > 0) return `PT${mins}M${secs}S`;
  if (mins > 0) return `PT${mins}M`;
  return `PT${secs}S`;
}

/** 生成人物详情页的规范地址、Open Graph 与 Twitter 元数据；无头像时回退到站点默认分享图。 */
export function buildPersonMetadata(person: Pick<PersonDetail, "id" | "name" | "photo_url">): Metadata {
  const path = getPersonPath(person.id);
  const description = getPersonDescription(person);
  const photo = structuredImage(person.photo_url);
  const images = photo ? [{ url: photo, alt: person.name }] : [DEFAULT_OPENGRAPH_IMAGE];

  return {
    title: person.name,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "profile",
      url: path,
      title: person.name,
      description,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: person.name,
      description,
      images: images.map((image) => image.url),
    },
  };
}

/** 生成人物详情页的 schema.org Person 结构化数据。 */
export function buildPersonJsonLd(
  person: Pick<PersonDetail, "id" | "name" | "alternate_name" | "photo_url">,
): Record<string, unknown> {
  const path = getPersonPath(person.id);
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: person.name,
    url: `${SITE_URL}${path}`,
    description: getPersonDescription(person),
  };
  if (person.alternate_name) jsonLd.alternateName = person.alternate_name;
  const image = structuredImage(person.photo_url);
  if (image) jsonLd.image = image;
  return jsonLd;
}

/** 生成歌曲详情页的规范地址、Open Graph 与 Twitter 元数据；无封面时回退到站点默认分享图。 */
export function buildSongMetadata(song: Pick<SongDetail, "id" | "title" | "summary" | "cover_url">): Metadata {
  const path = getSongPath(song.id);
  const description = getSongDescription(song);
  const cover = structuredImage(song.cover_url);
  const images = cover ? [{ url: cover, alt: song.title }] : [DEFAULT_OPENGRAPH_IMAGE];

  return {
    title: song.title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "music.song",
      url: path,
      title: song.title,
      description,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: song.title,
      description,
      images: images.map((image) => image.url),
    },
  };
}

/** 生成歌曲详情页的 schema.org MusicRecording 结构化数据。 */
export function buildSongJsonLd(song: SongDetail): Record<string, unknown> {
  const path = getSongPath(song.id);
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "MusicRecording",
    name: song.title,
    url: `${SITE_URL}${path}`,
    description: getSongDescription(song),
  };

  if (song.alternate_title) jsonLd.alternateName = song.alternate_title;
  const image = structuredImage(song.cover_url);
  if (image) jsonLd.image = image;
  if (song.release_date) jsonLd.datePublished = song.release_date;
  if (song.duration_seconds && song.duration_seconds > 0) {
    jsonLd.duration = formatIsoDurationSeconds(song.duration_seconds);
  }
  if (song.genres.length > 0) jsonLd.genre = song.genres;
  if (song.languages.length > 0) jsonLd.inLanguage = song.languages;
  if (song.credits.artist?.length) {
    jsonLd.byArtist = song.credits.artist.map((artist) => ({
      "@type": "Person",
      name: artist.name,
      url: `${SITE_URL}${getPersonPath(artist.id)}`,
    }));
  }
  if (song.albums.length > 0) {
    jsonLd.inAlbum = song.albums.map((album) => ({
      "@type": "MusicAlbum",
      name: album.title,
      url: `${SITE_URL}${publicMediaDetailPath("albums", album.id)}`,
    }));
  }

  return jsonLd;
}

/** 序列化 JSON-LD 并转义小于号，避免数据中的文本提前闭合脚本标签。 */
export function serializeJsonLd(value: Record<string, unknown>): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
