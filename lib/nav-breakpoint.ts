/**
 * Public site desktop header threshold, in root em so 200% font size
 * also switches to the compact header + bottom tab bar before the desktop
 * lockup overlaps.
 *
 * Measured minimum comfortable fit at default font size is ~920px (~57.5em)
 * with the Punch memorial lockup. `64em` (1024px at 16px root) is the next
 * design-system step and matches the previous `lg` pixel floor.
 *
 * Layout switching uses `width / rootFontSize` (see `readIsCompactNav`) so it
 * tracks both browser default font size and `html { font-size }` text zoom.
 * CSS `@media` `em` alone only sees the browser initial font size.
 */
export const DESKTOP_NAV_MIN_WIDTH_EM = 64;

/** MatchMedia query mirroring the em floor (browser initial font size). */
export const NARROW_NAV_MEDIA_QUERY = `(max-width: ${DESKTOP_NAV_MIN_WIDTH_EM - 0.02}em)`;

/** MatchMedia query for the full desktop header (browser initial font size). */
export const DESKTOP_NAV_MEDIA_QUERY = `(min-width: ${DESKTOP_NAV_MIN_WIDTH_EM}em)`;

/** Compact when the viewport is narrower than 64 root-em (minus a hair for rounding). */
export function isCompactNavWidth(widthPx: number, rootFontPx: number): boolean {
  const font = rootFontPx > 0 ? rootFontPx : 16;
  return widthPx < (DESKTOP_NAV_MIN_WIDTH_EM - 0.02) * font;
}

/** Current document root font size in px (falls back to 16). */
export function getRootFontSizePx(doc: Document = document): number {
  return parseFloat(getComputedStyle(doc.documentElement).fontSize) || 16;
}

/** Whether the public chrome should use the compact header + bottom tab bar. */
export function readIsCompactNav(win: Window = window, doc: Document = document): boolean {
  return isCompactNavWidth(win.innerWidth, getRootFontSizePx(doc));
}

/** Inline boot script: sets `html[data-nav-layout]` before paint to avoid chrome flash. */
export const NAV_LAYOUT_BOOT_SCRIPT = `(function(){try{var fs=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;document.documentElement.dataset.navLayout=window.innerWidth<(${DESKTOP_NAV_MIN_WIDTH_EM}-0.02)*fs?"compact":"desktop";}catch(e){document.documentElement.dataset.navLayout="compact";}})();`;
