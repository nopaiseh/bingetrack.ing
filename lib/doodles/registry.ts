import type { DoodleDefinition } from "@/lib/doodles/types";

/**
 * Production doodle registry. Keep empty so the site renders the original brand.
 * Add scheduled doodles here in follow-up PRs; see docs/doodles.md.
 */
export const DOODLES: readonly DoodleDefinition[] = [];

/** Doodles that ship a dedicated `/doodles/[id]` page (reachable after the window ends). */
export function getDoodlesWithPages(doodles: readonly DoodleDefinition[] = DOODLES): DoodleDefinition[] {
  return doodles.filter((doodle) => doodle.page != null);
}

/** Look up a doodle by id (active or expired). */
export function getDoodleById(
  id: string,
  doodles: readonly DoodleDefinition[] = DOODLES,
): DoodleDefinition | undefined {
  return doodles.find((doodle) => doodle.id === id);
}
