"use client";

import { applyDoodleAccent, applyDoodleFavicons, clearDoodleBrandEffects } from "@/lib/doodles/brand-effects";
import { DOODLES } from "@/lib/doodles/registry";
import {
  dismissBanner as persistBannerDismissal,
  isBannerDismissed,
  normalizeDoodlePreview,
  readDoodlePreviewParam,
  readStoredDoodlePreview,
  writeStoredDoodlePreview,
} from "@/lib/doodles/preview";
import { resolveActiveDoodle } from "@/lib/doodles/resolver";
import type { DoodleContextValue, DoodleDefinition, DoodlePreviewOverride } from "@/lib/doodles/types";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const DoodleContext = createContext<DoodleContextValue>({
  doodle: null,
  ready: false,
  dismissBanner: () => undefined,
  bannerDismissed: false,
});

function resolvePreviewFromLocation(): DoodlePreviewOverride {
  const fromUrl = readDoodlePreviewParam(window.location.search);
  if (fromUrl !== null) {
    const normalized = normalizeDoodlePreview(fromUrl);
    // Persist even "off" so subsequent navigations keep the override for this tab.
    writeStoredDoodlePreview(normalized ?? null);
    // Empty ?doodle= clears storage; treat as no override.
    return normalized;
  }
  return readStoredDoodlePreview();
}

/** Client-only doodle activation: SSR always paints the original brand. */
export default function DoodleProvider({
  children,
  doodles = DOODLES,
}: {
  children: ReactNode;
  /** Override registry (tests / fixtures). Production layout omits this. */
  doodles?: readonly DoodleDefinition[];
}) {
  const [ready, setReady] = useState(false);
  const [doodle, setDoodle] = useState<DoodleDefinition | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Async setState avoids react-hooks/set-state-in-effect; SSR stays on the original brand.
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const preview = resolvePreviewFromLocation();
      const active = resolveActiveDoodle({ doodles, preview, now: new Date() });
      setDoodle(active);
      setBannerDismissed(active ? isBannerDismissed(active.id) : false);
      setReady(true);
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [doodles]);

  useEffect(() => {
    if (!ready) return;
    if (!doodle) {
      clearDoodleBrandEffects();
      return;
    }

    applyDoodleAccent(doodle.accent);
    applyDoodleFavicons(doodle);

    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      applyDoodleFavicons(doodle);
      // Re-assert accent after theme toggles rewrite data-theme (CSS vars may cascade).
      applyDoodleAccent(doodle.accent);
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      observer.disconnect();
      clearDoodleBrandEffects();
    };
  }, [doodle, ready]);

  const dismissBanner = useCallback(() => {
    if (!doodle) return;
    persistBannerDismissal(doodle.id);
    setBannerDismissed(true);
  }, [doodle]);

  const value = useMemo<DoodleContextValue>(
    () => ({ doodle, ready, dismissBanner, bannerDismissed }),
    [doodle, ready, dismissBanner, bannerDismissed],
  );

  return <DoodleContext.Provider value={value}>{children}</DoodleContext.Provider>;
}

export function useDoodle(): DoodleContextValue {
  return useContext(DoodleContext);
}
