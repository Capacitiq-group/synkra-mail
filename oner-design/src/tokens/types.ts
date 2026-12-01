/** Permanent style IDs — never renamed (rule R23). */

export type LanguageId =
  | 'aurora' | 'monolith' | 'softline' | 'editorial' | 'terminal' | 'canvas'
  | 'bento' | 'verve' | 'atlas' | 'nordic' | 'metro' | 'halo';

export type PaletteSeedId =
  | 'savanna' | 'ocean' | 'fynbos' | 'karoo' | 'city-slate' | 'indigo'
  | 'sunset' | 'forest' | 'gold-on-ink' | 'monochrome' | 'pastel-pop' | 'ubuntu';

export type FontPairingId =
  | 'playfair-inter' | 'dmserif-dmsans' | 'spacegrotesk-inter' | 'fraunces-worksans'
  | 'poppins-poppins' | 'merriweather-sourcesans' | 'montserrat-opensans' | 'lora-lato'
  | 'oswald-roboto' | 'baskerville-ptsans' | 'sora-manrope' | 'jetbrains-inter';

export type ButtonStyleId =
  | 'btn.pill' | 'btn.rounded' | 'btn.sharp' | 'btn.outline' | 'btn.ghost' | 'btn.glass'
  | 'btn.gradient' | 'btn.elevated' | 'btn.neubrutal' | 'btn.text' | 'btn.icon-lead' | 'btn.block';

export type PaginationStyleId =
  | 'pag.numbers' | 'pag.numbers-arrows' | 'pag.dots' | 'pag.dots-counter' | 'pag.load-more'
  | 'pag.infinite' | 'pag.chunk' | 'pag.pill-tabs' | 'pag.minimal-arrows' | 'pag.progress'
  | 'pag.numbered-chips' | 'pag.cursor-blocks';

export type BreadcrumbStyleId =
  | 'bc.slash' | 'bc.chevron' | 'bc.dot' | 'bc.arrow' | 'bc.chips' | 'bc.underline'
  | 'bc.icon-home' | 'bc.back-only' | 'bc.stacked' | 'bc.bordered' | 'bc.glass' | 'bc.hidden';

export type HeaderStyleId =
  | 'hd.classic' | 'hd.centered' | 'hd.split' | 'hd.stacked' | 'hd.icon-only' | 'hd.mega'
  | 'hd.sidebar' | 'hd.transparent' | 'hd.glass' | 'hd.announce' | 'hd.two-tier' | 'hd.appbar';

export type FooterStyleId =
  | 'ft.simple' | 'ft.columns' | 'ft.newsletter' | 'ft.contact' | 'ft.sitemap' | 'ft.centered-min'
  | 'ft.social' | 'ft.split' | 'ft.tiles' | 'ft.legal' | 'ft.bigtype' | 'ft.compact';

export type SurfaceStyleId =
  | 'sf.flat' | 'sf.outlined' | 'sf.soft' | 'sf.elevated' | 'sf.glass' | 'sf.image-top'
  | 'sf.overlay' | 'sf.bento' | 'sf.neubrutal' | 'sf.gradient-edge' | 'sf.divided' | 'sf.accent-bar';

export type FieldStyleId =
  | 'fl.outline' | 'fl.filled' | 'fl.underline' | 'fl.rounded-lg' | 'fl.glass' | 'fl.boxed-label'
  | 'fl.floating-label' | 'fl.minimal' | 'fl.pill' | 'fl.sharp' | 'fl.segmented' | 'fl.card';

export type ImageStyleId =
  | 'im.square' | 'im.rounded' | 'im.circle' | 'im.arch' | 'im.blob' | 'im.duotone'
  | 'im.grayscale-hover' | 'im.shadow' | 'im.border' | 'im.polaroid' | 'im.collage' | 'im.fullbleed';

export type CategoryKey =
  | 'button' | 'pagination' | 'breadcrumb' | 'header' | 'footer'
  | 'card' | 'field' | 'image' | 'fonts' | 'palette';

/** The token contract chosen once per site (§8.1). */
export interface SiteSystem {
  language: LanguageId;
  palette: PaletteSeedId;
  fonts: FontPairingId;
  button: ButtonStyleId;
  pagination: PaginationStyleId;
  breadcrumb: BreadcrumbStyleId;
  header: HeaderStyleId;
  footer: FooterStyleId;
  card: SurfaceStyleId;
  field: FieldStyleId;
  image: ImageStyleId;
}