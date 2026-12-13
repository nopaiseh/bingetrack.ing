import type { DoodleDefinition } from "@/lib/doodles/types";
import { assertValidDoodleRegistry } from "@/lib/doodles/validate";

/**
 * Production site doodle registry (client-safe: brand, favicon, accent, banner, page meta).
 * Keep empty so the site renders the original brand.
 * Dedicated page bodies go in `lib/doodles/pages.ts` (server-only); see docs/doodles.md.
 */
export const DOODLES: readonly DoodleDefinition[] = [];

assertValidDoodleRegistry(DOODLES);

/** Doodles that declare page metadata (sitemap + static params pairing). */
export function getDoodlesWithPages(doodles: readonly DoodleDefinition[] = DOODLES): DoodleDefinition[] {
  return doodles.filter((doodle) => doodle.page != null);
}

/** Look up a site doodle by id (active or expired). */
export function getDoodleById(
  id: string,
  doodles: readonly DoodleDefinition[] = DOODLES,
): DoodleDefinition | undefined {
  return doodles.find((doodle) => doodle.id === id);
}
