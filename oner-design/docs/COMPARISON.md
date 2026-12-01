# Version comparison — DeepSeek zip vs the Component Library Build Specification

**Date:** 2026-12-01 · **Input:** `DeepSeek-Version.zip` (34 loose files, hash names) · **Baseline:** Component Library Build Specification (v1, 2026-11-25) · **Verdict: structurally faithful to the spec, but shipped 2 modules short of compiling; both were rebuilt and the whole system now type-checks, builds, and renders all 12 languages.**

## 1. What the zip actually was

Not one file inside was named for its purpose — all 34 carry `deepseek_<type>_<date>_<hash>` names. Module paths were recovered from each file's own imports, which were unambiguous:

| Recovered module | Zip file | State in zip |
|---|---|---|
| `src/main.tsx` | `…_tsx_…_c4209b.tsx` | complete |
| `src/demo/App.tsx` | `…_c9686f.tsx` | complete; contained a stray Chinese-character artifact (fixed, §5) |
| `src/components/` (9 files: Button, Field, Surface, TreatedImage, Pagination, Breadcrumbs, Header, Footer, EmptyState) | 9 tsx files | complete |
| `src/contracts/section.ts` (§8.3) | `…_67d381.ts` | complete |
| `src/contracts/binding.ts` (§8.4) | `…_3f6909.ts` | complete |
| `src/contracts/records.ts` (§8.5) | `…_7b3b22.ts` | complete |
| `src/contracts/checkout.ts` (§8.6) | `…_5e12b5.ts` | complete |
| `src/tokens/types.ts` | `…_ddfa99.ts` | complete |
| `src/tokens/palettes.ts` (12 seeds) | `…_aba3ef.ts` | complete |
| `src/tokens/fonts.ts` (12 pairings) | `…_d14bb7.ts` | complete |
| `src/tokens/index.ts` | `…_a7ccca.ts` | complete — but imports two files that are **not in the zip** |
| `src/sections/` Hero, About, Services, Gallery | 4 tsx files | complete (4 of 25 catalog categories) |
| `src/styles/` index + tokens + 8 category styles + sections | 11 css files | complete and internally consistent (`index.css` imports exactly the other 10) |
| **`src/tokens/languages.ts`** | — | **MISSING** — imported by `tokens/index.ts` and `demo/App.tsx` |
| **`src/theme/ThemeProvider.tsx`** | — | **MISSING** — imported by all 9 components and the demo |
| **`src/tokens/catalog.ts`** (style-ID arrays) | — | **MISSING** (implied) — the unions existed with no runtime arrays |

## 2. Conformance to the spec (what DeepSeek got right)

- **§4 Global style catalog:** all 10 token categories have exactly 12 permanent IDs in `tokens/types.ts`, names matching the spec (R23 honoured: `btn.glass`, `pag.cursor-blocks`, `sf.neubrutal`, `im.polaroid`, …).
- **§4.7/4.8:** 12 font pairings and 12 palette seeds (SA-flavoured: savanna, fynbos, karoo, ubuntu), each with full token fields including scrim/glass pairs.
- **§8.1:** `defaultSiteSystem(language)` + `resolveSiteSystem(current, patch)` implement language-first validation — a patch is clamped to what the language enables, and a language switch keeps only still-enabled choices. Exactly the specified semantics.
- **§8.3:** `SectionDefinition` carries `layout: LAYOUT_LOCKED` and declared `editable` keys; `SectionInstance` has `hidden`/`locked` — the §7.A structure rules, in the type system.
- **§8.4:** `CollectionBinding` with `mode/app/collection/status/records/deepLink`; `boundRecords` returns records only when `ready`; `EmptyState` deep-links into the owning app (§2.2 step 6).
- **§8.5:** record schemas (Product, Service, TeamMember, GalleryImage, Booking) with ZAR-only currency and `formatZAR` via `Intl` `en-ZA`.
- **§8.6:** 5 checkout presets (2→5 steps) with SA delivery (courier, Pudo, collect, digital) and payment methods (card, EFT, SnapScan, PayFast, COD, invoice) and mandatory POPIA consent on every preset.
- **§5 (partial):** Hero, About, Services, Gallery each ship **12 variants** with catalog-style IDs (`hr.split-left`, `ab.values-grid`, `sv.grid-3`, `gl.masonry`) — the one-tree-twelve-layouts pattern, implemented through `data-*` attributes repositioned by CSS.
- **§3 (partially):** the CSS carries `[data-language="monolith|terminal|editorial|verve|halo|metro"]` overrides (uppercase type for Monolith/Verve, blinking cursor for Terminal, glow hover, hairline pagination for Editorial) — the right mechanism, but only 6 of 12 languages had overrides, and the base language skins were absent (§4 below).

