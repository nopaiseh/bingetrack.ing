/**
 * Public site desktop header threshold.
 *
 * Below this width the compact header + bottom tab bar is used. Measured
 * minimum comfortable fit for brand + one-line nav + search + account is
 * ~920px with the Punch memorial lockup (and ~900px with the default brand);
 * `lg` (1024px) is the next design-system step and leaves room for both.
 */
export const DESKTOP_NAV_MIN_WIDTH_PX = 1024;

/** MatchMedia query for the compact / bottom-tab layout. */
export const NARROW_NAV_MEDIA_QUERY = `(max-width: ${DESKTOP_NAV_MIN_WIDTH_PX - 0.02}px)`;
