"use client";

import BrandMark from "@/components/BrandMark";
import BrandWordmark from "@/components/BrandWordmark";
import { useDoodle } from "@/components/doodles/DoodleProvider";
import type { BrandProps } from "@/lib/doodles/types";

/**
 * Unified logo + wordmark. Outside an active doodle window (or before hydration)
 * this is pixel-identical to the previous Navbar/Footer/ManageNav markup.
 */
export default function Brand({ variant = "public", markClassName, wordmarkClassName, markOnly = false }: BrandProps) {
  const { doodle, ready } = useDoodle();
  const active = ready ? doodle : null;
  const Mark = active?.Mark ?? BrandMark;
  const Wordmark = active?.Wordmark ?? BrandWordmark;

  const resolvedMarkClass =
    markClassName ??
    (variant === "admin"
      ? "size-6 shrink-0"
      : "size-6 text-white/90 group-hover:rotate-12 transition-transform duration-300");

  return (
    <>
      <Mark className={resolvedMarkClass} />
      {!markOnly ? <Wordmark variant={variant} className={wordmarkClassName} /> : null}
    </>
  );
}