## 3. What was missing (the zip could not even compile)

1. **`tokens/languages.ts`** — the heart of the system (§3, §8.2): 12 language bundles with defaults, per-category `enables`, and `enabledStyles()`. Every component and the demo import it transitively. **Rebuilt from the spec's Table 3-1:** feel text, radius/effects/typography signatures, per-language defaults (e.g. Aurora → glass everything + indigo + Space Grotesk; Monolith → neubrutal + monochrome + Oswald; Terminal → dark gold-on-ink + JetBrains Mono; Halo → thin luxury + arch images), plus explicit enable lists that exclude styles a language cannot skin (glass only for Aurora/Halo; neubrutal only for Monolith; polaroid/blob/arch excluded from the sharp/technical languages).
2. **`tokens/catalog.ts`** — runtime style-ID arrays with compile-time completeness guards (`Covers<Union, Array>` — a future ID added to a union but not the array now fails `tsc`, which is how R23 drift gets prevented mechanically).
3. **`theme/ThemeProvider.tsx`** — `ThemeProvider` (editing context: `system/set/reset`, clamped through `resolveSiteSystem`), `SiteSystemRoot` (emits the full CSS custom-property set — 13 palette vars, 5 radii, borders, shadows, blur, display/body fonts, nav typography — plus the `data-language` attribute), `useSiteSystem`.
4. **Language feel skins** — the CSS files referenced `var(--blur)`, `var(--shadow-2)`, `--nav-transform` etc., but nothing supplied them per language. Now supplied by `LANGUAGE_FEELS` in `languages.ts` (Monolith: 0px radii + hard offset shadows + 2px borders; Editorial/Canvas/Metro: shadow-less hairlines; Terminal: accent glow via `color-mix`; Aurora/Halo: the only two languages with backdrop blur, matching glass being enabled only there).
5. **Project scaffold** — no `package.json`, `tsconfig`, `vite`, entry `index.html`, CI. Added, with strict TS (`noUnusedLocals`, `noUnusedParameters`) and `scripts/smoke.tsx`: an SSR test that renders the whole playground and all 12 languages and fails on any gap.

## 4. Contract defect the zip's own architecture implied (fixed)

`SiteSystemRoot` originally only read the context — rendering it without a `ThemeProvider` above it (a published site, SSR, a test) crashed every component with *"useSiteSystem must be used inside ThemeProvider"*. Caught by the smoke test on the first run. `SiteSystemRoot` now self-provides a read-only context when no editing provider sits above, while nested editing (the demo) still wires `set` through `ThemeProvider`. Published sites and the editor share one rendering path, as the spec intends.

## 5. Defects fixed in DeepSeek's own files

- `demo/App.tsx`: leaked CJK artifact in founder copy — *"priced like奢侈品"* → *"priced like luxury goods"* (content is English/SA-flavoured everywhere else).
- 9 files carried `import React` (or an unused `TreatedImage` import) under the automatic JSX runtime — removed (strict TS).
- `sections/Services.tsx`: unused `i` parameter on the card renderer — removed.

