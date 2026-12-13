# Site doodles

Temporary, Google-Doodle-style site-wide makeovers scheduled **in code**. No database, env vars, Supabase settings, or Vercel config.

## Where things live

| Path                                    | Role                                                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `lib/doodles/types.ts`                  | Typed doodle shape                                                                                                 |
| `lib/doodles/registry.ts`               | Light **client** site list (`DOODLES`) — brand, favicon, accent, banner, page meta                                 |
| `lib/doodles/pages.ts`                  | **Server-only** page bodies (`DOODLE_PAGES`) for `/doodles/[id]` — keep Content out of the site-wide client bundle |
| `lib/doodles/resolver.ts`               | Date-window + `?doodle=` preview resolution (`+08:00` required)                                                    |
| `lib/doodles/safe-urls.ts`              | Banner / favicon URL allow-list helpers                                                                            |
| `lib/doodles/validate.ts`               | Registry validation (unique ids, window bounds, safe URLs)                                                         |
| `components/Brand.tsx`                  | Shared logo/wordmark (Navbar, Footer, ManageNav)                                                                   |
| `components/doodles/DoodleProvider.tsx` | Client activation, favicon/accent side-effects                                                                     |
| `components/doodles/DoodleBanner.tsx`   | Optional dismissible banner                                                                                        |
| `app/doodles/[id]/page.tsx`             | Optional static story page per doodle                                                                              |
| `tests/helpers/doodle-fixtures.tsx`     | Test-only fixtures (not registered in production)                                                                  |

## Add a doodle

1. Create the Mark / Wordmark components (colocate under e.g. `components/doodles/<id>/`).
2. Append a light `DoodleDefinition` to `DOODLES` in `lib/doodles/registry.ts` (no page `Content` here).
3. Set `start` / `end` as ISO-8601 **ending with `+08:00`** (Singapore). The window is half-open: `start <= now < end`. Other offsets / `Z` are rejected.
4. Optional site fields: `Mark`, `Wordmark`, `favicons` (same-site paths only), `accent` (`overrideUserTheme: true` replaces the visitor’s theme accent), `banner` (href: same-site `/…` or `https:` only), `page: { title, description }`.
5. If the doodle has a dedicated page, also append a matching `DOODLE_PAGES` entry in `lib/doodles/pages.ts` with the React `Content` (server-only).
6. Ship. Outside the window (or with an empty registry) the original brand always wins.

Wordmarks must stay **real text** for screen readers; hide decorative SVG with `aria-hidden`. Prefer the same `size-6` mark box as the default to avoid layout shift after hydration.

## Preview

Activation is **client-side** (pages stay statically prerendered). SSR always paints the original brand, then hydrates into the active doodle.

**Resolve once:** the date window and the `?doodle=` / `sessionStorage` preview are read **once on the initial client load** of that tab document. Navigating within the app keeps the already-resolved doodle; a full reload re-reads. There is no interval re-check at window boundaries.

| Query               | Effect                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| `?doodle=<id>`      | Force that **registered** entry (even outside its window); stored in `sessionStorage` for the tab |
| `?doodle=off`       | Force the original brand; also stored in `sessionStorage`                                         |
| `?doodle=<unknown>` | Ignored (not persisted); date-window resolution still applies                                     |

Clear the override by setting `?doodle=off` or clearing session storage key `bingetrack-doodle-preview`.

Fixtures for wiring tests live in `tests/helpers/doodle-fixtures.tsx` and are **not** in the production registry. To demo a preview locally, temporarily append a fixture (or a draft definition) to `DOODLES`, open `/?doodle=<id>`, then remove it before merging if it should not ship.

## End a doodle

Either:

- Wait until `now >= end` (Singapore offset) and reload, or
- Remove / comment the entry from `DOODLES` (and `DOODLE_PAGES` if present).

Dedicated `/doodles/[id]` pages remain reachable and stay in the sitemap for as long as the site definition keeps `page` meta and a matching `DOODLE_PAGES` entry—even after the window ends. Drop both to remove the route on the next build (`dynamicParams = false`). An empty `generateStaticParams` (no doodle pages) is a supported, valid build.

## Constraints

- Do not touch the CSP-hashed theme init script in `app/layout.tsx`, `proxy.ts` security headers, the web manifest / PWA home-screen icons, `apple-touch-icon`, or OG images.
- Banner dismissal is per doodle id in `localStorage` (`bingetrack-doodle-banner:<id>`).
- Respect `prefers-reduced-motion` in custom Mark animations (framework adds none by default).
- Keep page `Content` in `lib/doodles/pages.ts` so it never ships in the site-wide client JS.
