import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DashboardInsights, { recentRuntimeYears } from "@/components/dashboard/DashboardInsights";
import DistributionTop5Cards from "@/components/dashboard/DistributionTop5Cards";
import { deriveDashboardStats } from "@/components/dashboard/dashboard-stats";
import type { MediaDistributions, Summary } from "@/lib/types";

const empty: MediaDistributions = { movies: {}, shows: {}, albums: {}, books: {} };

function year(release_year: string | number, total_watched_runtime: number, extra: Partial<Summary> = {}): Summary {
  return { release_year, total_watched_runtime, ...extra } as Summary;
}

describe("DashboardInsights", () => {
  it("uses real release years, excludes all-time aggregates, excludes zero-duration years, and limits the range", () => {
    const summary = [
      year("All Time", 10000),
      ...Array.from({ length: 8 }, (_, index) => year(2016 + index, index * 60)),
      year(2025, 0),
      year("unknown", 1000),
    ];
    expect(recentRuntimeYears(summary, "All Time").map((row) => row.year)).toEqual([
      "2018",
      "2019",
      "2020",
      "2021",
      "2022",
      "2023",
    ]);
    expect(recentRuntimeYears(summary, "2020").at(-1)).toEqual({ year: "2020", minutes: 240 });
    expect(recentRuntimeYears(summary, "2025").at(-1)).toEqual({ year: "2023", minutes: 420 });
    expect(recentRuntimeYears([year(2024, NaN)], "All Time")).toEqual([]);
  });

  it("updates time and rating scope together without treating zero as unrated", () => {
    const summary = [
      year("All Time", 1500, {
        movie_avg_rating: 8.2,
        album_avg_rating: 9,
        track_avg_rating: 0,
        listened_track_seconds: 2599,
        listened_tracks: 10,
        known_track_durations: 10,
        read_books: 2,
        read_book_pages: 240,
        known_book_pages: 1,
      }),
      year(2024, 120, { movie_avg_rating: 7.5, track_avg_rating: null }),
      year(2025, 1380, { movie_avg_rating: 9 }),
    ];
    const { rerender } = render(
      <DashboardInsights
        stats={deriveDashboardStats(summary, "All Time", empty)}
        summary={summary}
        selectedYear="All Time"
      />,
    );
    const runtime = screen.getByRole("region", { name: "影视片长 · 发行年份分布" });
    const activity = screen.getByRole("region", { name: "完成记录" });
    expect(within(activity).getByText("1 天 1 小时")).toBeInTheDocument();
    expect(within(runtime).getByText("2025")).toBeInTheDocument();
    expect(within(activity).getByText("43 分钟 19 秒")).toBeInTheDocument();
    expect(within(activity).getByText("240 页 · 1 本有页数")).toBeInTheDocument();
    const ratings = screen.getByRole("region", { name: "平均评分对比" });
    expect(within(ratings).getByText("8.2")).toBeInTheDocument();
    expect(within(ratings).getByText("0.0")).toBeInTheDocument();
    expect(within(ratings).getByText("歌曲")).toBeInTheDocument();
    expect(within(ratings).queryByText("专辑")).not.toBeInTheDocument();
    expect(within(ratings).queryByText("9.0")).not.toBeInTheDocument();
    expect(within(ratings).getAllByText("暂无评分")).toHaveLength(2);

    rerender(
      <DashboardInsights stats={deriveDashboardStats(summary, "2024", empty)} summary={summary} selectedYear="2024" />,
    );
    expect(within(runtime).getByText("2 小时")).toBeInTheDocument();
    expect(within(activity).getByText("2 小时")).toBeInTheDocument();
    expect(within(runtime).queryByText("2025")).not.toBeInTheDocument();
    expect(within(runtime).getByText("2024").closest("li")).toHaveAttribute("data-selected", "true");
    expect(within(ratings).getByText("7.5")).toBeInTheDocument();
    expect(within(ratings).queryByText("0.0")).not.toBeInTheDocument();
  });

  it("distinguishes missing data from a recorded zero", () => {
    render(
      <DashboardInsights stats={deriveDashboardStats([], "All Time", empty)} summary={[]} selectedYear="All Time" />,
    );
    expect(screen.getAllByText("暂无数据")).toHaveLength(3);
    expect(screen.getByText("暂无发行年份时长数据")).toBeInTheDocument();
    expect(screen.getAllByText("暂无评分")).toHaveLength(4);
  });

  it("displays exact distribution counts and full long labels with the percentage denominator", () => {
    render(
      <DistributionTop5Cards
        distribution={{
          regions: [],
          languages: [],
          genres: [{ name: "非常长的类型名称", count: 13, percent: 35 }],
        }}
      />,
    );
    const section = screen.getByRole("region", { name: "收录作品分布" });
    expect(within(section).getByText("非常长的类型名称")).toBeInTheDocument();
    expect(within(section).getByText("13 · 35%")).toBeInTheDocument();
    expect(within(section).getByText(/全部标签计数为分母/)).toBeInTheDocument();
  });
});
