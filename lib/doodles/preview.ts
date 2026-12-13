import type { DoodlePreviewOverride } from "@/lib/doodles/types";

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
