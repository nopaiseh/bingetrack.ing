"use client";

import { useCallback, useLayoutEffect, useState, type RefObject } from "react";

export type HorizontalScrollEdges = {
  canScrollLeft: boolean;
  canScrollRight: boolean;
  refresh: () => void;
};

/** 跟踪横向滚动容器的左右溢出状态，供边缘渐隐与翻页按钮复用。 */
export function useHorizontalScrollEdges(
  scrollerRef: RefObject<HTMLElement | null>,
  measureKey: string | number = "",
  options?: { observeChildren?: boolean },
): HorizontalScrollEdges {
  const observeChildren = options?.observeChildren ?? false;
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const refresh = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, [scrollerRef]);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    let cancelled = false;
    let innerRaf: number | null = null;

    const run = () => {
      if (!cancelled) refresh();
    };

    run();
    const outerRaf = window.requestAnimationFrame(() => {
      run();
      innerRaf = window.requestAnimationFrame(run);
    });
    el.addEventListener("scroll", run, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(run);
    observer?.observe(el);
    if (observeChildren) {
      for (const child of el.children) observer?.observe(child);
    }
    if (!observer) window.addEventListener("resize", run);
    void document.fonts?.ready?.then(run);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(outerRaf);
      if (innerRaf !== null) window.cancelAnimationFrame(innerRaf);
      el.removeEventListener("scroll", run);
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", run);
    };
  }, [refresh, scrollerRef, measureKey, observeChildren]);

  return { canScrollLeft, canScrollRight, refresh };
}
