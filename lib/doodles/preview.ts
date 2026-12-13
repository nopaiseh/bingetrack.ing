import type { DoodleDefinition, DoodlePreviewOverride } from "@/lib/doodles/types";

export const DOODLE_PREVIEW_STORAGE_KEY = "bingetrack-doodle-preview";
export const DOODLE_BANNER_STORAGE_PREFIX = "bingetrack-doodle-banner:";

/** Read `?doodle=` from a query string (URLSearchParams or raw). */
export function readDoodlePreviewParam(search: string | URLSearchParams): string | null {
  const params =
    typeof search === "string" ? new URLSearchParams(search.startsWith("?") ? search.slice(1) : search) : search;
  if (!params.has("doodle")) return null;
  return params.get("doodle");
}

/** Normalize a raw preview value: empty → null (clear), otherwise the token. */
export function normalizeDoodlePreview(raw: string | null | undefined): DoodlePreviewOverride {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  return trimmed === "off" ? "off" : trimmed;
}

/** True when the preview may be persisted: `off` or a registered doodle id. */
export function isPersistableDoodlePreview(
  preview: DoodlePreviewOverride,
  doodles: readonly DoodleDefinition[],
): preview is Exclude<DoodlePreviewOverride, null> {
  if (preview == null) return false;
  if (preview === "off") return true;
  return doodles.some((doodle) => doodle.id === preview);
}

export function readStoredDoodlePreview(): DoodlePreviewOverride {
  try {
    return normalizeDoodlePreview(sessionStorage.getItem(DOODLE_PREVIEW_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeStoredDoodlePreview(preview: DoodlePreviewOverride): void {
  try {
    if (preview == null) {
      sessionStorage.removeItem(DOODLE_PREVIEW_STORAGE_KEY);
    } else {
      sessionStorage.setItem(DOODLE_PREVIEW_STORAGE_KEY, preview);
    }
  } catch {
    /* Privacy mode: preview still works for this page load. */
  }
}

/**
 * Resolve the tab preview from `?doodle=` and sessionStorage.
 * Only registered ids and `off` are written to sessionStorage; unknown values are ignored
 * so a typo cannot hide an active date-window doodle for the rest of the tab session.
 */
export function resolveDoodlePreview(
  search: string | URLSearchParams,
  doodles: readonly DoodleDefinition[],
): DoodlePreviewOverride {
  const fromUrl = readDoodlePreviewParam(search);
  if (fromUrl !== null) {
    const normalized = normalizeDoodlePreview(fromUrl);
    if (normalized === null) {
      writeStoredDoodlePreview(null);
      return null;
    }
    if (isPersistableDoodlePreview(normalized, doodles)) {
      writeStoredDoodlePreview(normalized);
      return normalized;
    }
    // Unknown id: do not persist; fall through to stored / date window.
  }

  const stored = readStoredDoodlePreview();
  if (stored == null) return null;
  if (isPersistableDoodlePreview(stored, doodles)) return stored;
  writeStoredDoodlePreview(null);
  return null;
}

export function bannerStorageKey(doodleId: string): string {
  return `${DOODLE_BANNER_STORAGE_PREFIX}${doodleId}`;
}

export function isBannerDismissed(doodleId: string): boolean {
  try {
    return localStorage.getItem(bannerStorageKey(doodleId)) === "1";
  } catch {
    return false;
  }
}

export function dismissBanner(doodleId: string): void {
  try {
    localStorage.setItem(bannerStorageKey(doodleId), "1");
  } catch {
    /* Dismissal is best-effort. */
  }
}
