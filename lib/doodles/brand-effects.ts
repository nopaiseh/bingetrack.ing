import type { DoodleAccent, DoodleDefinition, DoodlePalette } from "@/lib/doodles/types";
import { isSafeFaviconPath } from "@/lib/doodles/safe-urls";
import { DEFAULT_CANVAS, DEFAULT_FAVICONS, FAVICON_PNG_ID, FAVICON_SVG_ID } from "@/lib/themes";

type DoodleStyles = Record<string, string | undefined>;

function applyStyles(styles: DoodleStyles): void {
  const root = document.documentElement.style;
  for (const [key, value] of Object.entries(styles)) {
    // On hydration the boot script has already set these exact values.
    // Do not remove and re-add them, or restart CSS transitions.
    if (value === undefined) root.removeProperty(key);
    else if (root.getPropertyValue(key) !== value) root.setProperty(key, value);
  }
}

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

/** Pure token mapping shared by parser-time initialization and React. */
export function getDoodleAccentStyles(accent: DoodleAccent | undefined): DoodleStyles {
  const soft = accent ? (accent.soft ?? hexToRgba(accent.color, 0.16)) : null;
  const border = accent ? (accent.border ?? hexToRgba(accent.color, 0.5)) : null;
  return {
    "--accent": accent?.color,
    "--accent-hover": accent?.hover || undefined,
    "--accent-light": accent?.light || undefined,
    "--accent-dark": accent?.dark || undefined,
    "--accent-soft": soft || undefined,
    "--accent-border": border || undefined,
    "--accent-border-hover": accent?.borderHover || accent?.hover || undefined,
    "--accent-contrast": accent?.contrast || undefined,
    "--on-accent": accent?.onAccent || undefined,
  };
}

/** Apply or clear doodle accent CSS variables on `:root`. */
export function applyDoodleAccent(accent: DoodleAccent | undefined): void {
  applyStyles(getDoodleAccentStyles(accent));
}

/** Pure surface token mapping; keys with undefined values restore the default CSS. */
export function getDoodlePaletteStyles(palette: DoodlePalette | undefined): DoodleStyles {
  const glow = palette?.glow && hexToRgba(palette.glow, 0.09);
  return {
    "--canvas": palette?.canvas,
    "--surface-panel": palette?.panel,
    "--surface-card": palette?.panel,
    "--surface-overlay": palette?.overlay,
    "--surface-2": palette?.overlay,
    "--surface-3": palette?.raised,
    "--border": palette?.border,
    "--border-strong": palette?.borderStrong,
    "--doodle-background": glow
      ? `radial-gradient(ellipse 60rem 30rem at 75% 0%, ${glow}, transparent 75%)`
      : undefined,
  };
}

/** Apply the seasonal dark surfaces and synchronize the browser status-bar color. */
export function applyDoodlePalette(palette: DoodlePalette | undefined): void {
  applyStyles(getDoodlePaletteStyles(palette));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette?.canvas ?? DEFAULT_CANVAS);
}

/** Opt-in styling hook for in-code themes. Reset on off, expiry (next load) or unmount. */
export function applyDoodleDecorations(doodle: DoodleDefinition | null): void {
  const root = document.documentElement;
  if (doodle?.decorations) {
    root.setAttribute("data-doodle-decoration", doodle.id);
  } else {
    root.removeAttribute("data-doodle-decoration");
  }
}

/** Prefer a safe seasonal favicon pair, otherwise restore the default brand. */
export function getDoodleFavicons(doodle: DoodleDefinition | null) {
  const set = doodle?.favicons;
  return set && isSafeFaviconPath(set.svg) && isSafeFaviconPath(set.png) ? set : DEFAULT_FAVICONS;
}

export function applyDoodleFavicons(doodle: DoodleDefinition | null): void {
  const icons = getDoodleFavicons(doodle);
  document.getElementById(FAVICON_SVG_ID)?.setAttribute("href", icons.svg);
  document.getElementById(FAVICON_PNG_ID)?.setAttribute("href", icons.png);
}

/** Clear every seasonal side-effect; default CSS and browser branding take over. */
export function clearDoodleBrandEffects(): void {
  applyDoodleAccent(undefined);
  applyDoodlePalette(undefined);
  applyDoodleFavicons(null);
  applyDoodleDecorations(null);
}
