# Site doodles

Temporary, Google-Doodle-style site-wide makeovers scheduled **in code**. No database, env vars, Supabase settings, or Vercel config.

## Where things live

| Path                                    | Role                                                               |
| --------------------------------------- | ------------------------------------------------------------------ |
| `lib/doodles/types.ts`                  | Typed doodle shape                                                 |
| `lib/doodles/registry.ts`               | Production list (`DOODLES`) — keep empty when nothing is scheduled |
| `lib/doodles/resolver.ts`               | Date-window + `?doodle=` preview resolution                        |
| `components/Brand.tsx`                  | Shared logo/wordmark (Navbar, Footer, ManageNav)                   |
| `components/doodles/DoodleProvider.tsx` | Client activation, favicon/accent side-effects                     |
| `components/doodles/DoodleBanner.tsx`   | Optional dismissible banner                                        |
| `app/doodles/[id]/page.tsx`             | Optional static story page per doodle                              |
| `tests/helpers/doodle-fixtures.tsx`     | Test-only fixtures (not registered in production)                  |

## Add a doodle

1. Create the Mark / Wordmark / page `Content` components (colocate under e.g. `components/doodles/<id>/`).
2. Append a `DoodleDefinition` to `DOODLES` in `lib/doodles/registry.ts`.
3. Set `start` / `end` as ISO-8601 **with `+08:00`** (Singapore). The window is half-open: `start <= now < end`.
4. Optional fields: `Mark`, `Wordmark`, `favicons`, `accent` (`overrideUserTheme: true` replaces the visitor’s theme accent), `banner`, `page`.
5. Ship. Outside the window (or with an empty registry) the original brand always wins.

Wordmarks must stay **real text** for screen readers; hide decorative SVG with `aria-hidden`. Prefer the same `size-6` mark box as the default to avoid layout shift after hydration.

## Preview

Activation is **client-side** (pages stay statically prerendered). SSR always paints the original brand, then hydrates into the active doodle.

| Query          | Effect                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------- |
| `?doodle=<id>` | Force that registry entry (even outside its window); stored in `sessionStorage` for the tab |
| `?doodle=off`  | Force the original brand; also stored in `sessionStorage`                                   |

Clear the override by setting `?doodle=off` or clearing session storage key `bingetrack-doodle-preview`.

Fixtures for wiring tests live in `tests/helpers/doodle-fixtures.tsx` and are **not** in the production registry. To demo a preview locally, temporarily append a fixture (or a draft definition) to `DOODLES`, open `/?doodle=<id>`, then remove it before merging if it should not ship.

## End a doodle

Either:

- Wait until `now >= end` (Singapore offset), or
- Remove / comment the entry from `DOODLES`.

Dedicated `/doodles/[id]` pages remain reachable and stay in the sitemap for as long as the definition keeps a `page` field—even after the window ends. Drop `page` (or the whole entry) to remove the route on the next build (`dynamicParams = false`).

## Constraints

- Do not touch the CSP-hashed theme init script in `app/layout.tsx`, `proxy.ts` security headers, the web manifest / PWA home-screen icons, `apple-touch-icon`, or OG images.
- Banner dismissal is per doodle id in `localStorage` (`bingetrack-doodle-banner:<id>`).
- Respect `prefers-reduced-motion` in custom Mark animations (framework adds none by default).
