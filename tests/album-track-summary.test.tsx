import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AlbumTrackSummary from "@/components/AlbumTrackSummary";
import type { AlbumTrack } from "@/lib/types/album";

function track(id: string, durationSeconds: number | null, status: string | null): AlbumTrack {
  return {
    id,
    title: id,
    trackNumber: 1,
    singers: [],
    lyricists: [],
    composers: [],
    genres: [],
    durationSeconds,
    status,
    rating: null,
  };
}

describe("AlbumTrackSummary", () => {
  it("shows the sum of known track durations and independent listening progress", () => {
    render(<AlbumTrackSummary tracks={[track("a", 210, "watched"), track("b", 185, "want_to_watch")]} />);
    const summary = screen.getByRole("region", { name: "专辑曲目统计" });
    expect(within(summary).getByText("专辑总时长")).toBeInTheDocument();
    expect(within(summary).getByText("6 分 35 秒")).toBeInTheDocument();
    expect(within(summary).getByText("1 / 2 首")).toBeInTheDocument();
    expect(within(summary).getByRole("progressbar", { name: "收听进度" })).toHaveAttribute("value", "1");
  });

  it("distinguishes missing metadata from total duration, without hiding known time", () => {
    const { rerender } = render(<AlbumTrackSummary tracks={[track("a", 3600, "watched"), track("b", null, null)]} />);
    expect(screen.getByText("1 小时")).toBeInTheDocument();
    expect(screen.getByText("1 / 2 首有时长")).toBeInTheDocument();
    expect(screen.queryByText("专辑总时长")).not.toBeInTheDocument();
    rerender(<AlbumTrackSummary tracks={[track("b", null, null)]} />);
    expect(screen.getByText("暂无时长")).toBeInTheDocument();
    rerender(<AlbumTrackSummary tracks={[]} />);
    expect(screen.queryByRole("region", { name: "专辑曲目统计" })).not.toBeInTheDocument();
  });
});
