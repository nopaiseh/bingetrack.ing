import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildWrappedArchive, buildWrappedSnapshot, type WrappedRow } from "@/lib/functions/wrapped-profile";
import WrappedReport from "@/components/insights/WrappedReport";
import WrappedShare from "@/components/insights/WrappedShare";
import WrappedLoading from "@/app/insights/wrapped/loading";
import { buildConnections } from "@/lib/functions/taste-connections";

const row = (id: string, overrides: Partial<WrappedRow> = {}): WrappedRow => ({
  id,
  title: `作品 ${id}`,
  type: "movie",
  status: "watched",
  rating: 8,
  release_year: "2024",
  genres: ["科幻"],
  regions: ["中国"],
  languages: ["中文"],
  ...overrides,
});

describe("wrapped report", () => {
  it("groups by first release year, keeps unknown years in all-time, and counts only completed ratings including zero", () => {
    const archive = buildWrappedArchive([
      row("a", { type: "tv_show", release_year: "2024 - Present", rating: 9 }),
      row("b", { release_year: "2024", rating: 0 }),
      row("c", { release_year: null, rating: 10 }),
      row("d", { status: "watching", rating: 9 }),
      row("e", { rating: null }),
      row("f", { release_year: "2025", rating: 6, type: "book" }),
    ]);
    expect(archive.years["2024"]).toMatchObject({ total: 4, completed: 3, rated: 2, average: 4.5, masterpieces: 1 });
    expect(archive.allTime).toMatchObject({
      total: 6,
      completed: 5,
      rated: 4,
      average: 6.25,
      masterpieces: 2,
      knownYears: 2,
    });
    expect(archive.years["2025"].types.find((group) => group.type === "book")?.picks[0].id).toBe("f");
  });

  it("uses per-media rankings with deterministic ties and sample thresholds", () => {
    const rows = Array.from({ length: 7 }, (_, i) => row(String(i), { rating: 9, title: "同名" }));
    rows.push(row("excluded", { rating: 10, status: "want_to_watch" }), row("book", { type: "book", rating: 10 }));
    const result = buildWrappedSnapshot(rows);
    expect(result.types[0].picks.map((pick) => pick.id)).toEqual(["0", "1", "2", "3", "4"]);
    expect(result.types[0].preference[0]).toMatchObject({ label: "类型", name: "科幻", count: 7, average: 9 });
    expect(result.types.find((group) => group.type === "book")?.preference).toEqual([]);
  });

  it("labels annual versus all-time rankings and people, and preserves title links and zero score", () => {
    const archive = buildWrappedArchive([
      row("a", { title: "零分作品", rating: 0 }),
      row("b", { title: "历史作品", rating: 9, release_year: "2023" }),
      row("c", { title: "作品 C", rating: 8 }),
    ]);
    const credits = ["a", "b", "c"].map((media_item_id) => ({
      media_item_id,
      role: "actor",
      personId: "p",
      name: "演员甲",
      alternateName: "别名",
    }));
    const data = buildConnections([row("a"), row("b"), row("c")], credits, [], "movie");
    render(
      <WrappedReport
        snapshot={archive.years["2024"]}
        allTime={archive.allTime}
        year="2024"
        people={[{ type: "movie", label: "电影", data }]}
      />,
    );
    const annual = screen.getByRole("region", { name: "2024 年发行作品精选" });
    expect(within(annual).getByRole("link", { name: "零分作品" })).toHaveAttribute("href", "/movies/a");
    expect(within(annual).getByText("0.0")).toBeVisible();
    expect(within(annual).queryByText("历史作品")).toBeNull();
    expect(within(screen.getByRole("region", { name: "历史最佳榜单" })).getByText("历史作品")).toBeVisible();
    expect(within(screen.getByRole("region", { name: "全时段人物偏好" })).getByText("演员甲（别名）")).toBeVisible();
  });

  it("uses media-specific units and labels the mixed archive as entries", () => {
    const snapshot = buildWrappedSnapshot([
      row("movie", { type: "movie" }),
      row("album", { type: "album" }),
      row("song", { type: "music" }),
      row("book", { type: "book" }),
    ]);
    render(<WrappedReport snapshot={snapshot} allTime={snapshot} year={null} people={[]} />);
    const overview = screen.getByRole("region", { name: "收藏概况" });
    expect(within(overview).getByText("收录条目")).toBeVisible();
    for (const unit of ["部", "张", "首", "本"]) {
      expect(within(overview).getByText(`1 ${unit} · 已完成 1`)).toBeVisible();
    }
  });

  it("handles empty data and failed people gracefully, without treating failures as no preference", () => {
    const snapshot = buildWrappedSnapshot([]);
    render(
      <WrappedReport
        snapshot={snapshot}
        allTime={snapshot}
        year={null}
        people={[{ type: "movie", label: "电影", data: null }]}
      />,
    );
    expect(screen.getByText("暂无已完成且有评分的作品。")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("部分人物数据暂不可用");
    expect(screen.queryByText("暂无符合样本要求的人物。")).toBeNull();
    expect(screen.getByText("—")).toBeVisible();
  });

  it("exposes a dedicated loading state and a selectable share URL", async () => {
    render(<WrappedLoading />);
    expect(screen.getByRole("status", { name: "正在加载媒体档案" })).toBeInTheDocument();
    const url = "https://bingetrack.ing/insights/wrapped?year=2024";
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: write } });
    try {
      render(<WrappedShare url={url} />);
      expect(screen.getByRole("textbox", { name: "报告链接" })).toHaveValue(url);
      fireEvent.click(screen.getByRole("button", { name: "复制链接" }));
      expect(await screen.findByText("链接已复制")).toBeVisible();
      expect(write).toHaveBeenCalledWith(url);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
