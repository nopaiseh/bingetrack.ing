import { describe, expect, it } from "vitest";
import {
  DESKTOP_NAV_MEDIA_QUERY,
  DESKTOP_NAV_MIN_WIDTH_EM,
  NARROW_NAV_MEDIA_QUERY,
  isCompactNavWidth,
} from "@/lib/nav-breakpoint";

describe("nav breakpoint", () => {
  it("uses an em floor so 200% font size switches before the desktop header overlaps", () => {
    expect(DESKTOP_NAV_MIN_WIDTH_EM).toBe(64);
    expect(NARROW_NAV_MEDIA_QUERY).toBe("(max-width: 63.98em)");
    expect(DESKTOP_NAV_MEDIA_QUERY).toBe("(min-width: 64em)");
  });

  it("treats width relative to root font size (64em)", () => {
    expect(isCompactNavWidth(1023, 16)).toBe(true);
    expect(isCompactNavWidth(1024, 16)).toBe(false);
    // 200% root font: 64em == 2048px, so tablet widths stay compact.
    expect(isCompactNavWidth(1024, 32)).toBe(true);
    expect(isCompactNavWidth(768, 32)).toBe(true);
    expect(isCompactNavWidth(2048, 32)).toBe(false);
  });
});
