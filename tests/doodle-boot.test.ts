// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDoodleBootData } from "@/lib/doodles/boot-data";
import { DOODLE_BOOT_SCRIPT } from "@/lib/doodles/boot-script";
import { clearDoodleBrandEffects } from "@/lib/doodles/brand-effects";
import { DOODLE_PREVIEW_STORAGE_KEY } from "@/lib/doodles/preview";
import { DOODLES } from "@/lib/doodles/registry";

function boot(search = "") {
  window.history.replaceState({}, "", `/${search}`);
  const script = document.createElement("script");
  script.setAttribute("data-doodles", JSON.stringify(getDoodleBootData(DOODLES)));
  const currentScript = vi.spyOn(document, "currentScript", "get").mockReturnValue(script);
  try {
    // Execute the exact hashed source, without a React provider or hydration.
    new Function(DOODLE_BOOT_SCRIPT)();
  } finally {
    currentScript.mockRestore();
  }
  return document.documentElement.getAttribute("data-doodle-boot");
}

describe("parser-time doodle initialization", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-19T00:00:00+08:00") });
    sessionStorage.clear();
    document.head.innerHTML =
      '<meta name="theme-color" content="#0e0a12">' +
      '<link id="favicon-svg" rel="icon" href="/icons/favicon-pink.svg">' +
      '<link id="favicon-png" rel="icon" href="/icons/favicon-pink-32.png">';
    document.documentElement.style.cssText = "";
    document.documentElement.removeAttribute("data-doodle-boot");
    document.documentElement.removeAttribute("data-doodle-decoration");
  });

  afterEach(() => {
    clearDoodleBrandEffects();
    document.documentElement.removeAttribute("data-doodle-boot");
    sessionStorage.clear();
    vi.useRealTimers();
  });

  it("sets the Christmas tokens and decoration without changing React-owned head tags", () => {
    expect(boot()).toBe("christmas");
    const root = document.documentElement;
    expect(root.style.getPropertyValue("--accent")).toBe("#FF5A6E");
    expect(root.style.getPropertyValue("--canvas")).toBe("#091410");
    expect(root.style.getPropertyValue("--surface-card")).toBe("#14231c");
    expect(root.style.getPropertyValue("--doodle-background")).toContain("radial-gradient");
    expect(root.getAttribute("data-doodle-decoration")).toBe("christmas");
    // React must adopt the original href/content during hydration before the
    // provider updates the hoistable tags; otherwise React inserts duplicates.
    expect(document.getElementById("favicon-svg")?.getAttribute("href")).toBe("/icons/favicon-pink.svg");
    expect(document.getElementById("favicon-png")?.getAttribute("href")).toBe("/icons/favicon-pink-32.png");
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe("#0e0a12");
  });

  it("honors off from the URL and from the saved tab preview", () => {
    expect(boot("?doodle=off")).toBe("off");
    expect(sessionStorage.getItem(DOODLE_PREVIEW_STORAGE_KEY)).toBe("off");
    expect(document.documentElement.style.getPropertyValue("--canvas")).toBe("");
    expect(boot("?doodle=typo")).toBe("off");
    expect(boot()).toBe("off");
  });

  it("uses a stored preview for an unknown URL id and clears it with an empty parameter", () => {
    sessionStorage.setItem(DOODLE_PREVIEW_STORAGE_KEY, "punch");
    expect(boot("?doodle=typo")).toBe("punch");
    expect(sessionStorage.getItem(DOODLE_PREVIEW_STORAGE_KEY)).toBe("punch");
    expect(boot("?doodle=")).toBe("christmas");
    expect(sessionStorage.getItem(DOODLE_PREVIEW_STORAGE_KEY)).toBeNull();
  });

  it("forces a registered doodle outside its window even when storage is blocked", () => {
    vi.setSystemTime(new Date("2026-12-28T00:00:00+08:00"));
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    try {
      expect(boot("?doodle=christmas")).toBe("christmas");
    } finally {
      setItem.mockRestore();
    }
  });

  it("returns to default at the exclusive Singapore-time end boundary", () => {
    vi.setSystemTime(new Date("2026-12-28T00:00:00+08:00"));
    sessionStorage.setItem(DOODLE_PREVIEW_STORAGE_KEY, "unknown");
    expect(boot()).toBe("off");
    expect(sessionStorage.getItem(DOODLE_PREVIEW_STORAGE_KEY)).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("");
  });
});
