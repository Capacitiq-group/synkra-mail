import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';

/* ============ §5.25 — 404 pages (nf.*) ============ */

export type NotFoundVariant = 'nf.minimal' | 'nf.playful' | 'nf.search' | 'nf.links';
export const NOT_FOUND_VARIANTS: readonly NotFoundVariant[] = ['nf.minimal', 'nf.playful', 'nf.search', 'nf.links'];

export interface NotFoundContent {
  heading?: string;
  message?: string;
  popularLinks?: { label: string; href: string }[];
}

export function NotFound({ variant, content }: { variant: NotFoundVariant; content?: NotFoundContent }) {
  const c = content ?? {};
  return (
    <section className="sec nf" data-nf={variant}>
      <div className="sec__inner nf__box">
        <p className="nf__code" aria-hidden>404</p>
        <h1>{c.heading ?? 'This page wandered off'}</h1>
        <p className="nf__message">{c.message ?? 'The link may be old or mistyped. Let’s get you back on track.'}</p>

        {variant === 'nf.playful' && <p className="nf__doodle" aria-hidden>___________<br />( oh no )<br />( ∧_∧ )<br />( ) </p>}

        {variant === 'nf.search' && (
          <form className="nf__search" role="search" onSubmit={(e) => e.preventDefault()}>
            <input placeholder="Search the site…" aria-label="Search the site" />
            <Button>Search</Button>
          </form>
        )}

        {(variant === 'nf.links' || variant === 'nf.playful') && (c.popularLinks ?? []).length > 0 && (
          <ul className="nf__links">
            {(c.popularLinks ?? []).map((l) => <li key={l.href}><Button styleId="btn.text" href={l.href}>{l.label}</Button></li>)}
          </ul>
        )}

        <Button styleId="btn.outline" href="/">Back home</Button>
      </div>
    </section>
  );
}

/* ============ §5.25 — search results (sr.*) ============ */

export type SearchResultsVariant = 'sr.grid' | 'sr.list' | 'sr.mixed' | 'sr.compact' | 'sr.filters-left' | 'sr.zero-friendly';
export const SEARCH_RESULTS_VARIANTS: readonly SearchResultsVariant[] = [
  'sr.grid', 'sr.list', 'sr.mixed', 'sr.compact', 'sr.filters-left', 'sr.zero-friendly',
];

export interface SearchResultItem {
  title: string;
  href: string;
  excerpt?: string;
  kind?: 'page' | 'product' | 'post' | 'job';
}

export interface SearchResultsProps {
  variant: SearchResultsVariant;
  query?: string;
  results: SearchResultItem[];
}

export function SearchResults({ variant, query = '', results }: SearchResultsProps) {
  if (results.length === 0) {
    return (
      <section className="sec sr" data-sr={variant}>
        <div className="sec__inner">
          <EmptyState
            title={`Nothing found for “${query}”`}
            body="Try a shorter word — or browse the shop and blog instead."
            deepLink={{ label: 'Browse everything', href: '/shop' }}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="sec sr" data-sr={variant}>
      <div className="sec__inner">
        <p className="sr__count">{results.length} result{results.length === 1 ? '' : 's'} for “{query}”</p>
        <div className="sr__body" data-filters={variant === 'sr.filters-left' || undefined}>
          {variant === 'sr.filters-left' && (
            <aside className="sr__filters" aria-label="Result filters">
              {['Products', 'Posts', 'Pages', 'Jobs'].map((f, i) => (
                <label key={f}><input type="checkbox" defaultChecked={i === 0} /> {f}</label>
              ))}
            </aside>
          )}
          {(variant === 'sr.grid' || variant === 'sr.mixed') && (
            <div className="sr__grid" data-mode={variant}>
              {results.map((r) => (
                <article key={r.href}>
                  {r.kind && <span className="sr__kind">{r.kind}</span>}
                  <h3><a href={r.href}>{r.title}</a></h3>
                  {r.excerpt && <p>{r.excerpt}</p>}
                </article>
              ))}
            </div>
          )}
          {(variant === 'sr.list' || variant === 'sr.compact' || variant === 'sr.filters-left') && (
            <ul className="sr__list" data-compact={variant === 'sr.compact' || undefined}>
              {results.map((r) => (
                <li key={r.href}>
                  <div><h3><a href={r.href}>{r.title}</a></h3>{variant !== 'sr.compact' && r.excerpt && <p>{r.excerpt}</p>}</div>
                  {variant !== 'sr.compact' && r.kind && <span className="sr__kind">{r.kind}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/* ============ §5.25 — legal / policy pages (lp.*) ============ */

export type LegalVariant = 'lp.doc' | 'lp.toc-doc' | 'lp.sections' | 'lp.print';
export const LEGAL_VARIANTS: readonly LegalVariant[] = ['lp.doc', 'lp.toc-doc', 'lp.sections', 'lp.print'];

export interface LegalContent {
  title: string;
  updated?: string;
  /** POPIA/privacy/terms sections — shared schema across variants (R15). */
  sections: { heading: string; bodyHtml: string }[];
}

export function LegalPage({ variant, content }: { variant: LegalVariant; content: LegalContent }) {
  return (
    <section className="sec lp" data-lp={variant}>
      <div className="sec__inner">
        <header className="lp__head">
          <h1>{content.title}</h1>
          {content.updated && <p className="lp__updated">Last updated {content.updated}</p>}
        </header>
        <div className="lp__body" data-toc={variant === 'lp.toc-doc' || undefined} data-sections={variant === 'lp.sections' || undefined}>
          {variant === 'lp.toc-doc' && (
            <aside className="lp__toc" aria-label="Contents">
              <ol>{content.sections.map((s) => <li key={s.heading}><a href={`#${s.heading.toLowerCase().replace(/\W+/g, '-')}`}>{s.heading}</a></li>)}</ol>
            </aside>
          )}
          <div className={variant === 'lp.sections' ? 'lp__grid' : undefined}>
            {content.sections.map((s) => (
              <section key={s.heading} id={s.heading.toLowerCase().replace(/\W+/g, '-')}>
                <h2>{s.heading}</h2>
                <div dangerouslySetInnerHTML={{ __html: s.bodyHtml }} />
              </section>
            ))}
          </div>
        </div>
        {variant === 'lp.print' && <p className="lp__print-hint" role="note">Print-friendly layout — clean document typography.</p>}
      </div>
    </section>
  );
}
