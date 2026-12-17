import { useId } from "react";
import type { DoodleMarkProps } from "@/lib/doodles/types";

/**
 * Christmas 2026 header mark: Santa hat over a tiny TV (inline SVG so it never
 * depends on a public asset load). Rem-sized so 200% browser font keeps it with
 * the single-line brand lockup.
 */
export default function ChristmasMark({ className }: DoodleMarkProps) {
  // Brand passes `shrink-0` for both variants when a doodle Mark is active;
  // admin callers may still pass an explicit `size-6 shrink-0` via markClassName.
  const compact = Boolean(className?.includes("size-6"));
  // Rem-based public size so 200% browser font keeps the mark with the lockup.
  const sizeClass = compact ? "size-6 shrink-0" : "size-[1.5rem] sm:size-6 shrink-0";
  // Header + footer both mount this mark; keep gradient ids unique per instance.
  const gradientId = `bingetrack-xmas-mark-bg-${useId().replace(/:/g, "")}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      width={24}
      height={24}
      className={sizeClass}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3A1620" />
          <stop offset="1" stopColor="#1C0B11" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="22" fill={`url(#${gradientId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="98.5"
        height="98.5"
        rx="21.25"
        fill="none"
        stroke="#FF5A6E"
        strokeOpacity="0.4"
        strokeWidth="1.5"
      />
      <path
        d="M0,-10 L2.35,-3.24 L9.51,-3.09 L3.8,1.24 L5.88,8.09 L0,4 L-5.88,8.09 L-3.8,1.24 L-9.51,-3.09 L-2.35,-3.24 Z"
        transform="translate(82 20) scale(0.55)"
        fill="#F2C14E"
        opacity="1"
      />
      <path
        d="M0,-10 L2.35,-3.24 L9.51,-3.09 L3.8,1.24 L5.88,8.09 L0,4 L-5.88,8.09 L-3.8,1.24 L-9.51,-3.09 L-2.35,-3.24 Z"
        transform="translate(16 78) scale(0.35)"
        fill="#F2C14E"
        opacity="0.8"
      />
      <rect x="17" y="36" width="66" height="46" rx="9" fill="#120A10" stroke="#FF8593" strokeWidth="2.5" />
      <rect x="23" y="42" width="54" height="34" rx="5" fill="#2A1219" />
      <path
        d="M44,49 L60,59 L44,69 Z"
        fill="#F2C14E"
        stroke="#F2C14E"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <g transform="translate(36 38) rotate(-14) scale(1.0)">
        <path
          d="M-20,0 C-20,-16 -8,-27 6,-27 C16,-27 22,-20 26,-12 C29,-6 33,-6 34,-10 C36,-14 40,-12 39,-7 C38,-1 31,3 26,1 L-20,0 Z"
          fill="#E5324A"
        />
        <path
          d="M-20,0 C-20,-10 -14,-18 -6,-22 C-12,-14 -13,-7 -13,0 Z"
          fill="#C21F38"
          opacity=".55"
        />
        <rect x="-23" y="-3.5" width="49" height="9" rx="4.5" fill="#FFFFFF" />
        <circle cx="36" cy="-12" r="6" fill="#FFFFFF" />
      </g>
    </svg>
  );
}
