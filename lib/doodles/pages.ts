import "server-only";

import { DOODLES } from "@/lib/doodles/registry";
import type { DoodlePageDefinition } from "@/lib/doodles/types";
import { assertValidDoodlePages } from "@/lib/doodles/validate";

/**
 * Server-only doodle page bodies for `/doodles/[id]`.
 * Keep out of the client bundle: register Content here, page meta on `DOODLES`.
 */
export const DOODLE_PAGES: readonly DoodlePageDefinition[] = [];

assertValidDoodlePages(DOODLES, DOODLE_PAGES);

export function getDoodlePageById(
  id: string,
  pages: readonly DoodlePageDefinition[] = DOODLE_PAGES,
): DoodlePageDefinition | undefined {
  return pages.find((page) => page.id === id);
}

export function listDoodlePages(
  pages: readonly DoodlePageDefinition[] = DOODLE_PAGES,
): readonly DoodlePageDefinition[] {
  return pages;
}
