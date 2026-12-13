import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyDoodleAccent, applyDoodleFavicons, clearDoodleBrandEffects } from "@/lib/doodles/brand-effects";
import type { DoodleDefinition } from "@/lib/doodles/types";

function mountBrandTags() {
  document.head.innerHTML =
    '<meta name="theme-color" content="#0e0a12">' +
    '<link id="favicon-svg" rel="icon" type="image/svg+xml" href="/icons/favicon-pink.svg">' +
    '<link id="favicon-png" rel="icon" type="image/png" href="/icons/favicon-pink-32.png">';
}

const doodleWithFavicons: DoodleDefinition = {
  id: "fx",
  start: "2020-01-01T00:00:00+08:00",
  end: "2020-01-02T00:00:00+08:00",
  favicons: {
    default: { svg: "/icons/doodle-pink.svg", png: "/icons/doodle-pink-32.png" },
    lagoon: { svg: "/icons/doodle-teal.svg", png: "/icons/doodle-teal-32.png" },
  },
};

describe("doodle brand effects", () => {
  beforeEach(() => {
    mountBrandTags();
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.cssText = "";
  });

  afterEach(() => {
    document.documentElement.style.cssText = "";
  });

  it("applies accent override CSS vars when overrideUserTheme is true", () => {
    applyDoodleAccent({
      color: "#aabbcc",
      overrideUserTheme: true,
      hover: "#bbccee",
    });
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("#aabbcc");
    expect(document.documentElement.style.getPropertyValue("--accent-hover")).toBe("#bbccee");
    expect(document.documentElement.style.getPropertyValue("--accent-soft")).toContain("170");
  });

  it("ignores accent when overrideUserTheme is false", () => {
    applyDoodleAccent({ color: "#aabbcc", overrideUserTheme: false });
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("");
  });

  it("applies doodle favicons for the active theme and restores on clear", () => {
    applyDoodleFavicons(doodleWithFavicons, "default");
    expect(document.getElementById("favicon-svg")?.getAttribute("href")).toBe("/icons/doodle-pink.svg");

    document.documentElement.setAttribute("data-theme", "lagoon");
    applyDoodleFavicons(doodleWithFavicons, "lagoon");
    expect(document.getElementById("favicon-svg")?.getAttribute("href")).toBe("/icons/doodle-teal.svg");

    clearDoodleBrandEffects();
    expect(document.getElementById("favicon-svg")?.getAttribute("href")).toBe("/icons/favicon-teal.svg");
  });

  it("ignores unsafe favicon paths and keeps the theme pair", () => {
    const unsafe: DoodleDefinition = {
      id: "unsafe",
      start: "2020-01-01T00:00:00+08:00",
      end: "2020-01-02T00:00:00+08:00",
      favicons: {
        default: { svg: "//evil.com/x.svg", png: "https://evil.com/x.png" },
      },
    };
    applyDoodleFavicons(unsafe, "default");
    expect(document.getElementById("favicon-svg")?.getAttribute("href")).toBe("/icons/favicon-pink.svg");
  });
});
