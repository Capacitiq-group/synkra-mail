import type { Cta, MediaRef, StatItem } from '../contracts/section';
import { Button } from '../components/Button';
import { TreatedImage } from '../components/TreatedImage';

export type HeroVariant =
  | 'hr.center' | 'hr.split-left' | 'hr.split-right' | 'hr.fullbleed' | 'hr.video' | 'hr.glass-panel'
  | 'hr.minimal' | 'hr.split-card' | 'hr.stat-strip' | 'hr.gradient' | 'hr.collage' | 'hr.search';

export interface HeroContent {
  eyebrow?: string;
  headline: string;
  subheadline?: string;
  ctas: Cta[];
  media?: MediaRef;
  video?: MediaRef;
  badges?: string[];
  stats?: StatItem[];
  gallery?: MediaRef[];
  searchPlaceholder?: string;
}

export const HERO_VARIANTS: readonly HeroVariant[] = [
  'hr.center', 'hr.split-left', 'hr.split-right', 'hr.fullbleed', 'hr.video', 'hr.glass-panel',
  'hr.minimal', 'hr.split-card', 'hr.stat-strip', 'hr.gradient', 'hr.collage', 'hr.search',
];

const BG_VARIANTS: HeroVariant[] = ['hr.fullbleed', 'hr.video', 'hr.glass-panel'];

/** §5.1 — Binding: editor. Layout locked inside each variant. */
export function Hero({ variant, content }: { variant: HeroVariant; content: HeroContent }) {
  const hasBg = BG_VARIANTS.includes(variant);

  return (
    <section className="sec hr" data-hr={variant}>
      {hasBg && (
        <div className="hr__bg">
          {variant === 'hr.video' && content.video
            ? <video src={content.video.src} autoPlay muted loop playsInline aria-label={content.video.alt} />
            : content.media && <img src={content.media.src} alt={content.media.alt} />}
          <span className="hr__scrim" aria-hidden />
        </div>
      )}

      <div className="sec__inner hr__inner">
        <div className="hr__copy">
          {content.eyebrow && <p className="hr__eyebrow">{content.eyebrow}</p>}
          <h1 className="hr__headline">{content.headline}</h1>
          {content.subheadline && <p className="hr__sub">{content.subheadline}</p>}

          {content.ctas.length > 0 && (
            <div className="hr__ctas">
              {content.ctas.map((c, i) => (
                <Button key={c.label} href={c.href} tone={i === 0 ? 'primary' : 'secondary'}>
                  {c.label}
                </Button>
              ))}
            </div>
          )}

          {content.badges?.length ? (
            <ul className="hr__badges">
              {content.badges.map((b) => <li key={b}>{b}</li>)}
            </ul>
          ) : null}

          {variant === 'hr.stat-strip' && content.stats?.length ? (
            <dl className="hr__stats">
              {content.stats.map((s) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>{s.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {variant === 'hr.search' && (
            <form className="hr__search" onSubmit={(e) => e.preventDefault()} role="search">
              <input placeholder={content.searchPlaceholder ?? 'Search products, services or posts'} aria-label="Search" />
              <Button styleId="btn.block">Search</Button>
            </form>
          )}
        </div>

        {variant === 'hr.collage' ? (
          <div className="hr__collage">
            {(content.gallery ?? []).slice(0, 3).map((g, i) => (
              <TreatedImage key={g.src} src={g.src} alt={g.alt} styleId={i === 1 ? 'im.arch' : 'im.rounded'} />
            ))}
          </div>
        ) : !hasBg && content.media ? (
          <div className="hr__media">
            <TreatedImage
              src={content.media.src}
              alt={content.media.alt}
              styleId={variant === 'hr.split-card' ? 'im.rounded' : undefined}
              ratio="4 / 3"
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}