"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { SEARCH_POSTER_ROOT_MARGIN } from "@/lib/search-poster-defer";

const posterCallbacks = new Map<Element, () => void>();
let sharedObserver: IntersectionObserver | null = null;
let sharedObserverCtor: typeof IntersectionObserver | null = null;

function getSharedPosterObserver(): IntersectionObserver {
  if (!sharedObserver || sharedObserverCtor !== IntersectionObserver) {
    sharedObserver?.disconnect();
    sharedObserverCtor = IntersectionObserver;
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const onReveal = posterCallbacks.get(entry.target);
          if (onReveal) {
            posterCallbacks.delete(entry.target);
            sharedObserver?.unobserve(entry.target);
            onReveal();
          }
        }
        if (posterCallbacks.size === 0 && sharedObserver) {
          sharedObserver.disconnect();
          sharedObserver = null;
        }
      },
      { rootMargin: SEARCH_POSTER_ROOT_MARGIN },
    );
  }
  return sharedObserver;
}

function observeDeferredPoster(el: Element, onReveal: () => void): () => void {
  const observer = getSharedPosterObserver();
  posterCallbacks.set(el, onReveal);
  observer.observe(el);
  return () => {
    posterCallbacks.delete(el);
    observer.unobserve(el);
    if (posterCallbacks.size === 0 && sharedObserver === observer) {
      observer.disconnect();
      sharedObserver = null;
    }
  };
}

/**
 * Search poster that optionally waits until near the viewport before setting
 * the image src. Titles stay outside this component so they remain in the DOM
 * and accessibility tree regardless of image load state.
 */
export default function DeferredSearchPoster({
  src,
  defer,
  sizes,
  preload = false,
  eager = false,
}: {
  src: string;
  /** When true, hold off on Image until IntersectionObserver fires. */
  defer: boolean;
  sizes: string;
  /** Above-the-fold LCP candidate: preload + fetchPriority=high (#216). */
  preload?: boolean;
  /** Above-the-fold remainder: eager load. */
  eager?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(!defer);

  useEffect(() => {
    if (!defer || show) return;
    const el = ref.current;
    if (!el) return;

    // Reveal from the observer callback (or a timeout fallback) so we never
    // setState synchronously inside the effect body.
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setShow(true), 0);
      return () => window.clearTimeout(timer);
    }

    return observeDeferredPoster(el, () => setShow(true));
  }, [defer, show]);

  return (
    <div ref={ref} un-absolute="~" un-inset="0" data-poster-deferred={defer && !show ? "true" : undefined}>
      {show ? (
        <Image
          src={src}
          alt=""
          fill
          un-object="cover"
          un-transition="transform"
          un-duration="500"
          un-ease="out"
          un-group-hover="scale-105"
          sizes={sizes}
          preload={preload}
          fetchPriority={preload ? "high" : undefined}
          loading={preload ? undefined : eager ? "eager" : "lazy"}
        />
      ) : null}
    </div>
  );
}
