"use client";

import { NARROW_NAV_MEDIA_QUERY, readIsCompactNav } from "@/lib/nav-breakpoint";
import { useEffect } from "react";

/** Keep `html[data-nav-layout]` in sync with the root-font-aware 64em breakpoint. */
export default function NavLayoutSync() {
  useEffect(() => {
    const sync = () => {
      document.documentElement.dataset.navLayout = readIsCompactNav() ? "compact" : "desktop";
    };

    sync();
    window.addEventListener("resize", sync);

    const mq = window.matchMedia?.(NARROW_NAV_MEDIA_QUERY);
    mq?.addEventListener?.("change", sync);

    const root = document.documentElement;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
    ro?.observe(root);

    return () => {
      window.removeEventListener("resize", sync);
      mq?.removeEventListener?.("change", sync);
      ro?.disconnect();
    };
  }, []);

  return null;
}
