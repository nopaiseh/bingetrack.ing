"use client";

import { applyDoodleAccent, applyDoodleFavicons, clearDoodleBrandEffects } from "@/lib/doodles/brand-effects";
import { DOODLES } from "@/lib/doodles/registry";
import {
  dismissBanner as persistBannerDismissal,
  isBannerDismissed,
  resolveDoodlePreview,
} from "@/lib/doodles/preview";
import { resolveActiveDoodle } from "@/lib/doodles/resolver";
import type { DoodleContextValue, DoodleDefinition } from "@/lib/doodles/types";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

type DoodleSnapshot = {
  doodle: DoodleDefinition | null;
  ready: boolean;
  bannerDismissed: boolean;
};

const SERVER_SNAPSHOT: DoodleSnapshot = {
  doodle: null,
  ready: false,
  bannerDismissed: false,
};

const DEFAULT_VALUE: DoodleContextValue = {
  doodle: null,
  ready: false,
  dismissBanner: () => undefined,
  bannerDismissed: false,
};

type DoodleStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => DoodleSnapshot;
  resolve: (doodles: readonly DoodleDefinition[]) => void;
  dismissBanner: () => void;
};

/**
 * Doodle state lives outside React so activating a doodle re-renders Brand and
 * the banner only. A provider state update would re-render streamed page content
 * while the hidden server copy is still in the document.
 */
function createDoodleStore(): DoodleStore {
  let snapshot = SERVER_SNAPSHOT;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return snapshot;
    },
    resolve(doodles) {
      const preview = resolveDoodlePreview(window.location.search, doodles);
      const active = resolveActiveDoodle({ doodles, preview, now: new Date() });
      snapshot = {
        doodle: active,
        ready: true,
        bannerDismissed: active ? isBannerDismissed(active.id) : false,
      };
      emit();
    },
    dismissBanner() {
      const active = snapshot.doodle;
      if (!active) return;
      persistBannerDismissal(active.id);
      snapshot = { ...snapshot, bannerDismissed: true };
      emit();
    },
  };
}

const DoodleStoreContext = createContext<DoodleStore | null>(null);

function getServerSnapshot(): DoodleSnapshot {
  return SERVER_SNAPSHOT;
}

function emptySubscribe(): () => void {
  return () => undefined;
}

/** Applies favicon and accent side-effects without re-rendering page children. */
function DoodleEffects() {
  const store = useContext(DoodleStoreContext);
  const snapshot = useSyncExternalStore(
    store?.subscribe ?? emptySubscribe,
    store?.getSnapshot ?? getServerSnapshot,
    getServerSnapshot,
  );
  const { doodle, ready } = snapshot;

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
      applyDoodleAccent(doodle.accent);
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      observer.disconnect();
      clearDoodleBrandEffects();
    };
  }, [doodle, ready]);

  return null;
}

/**
 * Client-only doodle activation: SSR always paints the original brand.
 * The date window and `?doodle=` / sessionStorage preview are read once on the
 * initial client load (not re-checked on an interval).
 */
export default function DoodleProvider({
  children,
  doodles = DOODLES,
}: {
  children: ReactNode;
  /** Override registry (tests / fixtures). Production layout omits this. */
  doodles?: readonly DoodleDefinition[];
}) {
  const [store] = useState(createDoodleStore);

  useEffect(() => {
    // Async resolve keeps the hydration pass on the original brand.
    const timer = window.setTimeout(() => {
      store.resolve(doodles);
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [doodles, store]);

  return (
    <DoodleStoreContext.Provider value={store}>
      <DoodleEffects />
      {children}
    </DoodleStoreContext.Provider>
  );
}

export function useDoodle(): DoodleContextValue {
  const store = useContext(DoodleStoreContext);
  const snapshot = useSyncExternalStore(
    store?.subscribe ?? emptySubscribe,
    store?.getSnapshot ?? getServerSnapshot,
    getServerSnapshot,
  );
  const dismissBanner = useCallback(() => {
    store?.dismissBanner();
  }, [store]);

  return useMemo<DoodleContextValue>(() => {
    if (!store) return DEFAULT_VALUE;
    return {
      doodle: snapshot.doodle,
      ready: snapshot.ready,
      bannerDismissed: snapshot.bannerDismissed,
      dismissBanner,
    };
  }, [store, snapshot, dismissBanner]);
}
