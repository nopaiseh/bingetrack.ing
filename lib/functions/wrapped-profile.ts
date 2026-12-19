import { completedScore, type ConnectionWork } from "./taste-connections";
import { buildTasteProfile, firstReleaseYear, TASTE_TYPES, type TasteRow, type TasteType } from "./taste-profile";

export type WrappedRow = TasteRow & ConnectionWork & { type: TasteType; title: string };
type RankedWork = { id: string; title: string; year: string | null; score: number };
export type WrappedSnapshot = {
  total: number;
  completed: number;
  rated: number;
  masterpieces: number;
  average: number | null;
  knownYears: number;
  types: {
    type: TasteType;
    label: string;
    total: number;
    completed: number;
    picks: RankedWork[];
    preference: { label: string; name: string; count: number; average: number }[];
  }[];
};

export function buildWrappedSnapshot(rows: readonly WrappedRow[]): WrappedSnapshot {
  const rated = rows.flatMap((row) => {
    const score = completedScore(row);
    return score == null ? [] : [{ row, score }];
  });
  return {
    total: rows.length,
    completed: rows.filter((row) => row.status === "watched").length,
    rated: rated.length,
    masterpieces: rated.filter(({ score }) => score >= 9).length,
    average: rated.length ? rated.reduce((sum, { score }) => sum + score, 0) / rated.length : null,
    knownYears: new Set(rows.map((row) => firstReleaseYear(row.release_year)).filter(Boolean)).size,
    types: TASTE_TYPES.map(({ value, label }) => {
      const items = rows.filter((row) => row.type === value);
      const scored = rated.filter(({ row }) => row.type === value);
      const taste = buildTasteProfile(scored.map(({ row }) => row));
      const picks = scored
        .map(({ row, score }) => ({ id: row.id, title: row.title, year: firstReleaseYear(row.release_year), score }))
        .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "zh-CN") || a.id.localeCompare(b.id))
        .slice(0, 5);
      const preference = [
        { label: "类型", item: taste.genres[0] },
        { label: "地区", item: taste.regions[0] },
        { label: "语言", item: taste.languages[0] },
      ].flatMap(({ label, item }) => (item ? [{ label, ...item }] : []));
      return {
        type: value,
        label,
        total: items.length,
        completed: items.filter((row) => row.status === "watched").length,
        picks,
        preference,
      };
    }),
  };
}

export type WrappedArchive = { allTime: WrappedSnapshot; years: Record<string, WrappedSnapshot> };

/** 只按首个发行年份分组；年份未知的作品仅进入全时段，非当年观看记录。 */
export function buildWrappedArchive(rows: readonly WrappedRow[]): WrappedArchive {
  const valid = rows.filter((row) => TASTE_TYPES.some(({ value }) => value === row.type));
  const years = new Map<string, WrappedRow[]>();
  for (const row of valid) {
    const year = firstReleaseYear(row.release_year);
    if (!year) continue;
    const group = years.get(year) ?? [];
    group.push(row);
    years.set(year, group);
  }
  return {
    allTime: buildWrappedSnapshot(valid),
    years: Object.fromEntries([...years].map(([year, group]) => [year, buildWrappedSnapshot(group)])),
  };
}
