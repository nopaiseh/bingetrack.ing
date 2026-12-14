import { describe, expect, it } from "vitest";
import { DESKTOP_NAV_MIN_WIDTH_PX, NARROW_NAV_MEDIA_QUERY } from "@/lib/nav-breakpoint";

describe("nav breakpoint", () => {
  it("uses the design-system lg step above the measured Punch fit floor", () => {
    expect(DESKTOP_NAV_MIN_WIDTH_PX).toBe(1024);
    expect(NARROW_NAV_MEDIA_QUERY).toBe("(max-width: 1023.98px)");
  });
});
