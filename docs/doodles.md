# Site doodles

Temporary, Google-Doodle-style site-wide makeovers scheduled **in code**. No database, env vars, Supabase settings, or Vercel config.

## Where things live

| Path                                    | Role                                                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `lib/doodles/types.ts`                  | Typed doodle shape                                                                                                 |
| `lib/doodles/registry.ts`               | Light **client** site list (`DOODLES`) — brand, favicon, accent, palette, subtitle link, page meta                 |
| `lib/doodles/pages.ts`                  | **Server-only** page bodies (`DOODLE_PAGES`) for `/doodles/[id]` — keep Content out of the site-wide client bundle |
| `lib/doodles/resolver.ts`               | Date-window + `?doodle=` preview resolution (`+08:00` required)                                                    |
| `lib/doodles/safe-urls.ts`              | Favicon / same-site path allow-list helpers                                                                        |
| `lib/doodles/validate.ts`               | Registry validation (unique ids, window bounds, safe URLs)                                                         |
| `components/Brand.tsx`                  | Shared logo/wordmark (Navbar, Footer, ManageNav); owns home link + optional sibling subtitle link                  |
| `lib/doodles/boot-data.ts`              | Serializable boot data, derived from the registry and shared style mappings                                        |
| `lib/doodles/boot-script.ts`            | CSP-hashed parser-time theme initialization in the root layout                                                     |
| `components/doodles/DoodleProvider.tsx` | Post-hydration brand activation, favicon/accent/palette synchronization                                            |
| `app/doodles/[id]/page.tsx`             | Optional static story page per doodle                                                                              |
| `tests/helpers/doodle-fixtures.tsx`     | Test-only fixtures (not registered in production)                                                                  |

## Add a doodle

1. Create the Mark / Wordmark components (colocate under e.g. `components/doodles/<id>/`).
2. Append a light `DoodleDefinition` to `DOODLES` in `lib/doodles/registry.ts` (no page `Content` here).
3. Set `start` / `end` as ISO-8601 **ending with `+08:00`** (Singapore). The window is half-open: `start <= now < end`. Other offsets / `Z` are rejected.
4. Optional site fields: `decorations: true` (opt-in CSS decoration hook, see below), `Mark`, `Wordmark`, `favicons: { svg, png }` (same-site paths only), `accent` (overrides the default accent), `palette` (see below), `subtitleLink` (same-site `/…` href + `Link` component under the header wordmark), `page: { title, description }`.
5. If the doodle has a dedicated page, also append a matching `DOODLE_PAGES` entry in `lib/doodles/pages.ts` with the React `Content` (server-only).
6. Ship. Outside the window (or with an empty registry) the original brand always wins.

Wordmarks must stay **real text** for screen readers; hide decorative SVG with `aria-hidden`. Prefer the same `size-6` mark box as the default to avoid layout shift after hydration.

Header memorial lines must be **siblings** of the home brand link (never nested `<a>`). Use `Brand` with `homeHref` + `subtitle="link"` in the navbar and `subtitle="plain"` (or omit) in the footer.

## Doodle 2.0 surface palettes

The default night canvas and pink brand are the only ordinary theme. The former footer atmosphere toggle and its localStorage preference are retired; existing stored preferences are ignored.

An optional `palette` controls canvas, panel/card, overlay, raised surfaces, borders and the browser theme-color meta tag. All six base colors are required opaque six-digit hex values. An optional `glow` hex color adds a 9% static radial gradient near the top of the page; the palette itself uses no animation, external asset, or pointer-capturing overlay. Semantic warning, success, danger and foreground tokens remain unchanged.

For example, Christmas uses:

```ts
palette: {
  canvas: "#091410",
  panel: "#14231c",
  overlay: "#1b2d24",
  raised: "#1f3027",
  border: "#25382d",
  borderStrong: "#3b5445",
  glow: "#d7ae5c",
},
```

Keep the dark background and text contrast accessible; test accent text on every surface and white text on the primary button. Omitting a palette keeps the default canvas. Off/expired doodles clear all seasonal overrides, including the glow and browser color. PWA installed icons and manifest remain the default brand.

## Doodle 3.0 decorative surfaces

A doodle can opt in via `decorations: true`. Before first paint the boot script sets
`html[data-doodle-decoration="<id>"]`; other doodles, off mode, expiry on the next
load and provider cleanup remove the attribute. Existing palette, preview, date
and favicon behavior is unchanged.

Public navigation, footer, homepage hero and dashboard intro expose stable
`data-doodle-surface` hooks. Add styles keyed by the active decoration id; use
empty CSS pseudo-elements and static background images rather than adding layout
wrappers or decorative links. No global theme switch or stored preference is
introduced.

Christmas 2026 uses warm fairy lights, layered green/gold backgrounds, a
same-origin transparent evergreen illustration (WebP), and sparse snow below
the content. Its falling-snow entrance lasts 4.5 seconds and then becomes static;
`prefers-reduced-motion: reduce` never starts the animation. Reduced transparency
and forced colors hide the seasonal decoration. The image is used only by the
active hero and dashboard; no dependency, font, external asset, CLS-inducing size change or
continuous animation is needed. Background decoration is gated on the public
navbar, so it stays out of the admin area.

New artwork and CSS must remain decorative, not conceal text, intercept pointer
input, alter keyboard focus, or expand page bounds. Keep image assets small and
always verify the default/off and other doodles too.

## Preview

Activation is **client-side** (pages stay statically prerendered). The root layout includes a small parser-blocking, CSP-hashed script that reads the date window and per-tab preview before the first paint. It sets the theme's accent, surfaces and decoration hook from the serialized registry. The React provider adopts that same decision after hydration, so the page does not flash the original colors first. The favicon and browser theme-color meta tag remain at their SSR values until the provider updates them: mutating their href/content before hydration prevents React from matching its hoistable tags and creates duplicates. React Mark/Wordmark component markup also hydrates from the default SSR markup; the original mark already uses the prepaint accent and the provider swaps it for the seasonal mark.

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

- The obsolete atmosphere boot script and its CSP hash were removed together. The Doodle boot script in `lib/doodles/boot-script.ts` has its own fixed SHA-256 hash in `lib/csp.ts`. Update that hash only when changing the script literal; adding a doodle or changing its configuration does not change the hash. Keep the navigation boot script, nonce CSP, web manifest / PWA home-screen icons, `apple-touch-icon`, and OG images unchanged.
- Respect `prefers-reduced-motion` in custom Mark animations (framework adds none by default).
- Keep page `Content` in `lib/doodles/pages.ts` so it never ships in the site-wide client JS.
