import { act, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Brand from "@/components/Brand";
import ChristmasWordmark from "@/components/doodles/christmas/ChristmasWordmark";
import DoodleProvider from "@/components/doodles/DoodleProvider";
import { applyDoodleAccent } from "@/lib/doodles/brand-effects";
import { DOODLE_PAGES } from "@/lib/doodles/pages";
import { DOODLES, getDoodleById, getDoodlesWithPages } from "@/lib/doodles/registry";
import { resolveActiveDoodle } from "@/lib/doodles/resolver";
import { validateDoodlePages, validateDoodleRegistry } from "@/lib/doodles/validate";

describe("christmas doodle registry", () => {
  it("registers a valid christmas entry without a dedicated page or subtitle link", () => {
    expect(validateDoodleRegistry(DOODLES)).toEqual([]);
    expect(validateDoodlePages(DOODLES, DOODLE_PAGES)).toEqual([]);
    const christmas = getDoodleById("christmas");
    expect(christmas?.start).toBe("2026-12-19T00:00:00+08:00");
    expect(christmas?.end).toBe("2026-12-28T00:00:00+08:00");
    expect(christmas?.subtitleLink).toBeUndefined();
    expect(christmas?.page).toBeUndefined();
    expect(christmas?.decorations).toBe(true);
    expect(getDoodleById("punch")?.decorations).toBeUndefined();
    expect(christmas?.favicons?.svg).toBe("/doodles/christmas/favicon.svg");
    expect(christmas?.favicons?.png).toBe("/doodles/christmas/favicon-32.png");
    expect(getDoodlesWithPages().map((d) => d.id)).toEqual(["punch"]);
    expect(DOODLE_PAGES.some((page) => page.id === "christmas")).toBe(false);
  });

  it("fills every accent token for Option A 经典圣诞红", () => {
    const accent = getDoodleById("christmas")!.accent!;
    expect(accent.color).toBe("#FF5A6E");
    expect(accent.hover).toBe("#FF8593");
    expect(accent.light).toBe("#FFA3AD");
    expect(accent.dark).toBe("#C81E3A");
    expect(accent.soft).toBe("rgba(255, 90, 110, 0.16)");
    expect(accent.border).toBe("rgba(255, 90, 110, 0.5)");
    expect(accent.borderHover).toBe("#FF8593");
    expect(accent.contrast).toBe("#ffffff");
    expect(accent.onAccent).toBe("#ffffff");

    applyDoodleAccent(accent);
    const style = document.documentElement.style;
    for (const key of [
      "--accent",
      "--accent-hover",
      "--accent-light",
      "--accent-dark",
      "--accent-soft",
      "--accent-border",
      "--accent-border-hover",
      "--accent-contrast",
      "--on-accent",
    ]) {
      expect(style.getPropertyValue(key)).not.toBe("");
    }
  });

  it("hands off from punch on the exclusive/inclusive Singapore boundaries", () => {
    expect(resolveActiveDoodle({ now: new Date("2026-12-18T23:59:59+08:00") })?.id).toBe("punch");
    expect(resolveActiveDoodle({ now: new Date("2026-12-19T00:00:00+08:00") })?.id).toBe("christmas");
    expect(resolveActiveDoodle({ now: new Date("2026-12-27T23:59:59+08:00") })?.id).toBe("christmas");
    expect(resolveActiveDoodle({ now: new Date("2026-12-28T00:00:00+08:00") })).toBeNull();
    expect(
      resolveActiveDoodle({
        now: new Date("2099-01-01T00:00:00+08:00"),
        preview: "christmas",
      })?.id,
    ).toBe("christmas");
  });
});

describe("ChristmasWordmark accessibility", () => {
  it("keeps the accessible name bingetrack.ing with a plain footer line", () => {
    const { container } = render(<ChristmasWordmark variant="public" subtitle="plain" />);
    expect(container).toHaveTextContent("bingetrack.ing");
    expect(container.textContent).toContain("圣诞快乐 · 2026");
  });

  it("omits the plain subtitle when subtitle is none (single-line header)", () => {
    const { container } = render(<ChristmasWordmark variant="public" subtitle="none" />);
    expect(container).toHaveTextContent("bingetrack.ing");
    expect(container.textContent).not.toContain("圣诞快乐");
  });
});

describe("christmas doodle provider wiring", () => {
  let session: Map<string, string>;

  beforeEach(() => {
    session = new Map();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => session.set(key, value),
      removeItem: (key: string) => session.delete(key),
      clear: () => session.clear(),
    });
    document.documentElement.style.cssText = "";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the christmas mark and plain footer for ?doodle=christmas", async () => {
    window.history.replaceState({}, "", "/?doodle=christmas");
    const { container } = render(
      <DoodleProvider>
        <nav aria-label="主要导航">
          <Brand variant="public" homeHref="/" subtitle="link" homeLinkClassName="focus-ring group" />
        </nav>
        <footer>
          <Brand variant="public" homeHref="/" subtitle="plain" />
        </footer>
      </DoodleProvider>,
    );

    const nav = screen.getByRole("navigation", { name: "主要导航" });
    // No subtitle link — header stays a single-line lockup.
    expect(within(nav).queryByRole("link", { name: /圣诞/ })).not.toBeInTheDocument();
    expect(nav.querySelector("a a")).toBeNull();
    expect(container.querySelector("footer a a")).toBeNull();

    await waitFor(() => {
      expect(nav.querySelector('[id^="bingetrack-xmas-mark-bg"]')).toBeTruthy();
    });

    const homeLinks = within(nav)
      .getAllByRole("link")
      .filter((el) => el.getAttribute("href") === "/");
    expect(homeLinks.length).toBe(1);
    expect(homeLinks[0]).toHaveAccessibleName(/bingetrack\.ing/);

    expect(nav.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(session.get("bingetrack-doodle-preview")).toBe("christmas");
    expect(document.documentElement).toHaveAttribute("data-doodle-decoration", "christmas");

    expect(container.querySelector("footer")?.textContent).toMatch(/圣诞快乐 · 2026/);
  });

  it("activates christmas inside its Singapore window without a preview override", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00+08:00") });
    window.history.replaceState({}, "", "/");
    render(
      <DoodleProvider>
        <div data-testid="brand">
          <Brand variant="public" homeHref="/" subtitle="none" />
        </div>
      </DoodleProvider>,
    );

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(screen.getByTestId("brand").querySelector('[id^="bingetrack-xmas-mark-bg"]')).toBeTruthy();
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("#FF5A6E");
  });
});
