export type LogoStripVariant =
  | 'lg.row-gray' | 'lg.marquee' | 'lg.grid-cells' | 'lg.press-quotes'
  | 'lg.partner-wall' | 'lg.badge-row';

export const LOGO_STRIP_VARIANTS: readonly LogoStripVariant[] = [
  'lg.row-gray', 'lg.marquee', 'lg.grid-cells', 'lg.press-quotes',
  'lg.partner-wall', 'lg.badge-row',
];

export interface LogoItem {
  /** Text logotype (media-library images plug in later). */
  name: string;
  quote?: string;
  /** Certification/press category for lg.badge-row / lg.press-quotes. */
  kind?: string;
}

export interface LogoStripContent {
  eyebrow?: string;
  logos: LogoItem[];
}

export interface LogoStripProps {
  variant: LogoStripVariant;
  content: LogoStripContent;
}

export function LogoStrip({ variant, content }: LogoStripProps) {
  const logos = content.logos;

  return (
    <section className="sec lg" data-lg={variant} aria-label={content.eyebrow ?? 'Trusted by'}>
      <div className="sec__inner">
        {content.eyebrow && <p className="lg__eyebrow">{content.eyebrow}</p>}

        {(variant === 'lg.row-gray' || variant === 'lg.marquee' || variant === 'lg.partner-wall') && (
          <ul className="lg__row" data-mode={variant}>
            {variant === 'lg.marquee' && [...logos, ...logos].map((l, i) => (
              <li key={`${l.name}-${i}`} aria-hidden={i >= logos.length}>{l.name}</li>
            ))}
            {variant !== 'lg.marquee' && logos.map((l) => <li key={l.name}>{l.name}</li>)}
          </ul>
        )}

        {variant === 'lg.grid-cells' && (
          <ul className="lg__grid">
            {logos.map((l) => <li key={l.name}>{l.name}</li>)}
          </ul>
        )}

        {variant === 'lg.press-quotes' && (
          <div className="lg__press">
            {logos.filter((l) => l.quote).map((l) => (
              <figure key={l.name}>
                <p className="lg__logo">{l.name}</p>
                <blockquote>{l.quote}</blockquote>
              </figure>
            ))}
          </div>
        )}

        {variant === 'lg.badge-row' && (
          <ul className="lg__badges">
            {logos.map((l) => (
              <li key={l.name}>
                <span className="lg__badge">{l.name.slice(0, 2)}</span>
                <div><strong>{l.name}</strong>{l.kind && <span className="lg__kind">{l.kind}</span>}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
