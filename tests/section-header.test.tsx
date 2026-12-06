import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SectionHeader from "@/components/SectionHeader";
import { expectUn } from "./helpers/un-attrs";

describe("SectionHeader", () => {
  it("renders title, optional meta/action, and S2 spacing classes", () => {
    const { rerender } = render(
      <SectionHeader id="demo-heading" title="演员" meta={12} action={<a href="/all">查看全部</a>} />,
    );

    const heading = screen.getByRole("heading", { level: 2, name: "演员" });
    expect(heading).toHaveAttribute("id", "demo-heading");
    expectUn(heading, "un-text", "lg", "fg");
    expectUn(heading, "un-font", "semibold");
    expectUn(heading, "un-leading", "snug");
    expectUn(screen.getByText("12"), "un-text", "sm", "fg-muted");
    expectUn(screen.getByText("12"), "un-font", "mono");
    expect(screen.getByRole("link", { name: "查看全部" })).toBeInTheDocument();

    const bar = heading.closest("div")!.parentElement!;
    expect(bar).toHaveClass("border-b", "border-white/10", "pb-3", "mb-4");
    expect(bar).not.toHaveClass("mb-1");

    rerender(<SectionHeader title="在看" tight />);
    const tightBar = screen.getByRole("heading", { level: 2, name: "在看" }).closest("div")!.parentElement!;
    expect(tightBar).toHaveClass("mb-3");
    expect(tightBar).not.toHaveClass("mb-4");

    rerender(<SectionHeader title="在听" tight className="mb-2" />);
    const railBar = screen.getByRole("heading", { level: 2, name: "在听" }).closest("div")!.parentElement!;
    expect(railBar).toHaveClass("mb-2");
    expect(railBar).not.toHaveClass("mb-3");
    expect(railBar).not.toHaveClass("mb-4");
  });
});
