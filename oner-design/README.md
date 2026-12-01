# Oner Design System

The front-end library behind the Oner site builder: **12 design languages × 12 global styles per token category**, a locked-layout section catalog, and the TypeScript contracts the builder, editor and apps all share.

Built against the *Component Library Build Specification* (see `docs/`). The spec is the source of truth; rule R23: style IDs are permanent and never renamed.

## What is here

| Layer | Path | Contents |
|---|---|---|
| Tokens | `src/tokens/` | Style ID types + catalog arrays (`types.ts`, `catalog.ts`), 12 palette seeds (`palettes.ts`), 12 font pairings (`fonts.ts`), 12 language bundles (`languages.ts`), system builder + language-aware clamp (`index.ts`) |
| Theme runtime | `src/theme/ThemeProvider.tsx` | `ThemeProvider` (editing context), `SiteSystemRoot` (CSS custom properties + `data-language`), `useSiteSystem` |
| Contracts | `src/contracts/` | Section definition/instance (§8.3), collection binding (§8.4), record schemas + `formatZAR` (§8.5), SA checkout presets (§8.6) |
| Components | `src/components/` | Button, Field, Surface, TreatedImage, Pagination, Breadcrumbs, Header, Footer, EmptyState — one tree each, twelve layouts via `data-*` attributes |
| Sections | `src/sections/` | **The complete §5 catalog — 32 section components, 294 variants, all 25 categories**: Hero, About, Services, Gallery, Portfolio, Shop catalog, Product detail, Cart, Checkout, Order confirmation, Newsletter (app:email), Team + member profile, Forms (app:forms), FAQ, Contact, Jobs board + job post (app:jobs), Pricing, Testimonials (hybrid), Stats band, Logo strip, CTA banner, Blog list + post (app:blog), Booking (app:bookings), and the utility set (404, search results, legal pages, POPIA consent, announcement bar, mobile nav) |
| Styles | `src/styles/` | One file per token category + one per section domain; language feel comes from CSS vars, per-language overrides from `[data-language]` |
| Playground | `src/demo/` | Registry-driven (`demo/registry.tsx`): every category renders with live SA demo content and app bindings; onboarding steps 1–2 pick the language and styles (only what the language enables) |

## Status

**The full section catalog is built and verified**: 32 section components, 294 variants, 588 SSR combos (every variant × Aurora + Monolith) pass the smoke test; strict `tsc` and the production build are green. The comparison history lives in `docs/COMPARISON.md`.

## Commands

```bash
npm install
npm run typecheck   # strict tsc, no emit
npm run smoke       # SSR-renders the playground + all 12 languages, fails on any gap
npm run dev         # vite playground
npm run build       # typecheck + production build
```

## Rules the code enforces

- **Locked layout (§7.A):** sections may be reordered, duplicated, hidden, deleted — never re-arranged internally. Variants are catalog IDs; content keys are the only editable surface.
- **Language-first validation (§8.1):** `resolveSiteSystem` clamps every change to what the active language enables; a language switch keeps only still-enabled choices.
- **Copy in the editor, records in the app (§7.C/§8.4):** sections receive `content` (editor copy) plus a `CollectionBinding` (app records); empty app-bound sections deep-link to the owning app.
- **Permanent IDs (R23):** `catalog.ts` carries compile-time guards — a missing style ID fails the build.
