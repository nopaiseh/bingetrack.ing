export { DOODLES, getDoodleById, getDoodlesWithPages } from "@/lib/doodles/registry";
export {
  applyDoodleAccent,
  applyDoodleFavicons,
  clearDoodleBrandEffects,
  readDocumentThemeId,
} from "@/lib/doodles/brand-effects";
export {
  bannerStorageKey,
  dismissBanner,
  DOODLE_BANNER_STORAGE_PREFIX,
  DOODLE_PREVIEW_STORAGE_KEY,
  isBannerDismissed,
  normalizeDoodlePreview,
  readDoodlePreviewParam,
  readStoredDoodlePreview,
  writeStoredDoodlePreview,
} from "@/lib/doodles/preview";
export { isWithinDoodleWindow, parseSingaporeInstant, resolveActiveDoodle } from "@/lib/doodles/resolver";
export type {
  BrandProps,
  BrandVariant,
  DoodleAccent,
  DoodleBanner,
  DoodleContextValue,
  DoodleDefinition,
  DoodleFaviconSet,
  DoodleMarkProps,
  DoodlePage,
  DoodlePreviewOverride,
  DoodleWordmarkProps,
  ResolveDoodleInput,
  SingaporeInstant,
} from "@/lib/doodles/types";
