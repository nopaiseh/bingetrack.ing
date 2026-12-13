import type { DoodleAccent, DoodleDefinition, DoodleFaviconSet } from "@/lib/doodles/types";
import { isSafeFaviconPath } from "@/lib/doodles/safe-urls";
import { FAVICON_PNG_ID, FAVICON_SVG_ID, syncBrandToTheme, THEME_FAVICONS, type ThemeId } from "@/lib/themes";

const ACCENT_STYLE_KEYS = [
  "--accent",
  "--accent-hover",
  "--accent-light",
  "--accent-dark",
  "--accent-soft",
  "--accent-border",
  "--accent-border-hover",
  "--accent-contrast",
  "--on-accent",
] as const;

function hexToRgba(color: string, alpha: number): string | null {
  const hex = color.trim();
  const short = /^#([0-9a-fA-F]{3})$/.exec(hex);
  const long = /^#([0-9a-fA-F]{6})$/.exec(hex);
  let r = 0;
  let g = 0;
  let b = 0;
  if (short) {
    const n = short[1]!;
    r = parseInt(n[0]! + n[0]!, 16);
    g = parseInt(n[1]! + n[1]!, 16);
    b = parseInt(n[2]! + n[2]!, 16);
  } else if (long) {
    const n = long[1]!;
    r = parseInt(n.slice(0, 2), 16);
    g = parseInt(n.slice(2, 4), 16);
    b = parseInt(n.slice(4, 6), 16);
  } else {
    return null;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Read the active theme id from the document. */
export function readDocumentThemeId(): ThemeId {
  const raw = document.documentElement.getAttribute("data-theme");
  if (raw === "lagoon" || raw === "golden") return raw;
  return "default";
}

/** Apply or clear doodle accent CSS variables on `:root`. */
export function applyDoodleAccent(accent: DoodleAccent | undefined): void {
  const root = document.documentElement.style;
  for (const key of ACCENT_STYLE_KEYS) root.removeProperty(key);
  if (!accent?.overrideUserTheme) return;

  root.setProperty("--accent", accent.color);
  if (accent.hover) root.setProperty("--accent-hover", accent.hover);
  if (accent.light) root.setProperty("--accent-light", accent.light);
  if (accent.dark) root.setProperty("--accent-dark", accent.dark);
  if (accent.contrast) root.setProperty("--accent-contrast", accent.contrast);
  if (accent.onAccent) root.setProperty("--on-accent", accent.onAccent);
  if (accent.borderHover) root.setProperty("--accent-border-hover", accent.borderHover);

  const soft = accent.soft ?? hexToRgba(accent.color, 0.16);
  if (soft) root.setProperty("--accent-soft", soft);
  const border = accent.border ?? hexToRgba(accent.color, 0.5);
  if (border) root.setProperty("--accent-border", border);
  if (!accent.borderHover && accent.hover) {
    root.setProperty("--accent-border-hover", accent.hover);
  }
}

function faviconForTheme(doodle: DoodleDefinition, themeId: ThemeId): DoodleFaviconSet | null {
  const set = doodle.favicons?.[themeId];
  if (!set) return null;
  if (!isSafeFaviconPath(set.svg) || !isSafeFaviconPath(set.png)) return null;
  return set;
}

/** Prefer doodle favicons when present and safe; otherwise restore the theme pair. */
export function applyDoodleFavicons(doodle: DoodleDefinition | null, themeId: ThemeId = readDocumentThemeId()): void {
  if (!doodle?.favicons) {
    syncBrandToTheme(themeId);
    return;
  }
  const override = faviconForTheme(doodle, themeId);
  if (!override) {
    syncBrandToTheme(themeId);
    return;
  }
  document.getElementById(FAVICON_SVG_ID)?.setAttribute("href", override.svg);
  document.getElementById(FAVICON_PNG_ID)?.setAttribute("href", override.png);
}

/** Clear doodle brand side-effects and restore the visitor's theme favicons. */
export function clearDoodleBrandEffects(): void {
  applyDoodleAccent(undefined);
  syncBrandToTheme(readDocumentThemeId());
}

/** Theme color name used by default favicon files (for docs / fixtures). */
export function defaultFaviconColor(themeId: ThemeId): string {
  return THEME_FAVICONS[themeId];
}
