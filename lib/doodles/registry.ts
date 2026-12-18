import ChristmasMark from "@/components/doodles/christmas/ChristmasMark";
import ChristmasWordmark from "@/components/doodles/christmas/ChristmasWordmark";
import PunchMark from "@/components/doodles/punch/PunchMark";
import PunchSubtitleLink, { PUNCH_SUBTITLE_LABEL } from "@/components/doodles/punch/PunchSubtitleLink";
import PunchWordmark from "@/components/doodles/punch/PunchWordmark";
import type { DoodleDefinition } from "@/lib/doodles/types";
import { assertValidDoodleRegistry } from "@/lib/doodles/validate";

/**
 * Production site doodle registry (client-safe: brand, favicon, accent, subtitle link, page meta).
 * Dedicated page bodies go in `lib/doodles/pages.ts` (server-only); see docs/doodles.md.
 */
export const DOODLES: readonly DoodleDefinition[] = [
  {
    id: "punch",
    // Inclusive start / exclusive end in Singapore time (SGT, +08:00).
    start: "2026-12-11T00:00:00+08:00",
    end: "2026-12-19T00:00:00+08:00",
    Mark: PunchMark,
    Wordmark: PunchWordmark,
    favicons: {
      default: {
        svg: "/doodles/punch/favicon-pink.svg",
        png: "/doodles/punch/favicon-pink-32.png",
      },
      lagoon: {
        svg: "/doodles/punch/favicon-teal.svg",
        png: "/doodles/punch/favicon-teal-32.png",
      },
      golden: {
        svg: "/doodles/punch/favicon-amber.svg",
        png: "/doodles/punch/favicon-amber-32.png",
      },
    },
    accent: {
      // Warm orange from the Punch memorial art; overrides visitor theme while active.
      // Contrast vs canvas #0e0a12: #E8722B ≈ 6.4:1 (AA). White on #B84F14 ≈ 5.0:1 (AA).
      color: "#E8722B",
      overrideUserTheme: true,
      hover: "#F59A4A",
      light: "#FFB070",
      dark: "#B84F14",
      soft: "rgba(232, 114, 43, 0.16)",
      border: "rgba(232, 114, 43, 0.5)",
      borderHover: "#F59A4A",
      contrast: "#ffffff",
      onAccent: "#ffffff",
    },
    subtitleLink: {
      href: "/doodles/punch",
      label: PUNCH_SUBTITLE_LABEL,
      Link: PunchSubtitleLink,
    },
    page: {
      title: "纪念 Punch",
      description: "市川市动植物园的日本猕猴 Punch（2025–2026）",
    },
  },
  {
    id: "christmas",
    // Inclusive start / exclusive end in Singapore time (SGT, +08:00).
    // Takes over when Punch ends; active through all of Dec 27 SGT.
    start: "2026-12-19T00:00:00+08:00",
    end: "2026-12-28T00:00:00+08:00",
    Mark: ChristmasMark,
    Wordmark: ChristmasWordmark,
    favicons: {
      // One Christmas mark for every theme slot (Option A 经典圣诞红).
      default: {
        svg: "/doodles/christmas/favicon.svg",
        png: "/doodles/christmas/favicon-32.png",
      },
      lagoon: {
        svg: "/doodles/christmas/favicon.svg",
        png: "/doodles/christmas/favicon-32.png",
      },
      golden: {
        svg: "/doodles/christmas/favicon.svg",
        png: "/doodles/christmas/favicon-32.png",
      },
    },
    accent: {
      // Classic Christmas red (Option A); overrides visitor theme while active.
      // Dark-theme WCAG AA: #FF5A6E / #FF8593 / #FFA3AD; white on #C81E3A.
      color: "#FF5A6E",
      overrideUserTheme: true,
      hover: "#FF8593",
      light: "#FFA3AD",
      dark: "#C81E3A",
      soft: "rgba(255, 90, 110, 0.16)",
      border: "rgba(255, 90, 110, 0.5)",
      borderHover: "#FF8593",
      contrast: "#ffffff",
      onAccent: "#ffffff",
    },
  },
];

assertValidDoodleRegistry(DOODLES);

/** Doodles that declare page metadata (sitemap + static params pairing). */
export function getDoodlesWithPages(doodles: readonly DoodleDefinition[] = DOODLES): DoodleDefinition[] {
  return doodles.filter((doodle) => doodle.page != null);
}

/** Look up a site doodle by id (active or expired). */
export function getDoodleById(
  id: string,
  doodles: readonly DoodleDefinition[] = DOODLES,
): DoodleDefinition | undefined {
  return doodles.find((doodle) => doodle.id === id);
}
