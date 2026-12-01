import type { CollectionBinding } from '../contracts/binding';
import { boundRecords, isAppBound } from '../contracts/binding';
import type { PortfolioRecord } from '../contracts/records';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { TreatedImage } from '../components/TreatedImage';

export type PortfolioVariant =
  | 'pf.grid-cards' | 'pf.list-rows' | 'pf.featured-large' | 'pf.masonry-detail' | 'pf.slider-showcase'
  | 'pf.hover-cards' | 'pf.case-index' | 'pf.split-thumb' | 'pf.bento-tiles' | 'pf.timeline-projects'
  | 'pf.fullbleed-featured' | 'pf.minimal-text';

export const PORTFOLIO_VARIANTS: readonly PortfolioVariant[] = [
  'pf.grid-cards', 'pf.list-rows', 'pf.featured-large', 'pf.masonry-detail', 'pf.slider-showcase',
  'pf.hover-cards', 'pf.case-index', 'pf.split-thumb', 'pf.bento-tiles', 'pf.timeline-projects',
  'pf.fullbleed-featured', 'pf.minimal-text',
];

export interface PortfolioContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
}

export interface PortfolioProps {
  variant: PortfolioVariant;
  content: PortfolioContent;
  /** app:portfolio — items are records; grid sections render live (§5.5). */
  binding: CollectionBinding<PortfolioRecord>;
}

export function Portfolio({ variant, content, binding }: PortfolioProps) {
  const items = boundRecords(binding);
  const empty = binding.status !== 'ready' || items.length === 0;

  const head = (
    <header className="pf__head">
      {content.eyebrow && <p className="pf__eyebrow">{content.eyebrow}</p>}
      <h2>{content.heading}</h2>
      {content.intro && <p className="pf__intro">{content.intro}</p>}
    </header>
  );

  const tag = (p: PortfolioRecord) =>
    p.tags?.length ? <span className="pf__tag">{p.tags[0]}</span> : null;

  return (
    <section className="sec pf" data-pf={variant}>
      <div className="sec__inner">
        {empty && isAppBound(binding.mode) ? (
          <>
            {head}
            <EmptyState
              title="No projects yet"
              body="Add your first project in the Portfolio app and it will appear here automatically."
              deepLink={binding.deepLink}
            />
          </>
        ) : (
          <>
            {head}

            {(variant === 'pf.grid-cards' || variant === 'pf.hover-cards' || variant === 'pf.masonry-detail') && (
              <div className="pf__grid" data-mode={variant}>
                {items.map((p) => (
                  <article key={p.id} className="pf__card" tabIndex={0}>
                    <TreatedImage src={p.media.src} alt={p.media.alt} ratio="4 / 3" />
                    <div className="pf__card-body">
                      {tag(p)}
                      <h3>{p.title}</h3>
                      {p.client && <p className="pf__client">{p.client}</p>}
                      {p.description && <p className="pf__desc">{p.description}</p>}
                    </div>
                  </article>
                ))}
              </div>
            )}

            {variant === 'pf.list-rows' && (
              <ol className="pf__rows">
                {items.map((p) => (
                  <li key={p.id}>
                    <TreatedImage src={p.media.src} alt={p.media.alt} ratio="1 / 1" />
                    <div><h3>{p.title}</h3>{p.client && <p className="pf__client">{p.client}</p>}{p.description && <p>{p.description}</p>}</div>
                    {p.links?.[0] && <Button styleId="btn.text" href={p.links[0].href}>{p.links[0].label}</Button>}
                  </li>
                ))}
              </ol>
            )}

            {variant === 'pf.featured-large' && items[0] && (
              <>
                <article className="pf__featured">
                  <TreatedImage src={items[0].media.src} alt={items[0].media.alt} ratio="16 / 9" />
                  <div className="pf__featured-body">
                    {tag(items[0])}
                    <h3>{items[0].title}</h3>
                    {items[0].description && <p>{items[0].description}</p>}
                  </div>
                </article>
                <div className="pf__grid" data-mode="rest">
                  {items.slice(1).map((p) => (
                    <article key={p.id} className="pf__card" tabIndex={0}>
                      <TreatedImage src={p.media.src} alt={p.media.alt} ratio="4 / 3" />
                      <div className="pf__card-body"><h3>{p.title}</h3>{p.client && <p className="pf__client">{p.client}</p>}</div>
                    </article>
                  ))}
                </div>
              </>
            )}

            {variant === 'pf.slider-showcase' && (
              <div className="pf__slider" role="list">
                {items.map((p) => (
                  <figure key={p.id} role="listitem">
                    <TreatedImage src={p.media.src} alt={p.media.alt} ratio="4 / 3" />
                    <figcaption><strong>{p.title}</strong>{p.client && <span>{p.client}</span>}</figcaption>
                  </figure>
                ))}
              </div>
            )}

            {variant === 'pf.case-index' && (
              <ol className="pf__index">
                {items.map((p) => (
                  <li key={p.id}>
                    <a href={p.links?.[0]?.href ?? '#'}><h3>{p.title}</h3></a>
                    <span className="pf__client">{p.client ?? p.tags?.[0]}</span>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'pf.split-thumb' && (
              <div className="pf__split">
                {items.map((p) => (
                  <div key={p.id} className="pf__split-row">
                    <TreatedImage src={p.media.src} alt={p.media.alt} ratio="1 / 1" />
                    <div><h3>{p.title}</h3>{p.client && <p className="pf__client">{p.client}</p>}{p.description && <p>{p.description}</p>}</div>
                  </div>
                ))}
              </div>
            )}

            {variant === 'pf.bento-tiles' && (
              <div className="pf__bento">
                {items.map((p, i) => (
                  <article key={p.id} className="pf__tile" data-size={i % 5 === 0 ? 'wide' : i % 7 === 0 ? 'tall' : 'std'}>
                    <TreatedImage src={p.media.src} alt={p.media.alt} ratio="4 / 3" />
                    <div className="pf__card-body"><h3>{p.title}</h3>{p.client && <p className="pf__client">{p.client}</p>}</div>
                  </article>
                ))}
              </div>
            )}

            {variant === 'pf.timeline-projects' && (
              <ol className="pf__timeline">
                {items.map((p) => (
                  <li key={p.id}>
                    <span className="pf__when">{p.completedAt ?? ''}</span>
                    <div><h3>{p.title}</h3>{p.description && <p>{p.description}</p>}{p.client && <p className="pf__client">{p.client}</p>}</div>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'pf.fullbleed-featured' && items[0] && (
              <article className="pf__fullbleed">
                <TreatedImage src={items[0].media.src} alt={items[0].media.alt} ratio="21 / 9" styleId="im.fullbleed" />
                <div className="pf__overlay">
                  <h3>{items[0].title}</h3>
                  {items[0].client && <p>{items[0].client}</p>}
                  {items[0].links?.[0] && <Button href={items[0].links[0].href}>{items[0].links[0].label}</Button>}
                </div>
              </article>
            )}

            {variant === 'pf.minimal-text' && (
              <ul className="pf__minimal">
                {items.map((p) => (
                  <li key={p.id}>
                    <a href={p.links?.[0]?.href ?? '#'}>{p.title}</a>
                    {p.client && <span>{p.client}</span>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
