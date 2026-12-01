import type {
  BreadcrumbStyleId, ButtonStyleId, FieldStyleId, FontPairingId, FooterStyleId,
  HeaderStyleId, ImageStyleId, LanguageId, PaginationStyleId, PaletteSeedId,
  SurfaceStyleId,
} from './types';

/**
 * The twelve permanent style IDs per category (rule R23 — never renamed).
 * Array order is catalog order; the completeness guards at the bottom make a
 * missing ID a compile error, so the arrays can never drift from the unions.
 */

export const LANGUAGE_IDS = [
  'aurora', 'monolith', 'softline', 'editorial', 'terminal', 'canvas',
  'bento', 'verve', 'atlas', 'nordic', 'metro', 'halo',
] as const;

export const PALETTE_SEED_IDS = [
  'savanna', 'ocean', 'fynbos', 'karoo', 'city-slate', 'indigo',
  'sunset', 'forest', 'gold-on-ink', 'monochrome', 'pastel-pop', 'ubuntu',
] as const;

export const FONT_PAIRING_IDS = [
  'playfair-inter', 'dmserif-dmsans', 'spacegrotesk-inter', 'fraunces-worksans',
  'poppins-poppins', 'merriweather-sourcesans', 'montserrat-opensans', 'lora-lato',
  'oswald-roboto', 'baskerville-ptsans', 'sora-manrope', 'jetbrains-inter',
] as const;

export const BUTTON_STYLE_IDS = [
  'btn.pill', 'btn.rounded', 'btn.sharp', 'btn.outline', 'btn.ghost', 'btn.glass',
  'btn.gradient', 'btn.elevated', 'btn.neubrutal', 'btn.text', 'btn.icon-lead', 'btn.block',
] as const;

export const PAGINATION_STYLE_IDS = [
  'pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.dots-counter', 'pag.load-more',
  'pag.infinite', 'pag.chunk', 'pag.pill-tabs', 'pag.minimal-arrows', 'pag.progress',
  'pag.numbered-chips', 'pag.cursor-blocks',
] as const;

export const BREADCRUMB_STYLE_IDS = [
  'bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline',
  'bc.icon-home', 'bc.back-only', 'bc.stacked', 'bc.bordered', 'bc.glass', 'bc.hidden',
] as const;

export const HEADER_STYLE_IDS = [
  'hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.mega',
  'hd.sidebar', 'hd.transparent', 'hd.glass', 'hd.announce', 'hd.two-tier', 'hd.appbar',
] as const;

export const FOOTER_STYLE_IDS = [
  'ft.simple', 'ft.columns', 'ft.newsletter', 'ft.contact', 'ft.sitemap', 'ft.centered-min',
  'ft.social', 'ft.split', 'ft.tiles', 'ft.legal', 'ft.bigtype', 'ft.compact',
] as const;

export const SURFACE_STYLE_IDS = [
  'sf.flat', 'sf.outlined', 'sf.soft', 'sf.elevated', 'sf.glass', 'sf.image-top',
  'sf.overlay', 'sf.bento', 'sf.neubrutal', 'sf.gradient-edge', 'sf.divided', 'sf.accent-bar',
] as const;

export const FIELD_STYLE_IDS = [
  'fl.outline', 'fl.filled', 'fl.underline', 'fl.rounded-lg', 'fl.glass', 'fl.boxed-label',
  'fl.floating-label', 'fl.minimal', 'fl.pill', 'fl.sharp', 'fl.segmented', 'fl.card',
] as const;

export const IMAGE_STYLE_IDS = [
  'im.square', 'im.rounded', 'im.circle', 'im.arch', 'im.blob', 'im.duotone',
  'im.grayscale-hover', 'im.shadow', 'im.border', 'im.polaroid', 'im.collage', 'im.fullbleed',
] as const;

/* ---- compile-time completeness guards: an array missing a union member fails to build ---- */
type Covers<U extends string, T extends readonly U[]> = Exclude<U, T[number]> extends never ? true : ['missing', Exclude<U, T[number]>];
const g1: Covers<LanguageId, typeof LANGUAGE_IDS> = true;
const g2: Covers<PaletteSeedId, typeof PALETTE_SEED_IDS> = true;
const g3: Covers<FontPairingId, typeof FONT_PAIRING_IDS> = true;
const g4: Covers<ButtonStyleId, typeof BUTTON_STYLE_IDS> = true;
const g5: Covers<PaginationStyleId, typeof PAGINATION_STYLE_IDS> = true;
const g6: Covers<BreadcrumbStyleId, typeof BREADCRUMB_STYLE_IDS> = true;
const g7: Covers<HeaderStyleId, typeof HEADER_STYLE_IDS> = true;
const g8: Covers<FooterStyleId, typeof FOOTER_STYLE_IDS> = true;
const g9: Covers<SurfaceStyleId, typeof SURFACE_STYLE_IDS> = true;
const g10: Covers<FieldStyleId, typeof FIELD_STYLE_IDS> = true;
const g11: Covers<ImageStyleId, typeof IMAGE_STYLE_IDS> = true;
export const _catalogComplete = [g1, g2, g3, g4, g5, g6, g7, g8, g9, g10, g11] as const;
