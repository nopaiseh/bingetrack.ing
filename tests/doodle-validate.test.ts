import { describe, expect, it } from "vitest";
import type { DoodleDefinition, DoodlePageDefinition } from "@/lib/doodles/types";
import { validateDoodlePages, validateDoodleRegistry } from "@/lib/doodles/validate";
import { FIXTURE_DOODLE_PAGES, FIXTURE_DOODLES } from "@/tests/helpers/doodle-fixtures";

describe("doodle registry validation", () => {
  it("accepts the fixture registry", () => {
    expect(validateDoodleRegistry(FIXTURE_DOODLES)).toEqual([]);
    expect(validateDoodlePages(FIXTURE_DOODLES, FIXTURE_DOODLE_PAGES)).toEqual([]);
  });

  it("rejects duplicate ids and end <= start", () => {
    const doodles: DoodleDefinition[] = [
      {
        id: "dup",
        start: "2026-01-01T00:00:00+08:00",
        end: "2026-01-02T00:00:00+08:00",
      },
      {
        id: "dup",
        start: "2026-02-01T00:00:00+08:00",
        end: "2026-02-01T00:00:00+08:00",
      },
    ];
    const errors = validateDoodleRegistry(doodles);
    expect(errors.some((e) => e.includes("duplicate"))).toBe(true);
    expect(errors.some((e) => e.includes("end must be after start"))).toBe(true);
  });

  it("rejects start/end that do not end with +08:00", () => {
    const doodles: DoodleDefinition[] = [
      {
        id: "utc",
        start: "2026-01-01T00:00:00Z",
        end: "2026-01-02T00:00:00Z",
      },
    ];
    const errors = validateDoodleRegistry(doodles);
    expect(errors.some((e) => e.includes("+08:00"))).toBe(true);
  });

  it("rejects unsafe subtitleLink and favicon URLs", () => {
    const doodles: DoodleDefinition[] = [
      {
        id: "bad-urls",
        start: "2026-01-01T00:00:00+08:00",
        end: "2026-01-02T00:00:00+08:00",
        subtitleLink: {
          href: "//evil.com",
          label: "x",
          Link: () => null,
        },
        favicons: {
          default: { svg: "https://evil/x.svg", png: "/ok.png" },
        },
      },
    ];
    const errors = validateDoodleRegistry(doodles);
    expect(errors.some((e) => e.includes("subtitleLink.href"))).toBe(true);
    expect(errors.some((e) => e.includes("favicons.default.svg"))).toBe(true);

    const controls: DoodleDefinition[] = [
      {
        id: "bad-controls",
        start: "2026-01-01T00:00:00+08:00",
        end: "2026-01-02T00:00:00+08:00",
        subtitleLink: {
          href: "/\t/evil.com",
          label: "x",
          Link: () => null,
        },
        favicons: {
          default: { svg: "/\n/evil.svg", png: "/icons/ok.png" },
        },
      },
    ];
    const controlErrors = validateDoodleRegistry(controls);
    expect(controlErrors.some((e) => e.includes("subtitleLink.href"))).toBe(true);
    expect(controlErrors.some((e) => e.includes("favicons.default.svg"))).toBe(true);
  });

  it("requires page meta and DOODLE_PAGES to stay paired", () => {
    const pages: DoodlePageDefinition[] = [
      {
        id: "orphan-page",
        title: "Orphan",
        Content: () => null,
      },
    ];
    const errors = validateDoodlePages(FIXTURE_DOODLES, pages);
    expect(errors.some((e) => e.includes("orphan-page"))).toBe(true);
    expect(errors.some((e) => e.includes("fixture-preview-only"))).toBe(true);
  });
});
