/** Same-site path: single leading `/`, not protocol-relative `//`. */
export function isSafeSitePath(path: string): boolean {
  if (!path.startsWith("/") || path.startsWith("//")) return false;
  if (path.includes("\\") || path.includes("://")) return false;
  // Reject `/javascript:...` and other scheme-looking first segments.
  if (/^\/[a-z][a-z0-9+.-]*:/i.test(path)) return false;
  if (path.split("/").some((segment) => segment === "..")) return false;
  return true;
}

/** Absolute https URL only (no http, javascript, data, etc.). */
export function isSafeHttpsUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Banner href: same-site path or absolute https. */
export function isAllowedBannerHref(href: string): boolean {
  return isSafeSitePath(href) || isSafeHttpsUrl(href);
}

/** Favicon href must be a same-site path (never protocol-relative or absolute). */
export function isSafeFaviconPath(path: string): boolean {
  return isSafeSitePath(path);
}

export type ResolvedBannerHref = { kind: "internal"; href: string } | { kind: "external"; href: string };

/** Return a typed safe banner target, or null if the href must not be rendered. */
export function resolveBannerHref(href: string | undefined): ResolvedBannerHref | null {
  if (!href) return null;
  if (isSafeSitePath(href)) return { kind: "internal", href };
  if (isSafeHttpsUrl(href)) return { kind: "external", href };
  return null;
}
