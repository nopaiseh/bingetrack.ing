import type { DoodleMarkProps } from "@/lib/doodles/types";

/**
 * Punch memorial mark: full-body macaque hugging the orange plush.
 * Sized larger than the default 24px brand mark so the detail stays legible.
 */
export default function PunchMark({ className }: DoodleMarkProps) {
  // Brand passes `shrink-0` for both variants when a doodle Mark is active;
  // admin callers may still pass an explicit `size-6 shrink-0` via markClassName.
  const compact = Boolean(className?.includes("size-6"));
  const sizeClass = compact ? "size-6 shrink-0" : "size-[34px] sm:size-10 shrink-0";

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
