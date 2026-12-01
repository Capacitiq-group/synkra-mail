import type { CollectionBinding } from '../contracts/binding';
import { boundRecords, isAppBound } from '../contracts/binding';
import type { BlogPostRecord } from '../contracts/records';
import { EmptyState } from '../components/EmptyState';
import { TreatedImage } from '../components/TreatedImage';

export type BlogVariant =
  | 'bl.grid-3' | 'bl.featured-grid' | 'bl.list-rows' | 'bl.magazine'
  | 'bl.masonry' | 'bl.timeline' | 'bl.category-tabs' | 'bl.minimal-index';

export const BLOG_VARIANTS: readonly BlogVariant[] = [
  'bl.grid-3', 'bl.featured-grid', 'bl.list-rows', 'bl.magazine',
  'bl.masonry', 'bl.timeline', 'bl.category-tabs', 'bl.minimal-index',
];

export interface BlogContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
}

export interface BlogProps {
  variant: BlogVariant;
  content: BlogContent;
  /** app:blog — posts are records and the SEO engine (§5.23). */
  binding: CollectionBinding<BlogPostRecord>;
}

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-ZA', { year: 'numeric', month: 'long', day: 'numeric' });

export function Blog({ variant, content, binding }: BlogProps) {
  const posts = boundRecords(binding);
  const empty = binding.status !== 'ready' || posts.length === 0;
  const featured = posts[0];
  const rest = posts.slice(1);

  const meta = (p: BlogPostRecord) => (
    <p className="bl__meta">
      <time dateTime={p.publishedAt}>{dateOf(p.publishedAt)}</time>
      {p.readingMinutes != null && <span>· {p.readingMinutes} min read</span>}
      {p.category && <span className="bl__cat">{p.category}</span>}
    </p>
  );

  const card = (p: BlogPostRecord) => (
    <article key={p.id} className="bl__card">
      {p.hero && <TreatedImage src={p.hero.src} alt={p.hero.alt} ratio="16 / 10" />}
      <h3><a href={`/blog/${p.slug}`}>{p.title}</a></h3>
      {p.excerpt && <p>{p.excerpt}</p>}
      {meta(p)}
    </article>
  );

  return (
    <section className="sec bl" data-bl={variant}>
      <div className="sec__inner">
        <header className="bl__head">
          {content.eyebrow && <p className="bl__eyebrow">{content.eyebrow}</p>}
          <h2>{content.heading}</h2>
          {content.intro && <p className="bl__intro">{content.intro}</p>}
        </header>

        {empty && isAppBound(binding.mode) ? (
          <EmptyState
            title="No posts yet"
            body="Publish your first post in the Blog app — it will appear here and feed your SEO."
            deepLink={binding.deepLink}
          />
        ) : (
          <>
            {(variant === 'bl.grid-3' || variant === 'bl.masonry') && (
              <div className="bl__grid" data-mode={variant}>{posts.map(card)}</div>
            )}

            {variant === 'bl.featured-grid' && featured && (
              <>
                <article className="bl__featured">
                  {featured.hero && <TreatedImage src={featured.hero.src} alt={featured.hero.alt} ratio="21 / 9" />}
                  <div className="bl__featured-body">
                    <p className="bl__eyebrow">Latest</p>
                    <h3><a href={`/blog/${featured.slug}`}>{featured.title}</a></h3>
                    {featured.excerpt && <p>{featured.excerpt}</p>}
                    {meta(featured)}
                  </div>
                </article>
                <div className="bl__grid" data-mode="grid-3">{rest.map(card)}</div>
              </>
            )}

            {variant === 'bl.list-rows' && (
              <ol className="bl__rows">
                {posts.map((p) => (
                  <li key={p.id}>
                    {p.hero && <TreatedImage src={p.hero.src} alt={p.hero.alt} ratio="3 / 2" />}
                    <div>
                      <h3><a href={`/blog/${p.slug}`}>{p.title}</a></h3>
                      {p.excerpt && <p>{p.excerpt}</p>}
                      {meta(p)}
                    </div>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'bl.magazine' && featured && (
              <div className="bl__magazine">
                <article className="bl__lead">
                  {featured.hero && <TreatedImage src={featured.hero.src} alt={featured.hero.alt} ratio="4 / 3" />}
                  <h3><a href={`/blog/${featured.slug}`}>{featured.title}</a></h3>
                  {featured.excerpt && <p>{featured.excerpt}</p>}
                  <p className="bl__meta">By {featured.author.name} · {dateOf(featured.publishedAt)}</p>
                </article>
                <div className="bl__mag-side">
                  {rest.slice(0, 4).map((p) => (
                    <article key={p.id}>
                      <h3><a href={`/blog/${p.slug}`}>{p.title}</a></h3>
                      {p.excerpt && <p>{p.excerpt}</p>}
                      {meta(p)}
                    </article>
                  ))}
                </div>
              </div>
            )}

            {variant === 'bl.timeline' && (
              <ol className="bl__timeline">
                {posts.map((p) => (
                  <li key={p.id}>
                    <span className="bl__when"><time dateTime={p.publishedAt}>{dateOf(p.publishedAt)}</time></span>
                    <div><h3><a href={`/blog/${p.slug}`}>{p.title}</a></h3>{p.excerpt && <p>{p.excerpt}</p>}</div>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'bl.category-tabs' && (
              <div className="bl__tabs">
                {Array.from(new Set(posts.map((p) => p.category ?? 'General'))).map((cat, i) => (
                  <details key={cat} open={i === 0}>
                    <summary>{cat}</summary>
                    <div className="bl__grid" data-mode="grid-3">
                      {posts.filter((p) => (p.category ?? 'General') === cat).map(card)}
                    </div>
                  </details>
                ))}
              </div>
            )}

            {variant === 'bl.minimal-index' && (
              <ul className="bl__index">
                {posts.map((p) => (
                  <li key={p.id}>
                    <a href={`/blog/${p.slug}`}>{p.title}</a>
                    <time dateTime={p.publishedAt}>{dateOf(p.publishedAt)}</time>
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
