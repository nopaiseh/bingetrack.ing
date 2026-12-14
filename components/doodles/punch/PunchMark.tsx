import type { DoodleMarkProps } from "@/lib/doodles/types";

/**
 * Punch memorial mark: full-body macaque hugging the orange plush.
 * Sized larger than the default 24px brand mark so the detail stays legible.
 */
export default function PunchMark({ className }: DoodleMarkProps) {
  // Brand passes `shrink-0` for both variants when a doodle Mark is active;
  // admin callers may still pass an explicit `size-6 shrink-0` via markClassName.
  const compact = Boolean(className?.includes("size-6"));
  // Rem-based public size so 200% browser font keeps the mark with the lockup.
  const sizeClass = compact ? "size-6 shrink-0" : "size-[2.125rem] sm:size-10 shrink-0";

  return (
    // eslint-disable-next-line @next/next/no-img-element -- self-hosted doodle SVG; next/image adds little for SVG
    <img
      src="/doodles/punch/mark-fullbody.svg"
      alt=""
      aria-hidden="true"
      width={compact ? 24 : 40}
      height={compact ? 24 : 40}
      className={sizeClass}
      draggable={false}
    />
  );
}
