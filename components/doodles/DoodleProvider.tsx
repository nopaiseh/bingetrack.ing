"use client";

import {
  applyDoodleAccent,
  applyDoodleDecorations,
  applyDoodleFavicons,
  applyDoodlePalette,
  clearDoodleBrandEffects,
} from "@/lib/doodles/brand-effects";
import { DOODLES } from "@/lib/doodles/registry";
import { resolveDoodlePreview } from "@/lib/doodles/preview";
import { resolveActiveDoodle } from "@/lib/doodles/resolver";
import type { DoodleContextValue, DoodleDefinition } from "@/lib/doodles/types";
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

type DoodleSnapshot = {
  doodle: DoodleDefinition | null;
  ready: boolean;
};

const SERVER_SNAPSHOT: DoodleSnapshot = {
  doodle: null,
  ready: false,
};

const DEFAULT_VALUE: DoodleContextValue = {
  doodle: null,
  ready: false,
};

type DoodleStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => DoodleSnapshot;
  resolve: (doodles: readonly DoodleDefinition[]) => void;
};

/**
 * Doodle state lives outside React so activating a doodle re-renders Brand only.
 * A provider state update would re-render streamed page content while the hidden
 * server copy is still in the document.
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
      // Reuse the exact parser-time decision (including an explicit off),
      // rather than re-reading preview storage or crossing a date boundary.
      // Fixture registries and blocked boot scripts retain the original fallback.
      const root = document.documentElement;
      const bootId = doodles === DOODLES ? root.getAttribute("data-doodle-boot") : null;
      const bootDoodle = doodles.find((doodle) => doodle.id === bootId);
      let active: DoodleDefinition | null;
      if (bootId === "off" || bootDoodle) {
        active = bootDoodle ?? null;
        root.removeAttribute("data-doodle-boot");
      } else {
        const preview = resolveDoodlePreview(window.location.search, doodles);
        active = resolveActiveDoodle({ doodles, preview, now: new Date() });
      }
      snapshot = {
        doodle: active,
        ready: true,
      };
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

/** Applies favicon, accent, palette and decoration effects without re-rendering page children. */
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
    applyDoodlePalette(doodle.palette);
    applyDoodleFavicons(doodle);
    applyDoodleDecorations(doodle);

    return clearDoodleBrandEffects;
  }, [doodle, ready]);

  return null;
}

/**
 * The head boot script applies seasonal colors before paint. React keeps the
 * default SSR markup for hydration, then adopts the already-resolved doodle.
 * Without the boot script the provider still resolves once on initial load.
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
    // Defer React brand markup updates until after hydration; the palette is already applied.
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

  return useMemo<DoodleContextValue>(() => {
    if (!store) return DEFAULT_VALUE;
    return {
      doodle: snapshot.doodle,
      ready: snapshot.ready,
    };
  }, [store, snapshot]);
}
