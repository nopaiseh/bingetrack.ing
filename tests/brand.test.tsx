import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Brand from "@/components/Brand";
import BrandMark from "@/components/BrandMark";

describe("Brand", () => {
  it("public variant matches the pre-unification Navbar/Footer markup", () => {
    const brand = render(
      <a href="/" className="group">
        <Brand variant="public" />
      </a>,
    ).container;

    const original = render(
      <a href="/" className="group">
        <BrandMark className="size-6 text-white/90 group-hover:rotate-12 transition-transform duration-300" />
        <span un-text="xl fg" un-font="mono light" un-tracking="tight">
          bingetrack
          <span un-m="x--0.5" un-text="[var(--accent)]" un-font="black">
            .
          </span>
          ing
        </span>
      </a>,
    ).container;

    expect(brand.innerHTML).toBe(original.innerHTML);
  });

  it("admin variant matches the pre-unification ManageNav markup", () => {
    const brand = render(
      <a href="/manage">
        <Brand variant="admin" />
      </a>,
    ).container;

    const original = render(
      <a href="/manage">
        <BrandMark className="size-6 shrink-0" />
        <span un-text="sm" un-font="mono medium" un-tracking="tight" un-truncate="~">
          bingetrack<span un-text="[var(--accent)]">.</span>ing
        </span>
      </a>,
    ).container;

    expect(brand.innerHTML).toBe(original.innerHTML);
  });

  it("admin markOnly renders only the mark", () => {
    const { container } = render(<Brand variant="admin" markOnly />);
    expect(container.querySelector("svg")).toBeTruthy();
    expect(container.textContent).toBe("");
  });
});
