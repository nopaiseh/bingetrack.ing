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
  isPersistableDoodlePreview,
  normalizeDoodlePreview,
  readDoodlePreviewParam,
  readStoredDoodlePreview,
  resolveDoodlePreview,
  writeStoredDoodlePreview,
} from "@/lib/doodles/preview";
export { isWithinDoodleWindow, parseSingaporeInstant, resolveActiveDoodle } from "@/lib/doodles/resolver";
export {
  isAllowedBannerHref,
  isSafeFaviconPath,
  isSafeHttpsUrl,
  isSafeSitePath,
  resolveBannerHref,
} from "@/lib/doodles/safe-urls";
export type { ResolvedBannerHref } from "@/lib/doodles/safe-urls";
export {
  assertValidDoodlePages,
  assertValidDoodleRegistry,
  isSingaporeInstantString,
  validateDoodlePages,
  validateDoodleRegistry,
} from "@/lib/doodles/validate";
export type {
  BrandProps,
  BrandVariant,
  DoodleAccent,
  DoodleBanner,
  DoodleContextValue,
  DoodleDefinition,
  DoodleFaviconSet,
  DoodleMarkProps,
  DoodlePageDefinition,
  DoodlePageMeta,
  DoodlePreviewOverride,
  DoodleWordmarkProps,
  ResolveDoodleInput,
  SingaporeInstant,
} from "@/lib/doodles/types";
