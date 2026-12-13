import { DOODLES } from "@/lib/doodles/registry";
import type { DoodleDefinition, ResolveDoodleInput } from "@/lib/doodles/types";

/**
 * Parse a Singapore-offset ISO instant.
 * Requires a literal `+08:00` suffix; other offsets / `Z` yield NaN.
 */
export function parseSingaporeInstant(value: string): number {
  if (!value.endsWith("+08:00")) return NaN;
  return Date.parse(value);
}

/** True when `now` is in the half-open window `[start, end)` in absolute time. */
export function isWithinDoodleWindow(doodle: DoodleDefinition, now: Date): boolean {
  const start = parseSingaporeInstant(doodle.start);
  const end = parseSingaporeInstant(doodle.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false;
  const t = now.getTime();
  return t >= start && t < end;
}

/**
 * Resolve the active doodle for a clock + optional preview override.
 * Preview `"off"` forces the original brand; a known id forces that doodle
 * even outside its window; unknown ids yield null. With no preview, the first
 * doodle whose Singapore-time window contains `now` wins (registry order).
 */
export function resolveActiveDoodle(input: ResolveDoodleInput = {}): DoodleDefinition | null {
  const doodles = input.doodles ?? DOODLES;
  const now = input.now ?? new Date();
  const preview = input.preview ?? null;

  if (preview === "off") return null;

  if (typeof preview === "string" && preview.length > 0) {
    return doodles.find((doodle) => doodle.id === preview) ?? null;
  }

  for (const doodle of doodles) {
    if (isWithinDoodleWindow(doodle, now)) return doodle;
  }
  return null;
}
