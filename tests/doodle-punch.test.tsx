import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Brand from "@/components/Brand";
import DoodleProvider from "@/components/doodles/DoodleProvider";
import PunchPageContent from "@/components/doodles/punch/PunchPageContent";
import PunchWordmark from "@/components/doodles/punch/PunchWordmark";
import { applyDoodleAccent } from "@/lib/doodles/brand-effects";
import { DOODLE_PAGES } from "@/lib/doodles/pages";
import { DOODLES, getDoodleById } from "@/lib/doodles/registry";
import { resolveActiveDoodle } from "@/lib/doodles/resolver";
import { validateDoodlePages, validateDoodleRegistry } from "@/lib/doodles/validate";

describe("punch doodle registry", () => {
  it("registers a valid punch entry paired with server page Content", () => {
    expect(validateDoodleRegistry(DOODLES)).toEqual([]);
    expect(validateDoodlePages(DOODLES, DOODLE_PAGES)).toEqual([]);
    const punch = getDoodleById("punch");
    expect(punch?.start).toBe("2026-12-11T00:00:00+08:00");
    expect(punch?.end).toBe("2026-12-19T00:00:00+08:00");
    expect(punch?.subtitleLink?.href).toBe("/doodles/punch");
    expect(punch?.subtitleLink?.label).toMatch(/RIP PUNCH/);
    expect(punch?.subtitleLink?.Link).toBeTruthy();
    expect(punch?.favicons?.default?.svg).toMatch(/^\/doodles\/punch\//);
    expect(DOODLE_PAGES.some((page) => page.id === "punch")).toBe(true);
  });

  it("fills every accent token the theme system rewrites", () => {
    const accent = getDoodleById("punch")!.accent!;
    expect(accent.overrideUserTheme).toBe(true);
    expect(accent.color).toBeTruthy();
    expect(accent.hover).toBeTruthy();
    expect(accent.light).toBeTruthy();
    expect(accent.dark).toBeTruthy();
    expect(accent.soft).toBeTruthy();
    expect(accent.border).toBeTruthy();
    expect(accent.borderHover).toBeTruthy();
    expect(accent.contrast).toBeTruthy();
    expect(accent.onAccent).toBeTruthy();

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

  it("activates by Singapore date window and via ?doodle=punch preview", () => {
    expect(resolveActiveDoodle({ now: new Date("2026-12-11T00:00:00+08:00") })?.id).toBe("punch");
    expect(resolveActiveDoodle({ now: new Date("2026-12-18T23:59:59.999+08:00") })?.id).toBe("punch");
    // Exclusive end: christmas takes over at this instant (see doodle-christmas tests).
    expect(resolveActiveDoodle({ now: new Date("2026-12-19T00:00:00+08:00") })?.id).toBe("christmas");
    expect(
      resolveActiveDoodle({
        now: new Date("2099-01-01T00:00:00+08:00"),
        preview: "punch",
      })?.id,
    ).toBe("punch");
  });
});

describe("PunchPageContent copy", () => {
  it("uses the shortened memorial dedication line", () => {
    render(<PunchPageContent />);
    expect(screen.getByText("谨以此主题，纪念 Punch，也纪念它怀里那只永远的橙色玩偶。")).toBeInTheDocument();
    expect(screen.queryByText(/谨以此站短暂的主题/)).not.toBeInTheDocument();
  });
});

describe("PunchWordmark accessibility", () => {
  it("keeps the accessible name bingetrack.ing with decorations hidden", () => {
    const { container } = render(<PunchWordmark variant="public" subtitle="plain" />);
    expect(container).toHaveTextContent("bingetrack.ing");
    expect(container.querySelector("[aria-hidden='true']")).toBeTruthy();
    expect(container.textContent).toContain("RIP PUNCH");
    expect(container.textContent).toContain("2025–2026");
  });

  it("omits the plain subtitle when subtitle is none", () => {
    const { container } = render(<PunchWordmark variant="public" subtitle="none" />);
    expect(container).toHaveTextContent("bingetrack.ing");
    expect(container.textContent).not.toContain("RIP PUNCH");
  });

  it("admin variant does not truncate so the star tittle can paint above the glyph", () => {
    const { container } = render(<PunchWordmark variant="admin" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).not.toMatch(/truncate/);
    expect(root.getAttribute("un-overflow") || root.className).toMatch(/visible|overflow/);
  });
});

describe("punch doodle provider wiring", () => {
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

  it("shows the punch mark and header subtitle link for ?doodle=punch", async () => {
    window.history.replaceState({}, "", "/?doodle=punch");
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
    const subtitle = await within(nav).findByRole("link", { name: /★\s*RIP PUNCH\s*·\s*了解更多/ });
    expect(subtitle).toHaveAttribute("href", "/doodles/punch");
    expect(within(nav).queryByRole("region", { name: "站点主题提示" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "站点主题提示" })).not.toBeInTheDocument();

    // No nested anchors in header or footer brand lockups.
    expect(nav.querySelector("a a")).toBeNull();
    expect(container.querySelector("footer a a")).toBeNull();

    const homeLinks = within(nav)
      .getAllByRole("link")
      .filter((el) => el.getAttribute("href") === "/");
    expect(homeLinks.length).toBeGreaterThanOrEqual(1);
    expect(homeLinks[0]).toHaveAccessibleName(/bingetrack\.ing/);

    expect(nav.querySelector('img[src="/doodles/punch/mark-fullbody.svg"]')).toBeTruthy();
    expect(session.get("bingetrack-doodle-preview")).toBe("punch");

    // Footer keeps plain years line (non-link), not the header CTA.
    expect(container.querySelector("footer")?.textContent).toMatch(/RIP PUNCH · 2025–2026/);
    expect(
      within(container.querySelector("footer") as HTMLElement).queryByRole("link", { name: /了解更多/ }),
    ).toBeNull();
  });

  it("restores the original brand with ?doodle=off inside the punch window", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-13T12:00:00+08:00") });
    window.history.replaceState({}, "", "/?doodle=off");
    render(
      <DoodleProvider>
        <div data-testid="brand">
          <Brand variant="public" homeHref="/" subtitle="link" />
        </div>
      </DoodleProvider>,
    );

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(screen.queryByRole("link", { name: /RIP PUNCH/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "站点主题提示" })).not.toBeInTheDocument();
    expect(screen.getByTestId("brand").querySelector("svg")).toBeTruthy();
    expect(screen.getByTestId("brand").querySelector("img")).toBeNull();
    expect(session.get("bingetrack-doodle-preview")).toBe("off");
  });
});
