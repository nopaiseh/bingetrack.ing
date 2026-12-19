import type { TasteType } from "./taste-profile";

export const CONNECTION_ROLES = {
  movie: [
    { code: "director", label: "导演" },
    { code: "actor", label: "演员" },
  ],
  tv_show: [
    { code: "director", label: "导演" },
    { code: "actor", label: "演员" },
  ],
  album: [
    { code: "artist", label: "艺人" },
    { code: "producer", label: "制作人" },
  ],
  music: [
    { code: "artist", label: "艺人" },
    { code: "composer", label: "作曲" },
    { code: "lyricist", label: "作词" },
  ],
  book: [{ code: "author", label: "作者" }],
} as const satisfies Record<TasteType, readonly { code: string; label: string }[]>;

export type ConnectionWork = { id: string; status: string | null; rating: string | number | null };
export type CreditLink = {
  media_item_id: string;
  role: string;
  personId: string;
  name: string;
  alternateName?: string | null;
};
export type SeriesLink = { media_item_id: string; seriesId: string; name: string };

export function completedScore(work: ConnectionWork): number | null {
  if (work.status !== "watched" || work.rating == null || String(work.rating).trim() === "") return null;
  const score = Number(work.rating);
  return Number.isFinite(score) && score >= 0 && score <= 10 ? score : null;
}

export function buildConnections(
  works: readonly ConnectionWork[],
  credits: readonly CreditLink[],
  memberships: readonly SeriesLink[],
  type: TasteType,
) {
  const byId = new Map(works.map((work) => [work.id, work]));
  const roles = CONNECTION_ROLES[type];
  const people = roles.map(({ code, label }) => {
    const groups = new Map<string, { name: string; alternateName: string | null; scores: Map<string, number> }>();
    for (const link of credits) {
      if (link.role !== code || !link.personId || !link.name.trim()) continue;
      const work = byId.get(link.media_item_id);
      const score = work ? completedScore(work) : null;
      if (score == null) continue;
      const alternateName = link.alternateName?.trim();
      const group = groups.get(link.personId) ?? {
        name: link.name,
        alternateName: alternateName && alternateName !== link.name.trim() ? alternateName : null,
        scores: new Map(),
      };
      group.scores.set(link.media_item_id, score);
      groups.set(link.personId, group);
    }
    const entries = [...groups]
      .filter(([, group]) => group.scores.size >= 3)
      .map(([id, group]) => ({
        id,
        name: group.name,
        alternateName: group.alternateName,
        count: group.scores.size,
        average: [...group.scores.values()].reduce((sum, score) => sum + score, 0) / group.scores.size,
      }))
      .sort(
        (a, b) =>
          b.average - a.average ||
          b.count - a.count ||
          a.name.localeCompare(b.name, "zh-CN") ||
          a.id.localeCompare(b.id),
      );
    return { code, label, entries: entries.slice(0, 5) };
  });
  const seriesGroups = new Map<string, { name: string; ids: Set<string> }>();
  for (const link of memberships) {
    if (!byId.has(link.media_item_id) || !link.seriesId || !link.name.trim()) continue;
    const group = seriesGroups.get(link.seriesId) ?? { name: link.name, ids: new Set() };
    group.ids.add(link.media_item_id);
    seriesGroups.set(link.seriesId, group);
  }
  const series = [...seriesGroups]
    .filter(([, group]) => group.ids.size >= 2)
    .map(([id, group]) => ({
      id,
      name: group.name,
      total: group.ids.size,
      completed: [...group.ids].filter((workId) => byId.get(workId)?.status === "watched").length,
    }))
    .sort(
      (a, b) =>
        b.total - a.total ||
        b.completed - a.completed ||
        a.name.localeCompare(b.name, "zh-CN") ||
        a.id.localeCompare(b.id),
    );
  return { people, series: series.slice(0, 10), seriesCount: series.length };
}

export type Connections = ReturnType<typeof buildConnections>;

/** 分页防止 API 行数上限导致静默截断；超过预算时整次失败而非展示部分结果。 */
export async function readConnectionPages<T>(
  read: (offset: number, size: number) => Promise<T[]>,
  maxRows = 100_000,
): Promise<T[]> {
  const rows: T[] = [];
  const size = 500;
  for (;;) {
    const page = await read(rows.length, size);
    if (!page.length) return rows;
    if (page.length > size || rows.length + page.length > maxRows)
      throw new Error("Connections pagination limit exceeded");
    rows.push(...page);
  }
}
