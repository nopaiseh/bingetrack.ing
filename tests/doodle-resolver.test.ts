import { describe, expect, it, vi } from "vitest";
import { DOODLES, getDoodleById, getDoodlesWithPages } from "@/lib/doodles/registry";
import { isWithinDoodleWindow, resolveActiveDoodle } from "@/lib/doodles/resolver";
import { normalizeDoodlePreview, readDoodlePreviewParam, resolveDoodlePreview } from "@/lib/doodles/preview";
import { FIXTURE_DOODLES } from "@/tests/helpers/doodle-fixtures";

const windowDoodle = FIXTURE_DOODLES[0]!;

describe("doodle resolver", () => {
  it("production registry includes punch then christmas and is inactive outside those windows", () => {
    expect(DOODLES.map((d) => d.id)).toEqual(["punch", "christmas"]);
    expect(resolveActiveDoodle({ now: new Date("2026-06-01T12:00:00+08:00") })).toBeNull();
    expect(resolveActiveDoodle({ now: new Date("2026-12-13T12:00:00+08:00") })?.id).toBe("punch");
    expect(resolveActiveDoodle({ now: new Date("2026-12-25T12:00:00+08:00") })?.id).toBe("christmas");
  });

  it("activates at the inclusive Singapore start boundary", () => {
    const now = new Date("2026-03-20T00:00:00+08:00");
    expect(isWithinDoodleWindow(windowDoodle, now)).toBe(true);
    expect(resolveActiveDoodle({ doodles: FIXTURE_DOODLES, now })?.id).toBe("fixture-sgt-window");
  });

  it("stays active just before the exclusive Singapore end boundary", () => {
    const now = new Date("2026-03-20T23:59:59.999+08:00");
    expect(resolveActiveDoodle({ doodles: FIXTURE_DOODLES, now })?.id).toBe("fixture-sgt-window");
  });

  it("deactivates at the exclusive Singapore end boundary", () => {
    const now = new Date("2026-03-21T00:00:00+08:00");
    expect(isWithinDoodleWindow(windowDoodle, now)).toBe(false);
    expect(resolveActiveDoodle({ doodles: FIXTURE_DOODLES, now })).toBeNull();
  });

  it("treats the same UTC instant via an equivalent offset", () => {
    // 2026-03-19T16:00:00Z == 2026-03-20T00:00:00+08:00
    const now = new Date("2026-03-19T16:00:00.000Z");
    expect(resolveActiveDoodle({ doodles: FIXTURE_DOODLES, now })?.id).toBe("fixture-sgt-window");
  });

  it("forces a doodle with ?doodle=<id> even outside its window", () => {
    const now = new Date("2026-06-01T12:00:00+08:00");
    expect(resolveActiveDoodle({ doodles: FIXTURE_DOODLES, now, preview: "fixture-preview-only" })?.id).toBe(
      "fixture-preview-only",
    );
  });

  it("forces the original brand with ?doodle=off", () => {
    const now = new Date("2026-03-20T12:00:00+08:00");
    expect(resolveActiveDoodle({ doodles: FIXTURE_DOODLES, now, preview: "off" })).toBeNull();
  });

  it("returns null for an unknown preview id", () => {
    expect(
      resolveActiveDoodle({
        doodles: FIXTURE_DOODLES,
        now: new Date("2026-03-20T12:00:00+08:00"),
        preview: "does-not-exist",
      }),
    ).toBeNull();
  });

  it("rejects start/end without a +08:00 suffix", async () => {
    const { parseSingaporeInstant, isWithinDoodleWindow } = await import("@/lib/doodles/resolver");
    expect(Number.isNaN(parseSingaporeInstant("2026-03-20T00:00:00Z"))).toBe(true);
    expect(Number.isNaN(parseSingaporeInstant("2026-03-20T00:00:00+00:00"))).toBe(true);
    expect(
      isWithinDoodleWindow(
        { id: "bad", start: "2026-03-20T00:00:00Z", end: "2026-03-21T00:00:00Z" },
        new Date("2026-03-20T12:00:00+08:00"),
      ),
    ).toBe(false);
  });

  it("falls back to no doodle when the registry is empty", () => {
    expect(resolveActiveDoodle({ doodles: [], now: new Date() })).toBeNull();
  });

  it("lists doodles with pages and looks up by id", () => {
    expect(getDoodlesWithPages(FIXTURE_DOODLES).map((d) => d.id)).toEqual(["fixture-preview-only"]);
    expect(getDoodleById("fixture-sgt-window", FIXTURE_DOODLES)?.id).toBe("fixture-sgt-window");
    expect(getDoodleById("missing", FIXTURE_DOODLES)).toBeUndefined();
    expect(getDoodlesWithPages().map((d) => d.id)).toEqual(["punch"]);
  });
});

describe("doodle preview helpers", () => {
  it("reads ?doodle= from a query string", () => {
    expect(readDoodlePreviewParam("?doodle=fixture-preview-only")).toBe("fixture-preview-only");
    expect(readDoodlePreviewParam("doodle=off&x=1")).toBe("off");
    expect(readDoodlePreviewParam("")).toBeNull();
  });

  it("normalizes empty preview to null and keeps off/id", () => {
    expect(normalizeDoodlePreview("")).toBeNull();
    expect(normalizeDoodlePreview("  ")).toBeNull();
    expect(normalizeDoodlePreview("off")).toBe("off");
    expect(normalizeDoodlePreview("fixture-preview-only")).toBe("fixture-preview-only");
  });

  it("persists only registered ids or off; ignores unknown query values", () => {
    const session = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => session.set(key, value),
      removeItem: (key: string) => session.delete(key),
      clear: () => session.clear(),
    });

    expect(resolveDoodlePreview("?doodle=fixture-preview-only", FIXTURE_DOODLES)).toBe("fixture-preview-only");
    expect(session.get("bingetrack-doodle-preview")).toBe("fixture-preview-only");

    expect(resolveDoodlePreview("?doodle=not-a-real-doodle", FIXTURE_DOODLES)).toBe("fixture-preview-only");
    expect(session.get("bingetrack-doodle-preview")).toBe("fixture-preview-only");

    expect(resolveDoodlePreview("?doodle=off", FIXTURE_DOODLES)).toBe("off");
    expect(session.get("bingetrack-doodle-preview")).toBe("off");
  });
});
