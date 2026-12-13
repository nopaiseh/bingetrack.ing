import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Brand from "@/components/Brand";
import DoodleBanner from "@/components/doodles/DoodleBanner";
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
    expect(punch?.banner?.href).toBe("/doodles/punch");
    expect(punch?.banner?.text).toBe("★ 谨此纪念 Punch · 了解更多");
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
    expect(resolveActiveDoodle({ now: new Date("2026-12-19T00:00:00+08:00") })).toBeNull();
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
    const { container } = render(<PunchWordmark variant="public" />);
    expect(container).toHaveTextContent("bingetrack.ing");
    expect(container.querySelector("[aria-hidden='true']")).toBeTruthy();
    expect(container.textContent).toContain("RIP PUNCH");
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
  let local: Map<string, string>;

  beforeEach(() => {
    session = new Map();
    local = new Map();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => session.set(key, value),
      removeItem: (key: string) => session.delete(key),
      clear: () => session.clear(),
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => local.get(key) ?? null,
      setItem: (key: string, value: string) => local.set(key, value),
      removeItem: (key: string) => local.delete(key),
      clear: () => local.clear(),
    });
    document.documentElement.style.cssText = "";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the punch mark and banner for ?doodle=punch", async () => {
    window.history.replaceState({}, "", "/?doodle=punch");
    render(
      <DoodleProvider>
        <DoodleBanner />
        <div data-testid="brand">
          <Brand variant="public" />
        </div>
      </DoodleProvider>,
    );

    const banner = await screen.findByRole("region", { name: "站点主题提示" });
    expect(banner).toHaveTextContent("★ 谨此纪念 Punch · 了解更多");
    expect(within(banner).getByRole("link", { name: /★\s*谨此纪念 Punch\s*·\s*了解更多/ })).toHaveAttribute(
      "href",
      "/doodles/punch",
    );
    expect(within(banner).queryByRole("button", { name: "关闭提示" })).not.toBeInTheDocument();
    expect(screen.getByTestId("brand").querySelector('img[src="/doodles/punch/mark-fullbody.svg"]')).toBeTruthy();
    expect(session.get("bingetrack-doodle-preview")).toBe("punch");
  });

  it("restores the original brand with ?doodle=off inside the punch window", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-13T12:00:00+08:00") });
    window.history.replaceState({}, "", "/?doodle=off");
    render(
      <DoodleProvider>
        <DoodleBanner />
        <div data-testid="brand">
          <Brand variant="public" />
        </div>
      </DoodleProvider>,
    );

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(screen.queryByRole("region", { name: "站点主题提示" })).not.toBeInTheDocument();
    expect(screen.getByTestId("brand").querySelector("svg")).toBeTruthy();
    expect(screen.getByTestId("brand").querySelector("img")).toBeNull();
    expect(session.get("bingetrack-doodle-preview")).toBe("off");
  });

  it("reserves --doodle-banner-offset while the banner is visible", async () => {
    window.history.replaceState({}, "", "/?doodle=punch");
    render(
      <DoodleProvider>
        <DoodleBanner />
      </DoodleProvider>,
    );

    expect(await screen.findByRole("region", { name: "站点主题提示" })).toBeInTheDocument();
    expect(document.documentElement.style.getPropertyValue("--doodle-banner-offset")).not.toBe("");
  });
});
