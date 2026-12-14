import { describe, expect, it } from "vitest";
import { isSafeFaviconPath, isSafeSitePath } from "@/lib/doodles/safe-urls";

describe("doodle safe URLs", () => {
  it("accepts same-site paths and rejects protocol-relative / schemes", () => {
    expect(isSafeSitePath("/doodles/punch")).toBe(true);
    expect(isSafeSitePath("/icons/favicon-pink.svg")).toBe(true);
    expect(isSafeSitePath("//evil.com")).toBe(false);
    expect(isSafeSitePath("/javascript:alert(1)")).toBe(false);
    expect(isSafeSitePath("javascript:alert(1)")).toBe(false);
    expect(isSafeSitePath("https://example.com")).toBe(false);
    expect(isSafeSitePath("/ok/../evil")).toBe(false);
  });

  it("rejects control characters that browsers strip into protocol-relative URLs", () => {
    expect(isSafeSitePath("/\t/evil.com")).toBe(false);
    expect(isSafeSitePath("/\n/evil.com")).toBe(false);
    expect(isSafeSitePath("/\r/evil.com")).toBe(false);
    expect(isSafeSitePath("/\u0000/evil.com")).toBe(false);
    expect(isSafeSitePath(" //evil.com")).toBe(false);
    expect(isSafeSitePath("/\t\\evil.com")).toBe(false);
    expect(isSafeSitePath("/%09/evil.com")).toBe(false);
    expect(isSafeSitePath("/%0a/evil.com")).toBe(false);
    expect(isSafeSitePath("/%0d/evil.com")).toBe(false);
    expect(isSafeFaviconPath("/icons/\t/evil.svg")).toBe(false);
  });

  it("requires favicon paths to be same-site", () => {
    expect(isSafeFaviconPath("/icons/doodle.svg")).toBe(true);
    expect(isSafeFaviconPath("//cdn.example/x.svg")).toBe(false);
    expect(isSafeFaviconPath("https://cdn.example/x.svg")).toBe(false);
  });
});
