import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ActiveFilterBar from "@/components/search/ActiveFilterBar";
import SearchFilterPanel from "@/components/search/SearchFilterPanel";
import { EMPTY_FILTERS } from "@/components/search/search-model";
import type { SearchFilters } from "@/lib/api/search-state";
import { expectUn } from "./helpers/un-attrs";

function renderPanel(filters: SearchFilters = EMPTY_FILTERS, advancedVisible = false) {
  const setFilters = vi.fn();
  render(
    <SearchFilterPanel
      filters={filters}
      setFilters={setFilters}
      advancedVisible={advancedVisible}
      genreOptions={["剧情"]}
      regionOptions={["日本"]}
      languageOptions={["日语"]}
      yearOptions={["2020", "2024"]}
      panelRef={createRef()}
    />,
  );
  return setFilters;
}

describe("SearchFilterPanel", () => {
  it("shows person/status/sort and hides the type row (moved to category tabs)", () => {
    renderPanel();
    expect(screen.queryByText("分类")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "分类" })).not.toBeInTheDocument();
    expect(screen.getByText("人物")).toBeInTheDocument();
    expect(screen.getByText("状态")).toBeInTheDocument();
    expect(screen.getByText("排序")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "电影" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "专辑" })).not.toBeInTheDocument();
    const personRow = screen.getByRole("group", { name: "人物" });
    const personLabels = Array.from(personRow.querySelectorAll("button")).map((button) => button.textContent?.trim());
    expect(personLabels).toEqual(["全部", "导演", "演员", "歌手", "作词", "作曲", "作者"]);
    expect(screen.getByRole("button", { name: "导演" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "日期，降序" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("combobox", { name: "开始年份" })).not.toBeInTheDocument();
    const panel = document.getElementById("search-filter-panel");
    expect(panel).not.toBeNull();
    expect(panel).toHaveAttribute("data-collapsed", "1");
    expect(panel).toHaveClass("search-filter-sheet-collapsed");
    const personChips = personRow.querySelector("div[un-flex]");
    expectUn(personChips, "un-flex", "wrap");
    expect(personChips?.className ?? "").not.toContain("overflow-x-auto");
    expect(personChips?.getAttribute("un-overflow") ?? "").not.toMatch(/(^|\s)x-auto(\s|$)/);
    const collapsed = document.getElementById("search-filters");
    expect(collapsed).not.toBeNull();
    expect(collapsed).toHaveAttribute("hidden");
    expect(collapsed).toHaveClass("hidden");
    expect(collapsed).not.toHaveClass("flex");
  });

  it("keeps search-filters mounted when advanced filters are visible", () => {
    renderPanel(EMPTY_FILTERS, true);
    const panel = document.getElementById("search-filter-panel");
    expect(panel).not.toBeNull();
    expect(panel).toHaveAttribute("data-collapsed", "0");
    expect(panel).not.toHaveClass("search-filter-sheet-collapsed");
    const advanced = document.getElementById("search-filters");
    expect(advanced).not.toBeNull();
    expect(advanced).not.toHaveAttribute("hidden");
    expect(advanced).toHaveClass("flex");
    expect(advanced).not.toHaveClass("hidden");
    expect(screen.getByRole("combobox", { name: "开始年份" })).toBeInTheDocument();
  });

  it("keeps search-filters mounted so desktop aria-controls can target it while collapsed", () => {
    const { rerender } = render(
      <SearchFilterPanel
        filters={EMPTY_FILTERS}
        setFilters={vi.fn()}
        advancedVisible={false}
        genreOptions={["剧情"]}
        regionOptions={["日本"]}
        languageOptions={["日语"]}
        yearOptions={["2020", "2024"]}
        panelRef={createRef()}
      />,
    );
    expect(document.getElementById("search-filter-panel")).toBeInTheDocument();
    expect(document.getElementById("search-filters")).toHaveAttribute("hidden");
    rerender(
      <SearchFilterPanel
        filters={EMPTY_FILTERS}
        setFilters={vi.fn()}
        advancedVisible={true}
        genreOptions={["剧情"]}
        regionOptions={["日本"]}
        languageOptions={["日语"]}
        yearOptions={["2020", "2024"]}
        panelRef={createRef()}
      />,
    );
    expect(document.getElementById("search-filters")).not.toHaveAttribute("hidden");
  });

  it("toggles status, reverses the sort, and reveals the year range", () => {
    const setFilters = renderPanel(EMPTY_FILTERS, true);
    fireEvent.click(screen.getByRole("button", { name: "想看" }));
    const toggle = setFilters.mock.calls[0][0] as (previous: SearchFilters) => SearchFilters;
    expect(toggle(EMPTY_FILTERS).status).toEqual(["want_to_watch"]);

    fireEvent.click(screen.getByRole("button", { name: "日期，降序" }));
    const sort = setFilters.mock.calls[1][0] as (previous: SearchFilters) => SearchFilters;
    expect(sort(EMPTY_FILTERS).sort).toEqual(["date_asc"]);

    expect(screen.getByRole("combobox", { name: "开始年份" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "结束年份" })).toBeInTheDocument();
  });

  it("toggles a person credit role into creditRole", () => {
    const setFilters = renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "作者" }));
    const toggle = setFilters.mock.calls[0][0] as (previous: SearchFilters) => SearchFilters;
    expect(toggle(EMPTY_FILTERS).creditRole).toEqual(["author"]);
  });
});

describe("ActiveFilterBar", () => {
  it("clears filters with the shared empty object and keeps the current type and sort", () => {
    const setFilters = vi.fn();
    const filters = { ...EMPTY_FILTERS, type: ["movie"], creditRole: ["author"], sort: ["rating_desc"] };
    render(
      <ActiveFilterBar
        filters={filters}
        setFilters={setFilters}
        genreOptions={[]}
        regionOptions={[]}
        languageOptions={[]}
      />,
    );

    expect(screen.getByText("已选条件:")).toBeInTheDocument();
    expect(screen.queryByText("分类:")).not.toBeInTheDocument();
    expect(screen.getByText("人物:")).toBeInTheDocument();
    expect(screen.getByText("作者")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "清空筛选" }));
    expect(setFilters).toHaveBeenCalledWith({
      ...EMPTY_FILTERS,
      type: ["movie"],
      sort: ["rating_desc"],
    });
  });

  it("renders a removable seriesName pill matching genre/region styling", () => {
    const setFilters = vi.fn();
    const filters = {
      ...EMPTY_FILTERS,
      type: ["movie"],
      genre: ["动作"],
      seriesName: ["漫威电影宇宙"],
    };
    render(
      <ActiveFilterBar
        filters={filters}
        setFilters={setFilters}
        genreOptions={["动作"]}
        regionOptions={[]}
        languageOptions={[]}
      />,
    );

    expect(screen.getByText("系列:")).toBeInTheDocument();
    expect(screen.getByText("漫威电影宇宙")).toBeInTheDocument();
    expect(screen.getByText("类型:")).toBeInTheDocument();
    expect(screen.getByText("动作")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "移除系列筛选：漫威电影宇宙" }));
    const removeSeries = setFilters.mock.calls[0][0] as (previous: SearchFilters) => SearchFilters;
    expect(removeSeries(filters)).toEqual({
      ...filters,
      seriesName: [],
    });
  });
});
