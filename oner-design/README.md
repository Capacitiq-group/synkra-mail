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
| Sections | `src/sections/` | Hero, About, Services, Gallery (first four of the 25-category catalog; each ships 12 variants) |
| Styles | `src/styles/` | One file per token category + `sections.css`; language feel comes from CSS vars, per-language overrides from `[data-language]` |
| Playground | `src/demo/App.tsx` | Onboarding steps 1–2: pick a language, pick styles (only what the language enables), switch section variants live |

## Status

Implemented: token system, theme runtime, 9 components, 4 section categories (48 variants), demo playground.

Not yet built (catalog gap, tracked in `docs/COMPARISON.md`): Portfolio, Shop catalog, Product detail, Cart, Checkout, Order confirmation, Blog, Team, Forms, FAQ, Contact, Jobs board, Job post, Pricing, Testimonials, Stats band, Logo strip, CTA banner, Booking, Utility pages.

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
