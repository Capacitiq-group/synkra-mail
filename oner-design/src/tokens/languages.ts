import type {
  BreadcrumbStyleId, ButtonStyleId, CategoryKey, FieldStyleId, FooterStyleId,
  HeaderStyleId, ImageStyleId, LanguageId, PaginationStyleId, SiteSystem,
  SurfaceStyleId,
} from './types';
import {
  BREADCRUMB_STYLE_IDS, BUTTON_STYLE_IDS, FIELD_STYLE_IDS, FONT_PAIRING_IDS,
  FOOTER_STYLE_IDS, HEADER_STYLE_IDS, IMAGE_STYLE_IDS, PAGINATION_STYLE_IDS,
  PALETTE_SEED_IDS, SURFACE_STYLE_IDS,
} from './catalog';

/**
 * §3 + §8.2 — a design language is a token bundle plus a tag over the catalog.
 * `defaults` seeds the onboarding flow (step 1 → 2); `enables` is the subset of
 * the global style catalog the language can actually skin — styles it cannot
 * skin are simply excluded, never half-rendered (§3).
 */
export interface LanguageBundle {
  readonly id: LanguageId;
  readonly label: string;
  /** Feel summary shown in the onboarding picker. */
  readonly feel: string;
  readonly defaults: Omit<SiteSystem, 'language'>;
  /** Which of the twelve global styles each token category keeps enabled. */
  readonly enables: {
    button: readonly ButtonStyleId[];
    pagination: readonly PaginationStyleId[];
    breadcrumb: readonly BreadcrumbStyleId[];
    header: readonly HeaderStyleId[];
    footer: readonly FooterStyleId[];
    card: readonly SurfaceStyleId[];
    field: readonly FieldStyleId[];
    image: readonly ImageStyleId[];
  };
}

/** Radius scale, borders, shadows, blur and nav typography the root emits as CSS vars. */
export interface LanguageFeel {
  readonly radius: { sm: string; md: string; lg: string; xl: string };
  readonly border: string;
  readonly shadow1: string;
  readonly shadow2: string;
  /** Backdrop blur used by glass styles; 0 for languages without glass. */
  readonly blur: string;
  readonly navTransform: string;
  readonly navTracking: string;
}

const ALL_FONTS = FONT_PAIRING_IDS;
const ALL_PALETTES = PALETTE_SEED_IDS;

/* Shorthands — every language enables every seed and pairing; languages
 * re-tune the seeds rather than exclude them (§3). */
const F = ALL_FONTS;
const P = ALL_PALETTES;

