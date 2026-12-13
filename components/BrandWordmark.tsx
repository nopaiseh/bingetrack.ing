import type { DoodleWordmarkProps } from "@/lib/doodles/types";

/**
 * Default bingetrack.ing wordmark as real text (screen-reader friendly).
 * `public` matches Navbar/Footer; `admin` matches ManageNav.
 */
export default function BrandWordmark({ variant = "public", className }: DoodleWordmarkProps) {
  if (variant === "admin") {
    return (
      <span className={className} un-text="sm" un-font="mono medium" un-tracking="tight" un-truncate="~">
        bingetrack<span un-text="[var(--accent)]">.</span>ing
      </span>
    );
  }

  return (
    <span className={className} un-text="xl fg" un-font="mono light" un-tracking="tight">
      bingetrack
      <span un-m="x--0.5" un-text="[var(--accent)]" un-font="black">
        .
      </span>
      ing
    </span>
  );
}
