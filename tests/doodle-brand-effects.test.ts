// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyDoodleAccent,
  applyDoodleDecorations,
  applyDoodleFavicons,
  applyDoodlePalette,
  clearDoodleBrandEffects,
} from "@/lib/doodles/brand-effects";
import type { DoodleDefinition, DoodlePalette } from "@/lib/doodles/types";

function mountBrandTags() {
  document.head.innerHTML =
    '<meta name="theme-color" content="#0e0a12">' +
    '<link id="favicon-svg" rel="icon" type="image/svg+xml" href="/icons/favicon-pink.svg">' +
    '<link id="favicon-png" rel="icon" type="image/png" href="/icons/favicon-pink-32.png">';
}
const palette: DoodlePalette = {
  canvas: "#091410",
  panel: "#14231c",
  overlay: "#1b2d24",
  raised: "#1f3027",
  border: "#25382d",
  borderStrong: "#3b5445",
  glow: "#d7ae5c",
};

const doodle: DoodleDefinition = {
  id: "fx",
  start: "2020-01-01T00:00:00+08:00",
  end: "2020-01-02T00:00:00+08:00",
  favicons: { svg: "/icons/doodle.svg", png: "/icons/doodle-32.png" },
  palette,
};

describe("doodle brand effects", () => {
  beforeEach(() => {
    mountBrandTags();
    document.documentElement.style.cssText = "";
  });

  afterEach(() => clearDoodleBrandEffects());

  it("applies accent tokens and clears omitted overrides", () => {
    applyDoodleAccent({ color: "#aabbcc", hover: "#bbccee" });
    const style = document.documentElement.style;
    expect(style.getPropertyValue("--accent")).toBe("#aabbcc");
    expect(style.getPropertyValue("--accent-hover")).toBe("#bbccee");
    expect(style.getPropertyValue("--accent-soft")).toContain("170");

    applyDoodleAccent({ color: "#123456" });
    expect(style.getPropertyValue("--accent-hover")).toBe("");
    applyDoodleAccent(undefined);
    expect(style.getPropertyValue("--accent")).toBe("");
  });

  it("applies the whole surface palette and browser theme color", () => {
    applyDoodlePalette(palette);
    const style = document.documentElement.style;
    expect(style.getPropertyValue("--canvas")).toBe(palette.canvas);
    expect(style.getPropertyValue("--surface-panel")).toBe(palette.panel);
    expect(style.getPropertyValue("--surface-card")).toBe(palette.panel);
    expect(style.getPropertyValue("--surface-overlay")).toBe(palette.overlay);
    expect(style.getPropertyValue("--surface-2")).toBe(palette.overlay);
    expect(style.getPropertyValue("--surface-3")).toBe(palette.raised);
    expect(style.getPropertyValue("--border")).toBe(palette.border);
    expect(style.getPropertyValue("--border-strong")).toBe(palette.borderStrong);
    expect(style.getPropertyValue("--doodle-background")).toContain("radial-gradient");
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe(palette.canvas);
  });

  it("opts into a decorative CSS hook and clears it when switching to a plain doodle", () => {
    expect(document.documentElement.getAttribute("data-doodle-decoration")).toBeNull();
    applyDoodleDecorations({ ...doodle, decorations: true });
    expect(document.documentElement.getAttribute("data-doodle-decoration")).toBe("fx");
    applyDoodleDecorations(doodle);
    expect(document.documentElement.getAttribute("data-doodle-decoration")).toBeNull();
    applyDoodleDecorations({ ...doodle, decorations: true, id: "other" });
    expect(document.documentElement.getAttribute("data-doodle-decoration")).toBe("other");
    clearDoodleBrandEffects();
    expect(document.documentElement.getAttribute("data-doodle-decoration")).toBeNull();
  });

  it("restores every token, browser color and favicon on clear", () => {
    document.documentElement.style.setProperty("--unrelated", "keep");
    applyDoodleAccent({ color: "#aabbcc" });
    applyDoodlePalette(palette);
    applyDoodleFavicons(doodle);
    expect(document.getElementById("favicon-svg")?.getAttribute("href")).toBe("/icons/doodle.svg");
    expect(document.getElementById("favicon-png")?.getAttribute("href")).toBe("/icons/doodle-32.png");
    clearDoodleBrandEffects();
    const style = document.documentElement.style;
    expect(style.getPropertyValue("--unrelated")).toBe("keep");
    expect(style.length).toBe(1);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe("#0e0a12");
    expect(document.getElementById("favicon-svg")?.getAttribute("href")).toBe("/icons/favicon-pink.svg");
    expect(document.getElementById("favicon-png")?.getAttribute("href")).toBe("/icons/favicon-pink-32.png");
  });

  it("does not keep a previous glow when the next palette has none", () => {
    applyDoodlePalette(palette);
    applyDoodlePalette({ ...palette, glow: undefined, canvas: "#120d0a" });
    expect(document.documentElement.style.getPropertyValue("--doodle-background")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--canvas")).toBe("#120d0a");
  });

  it("ignores unsafe favicon paths without changing the palette", () => {
    applyDoodlePalette(palette);
    applyDoodleFavicons({ ...doodle, favicons: { svg: "//evil.com/x.svg", png: "https://evil.com/x.png" } });
    expect(document.getElementById("favicon-svg")?.getAttribute("href")).toBe("/icons/favicon-pink.svg");
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe(palette.canvas);
  });
});

describe("production palette contrast", () => {
  it("keeps accent and muted text readable on every base surface and white on primary buttons", async () => {
    const { DOODLES } = await import("@/lib/doodles/registry");
    const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
    const luminance = (channels: number[]) =>
      channels.reduce((sum, value, i) => {
        const linear = value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        return sum + linear * [0.2126, 0.7152, 0.0722][i]!;
      }, 0);
    const contrast = (a: number[], b: number[]) => {
      const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (high! + 0.05) / (low! + 0.05);
    };
    for (const { palette, accent } of DOODLES) {
      if (!palette || !accent?.dark) continue;
      for (const surface of [palette.canvas, palette.panel, palette.overlay, palette.raised]) {
        expect(contrast(rgb(accent.color), rgb(surface))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(rgb("#a197ab"), rgb(surface))).toBeGreaterThanOrEqual(4.5);
      }
      const mixedButton = rgb(accent.dark).map((value, i) => 0.85 * value + 0.15 * rgb(palette.canvas)[i]!);
      expect(contrast(rgb("#ffffff"), mixedButton)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
