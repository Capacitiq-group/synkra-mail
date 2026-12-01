import { useState } from 'react';

export type FaqVariant =
  | 'fq.accordion' | 'fq.two-col-accordion' | 'fq.categories-tabs' | 'fq.list-flat' | 'fq.sidebar-index'
  | 'fq.card-grid' | 'fq.search-first' | 'fq.numbered' | 'fq.glass-cards' | 'fq.split-icon'
  | 'fq.timeline' | 'fq.minimal-plus';

export const FAQ_VARIANTS: readonly FaqVariant[] = [
  'fq.accordion', 'fq.two-col-accordion', 'fq.categories-tabs', 'fq.list-flat', 'fq.sidebar-index',
  'fq.card-grid', 'fq.search-first', 'fq.numbered', 'fq.glass-cards', 'fq.split-icon',
  'fq.timeline', 'fq.minimal-plus',
];

export interface FaqItem {
  question: string;
  answer: string;
  category?: string;
  icon?: string;
}

/** One shared FAQ content schema across all variants (§5.14, R15). */
export interface FaqContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
  items: FaqItem[];
}

export interface FaqProps {
  variant: FaqVariant;
  content: FaqContent;
}

export function Faq({ variant, content }: FaqProps) {
  const items = content.items;
  const categories = Array.from(new Set(items.map((i) => i.category ?? 'General')));
  const [openCat, setOpenCat] = useState(categories[0]);
  const [query, setQuery] = useState('');
  const matches = query
    ? items.filter((i) => (i.question + i.answer).toLowerCase().includes(query.toLowerCase()))
    : items;

  const head = (
    <header className="fq__head">
      {content.eyebrow && <p className="fq__eyebrow">{content.eyebrow}</p>}
      <h2>{content.heading}</h2>
      {content.intro && <p className="fq__intro">{content.intro}</p>}
    </header>
  );

  const acc = (list: FaqItem[], twoCol = false) => (
    <div className={twoCol ? 'fq__acc two-col' : 'fq__acc'}>
      {list.map((i) => (
        <details key={i.question}>
          <summary>{i.question}</summary>
          <p>{i.answer}</p>
        </details>
      ))}
    </div>
  );

  return (
    <section className="sec fq" data-fq={variant}>
      <div className="sec__inner">
        {head}

        {(variant === 'fq.accordion') && acc(items)}
        {(variant === 'fq.two-col-accordion' || variant === 'fq.minimal-plus') && acc(items, true)}

        {variant === 'fq.categories-tabs' && (
          <>
            <div className="fq__tabs" role="tablist">
              {categories.map((c) => (
                <button key={c} role="tab" aria-selected={c === openCat} onClick={() => setOpenCat(c)}>{c}</button>
              ))}
            </div>
            {acc(items.filter((i) => (i.category ?? 'General') === openCat))}
          </>
        )}

        {variant === 'fq.list-flat' && (
          <dl className="fq__flat">
            {items.map((i) => (<div key={i.question}><dt>{i.question}</dt><dd>{i.answer}</dd></div>))}
          </dl>
        )}

        {variant === 'fq.sidebar-index' && (
          <div className="fq__with-index">
            <ol className="fq__index">
              {items.map((i, n) => <li key={i.question}><a href={`#q${n}`}>{i.question}</a></li>)}
            </ol>
            <dl className="fq__flat">
              {items.map((i, n) => (<div key={i.question} id={`q${n}`}><dt>{i.question}</dt><dd>{i.answer}</dd></div>))}
            </dl>
          </div>
        )}

        {(variant === 'fq.card-grid' || variant === 'fq.glass-cards') && (
          <div className="fq__cards" data-glass={variant === 'fq.glass-cards' || undefined}>
            {items.map((i) => (
              <article key={i.question}>
                {i.icon && <span className="fq__icon" aria-hidden>{i.icon}</span>}
                <h3>{i.question}</h3>
                <p>{i.answer}</p>
              </article>
            ))}
          </div>
        )}

        {variant === 'fq.search-first' && (
          <>
            <form className="fq__search" role="search" onSubmit={(e) => e.preventDefault()}>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search the answers…"
                aria-label="Search frequently asked questions"
              />
            </form>
            <p className="fq__count">{matches.length} answer{matches.length === 1 ? '' : 's'}</p>
            {acc(matches)}
          </>
        )}

        {variant === 'fq.numbered' && (
          <ol className="fq__numbered">
            {items.map((i, n) => (
              <li key={i.question}>
                <span className="fq__num">{String(n + 1).padStart(2, '0')}</span>
                <div><h3>{i.question}</h3><p>{i.answer}</p></div>
              </li>
            ))}
          </ol>
        )}

        {variant === 'fq.split-icon' && (
          <div className="fq__split">
            {items.map((i) => (
              <div key={i.question} className="fq__pair">
                <span className="fq__icon" aria-hidden>{i.icon ?? '◆'}</span>
                <div><h3>{i.question}</h3><p>{i.answer}</p></div>
              </div>
            ))}
          </div>
        )}

        {variant === 'fq.timeline' && (
          <ol className="fq__timeline">
            {items.map((i) => (
              <li key={i.question}>
                <span className="fq__dot" aria-hidden />
                <div><h3>{i.question}</h3><p>{i.answer}</p></div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
