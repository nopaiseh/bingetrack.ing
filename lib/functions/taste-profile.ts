import type { SearchDbMediaType } from "@/lib/media-types";

export const TASTE_TYPES = [
  { value: "movie", label: "电影" },
  { value: "tv_show", label: "电视节目" },
  { value: "album", label: "专辑" },
  { value: "music", label: "单曲" },
  { value: "book", label: "图书" },
] as const satisfies readonly { value: SearchDbMediaType; label: string }[];

export type TasteType = (typeof TASTE_TYPES)[number]["value"];
export const MIN_PREFERENCE_SAMPLES = 3;

export type TasteRow = {
  id: string;
  rating: number | string | null;
  release_year: string | null;
  genres: string[] | null;
  regions: string[] | null;
  languages: string[] | null;
};

export type Preference = { name: string; count: number; average: number };

export type TasteProfile = {
  count: number;
  average: number | null;
  median: number | null;
  highPercent: number | null;
  lowPercent: number | null;
  tiers: number[];
  genres: Preference[];
  regions: Preference[];
  languages: Preference[];
  decades: Preference[];
};

export type TasteProfiles = { allTime: TasteProfile; years: Record<string, TasteProfile> };

export function parseTasteType(value: unknown): TasteType {
  return TASTE_TYPES.find((type) => type.value === value)?.value ?? "movie";
}

export function parseTasteYear(value: unknown): string | null {
  return typeof value === "string" && /^\d{4}$/.test(value) ? value : null;
}

function ratingNumber(value: TasteRow["rating"]): number | null {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  const rating = Number(value);
  return Number.isFinite(rating) && rating >= 0 && rating <= 10 ? rating : null;
}

/** 剧集跨年份时用首个发行年份归类；无发行年份仍进入全时段。 */
export function firstReleaseYear(value: string | null): string | null {
  return value?.match(/^(\d{4})(?:$| - (?:\d{4}|Present)$)/)?.[1] ?? null;
}

type Score = { count: number; sum: number };
type Group = Map<string, Score>;

function addTags(group: Group, tags: readonly string[] | null, rating: number) {
  for (const tag of new Set((tags ?? []).map((value) => value.trim()).filter(Boolean))) {
    const score = group.get(tag) ?? { count: 0, sum: 0 };
    score.count++;
    score.sum += rating;
    group.set(tag, score);
  }
}

function buildPreference(group: Group, minimum: number, sortByAverage = true): Preference[] {
  const entries = [...group.entries()]
    .filter(([, value]) => value.count >= minimum)
    .map(([name, value]) => ({ name, count: value.count, average: value.sum / value.count }));
  if (sortByAverage) {
    return entries
      .sort((a, b) => b.average - a.average || b.count - a.count || a.name.localeCompare(b.name, "zh-CN"))
      .slice(0, 5);
  }
  return entries.sort((a, b) => a.name.localeCompare(b.name));
}

/** 每部作品权重为一；标签内重复项只计算一次。10 分归入最高档，0 分为有效评分。 */
export function buildTasteProfile(rows: readonly TasteRow[]): TasteProfile {
  const scores: number[] = [];
  const tiers = Array<number>(10).fill(0);
  const genres: Group = new Map();
  const regions: Group = new Map();
  const languages: Group = new Map();
  const decades: Group = new Map();
  for (const row of rows) {
    const rating = ratingNumber(row.rating);
    if (rating == null) continue;
    scores.push(rating);
    tiers[Math.min(9, Math.floor(rating))]++;
    addTags(genres, row.genres, rating);
    addTags(regions, row.regions, rating);
    addTags(languages, row.languages, rating);
    const year = firstReleaseYear(row.release_year);
    if (year) addTags(decades, [String(Math.floor(Number(year) / 10) * 10)], rating);
  }
  scores.sort((a, b) => a - b);
  const count = scores.length;
  const midpoint = Math.floor(count / 2);
  return {
    count,
    average: count ? scores.reduce((sum, value) => sum + value, 0) / count : null,
    median: count ? (count % 2 ? scores[midpoint] : (scores[midpoint - 1] + scores[midpoint]) / 2) : null,
    highPercent: count ? (scores.filter((value) => value >= 8).length / count) * 100 : null,
    lowPercent: count ? (scores.filter((value) => value < 5).length / count) * 100 : null,
    tiers,
    genres: buildPreference(genres, MIN_PREFERENCE_SAMPLES),
    regions: buildPreference(regions, MIN_PREFERENCE_SAMPLES),
    languages: buildPreference(languages, MIN_PREFERENCE_SAMPLES),
    decades: buildPreference(decades, 1, false),
  };
}

/** 缓存仅保留聚合结果；按发行年份分组，不记录或推算观看时间。 */
export function buildTasteProfiles(rows: readonly TasteRow[]): TasteProfiles {
  const groups = new Map<string, TasteRow[]>();
  for (const row of rows) {
    const year = firstReleaseYear(row.release_year);
    if (!year || ratingNumber(row.rating) == null) continue;
    const group = groups.get(year) ?? [];
    group.push(row);
    groups.set(year, group);
  }
  return {
    allTime: buildTasteProfile(rows),
    years: Object.fromEntries([...groups].map(([year, group]) => [year, buildTasteProfile(group)])),
  };
}
