import { getDoodleAccentStyles, getDoodlePaletteStyles } from "@/lib/doodles/brand-effects";
import { DOODLE_PREVIEW_STORAGE_KEY } from "@/lib/doodles/preview";
import { parseSingaporeInstant } from "@/lib/doodles/resolver";
import type { DoodleDefinition } from "@/lib/doodles/types";

/** Only serializable, in-code values go into the boot script's HTML data attribute. */
export function getDoodleBootData(doodles: readonly DoodleDefinition[]) {
  return {
    storageKey: DOODLE_PREVIEW_STORAGE_KEY,
    doodles: doodles.map((doodle) => ({
      id: doodle.id,
      start: parseSingaporeInstant(doodle.start),
      end: parseSingaporeInstant(doodle.end),
      styles: { ...getDoodleAccentStyles(doodle.accent), ...getDoodlePaletteStyles(doodle.palette) },
      decorations: Boolean(doodle.decorations),
    })),
  };
}
