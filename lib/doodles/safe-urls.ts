/**
 * Browsers strip ASCII tab/newline and trim C0 controls plus spaces before
 * URL parsing, so those characters can turn a single-slash path into `//`.
 * Also reject other C0 controls, DEL, and line/paragraph separators.
 */
function hasUnsafeUrlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f || code === 0x2028 || code === 0x2029) return true;
  }
  // Percent-encoded controls can decode into the same stripped characters.
  if (/%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) return true;
  return false;
}

/** Same-site path: single leading `/`, not protocol-relative `//`. */
export function isSafeSitePath(path: string): boolean {
  if (hasUnsafeUrlChars(path)) return false;
  if (!path.startsWith("/") || path.startsWith("//")) return false;
  if (path.includes("\\") || path.includes("://")) return false;
  // Reject `/javascript:...` and other scheme-looking first segments.
  if (/^\/[a-z][a-z0-9+.-]*:/i.test(path)) return false;
  if (path.split("/").some((segment) => segment === "..")) return false;
  return true;
}

/** Absolute https URL only (no http, javascript, data, etc.). */
export function isSafeHttpsUrl(href: string): boolean {
  if (hasUnsafeUrlChars(href)) return false;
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