export const LANGUAGES: Record<LanguageId, LanguageBundle> = {
  aurora: {
    id: 'aurora', label: 'Aurora', feel: 'Glass, blur, luminous depth, soft gradients',
    defaults: {
      palette: 'indigo', fonts: 'spacegrotesk-inter',
      button: 'btn.glass', pagination: 'pag.pill-tabs', breadcrumb: 'bc.glass',
      header: 'hd.glass', footer: 'ft.split', card: 'sf.glass', field: 'fl.glass', image: 'im.rounded',
    },
    enables: {
      button: ['btn.pill', 'btn.rounded', 'btn.outline', 'btn.ghost', 'btn.glass', 'btn.gradient', 'btn.elevated', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.dots-counter', 'pag.load-more', 'pag.infinite', 'pag.pill-tabs', 'pag.minimal-arrows', 'pag.progress', 'pag.numbered-chips'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.stacked', 'bc.glass'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.mega', 'hd.transparent', 'hd.glass', 'hd.announce', 'hd.two-tier'],
      footer: ['ft.simple', 'ft.columns', 'ft.newsletter', 'ft.contact', 'ft.centered-min', 'ft.social', 'ft.split', 'ft.tiles', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.soft', 'sf.elevated', 'sf.glass', 'sf.image-top', 'sf.overlay', 'sf.bento', 'sf.gradient-edge', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.rounded-lg', 'fl.glass', 'fl.floating-label', 'fl.minimal', 'fl.pill', 'fl.segmented', 'fl.card'],
      image: ['im.rounded', 'im.circle', 'im.arch', 'im.blob', 'im.duotone', 'im.grayscale-hover', 'im.shadow', 'im.polaroid', 'im.collage', 'im.fullbleed'],
    },
  },

  monolith: {
    id: 'monolith', label: 'Monolith', feel: 'Brutalist, sharp edges, thick borders, high contrast',
    defaults: {
      palette: 'monochrome', fonts: 'oswald-roboto',
      button: 'btn.neubrutal', pagination: 'pag.numbered-chips', breadcrumb: 'bc.bordered',
      header: 'hd.classic', footer: 'ft.bigtype', card: 'sf.neubrutal', field: 'fl.sharp', image: 'im.square',
    },
    enables: {
      button: ['btn.rounded', 'btn.sharp', 'btn.outline', 'btn.ghost', 'btn.elevated', 'btn.neubrutal', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.load-more', 'pag.chunk', 'pag.minimal-arrows', 'pag.numbered-chips', 'pag.cursor-blocks'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.icon-home', 'bc.back-only', 'bc.stacked', 'bc.bordered'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.mega', 'hd.sidebar', 'hd.announce', 'hd.two-tier', 'hd.appbar'],
      footer: ['ft.simple', 'ft.columns', 'ft.contact', 'ft.sitemap', 'ft.social', 'ft.split', 'ft.tiles', 'ft.legal', 'ft.bigtype', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.image-top', 'sf.overlay', 'sf.neubrutal', 'sf.divided', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.boxed-label', 'fl.minimal', 'fl.sharp', 'fl.segmented'],
      image: ['im.square', 'im.grayscale-hover', 'im.border', 'im.collage', 'im.fullbleed'],
    },
  },

  softline: {
    id: 'softline', label: 'Softline', feel: 'Rounded, friendly, pastel and airy',
    defaults: {
      palette: 'pastel-pop', fonts: 'poppins-poppins',
      button: 'btn.pill', pagination: 'pag.dots-counter', breadcrumb: 'bc.chips',
      header: 'hd.centered', footer: 'ft.centered-min', card: 'sf.soft', field: 'fl.rounded-lg', image: 'im.circle',
    },
    enables: {
      button: ['btn.pill', 'btn.rounded', 'btn.outline', 'btn.ghost', 'btn.elevated', 'btn.gradient', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.dots-counter', 'pag.load-more', 'pag.infinite', 'pag.pill-tabs', 'pag.minimal-arrows', 'pag.numbered-chips'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.stacked'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.mega', 'hd.sidebar', 'hd.announce', 'hd.two-tier'],
      footer: ['ft.simple', 'ft.columns', 'ft.newsletter', 'ft.contact', 'ft.centered-min', 'ft.social', 'ft.split', 'ft.tiles', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.soft', 'sf.elevated', 'sf.image-top', 'sf.overlay', 'sf.bento', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.rounded-lg', 'fl.boxed-label', 'fl.floating-label', 'fl.minimal', 'fl.pill', 'fl.card'],
      image: ['im.rounded', 'im.circle', 'im.arch', 'im.blob', 'im.grayscale-hover', 'im.shadow', 'im.polaroid', 'im.collage'],
    },
  },

  editorial: {
    id: 'editorial', label: 'Editorial', feel: 'Magazine serif, rules and columns, hairline precision',
    defaults: {
      palette: 'monochrome', fonts: 'playfair-inter',
      button: 'btn.outline', pagination: 'pag.cursor-blocks', breadcrumb: 'bc.slash',
      header: 'hd.centered', footer: 'ft.columns', card: 'sf.outlined', field: 'fl.underline', image: 'im.border',
    },
    enables: {
      button: ['btn.rounded', 'btn.sharp', 'btn.outline', 'btn.ghost', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.load-more', 'pag.chunk', 'pag.minimal-arrows', 'pag.progress', 'pag.numbered-chips', 'pag.cursor-blocks'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.stacked', 'bc.bordered'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.mega', 'hd.sidebar', 'hd.announce', 'hd.two-tier'],
      footer: ['ft.simple', 'ft.columns', 'ft.contact', 'ft.sitemap', 'ft.centered-min', 'ft.social', 'ft.split', 'ft.legal', 'ft.bigtype', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.image-top', 'sf.overlay', 'sf.divided', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.underline', 'fl.rounded-lg', 'fl.boxed-label', 'fl.floating-label', 'fl.minimal', 'fl.segmented', 'fl.card'],
      image: ['im.square', 'im.rounded', 'im.grayscale-hover', 'im.border', 'im.polaroid', 'im.collage'],
    },
  },

  terminal: {
    id: 'terminal', label: 'Terminal', feel: 'Dark-first, monospace accents, glow on the dark',
    defaults: {
      palette: 'gold-on-ink', fonts: 'jetbrains-inter',
      button: 'btn.sharp', pagination: 'pag.minimal-arrows', breadcrumb: 'bc.slash',
      header: 'hd.appbar', footer: 'ft.compact', card: 'sf.outlined', field: 'fl.minimal', image: 'im.square',
    },
    enables: {
      button: ['btn.sharp', 'btn.outline', 'btn.ghost', 'btn.gradient', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.load-more', 'pag.chunk', 'pag.minimal-arrows', 'pag.progress', 'pag.cursor-blocks'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.bordered'],
      header: ['hd.classic', 'hd.split', 'hd.icon-only', 'hd.sidebar', 'hd.transparent', 'hd.announce', 'hd.two-tier', 'hd.appbar'],
      footer: ['ft.simple', 'ft.columns', 'ft.contact', 'ft.sitemap', 'ft.social', 'ft.split', 'ft.legal', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.image-top', 'sf.overlay', 'sf.divided', 'sf.gradient-edge', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.underline', 'fl.boxed-label', 'fl.minimal', 'fl.sharp', 'fl.segmented'],
      image: ['im.square', 'im.duotone', 'im.grayscale-hover', 'im.border', 'im.collage', 'im.fullbleed'],
    },
  },

  canvas: {
    id: 'canvas', label: 'Canvas', feel: 'Swiss minimal, whitespace-driven, hairlines only',
    defaults: {
      palette: 'city-slate', fonts: 'montserrat-opensans',
      button: 'btn.outline', pagination: 'pag.numbers', breadcrumb: 'bc.dot',
      header: 'hd.classic', footer: 'ft.centered-min', card: 'sf.divided', field: 'fl.outline', image: 'im.square',
    },
    enables: {
      button: ['btn.rounded', 'btn.sharp', 'btn.outline', 'btn.ghost', 'btn.elevated', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.load-more', 'pag.chunk', 'pag.pill-tabs', 'pag.minimal-arrows', 'pag.progress', 'pag.numbered-chips'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.stacked', 'bc.bordered'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.mega', 'hd.sidebar', 'hd.two-tier', 'hd.appbar'],
      footer: ['ft.simple', 'ft.columns', 'ft.contact', 'ft.sitemap', 'ft.centered-min', 'ft.social', 'ft.split', 'ft.legal', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.soft', 'sf.image-top', 'sf.divided', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.underline', 'fl.boxed-label', 'fl.floating-label', 'fl.minimal', 'fl.sharp', 'fl.segmented'],
      image: ['im.square', 'im.rounded', 'im.grayscale-hover', 'im.border', 'im.collage', 'im.fullbleed'],
    },
  },

  bento: {
    id: 'bento', label: 'Bento', feel: 'Tiled grids, friendly grotesque, subtle depth',
    defaults: {
      palette: 'ocean', fonts: 'sora-manrope',
      button: 'btn.rounded', pagination: 'pag.numbered-chips', breadcrumb: 'bc.chips',
      header: 'hd.split', footer: 'ft.tiles', card: 'sf.bento', field: 'fl.filled', image: 'im.rounded',
    },
    enables: {
      button: ['btn.pill', 'btn.rounded', 'btn.outline', 'btn.ghost', 'btn.elevated', 'btn.gradient', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.dots-counter', 'pag.load-more', 'pag.infinite', 'pag.chunk', 'pag.pill-tabs', 'pag.numbered-chips'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.stacked'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.mega', 'hd.sidebar', 'hd.announce', 'hd.two-tier', 'hd.appbar'],
      footer: ['ft.simple', 'ft.columns', 'ft.newsletter', 'ft.contact', 'ft.sitemap', 'ft.social', 'ft.split', 'ft.tiles', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.soft', 'sf.elevated', 'sf.image-top', 'sf.overlay', 'sf.bento', 'sf.divided', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.underline', 'fl.rounded-lg', 'fl.boxed-label', 'fl.floating-label', 'fl.minimal', 'fl.segmented', 'fl.card'],
      image: ['im.square', 'im.rounded', 'im.arch', 'im.blob', 'im.grayscale-hover', 'im.shadow', 'im.collage', 'im.fullbleed'],
    },
  },

  verve: {
    id: 'verve', label: 'Verve', feel: 'Bold color blocks, oversized type, pure energy',
    defaults: {
      palette: 'sunset', fonts: 'oswald-roboto',
      button: 'btn.gradient', pagination: 'pag.progress', breadcrumb: 'bc.arrow',
      header: 'hd.transparent', footer: 'ft.split', card: 'sf.accent-bar', field: 'fl.boxed-label', image: 'im.fullbleed',
    },
    enables: {
      button: ['btn.pill', 'btn.rounded', 'btn.sharp', 'btn.outline', 'btn.ghost', 'btn.gradient', 'btn.elevated', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers-arrows', 'pag.dots', 'pag.dots-counter', 'pag.load-more', 'pag.infinite', 'pag.chunk', 'pag.pill-tabs', 'pag.minimal-arrows', 'pag.progress', 'pag.numbered-chips'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline', 'bc.icon-home', 'bc.back-only'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.transparent', 'hd.announce', 'hd.two-tier', 'hd.appbar'],
      footer: ['ft.simple', 'ft.columns', 'ft.newsletter', 'ft.contact', 'ft.social', 'ft.split', 'ft.tiles', 'ft.legal', 'ft.bigtype', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.soft', 'sf.image-top', 'sf.overlay', 'sf.bento', 'sf.gradient-edge', 'sf.divided', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.rounded-lg', 'fl.boxed-label', 'fl.floating-label', 'fl.minimal', 'fl.pill', 'fl.segmented'],
      image: ['im.square', 'im.rounded', 'im.circle', 'im.duotone', 'im.grayscale-hover', 'im.polaroid', 'im.collage', 'im.fullbleed'],
    },
  },

  atlas: {
    id: 'atlas', label: 'Atlas', feel: 'Earthy, organic shapes, artisan warmth',
    defaults: {
      palette: 'savanna', fonts: 'fraunces-worksans',
      button: 'btn.rounded', pagination: 'pag.load-more', breadcrumb: 'bc.chevron',
      header: 'hd.stacked', footer: 'ft.split', card: 'sf.soft', field: 'fl.filled', image: 'im.blob',
    },
    enables: {
      button: ['btn.pill', 'btn.rounded', 'btn.outline', 'btn.ghost', 'btn.elevated', 'btn.gradient', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.dots-counter', 'pag.load-more', 'pag.infinite', 'pag.chunk', 'pag.pill-tabs', 'pag.minimal-arrows', 'pag.numbered-chips'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.stacked'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.mega', 'hd.sidebar', 'hd.announce', 'hd.two-tier'],
      footer: ['ft.simple', 'ft.columns', 'ft.newsletter', 'ft.contact', 'ft.centered-min', 'ft.social', 'ft.split', 'ft.tiles', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.soft', 'sf.elevated', 'sf.image-top', 'sf.overlay', 'sf.bento', 'sf.gradient-edge', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.underline', 'fl.rounded-lg', 'fl.boxed-label', 'fl.floating-label', 'fl.minimal', 'fl.pill', 'fl.card'],
      image: ['im.rounded', 'im.circle', 'im.arch', 'im.blob', 'im.duotone', 'im.grayscale-hover', 'im.shadow', 'im.polaroid', 'im.collage'],
    },
  },

  nordic: {
    id: 'nordic', label: 'Nordic', feel: 'Muted, understated premium, calm and matte',
    defaults: {
      palette: 'fynbos', fonts: 'sora-manrope',
      button: 'btn.ghost', pagination: 'pag.dots', breadcrumb: 'bc.slash',
      header: 'hd.centered', footer: 'ft.centered-min', card: 'sf.soft', field: 'fl.minimal', image: 'im.rounded',
    },
    enables: {
      button: ['btn.pill', 'btn.rounded', 'btn.outline', 'btn.ghost', 'btn.elevated', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.dots-counter', 'pag.load-more', 'pag.pill-tabs', 'pag.minimal-arrows', 'pag.progress', 'pag.numbered-chips'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.stacked'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.sidebar', 'hd.transparent', 'hd.announce', 'hd.two-tier'],
      footer: ['ft.simple', 'ft.columns', 'ft.contact', 'ft.centered-min', 'ft.social', 'ft.split', 'ft.legal', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.soft', 'sf.elevated', 'sf.image-top', 'sf.bento', 'sf.divided'],
      field: ['fl.outline', 'fl.filled', 'fl.underline', 'fl.rounded-lg', 'fl.floating-label', 'fl.minimal', 'fl.pill', 'fl.segmented'],
      image: ['im.square', 'im.rounded', 'im.circle', 'im.grayscale-hover', 'im.shadow', 'im.border', 'im.collage'],
    },
  },

  metro: {
    id: 'metro', label: 'Metro', feel: 'Dense, utilitarian, corporate grid, rules over shadows',
    defaults: {
      palette: 'city-slate', fonts: 'merriweather-sourcesans',
      button: 'btn.sharp', pagination: 'pag.chunk', breadcrumb: 'bc.chevron',
      header: 'hd.two-tier', footer: 'ft.columns', card: 'sf.outlined', field: 'fl.outline', image: 'im.border',
    },
    enables: {
      button: ['btn.rounded', 'btn.sharp', 'btn.outline', 'btn.ghost', 'btn.elevated', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.load-more', 'pag.chunk', 'pag.minimal-arrows', 'pag.progress', 'pag.numbered-chips', 'pag.cursor-blocks'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.stacked', 'bc.bordered'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.icon-only', 'hd.mega', 'hd.sidebar', 'hd.announce', 'hd.two-tier', 'hd.appbar'],
      footer: ['ft.simple', 'ft.columns', 'ft.contact', 'ft.sitemap', 'ft.social', 'ft.split', 'ft.legal', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.soft', 'sf.image-top', 'sf.overlay', 'sf.divided', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.underline', 'fl.boxed-label', 'fl.floating-label', 'fl.minimal', 'fl.sharp', 'fl.segmented'],
      image: ['im.square', 'im.rounded', 'im.duotone', 'im.grayscale-hover', 'im.shadow', 'im.border', 'im.collage', 'im.fullbleed'],
    },
  },

  halo: {
    id: 'halo', label: 'Halo', feel: 'Elegant thin lines, luxury, sparkle and space',
    defaults: {
      palette: 'gold-on-ink', fonts: 'baskerville-ptsans',
      button: 'btn.outline', pagination: 'pag.minimal-arrows', breadcrumb: 'bc.underline',
      header: 'hd.transparent', footer: 'ft.centered-min', card: 'sf.soft', field: 'fl.floating-label', image: 'im.arch',
    },
    enables: {
      button: ['btn.pill', 'btn.rounded', 'btn.outline', 'btn.ghost', 'btn.glass', 'btn.elevated', 'btn.text', 'btn.icon-lead', 'btn.block'],
      pagination: ['pag.numbers', 'pag.numbers-arrows', 'pag.dots', 'pag.dots-counter', 'pag.load-more', 'pag.pill-tabs', 'pag.minimal-arrows', 'pag.progress'],
      breadcrumb: ['bc.slash', 'bc.chevron', 'bc.dot', 'bc.arrow', 'bc.chips', 'bc.underline', 'bc.icon-home', 'bc.back-only', 'bc.glass'],
      header: ['hd.classic', 'hd.centered', 'hd.split', 'hd.stacked', 'hd.transparent', 'hd.glass', 'hd.announce', 'hd.two-tier'],
      footer: ['ft.simple', 'ft.columns', 'ft.newsletter', 'ft.contact', 'ft.centered-min', 'ft.social', 'ft.split', 'ft.legal', 'ft.compact'],
      card: ['sf.flat', 'sf.outlined', 'sf.soft', 'sf.elevated', 'sf.glass', 'sf.image-top', 'sf.overlay', 'sf.gradient-edge', 'sf.accent-bar'],
      field: ['fl.outline', 'fl.filled', 'fl.underline', 'fl.rounded-lg', 'fl.glass', 'fl.floating-label', 'fl.minimal', 'fl.pill', 'fl.card'],
      image: ['im.rounded', 'im.circle', 'im.arch', 'im.blob', 'im.grayscale-hover', 'im.shadow', 'im.border', 'im.polaroid'],
    },
  },
};

export const LANGUAGE_LIST: readonly { id: LanguageId; label: string; feel: string }[] =
  Object.values(LANGUAGES).map((l) => ({ id: l.id, label: l.label, feel: l.feel }));

/** Feel-driven CSS var values the root element emits (radius, borders, shadows, blur, nav type). */
export const LANGUAGE_FEELS: Record<LanguageId, LanguageFeel> = {
  aurora:    { radius: { sm: '12px', md: '18px', lg: '24px', xl: '32px' }, border: '1px', shadow1: '0 1px 2px rgba(27,27,51,.08)', shadow2: '0 12px 32px rgba(27,27,51,.16)', blur: '16px', navTransform: 'none', navTracking: '0em' },
  monolith:  { radius: { sm: '0px', md: '0px', lg: '0px', xl: '0px' }, border: '2px', shadow1: '3px 3px 0 var(--c-text)', shadow2: '6px 6px 0 var(--c-text)', blur: '0px', navTransform: 'uppercase', navTracking: '.08em' },
  softline:  { radius: { sm: '14px', md: '20px', lg: '28px', xl: '36px' }, border: '1px', shadow1: '0 2px 6px rgba(42,31,61,.06)', shadow2: '0 16px 40px rgba(42,31,61,.12)', blur: '0px', navTransform: 'none', navTracking: '0em' },
  editorial: { radius: { sm: '2px', md: '4px', lg: '4px', xl: '8px' }, border: '1px', shadow1: 'none', shadow2: 'none', blur: '0px', navTransform: 'none', navTracking: '.02em' },
  terminal:  { radius: { sm: '0px', md: '0px', lg: '0px', xl: '0px' }, border: '1px', shadow1: 'none', shadow2: '0 0 24px color-mix(in srgb, var(--c-accent) 40%, transparent)', blur: '0px', navTransform: 'uppercase', navTracking: '.06em' },
  canvas:    { radius: { sm: '2px', md: '3px', lg: '4px', xl: '8px' }, border: '1px', shadow1: 'none', shadow2: 'none', blur: '0px', navTransform: 'none', navTracking: '.04em' },
  bento:     { radius: { sm: '10px', md: '14px', lg: '20px', xl: '28px' }, border: '1px', shadow1: '0 1px 3px rgba(11,34,51,.06)', shadow2: '0 10px 24px rgba(11,34,51,.10)', blur: '0px', navTransform: 'none', navTracking: '0em' },
  verve:     { radius: { sm: '0px', md: '6px', lg: '10px', xl: '14px' }, border: '2px', shadow1: 'none', shadow2: 'none', blur: '0px', navTransform: 'uppercase', navTracking: '.08em' },
  atlas:     { radius: { sm: '8px', md: '14px', lg: '26px', xl: '40px' }, border: '1px', shadow1: '0 2px 6px rgba(43,33,26,.08)', shadow2: '0 14px 30px rgba(43,33,26,.16)', blur: '0px', navTransform: 'none', navTracking: '0em' },
  nordic:    { radius: { sm: '4px', md: '6px', lg: '10px', xl: '16px' }, border: '1px', shadow1: '0 1px 4px rgba(20,37,28,.06)', shadow2: '0 10px 28px rgba(20,37,28,.10)', blur: '0px', navTransform: 'none', navTracking: '.02em' },
  metro:     { radius: { sm: '2px', md: '4px', lg: '4px', xl: '8px' }, border: '1px', shadow1: 'none', shadow2: 'none', blur: '0px', navTransform: 'none', navTracking: '0em' },
  halo:      { radius: { sm: '2px', md: '8px', lg: '24px', xl: '36px' }, border: '1px', shadow1: '0 1px 2px rgba(14,14,16,.06)', shadow2: '0 8px 24px rgba(14,14,16,.10)', blur: '10px', navTransform: 'uppercase', navTracking: '.14em' },
};

const CATEGORY_IDS = {
  button: BUTTON_STYLE_IDS,
  pagination: PAGINATION_STYLE_IDS,
  breadcrumb: BREADCRUMB_STYLE_IDS,
  header: HEADER_STYLE_IDS,
  footer: FOOTER_STYLE_IDS,
  card: SURFACE_STYLE_IDS,
  field: FIELD_STYLE_IDS,
  image: IMAGE_STYLE_IDS,
  fonts: F,
  palette: P,
} as const;

/**
 * §3 — the styles a language offers for a category: everything it can skin.
 * Fonts and palettes are never excluded; languages re-tune seeds instead.
 */
export function enabledStyles(language: LanguageId, category: CategoryKey): readonly string[] {
  const bundle = LANGUAGES[language];
  if (category === 'fonts') return F;
  if (category === 'palette') return P;
  return bundle.enables[category] ?? CATEGORY_IDS[category];
}
