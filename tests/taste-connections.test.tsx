import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  buildConnections,
  completedScore,
  readConnectionPages,
  type ConnectionWork,
} from "@/lib/functions/taste-connections";
import ConnectionsCharts from "@/components/insights/ConnectionsCharts";
import ConnectionsLoading from "@/app/insights/connections/loading";

const works: ConnectionWork[] = [
  { id: "a", status: "watched", rating: 0 },
  { id: "b", status: "watched", rating: "10" },
  { id: "c", status: "watched", rating: 8 },
  { id: "d", status: "watching", rating: 10 },
  { id: "e", status: "watched", rating: null },
];

describe("taste connections", () => {
  it("does not conflate identical names, roles, repeated credits or unrated/incomplete works", () => {
    const credits = ["a", "b", "c", "d", "e", "a"].map((media_item_id) => ({
      media_item_id,
      role: "actor",
      personId: "1",
      name: "同名",
    }));
    credits.push(...["a", "b"].map((media_item_id) => ({ media_item_id, role: "actor", personId: "2", name: "同名" })));
    credits.push(
      ...["a", "b"].map((media_item_id) => ({ media_item_id, role: "director", personId: "1", name: "同名" })),
    );
    const result = buildConnections(works, credits, [], "movie");
    expect(result.people[0].entries).toEqual([]);
    expect(result.people[1].entries).toEqual([{ id: "1", name: "同名", alternateName: null, average: 6, count: 3 }]);
    expect(completedScore({ ...works[0], rating: " " })).toBeNull();
    expect(completedScore({ ...works[0], rating: 11 })).toBeNull();
  });

  it("shows distinct people with their alternate names without duplicating the primary name", () => {
    const credits = [
      { personId: "1", alternateName: "第一位" },
      { personId: "2", alternateName: "第二位" },
      { personId: "3", alternateName: " 同名 " },
      { personId: "4", alternateName: " " },
    ].flatMap((person) =>
      ["a", "b", "c"].map((media_item_id) => ({
        ...person,
        media_item_id,
        role: "actor",
        name: "同名",
      })),
    );
    const result = buildConnections(works, credits, [], "movie");
    expect(result.people[1].entries.map((entry) => entry.alternateName)).toEqual(["第一位", "第二位", null, null]);
    render(<ConnectionsCharts result={result} />);
    expect(screen.getByText("（第一位）")).toBeVisible();
    expect(screen.getByText("（第二位）")).toBeVisible();
    expect(screen.queryByText("（同名）")).not.toBeInTheDocument();
  });

  it("has a dedicated loading state for the connections route", () => {
    render(<ConnectionsLoading />);
    expect(screen.getByRole("status", { name: "正在加载人物与系列" })).toBeInTheDocument();
    expect(screen.queryByLabelText("正在加载品味分析")).not.toBeInTheDocument();
  });

  it("counts completed unrated works and excludes duplicate and unrecorded series members", () => {
    const memberships = ["a", "d", "e", "e", "not-in-catalog"].map((media_item_id) => ({
      media_item_id,
      seriesId: "s",
      name: "系列甲",
    }));
    memberships.push({ media_item_id: "a", seriesId: "single", name: "单部" });
    const result = buildConnections(works, [], memberships, "movie");
    expect(result.series).toEqual([{ id: "s", name: "系列甲", total: 3, completed: 2 }]);
    render(<ConnectionsCharts result={result} />);
    expect(screen.getByText("已完成 2/3 部 · 67%")).toBeVisible();
    expect(screen.getByText("系列甲")).toBeVisible();
    expect(screen.getAllByText("暂无满足样本要求的人物。")).toHaveLength(2);
  });

  it("limits series and rankings deterministically", () => {
    const credits = Array.from({ length: 7 }, (_, index) =>
      ["a", "b", "c"].map((media_item_id) => ({
        media_item_id,
        role: "author",
        personId: String(index),
        name: "同名",
      })),
    ).flat();
    const memberships = Array.from({ length: 12 }, (_, index) =>
      ["a", "b"].map((media_item_id) => ({ media_item_id, seriesId: String(index), name: "同名系列" })),
    ).flat();
    const result = buildConnections(works, credits, memberships, "book");
    expect(result.people[0].entries.map((entry) => entry.id)).toEqual(["0", "1", "2", "3", "4"]);
    expect(result.series).toHaveLength(10);
    expect(result.seriesCount).toBe(12);
  });

  it("displays the empty state", () => {
    const result = buildConnections(works, [], [], "book");
    expect(result.people.map((role) => role.code)).toEqual(["author"]);
    render(<ConnectionsCharts result={result} />);
    expect(screen.getByText("暂无收录两部以上作品的系列。")).toBeVisible();
  });

  it("continues after a short page, and fails instead of returning a partial aggregate above the limit", async () => {
    const read = vi
      .fn<(offset: number, size: number) => Promise<number[]>>()
      .mockResolvedValueOnce([1, 2])
      .mockResolvedValueOnce([3])
      .mockResolvedValueOnce([]);
    expect(await readConnectionPages(read)).toEqual([1, 2, 3]);
    expect(read.mock.calls).toEqual([
      [0, 500],
      [2, 500],
      [3, 500],
    ]);
    await expect(readConnectionPages(async () => [1, 2], 3)).rejects.toThrow("limit exceeded");
    await expect(
      readConnectionPages(async () => {
        throw new Error("network");
      }),
    ).rejects.toThrow("network");
  });
});
