import type { ComponentType, ReactNode } from "react";

/** Singapore (+08:00) instant as ISO-8601 with offset, e.g. `2026-03-20T00:00:00+08:00`. */
export type SingaporeInstant = string;

/** Doodle favicon pair; paths are site-root absolute (e.g. `/icons/favicon-pink.svg`). */
export type DoodleFaviconSet = {
  svg: string;
  png: string;
};

/**
 * Optional site-wide accent while a doodle is active.
 * CSS `--accent*` vars are rewritten only while active.
 */
export type DoodleAccent = {
  /** Primary accent (`--accent`). */
  color: string;
  hover?: string;
  light?: string;
  dark?: string;
  soft?: string;
  border?: string;
  borderHover?: string;
  contrast?: string;
  onAccent?: string;
};

/** Complete, opaque dark surface palette. All colors are six-digit hex; glow is optional. */
export type DoodlePalette = {
  canvas: string;
  panel: string;
  overlay: string;
  raised: string;
  border: string;
  borderStrong: string;
  glow?: string;
};

/**
 * Optional header memorial line under the wordmark (sibling of the home link).
 * Same-site path only (`/…`, not `//…`).
 */
export type DoodleSubtitleLink = {
  href: string;
  /** Accessible / visible label for the header memorial link. */
  label: string;
  /** Renders the visible link control. */
  Link: ComponentType<{ href: string; className?: string }>;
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
  /**
   * Public memorial line under the wordmark.
   * - `plain`: non-link text (footer / lockups that stay inside the home `<a>`)
   * - `none`: omit (header uses a sibling `subtitleLink` instead)
   */
  subtitle?: "plain" | "none";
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
  /** Optional site-wide favicon pair. */
  favicons?: DoodleFaviconSet;
  accent?: DoodleAccent;
  /** Optional complete surface palette; omit to keep the default dark canvas. */
  palette?: DoodlePalette;
  /** Opt in to theme-specific, decorative CSS keyed by the doodle id. No layout changes. */
  decorations?: boolean;
  /** Header-only sibling link under the wordmark (not nested in the home link). */
  subtitleLink?: DoodleSubtitleLink;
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
};

export type BrandVariant = "public" | "admin";

export type BrandProps = {
  variant?: BrandVariant;
  markClassName?: string;
  wordmarkClassName?: string;
  /** Admin collapsed sidebar: mark only. */
  markOnly?: boolean;
  /**
   * When set, Brand owns the home `<Link>` — callers must not wrap Brand in another `<a>`.
   * Required for `subtitle="link"` so the memorial line can sit as a sibling.
   */
  homeHref?: string;
  /** Extra classes on the home link (e.g. `focus-ring group`). */
  homeLinkClassName?: string;
  /**
   * Public memorial subtitle when a doodle wordmark provides one.
   * - `link` (header): sibling `subtitleLink` under the wordmark
   * - `plain` (footer): years line inside the home link
   * - `none`: omit
   */
  subtitle?: "link" | "plain" | "none";
  children?: ReactNode;
};
