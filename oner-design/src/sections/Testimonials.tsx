import type { CollectionBinding } from '../contracts/binding';
import { boundRecords } from '../contracts/binding';
import type { TestimonialRecord } from '../contracts/records';
import { EmptyState } from '../components/EmptyState';
import { TreatedImage } from '../components/TreatedImage';
import { Surface } from '../components/Surface';

export type TestimonialsVariant =
  | 'ts.grid-cards' | 'ts.slider' | 'ts.featured-quote' | 'ts.video-walls' | 'ts.rating-summary'
  | 'ts.logo-quotes' | 'ts.masonry' | 'ts.wall-of-love' | 'ts.case-stat' | 'ts.glass-cards'
  | 'ts.rotating-spotlight' | 'ts.review-feed';

export const TESTIMONIALS_VARIANTS: readonly TestimonialsVariant[] = [
  'ts.grid-cards', 'ts.slider', 'ts.featured-quote', 'ts.video-walls', 'ts.rating-summary',
  'ts.logo-quotes', 'ts.masonry', 'ts.wall-of-love', 'ts.case-stat', 'ts.glass-cards',
  'ts.rotating-spotlight', 'ts.review-feed',
];

export interface TestimonialsContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
  /** Average + breakdown for ts.rating-summary (live numbers come from Shop). */
  averageRating?: number;
  ratingCount?: number;
  /** Result stats paired with quotes (ts.case-stat). */
  stats?: { value: string; label: string }[];
}

export interface TestimonialsProps {
  variant: TestimonialsVariant;
  content: TestimonialsContent;
  /** hybrid — curated editor quotes or the live Shop review feed (§5.19). */
  binding: CollectionBinding<TestimonialRecord>;
}

const Stars = ({ n }: { n: number }) => (
  <span className="ts__stars" aria-label={`Rated ${n} out of 5`}>{'★'.repeat(n)}{'☆'.repeat(5 - n)}</span>
);

export function Testimonials({ variant, content, binding }: TestimonialsProps) {
  const items = boundRecords(binding);
  const empty = binding.status !== 'ready' || items.length === 0;

  const head = (
    <header className="ts__head">
      {content.eyebrow && <p className="ts__eyebrow">{content.eyebrow}</p>}
      <h2>{content.heading}</h2>
      {content.intro && <p className="ts__intro">{content.intro}</p>}
    </header>
  );

  const quote = (t: TestimonialRecord) => (
    <>
      <Stars n={t.rating} />
      <blockquote>{t.quote}</blockquote>
      <footer>
        {t.avatar && <TreatedImage src={t.avatar.src} alt={t.avatar.alt ?? t.author} styleId="im.circle" ratio="1 / 1" />}
        <div><strong>{t.author}</strong>{t.role && <span className="ts__role">{t.role}</span>}</div>
      </footer>
    </>
  );

  return (
    <section className="sec ts" data-ts={variant}>
      <div className="sec__inner">
        {empty ? (
          <>
            {head}
            <EmptyState
              title="No reviews yet"
              body="Collect your first review after your next sale — or add curated quotes here."
              deepLink={binding.deepLink}
            />
          </>
        ) : (
          <>
            {head}

            {(variant === 'ts.grid-cards' || variant === 'ts.masonry' || variant === 'ts.wall-of-love' || variant === 'ts.review-feed') && (
              <div className="ts__grid" data-mode={variant}>
                {items.map((t) => (
                  <Surface key={t.id} className="ts__card">{quote(t)}</Surface>
                ))}
              </div>
            )}

            {(variant === 'ts.slider' || variant === 'ts.rotating-spotlight') && (
              <div className="ts__spotlight" data-mode={variant}>
                {items.slice(0, 3).map((t, i) => (
                  <figure key={t.id} className="ts__slide" data-current={i === 0 || undefined}>{quote(t)}</figure>
                ))}
              </div>
            )}

            {variant === 'ts.featured-quote' && items[0] && (
              <figure className="ts__featured">{quote(items[0])}</figure>
            )}

            {variant === 'ts.video-walls' && (
              <div className="ts__grid" data-mode="video">
                {items.map((t) => (
                  <figure key={t.id} className="ts__video">
                    {t.video
                      ? <video src={t.video.src} controls preload="none" aria-label={`Video review by ${t.author}`} />
                      : t.avatar && <TreatedImage src={t.avatar.src} alt={t.avatar.alt ?? t.author} ratio="4 / 3" />}
                    <figcaption><Stars n={t.rating} /><strong>{t.author}</strong></figcaption>
                  </figure>
                ))}
              </div>
            )}

            {variant === 'ts.rating-summary' && (
              <div className="ts__summary">
                <div className="ts__average">
                  <p className="ts__avg-number">{(content.averageRating ?? 4.8).toFixed(1)}</p>
                  <Stars n={Math.round(content.averageRating ?? 5)} />
                  <p>{content.ratingCount ?? items.length} reviews</p>
                </div>
                <div className="ts__grid" data-mode="grid-3">{items.slice(0, 3).map((t) => <Surface key={t.id} className="ts__card">{quote(t)}</Surface>)}</div>
              </div>
            )}

            {variant === 'ts.logo-quotes' && (
              <div className="ts__logo-quotes">
                {items.slice(0, 3).map((t) => (
                  <figure key={t.id}>{quote(t)}</figure>
                ))}
              </div>
            )}

            {variant === 'ts.case-stat' && (
              <div className="ts__case">
                <dl className="ts__stats">
                  {(content.stats ?? []).map((s) => (
                    <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>
                  ))}
                </dl>
                <div className="ts__grid" data-mode="grid-3">{items.slice(0, 3).map((t) => <Surface key={t.id} className="ts__card">{quote(t)}</Surface>)}</div>
              </div>
            )}

            {variant === 'ts.glass-cards' && (
              <div className="ts__grid" data-mode="glass">
                {items.map((t) => <Surface key={t.id} className="ts__card" styleId="sf.glass">{quote(t)}</Surface>)}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
