import type { ComponentType, ReactNode } from "react";
import type { ThemeId } from "@/lib/themes";

/** Singapore (+08:00) instant as ISO-8601 with offset, e.g. `2026-03-20T00:00:00+08:00`. */
export type SingaporeInstant = string;

/** Per-theme favicon pair; paths are site-root absolute (e.g. `/icons/favicon-pink.svg`). */
export type DoodleFaviconSet = {
  svg: string;
  png: string;
};

/**
 * Optional site-wide accent while a doodle is active.
 * When `overrideUserTheme` is true, CSS `--accent*` vars are rewritten for every theme.
 */
export type DoodleAccent = {
  /** Primary accent (`--accent`). */
  color: string;
  /** When true, replaces the visitor's theme accent for the doodle window. */
  overrideUserTheme: boolean;
  hover?: string;
  light?: string;
  dark?: string;
  soft?: string;
  border?: string;
  borderHover?: string;
  contrast?: string;
  onAccent?: string;
};

/** Dismissible top banner; dismissal is stored in localStorage per doodle id. */
export type DoodleBanner = {
  text: string;
  /** Same-site path (`/…`, not `//…`) or absolute `https:` URL. */
  href?: string;
  /** Link label; defaults to the href path/host when omitted. */
  linkLabel?: string;
};

/**
 * Client-safe page metadata for sitemap / links.
 * The React `Content` body lives only in the server-only pages registry.
 */
export type DoodlePageMeta = {
  title: string;
  description?: string;
};

/** Server-only dedicated `/doodles/[id]` page body. */
export type DoodlePageDefinition = DoodlePageMeta & {
  id: string;
  Content: ComponentType;
};

export type DoodleMarkProps = {
  className?: string;
};

export type DoodleWordmarkProps = {
  /** `public` matches Navbar/Footer; `admin` matches ManageNav. */
  variant: "public" | "admin";
  className?: string;
};

/**
 * Light in-code site doodle (safe for the client bundle).
 * Schedule with Singapore-time bounds; omit optional fields to keep the original brand.
 * Dedicated page bodies are registered separately in `lib/doodles/pages.ts` (server-only).
 */
export type DoodleDefinition = {
  id: string;
  /** Inclusive start (`start <= now`). Must end with `+08:00`. */
  start: SingaporeInstant;
  /** Exclusive end (`now < end`). Must end with `+08:00`. */
  end: SingaporeInstant;
  Mark?: ComponentType<DoodleMarkProps>;
  /**
   * Custom wordmark. Must expose real text for screen readers; hide decorative
   * SVG fragments with `aria-hidden`.
   */
  Wordmark?: ComponentType<DoodleWordmarkProps>;
  /** Optional favicon overrides keyed by theme id (`default` / `lagoon` / `golden`). */
  favicons?: Partial<Record<ThemeId, DoodleFaviconSet>>;
  accent?: DoodleAccent;
  banner?: DoodleBanner;
  /** Page metadata only — pair with a `DOODLE_PAGES` entry of the same id. */
  page?: DoodlePageMeta;
};

export type DoodlePreviewOverride = string | "off" | null;

export type ResolveDoodleInput = {
  now?: Date;
  doodles?: readonly DoodleDefinition[];
  /** From `?doodle=` / sessionStorage: an id, `"off"`, or null for date-window only. */
  preview?: DoodlePreviewOverride;
};

export type DoodleContextValue = {
  /** Active doodle after client resolve; always null until hydrated. */
  doodle: DoodleDefinition | null;
  /** False until the client has read preview + date window (matches SSR original brand). */
  ready: boolean;
  dismissBanner: () => void;
  bannerDismissed: boolean;
};

export type BrandVariant = "public" | "admin";

export type BrandProps = {
  variant?: BrandVariant;
  markClassName?: string;
  wordmarkClassName?: string;
  /** Admin collapsed sidebar: mark only. */
  markOnly?: boolean;
  children?: ReactNode;
};
