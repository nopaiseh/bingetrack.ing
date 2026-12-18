import { isSafeFaviconPath, isSafeSitePath } from "@/lib/doodles/safe-urls";
import type { DoodleDefinition, DoodlePageDefinition } from "@/lib/doodles/types";

const SGT_SUFFIX = "+08:00";

/** True when the string is a parseable ISO instant that ends with Singapore `+08:00`. */
export function isSingaporeInstantString(value: string): boolean {
  return value.endsWith(SGT_SUFFIX) && Number.isFinite(Date.parse(value));
}

/**
 * Validate a client (site) doodle registry: unique ids, `+08:00` bounds with end > start,
 * and safe subtitle-link / favicon URLs.
 */
export function validateDoodleRegistry(doodles: readonly DoodleDefinition[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const doodle of doodles) {
    if (!doodle.id) {
      errors.push("doodle id must be non-empty");
      continue;
    }
    if (seen.has(doodle.id)) {
      errors.push(`duplicate doodle id: ${doodle.id}`);
    }
    seen.add(doodle.id);

    if (!doodle.start.endsWith(SGT_SUFFIX)) {
      errors.push(`${doodle.id}: start must end with ${SGT_SUFFIX}`);
    }
    if (!doodle.end.endsWith(SGT_SUFFIX)) {
      errors.push(`${doodle.id}: end must end with ${SGT_SUFFIX}`);
    }

    const start = Date.parse(doodle.start);
    const end = Date.parse(doodle.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      errors.push(`${doodle.id}: start/end must be valid ISO-8601 instants`);
    } else if (!(end > start)) {
      errors.push(`${doodle.id}: end must be after start`);
    }

    if (doodle.subtitleLink) {
      if (!doodle.subtitleLink.href || !isSafeSitePath(doodle.subtitleLink.href)) {
        errors.push(`${doodle.id}: subtitleLink.href must be a same-site path`);
      }
      if (!doodle.subtitleLink.label?.trim()) {
        errors.push(`${doodle.id}: subtitleLink.label must be non-empty`);
      }
      if (!doodle.subtitleLink.Link) {
        errors.push(`${doodle.id}: subtitleLink.Link is required`);
      }
    }

    if (doodle.favicons) {
      if (!isSafeFaviconPath(doodle.favicons.svg)) {
        errors.push(`${doodle.id}: favicons.svg must be a same-site path`);
      }
      if (!isSafeFaviconPath(doodle.favicons.png)) {
        errors.push(`${doodle.id}: favicons.png must be a same-site path`);
      }
    }

    if (doodle.palette) {
      const { canvas, panel, overlay, raised, border, borderStrong, glow } = doodle.palette;
      for (const [key, color] of Object.entries({
        canvas,
        panel,
        overlay,
        raised,
        border,
        borderStrong,
        ...(glow === undefined ? {} : { glow }),
      })) {
        if (typeof color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(color)) {
          errors.push(`${doodle.id}: palette.${key} must be a six-digit hex color`);
        }
      }
    }
  }

  return errors;
}

/** Throw when the site registry is invalid (call at module load). */
export function assertValidDoodleRegistry(doodles: readonly DoodleDefinition[]): void {
  const errors = validateDoodleRegistry(doodles);
  if (errors.length > 0) {
    throw new Error(`Invalid doodle registry:\n- ${errors.join("\n- ")}`);
  }
}

/**
 * Ensure every site doodle with `page` meta has a matching server page entry, and
 * every server page id is unique and referenced from the site registry.
 */
export function validateDoodlePages(
  doodles: readonly DoodleDefinition[],
  pages: readonly DoodlePageDefinition[],
): string[] {
  const errors: string[] = [];
  const siteWithPage = new Map(doodles.filter((d) => d.page).map((d) => [d.id, d] as const));
  const pageIds = new Set<string>();

  for (const page of pages) {
    if (pageIds.has(page.id)) {
      errors.push(`duplicate doodle page id: ${page.id}`);
    }
    pageIds.add(page.id);
    if (!siteWithPage.has(page.id)) {
      errors.push(`doodle page "${page.id}" has no matching DOODLES entry with page meta`);
    }
  }

  for (const id of siteWithPage.keys()) {
    if (!pageIds.has(id)) {
      errors.push(`doodle "${id}" declares page meta but has no DOODLE_PAGES Content entry`);
    }
  }

  return errors;
}

export function assertValidDoodlePages(
  doodles: readonly DoodleDefinition[],
  pages: readonly DoodlePageDefinition[],
): void {
  const errors = validateDoodlePages(doodles, pages);
  if (errors.length > 0) {
    throw new Error(`Invalid doodle pages registry:\n- ${errors.join("\n- ")}`);
  }
}
