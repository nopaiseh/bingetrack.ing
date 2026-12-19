import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import InsightsNavigation from "@/components/insights/InsightsNavigation";

describe("InsightsNavigation", () => {
  it("shares three pages and preserves the filters supported by each route", () => {
    const { rerender } = render(<InsightsNavigation current="taste" type="book" year="2024" />);
    const nav = screen.getByRole("navigation", { name: "分析页面" });
    expect(within(nav).getByRole("link", { name: "品味分析", current: "page" })).toHaveAttribute(
      "href",
      "/insights?type=book&year=2024",
    );
    expect(within(nav).getByRole("link", { name: "人物与系列" })).toHaveAttribute(
      "href",
      "/insights/connections?type=book",
    );
    expect(within(nav).getByRole("link", { name: "Bingetrack Wrapped" })).toHaveAttribute(
      "href",
      "/insights/wrapped?year=2024",
    );
    rerender(<InsightsNavigation current="wrapped" year="2024" />);
    expect(within(nav).getByRole("link", { name: "Bingetrack Wrapped", current: "page" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "品味分析" })).toHaveAttribute("href", "/insights?year=2024");
    expect(within(nav).getByRole("link", { name: "人物与系列" })).toHaveAttribute("href", "/insights/connections");
  });
});
