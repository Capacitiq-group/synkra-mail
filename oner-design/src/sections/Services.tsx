import type { CollectionBinding } from '../contracts/binding';
import { boundRecords } from '../contracts/binding';
import type { ServiceRecord } from '../contracts/records';
import { formatZAR } from '../contracts/records';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { TreatedImage } from '../components/TreatedImage';
import { Surface } from '../components/Surface';

export type ServicesVariant =
  | 'sv.grid-3' | 'sv.list-detailed' | 'sv.split-alternate' | 'sv.pricing-hint' | 'sv.tabs'
  | 'sv.accordion' | 'sv.process' | 'sv.columns-mag' | 'sv.cards-overlay' | 'sv.compact-table'
  | 'sv.bookable' | 'sv.quotes';

export const SERVICES_VARIANTS: readonly ServicesVariant[] = [
  'sv.grid-3', 'sv.list-detailed', 'sv.split-alternate', 'sv.pricing-hint', 'sv.tabs',
  'sv.accordion', 'sv.process', 'sv.columns-mag', 'sv.cards-overlay', 'sv.compact-table',
  'sv.bookable', 'sv.quotes',
];

export interface ServicesContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
  steps?: { title: string; body: string }[];
}

export interface ServicesProps {
  variant: ServicesVariant;
  content: ServicesContent;
  /** Hybrid binding: editor copy, or live service products from Shop (§5.3). */
  binding: CollectionBinding<ServiceRecord>;
}

const price = (s: ServiceRecord) =>
  s.fromPriceCents != null ? `From ${formatZAR(s.fromPriceCents)}` : 'POA';

export function Services({ variant, content, binding }: ServicesProps) {
  const services = boundRecords(binding);

  const card = (s: ServiceRecord) => (
    <Surface key={s.id} className="sv__card" styleId={variant === 'sv.cards-overlay' ? 'sf.overlay' : undefined}
      image={s.image}>
      <span className="sv__icon" aria-hidden>{s.icon ?? '◆'}</span>
      <h3>{s.title}</h3>
      {s.description && <p>{s.description}</p>}
      <div className="sv__meta">
        {s.fromPriceCents != null && <span className="sv__price">{price(s)}</span>}
        {s.bookable && <Button styleId="btn.icon-lead" href={`/book/${s.id}`}>Book</Button>}
        {s.quoteOnly && <Button tone="secondary" href={`/quote/${s.id}`}>Request a quote</Button>}
      </div>
    </Surface>
  );

  const empty = binding.status !== 'ready' || services.length === 0;

  return (
    <section className="sec sv" data-sv={variant}>
      <div className="sec__inner">
        <header className="sv__head">
          {content.eyebrow && <p className="sv__eyebrow">{content.eyebrow}</p>}
          <h2>{content.heading}</h2>
          {content.intro && <p className="sv__intro">{content.intro}</p>}
        </header>

        {empty && (binding.mode === 'app' || binding.mode === 'hybrid') ? (
          <EmptyState
            title="No services yet"
            body="Add your services in the Shop app and they will appear here automatically."
            deepLink={binding.deepLink}
          />
        ) : (
          <>
            {variant === 'sv.list-detailed' && (
              <ol className="sv__list">
                {services.map((s, i) => (
                  <li key={s.id}>
                    <span className="sv__num">{String(i + 1).padStart(2, '0')}</span>
                    <div><h3>{s.title}</h3><p>{s.description}</p></div>
                    <span className="sv__price">{price(s)}</span>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'sv.split-alternate' && (
              <div className="sv__alternate">
                {services.map((s, i) => (
                  <div key={s.id} className="sv__alt-row" data-flip={i % 2 === 1}>
                    {s.image && <TreatedImage src={s.image.src} alt={s.image.alt} ratio="4 / 3" />}
                    <div><h3>{s.title}</h3><p>{s.description}</p><span className="sv__price">{price(s)}</span></div>
                  </div>
                ))}
              </div>
            )}

            {variant === 'sv.process' && content.steps && (
              <ol className="sv__process">
                {content.steps.map((st, i) => (
                  <li key={st.title}>
                    <span className="sv__step">{i + 1}</span>
                    <h3>{st.title}</h3>
                    <p>{st.body}</p>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'sv.tabs' && (
              <div className="sv__tabs">
                {Array.from(new Set(services.map((s) => s.category ?? 'All'))).map((cat) => (
                  <details key={cat} open={cat === (services[0]?.category ?? 'All')}>
                    <summary>{cat}</summary>
                    <div className="sv__grid">{services.filter((s) => (s.category ?? 'All') === cat).map(card)}</div>
                  </details>
                ))}
              </div>
            )}

            {variant === 'sv.accordion' && (
              <div className="sv__accordion">
                {services.map((s) => (
                  <details key={s.id}>
                    <summary>{s.title}<span className="sv__price">{price(s)}</span></summary>
                    <p>{s.description}</p>
                  </details>
                ))}
              </div>
            )}

            {variant === 'sv.compact-table' && (
              <table className="sv__table">
                <thead><tr><th>Service</th><th>Details</th><th>From</th><th /></tr></thead>
                <tbody>
                  {services.map((s) => (
                    <tr key={s.id}>
                      <td>{s.title}</td>
                      <td>{s.description}</td>
                      <td>{price(s)}</td>
                      <td>{s.bookable ? <Button styleId="btn.text" href={`/book/${s.id}`}>Book</Button> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {variant === 'sv.columns-mag' && (
              <div className="sv__mag">
                {services.map((s) => (
                  <article key={s.id}>
                    <h3>{s.title}</h3>
                    <p>{s.description}</p>
                    <span className="sv__price">{price(s)}</span>
                  </article>
                ))}
              </div>
            )}

            {['sv.grid-3', 'sv.pricing-hint', 'sv.cards-overlay', 'sv.bookable', 'sv.quotes'].includes(variant) && (
              <div className="sv__grid" data-mode={variant}>{services.map(card)}</div>
            )}
          </>
        )}
      </div>
    </section>
  );
}