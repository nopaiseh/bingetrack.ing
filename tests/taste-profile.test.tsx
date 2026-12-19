import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import {
  buildTasteProfile,
  buildTasteProfiles,
  firstReleaseYear,
  parseTasteType,
  parseTasteYear,
  type TasteRow,
} from "@/lib/functions/taste-profile";
import TasteCharts from "@/components/insights/TasteCharts";
import { getCachedTasteProfiles, readTasteRows } from "@/lib/functions/taste-repo";

const { db, query } = vi.hoisted(() => {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    gte: vi.fn(),
    lte: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    gt: vi.fn(),
    then: vi.fn(),
  };
  return { db: { from: vi.fn() }, query };
});
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/supabase/public-server", () => ({ getSupabasePublicServer: () => db }));

const make = (
  id: string,
  rating: TasteRow["rating"],
  year: string | null = "2024",
  tags: string[] = ["科幻"],
): TasteRow => ({
  id,
  rating,
  release_year: year,
  genres: tags,
  regions: ["中国"],
  languages: ["中文"],
});

describe("taste profile", () => {
  it("uses rating tiers including 0 and 10; excludes null/invalid scores", () => {
    const rows = [
      make("1", 0),
      make("2", 10),
      make("3", 8.9),
      make("4", 5),
      make("5", 4.9),
      make("6", null),
      make("7", ""),
      make("8", 11),
    ];
    const profile = buildTasteProfile(rows);
    expect(profile.count).toBe(5);
    expect(profile.tiers[0]).toBe(1);
    expect(profile.tiers[9]).toBe(1);
    expect(profile.tiers[8]).toBe(1);
    expect(profile.median).toBe(5);
    expect(profile.highPercent).toBe(40);
    expect(profile.lowPercent).toBe(40);
  });

  it("ranks by average and requires at least three distinct works per tag", () => {
    const rows = [
      make("1", 8, "2024", ["科幻", "科幻", "动作"]),
      make("2", 9, "2024", ["科幻", "动作"]),
      make("3", 7, "2024", ["科幻"]),
      make("4", 4, "2024", ["动作"]),
      make("5", 10, "2024", ["少样本"]),
    ];
    const result = buildTasteProfile(rows);
    expect(result.genres).toEqual([
      { name: "科幻", count: 3, average: 8 },
      { name: "动作", count: 3, average: 7 },
    ]);
  });

  it("groups TV series by first release year and leaves unknown years in all-time", () => {
    expect(firstReleaseYear("2020 - Present")).toBe("2020");
    expect(firstReleaseYear("2020 - 2024")).toBe("2020");
    expect(firstReleaseYear("bad")).toBeNull();
    const profiles = buildTasteProfiles([
      make("1", 7, "2020 - Present"),
      make("2", 8, "2024"),
      make("3", 0, null),
      make("4", null, "2010"),
    ]);
    expect(profiles.allTime.count).toBe(3);
    expect(profiles.years["2020"].count).toBe(1);
    expect(profiles.years["2024"].count).toBe(1);
    expect(profiles.years["2010"]).toBeUndefined();
    expect(profiles.allTime.decades).toEqual([{ name: "2020", count: 2, average: 7.5 }]);
  });

  it("validates media type and year", () => {
    expect(parseTasteType("music")).toBe("music");
    expect(parseTasteType(["book"])).toBe("movie");
    expect(parseTasteYear("2024")).toBe("2024");
    expect(parseTasteYear("2024-01-01")).toBeNull();
  });

  it("distinguishes zero-score charts and empty data", () => {
    const { rerender } = render(<TasteCharts profile={buildTasteProfile([make("1", 0)])} allTime />);
    const histogram = screen.getByRole("region", { name: "十级评分分布" });
    expect(within(histogram).getByText("神烂").closest("li")).toHaveTextContent("1");
    expect(screen.getAllByText("0.0", { selector: "dd" })).toHaveLength(2);
    expect(screen.getByRole("region", { name: "发行年代分析" })).toBeInTheDocument();
    rerender(<TasteCharts profile={buildTasteProfile([])} allTime />);
    expect(screen.getByRole("status")).toHaveTextContent("暂无已完成且有评分的作品");
    expect(screen.queryByRole("region", { name: "十级评分分布" })).toBeNull();
  });
});

describe("taste repository", () => {
  it("continues across short pages and stops only when exhausted", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce([make("1", 7)])
      .mockResolvedValueOnce([make("2", 8)])
      .mockResolvedValueOnce([]);
    expect(await readTasteRows(read)).toHaveLength(2);
    expect(read.mock.calls).toEqual([
      [null, 500],
      ["1", 500],
      ["2", 500],
    ]);
  });
  it("rejects a repeated cursor or a failed later page, never publishes partial results", async () => {
    const read = vi.fn().mockResolvedValue([make("1", 7)]);
    await expect(readTasteRows(read)).rejects.toThrow("cursor");
    await expect(
      readTasteRows(
        vi
          .fn()
          .mockResolvedValueOnce([make("1", 7)])
          .mockRejectedValueOnce(new Error("failed")),
      ),
    ).rejects.toThrow("failed");
  });
  it("uses only public completed scored media and narrow projection", async () => {
    db.from.mockReturnValue(query);
    for (const fn of [query.select, query.eq, query.gte, query.lte, query.order, query.limit, query.gt])
      fn.mockReturnValue(query);
    query.then
      .mockImplementationOnce((resolve: (value: unknown) => unknown) => resolve({ data: [make("1", 8)], error: null }))
      .mockImplementationOnce((resolve: (value: unknown) => unknown) => resolve({ data: [], error: null }));
    expect((await getCachedTasteProfiles("movie")).allTime.count).toBe(1);
    expect(db.from).toHaveBeenCalledWith("v_media_cards");
    expect(query.select).toHaveBeenCalledWith("id,rating,release_year,genres,regions,languages");
    expect(query.eq).toHaveBeenCalledWith("type", "movie");
    expect(query.eq).toHaveBeenCalledWith("status", "watched");
    expect(query.gt).toHaveBeenCalledWith("id", "1");
  });
});
