import { describe, expect, it } from "vitest";
import {
  isAllowedBannerHref,
  isSafeFaviconPath,
  isSafeHttpsUrl,
  isSafeSitePath,
  resolveBannerHref,
} from "@/lib/doodles/safe-urls";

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
    expect(resolveBannerHref("/\t/evil.com")).toBeNull();
    expect(isAllowedBannerHref("/\n/evil.com")).toBe(false);
  });

  it("rejects control characters inside absolute https banner targets", () => {
    expect(isSafeHttpsUrl("https://example.com/\tpath")).toBe(false);
    expect(isSafeHttpsUrl("https://example.com/\npath")).toBe(false);
    expect(resolveBannerHref("https://example.com/\rpath")).toBeNull();
  });

  it("accepts https only for absolute banner targets", () => {
    expect(isSafeHttpsUrl("https://example.com/x")).toBe(true);
    expect(isSafeHttpsUrl("http://example.com/x")).toBe(false);
    expect(isSafeHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpsUrl("//evil.com")).toBe(false);
  });

  it("resolves banner hrefs and drops unsafe values", () => {
    expect(resolveBannerHref("/doodles/a")).toEqual({ kind: "internal", href: "/doodles/a" });
    expect(resolveBannerHref("https://example.com")).toEqual({ kind: "external", href: "https://example.com" });
    expect(resolveBannerHref("//evil.com")).toBeNull();
    expect(resolveBannerHref("javascript:alert(1)")).toBeNull();
    expect(isAllowedBannerHref("//evil.com")).toBe(false);
    expect(isAllowedBannerHref("javascript:alert(1)")).toBe(false);
  });

  it("requires favicon paths to be same-site", () => {
    expect(isSafeFaviconPath("/icons/doodle.svg")).toBe(true);
    expect(isSafeFaviconPath("//cdn.example/x.svg")).toBe(false);
    expect(isSafeFaviconPath("https://cdn.example/x.svg")).toBe(false);
  });
});
