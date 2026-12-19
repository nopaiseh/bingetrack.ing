import { getDoodleAccentStyles, getDoodleFavicons, getDoodlePaletteStyles } from "@/lib/doodles/brand-effects";
import { DOODLE_PREVIEW_STORAGE_KEY } from "@/lib/doodles/preview";
import { parseSingaporeInstant } from "@/lib/doodles/resolver";
import type { DoodleDefinition } from "@/lib/doodles/types";
import { DEFAULT_CANVAS, FAVICON_PNG_ID, FAVICON_SVG_ID } from "@/lib/themes";

/** Only serializable, in-code values go into the boot script's HTML data attribute. */
export function getDoodleBootData(doodles: readonly DoodleDefinition[]) {
  return {
    storageKey: DOODLE_PREVIEW_STORAGE_KEY,
    faviconSvgId: FAVICON_SVG_ID,
    faviconPngId: FAVICON_PNG_ID,
    doodles: doodles.map((doodle) => ({
      id: doodle.id,
      start: parseSingaporeInstant(doodle.start),
      end: parseSingaporeInstant(doodle.end),
      styles: { ...getDoodleAccentStyles(doodle.accent), ...getDoodlePaletteStyles(doodle.palette) },
      favicons: getDoodleFavicons(doodle),
      themeColor: doodle.palette?.canvas ?? DEFAULT_CANVAS,
      decorations: Boolean(doodle.decorations),
    })),
  };
}