## 6. Section catalog coverage (the known gap — "the broader thing")

Built: **Hero, About, Services, Gallery** (4 of 25 categories, 48 variants).

Not yet built, in spec order: Portfolio (5.5), Shop catalog (5.6), Product detail (5.7), Cart (5.8), Checkout (5.9), Order confirmation (5.10), Team (5.12) + member profile, Forms (5.13), FAQ (5.14), Contact (5.15), Jobs board (5.16) + job post (5.17), Pricing (5.18), Testimonials (5.19), Stats band (5.20), Logo/trust strip (5.21), CTA banner (5.22), Blog list/post (5.23), Booking (5.24), Utility pages & chrome (5.25). The contracts, bindings and record schemas these need (§8.3–8.6) already exist, so each is additive: a section file + a `sections.css` block + demo content.

## 7. Relationship to synkra-mail

The zip is the **Oner site-builder front-end**, not webmail. `github.com/Capacitiq-group/synkra-mail` (Go mail platform + `web/` webmail client) was **not modified** — nothing in the zip belongs there, and mixing them would break the repo's build register discipline. This lives in its own repository, `Capacitiq-group/oner-design`, with CI (typecheck + smoke + build) on every push.

## 8. Verification performed

- `tsc --noEmit` strict: clean.
- `vite build`: 53 modules, green.
- SSR smoke: playground renders end-to-end; **all 12 languages** produce a themed root with correct vars and `data-language`.
- Headless browser: playground served from the production build, zero console errors; language switched Aurora → Monolith → Terminal live; computed styles verified (`--r-md: 0px`, button radius 0px under Monolith); screenshots reviewed.

## 9. Addendum — catalog completed (2026-12-01, same day)

The section-catalog gap from §6 is now closed. All remaining categories from §5.5–§5.25 are implemented:

- **Commerce (surface:shop / app:shop / app:portfolio):** Portfolio (pf.* 12), Shop catalog (sp.* 12), Product detail (pd.* 12), Cart (ct.* 6), Checkout (ck.* 12 — preset-mapped, POPIA consent mandatory, SA delivery + payment options), Order confirmation (oc.* 4 — WhatsApp opt-in on every variant).
- **Content (editor / app:blog / hybrid):** Team (tm.* 12), Member profile (mp.* 6), Blog list (bl.* 8) + Blog post (bp.* 8), Testimonials (ts.* 12, first-name+initial POPIA default), Stats band (st.* 6), Logo strip (lg.* 6), FAQ (fq.* 12, one shared schema).
- **Engagement:** Newsletter (ns.* 12, app:email, consent + privacy link on every variant), Forms (fm.* 12, app:forms, fields follow the field token), Contact (cn.* 12, Forms-app block embedded), Pricing (pr.* 12, ZAR conventions), CTA banner (ct.* 8, WhatsApp variant SA-native), Jobs board (jb.* 12) + Job post (jd.* 12, app:jobs), Booking (bk.* 8, app:bookings, deposit-aware).
- **Utility set (§6 additions):** 404 (nf.* 4), Search results (sr.* 6, friendly zero-state), Legal pages (lp.* 4), POPIA consent chrome (cc.* 4), Announcement bar (an.* 6), Mobile navigation (mn.* 6).

**Totals: 32 section components, 294 variants.** Demo playground is registry-driven (`demo/registry.tsx`) with live SA demo content and app bindings for every bound category. Verification: strict `tsc` clean; production build green (53→~90 modules); SSR smoke renders **588 combos — every variant under Aurora and Monolith — zero undefined/NaN, zero throws**; headless-browser check of shop/checkout/cart/consent UIs clean with no console errors. Cart `ct.*` vs CTA banner `ct.*` keep their spec variant IDs; CSS/`data-*` namespacing (`data-cart` vs `data-ctb`) resolves the spec's prefix collision.
