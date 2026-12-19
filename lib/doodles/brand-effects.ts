import type { DoodleAccent, DoodleDefinition, DoodlePalette } from "@/lib/doodles/types";
import { isSafeFaviconPath } from "@/lib/doodles/safe-urls";
import { DEFAULT_CANVAS, DEFAULT_FAVICONS, FAVICON_PNG_ID, FAVICON_SVG_ID } from "@/lib/themes";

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

/** Apply or clear doodle accent CSS variables on `:root`. */
export function applyDoodleAccent(accent: DoodleAccent | undefined): void {
  const root = document.documentElement.style;
  for (const key of ACCENT_STYLE_KEYS) root.removeProperty(key);
  if (!accent) return;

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

const PALETTE_STYLE_KEYS = [
  "--canvas",
  "--surface-panel",
  "--surface-card",
  "--surface-overlay",
  "--surface-2",
  "--surface-3",
  "--border",
  "--border-strong",
  "--doodle-background",
] as const;

/** Apply the seasonal dark surfaces and synchronize the browser status-bar color. */
export function applyDoodlePalette(palette: DoodlePalette | undefined): void {
  const root = document.documentElement.style;
  for (const key of PALETTE_STYLE_KEYS) root.removeProperty(key);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette?.canvas ?? DEFAULT_CANVAS);
  if (!palette) return;

  root.setProperty("--canvas", palette.canvas);
  root.setProperty("--surface-panel", palette.panel);
  root.setProperty("--surface-card", palette.panel);
  root.setProperty("--surface-overlay", palette.overlay);
  root.setProperty("--surface-2", palette.overlay);
  root.setProperty("--surface-3", palette.raised);
  root.setProperty("--border", palette.border);
  root.setProperty("--border-strong", palette.borderStrong);

  const glow = palette.glow && hexToRgba(palette.glow, 0.09);
  if (glow) {
    root.setProperty("--doodle-background", `radial-gradient(ellipse 60rem 30rem at 75% 0%, ${glow}, transparent 75%)`);
  }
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
export function applyDoodleFavicons(doodle: DoodleDefinition | null): void {
  const set = doodle?.favicons;
  const icons = set && isSafeFaviconPath(set.svg) && isSafeFaviconPath(set.png) ? set : DEFAULT_FAVICONS;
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
