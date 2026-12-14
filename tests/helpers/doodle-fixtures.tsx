import type { DoodleDefinition, DoodlePageDefinition } from "@/lib/doodles/types";
import Link from "next/link";

/**
 * Test-only site doodles. Not imported by the production registry — use with
 * `resolveActiveDoodle({ doodles: FIXTURE_DOODLES, ... })` or `<DoodleProvider doodles={...}>`.
 * Page bodies for fixtures live in `FIXTURE_DOODLE_PAGES` (mirrors the server split).
 */
export const FIXTURE_DOODLES: readonly DoodleDefinition[] = [
  {
    id: "fixture-sgt-window",
    start: "2026-03-20T00:00:00+08:00",
    end: "2026-03-21T00:00:00+08:00",
  },
  {
    id: "fixture-preview-only",
    // Window never auto-activates in normal calendars; preview `?doodle=` still resolves it.
    start: "2099-01-01T00:00:00+08:00",
    end: "2099-01-02T00:00:00+08:00",
    subtitleLink: {
      href: "/doodles/fixture-preview-only",
      label: "Fixture doodle subtitle",
      Link: function FixtureSubtitleLink({ href, className }: { href: string; className?: string }) {
        return (
          <Link href={href} className={className}>
            Fixture doodle subtitle
          </Link>
        );
      },
    },
    page: {
      title: "Fixture doodle",
      description: "Test-only page",
    },
  },
  {
    id: "fixture-accent",
    start: "2020-01-01T00:00:00+08:00",
    end: "2020-01-02T00:00:00+08:00",
    accent: {
      color: "#aabbcc",
      overrideUserTheme: true,
      soft: "rgba(170, 187, 204, 0.16)",
      border: "rgba(170, 187, 204, 0.5)",
    },
  },
];

export const FIXTURE_DOODLE_PAGES: readonly DoodlePageDefinition[] = [
  {
    id: "fixture-preview-only",
    title: "Fixture doodle",
    description: "Test-only page",
    Content: function FixtureDoodlePage() {
      return <p>Fixture doodle page body</p>;
    },
  },
];
