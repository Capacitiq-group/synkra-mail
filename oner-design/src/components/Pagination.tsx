import React from 'react';
import type { PaginationStyleId } from '../tokens/types';
import { useSiteSystem } from '../theme/ThemeProvider';

export interface PaginationProps {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  styleId?: PaginationStyleId;
  /** Total item count, for pag.chunk. */
  totalItems?: number;
  pageSize?: number;
}

const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

export function Pagination({
  page, pageCount, onChange, styleId, totalItems = 0, pageSize = 12,
}: PaginationProps) {
  const { system } = useSiteSystem();
  const id = styleId ?? system.pagination;
  const go = (p: number) => onChange(Math.min(pageCount, Math.max(1, p)));
  const pages = range(1, pageCount);
  const prev = <button className="pg__arrow" onClick={() => go(page - 1)} disabled={page === 1} aria-label="Previous">‹</button>;
  const next = <button className="pg__arrow" onClick={() => go(page + 1)} disabled={page === pageCount} aria-label="Next">›</button>;

  let body: React.ReactNode = null;

  switch (id) {
    case 'pag.dots':
      body = pages.map((p) => (
        <button key={p} className="pg__dot" data-active={p === page} onClick={() => go(p)} aria-label={`Page ${p}`} />
      ));
      break;
    case 'pag.dots-counter':
      body = (
        <>
          <div className="pg__dots">
            {pages.map((p) => <button key={p} className="pg__dot" data-active={p === page} onClick={() => go(p)} aria-label={`Page ${p}`} />)}
          </div>
          <span className="pg__counter">{page} / {pageCount}</span>
        </>
      );
      break;
    case 'pag.load-more':
      body = <button className="pg__load" onClick={() => go(page + 1)} disabled={page === pageCount}>Load more</button>;
      break;
    case 'pag.infinite':
      body = <div className="pg__skeleton" aria-hidden>{[0, 1, 2].map((i) => <span key={i} />)}</div>;
      break;
    case 'pag.chunk':
      body = <span className="pg__chunk">Showing {(page - 1) * pageSize + 1}-{Math.min(page * pageSize, totalItems || page * pageSize)} of {totalItems}</span>;
      break;
    case 'pag.pill-tabs':
      body = pages.map((p) => <button key={p} className="pg__chip" data-active={p === page} onClick={() => go(p)}>{p}</button>);
      break;
    case 'pag.minimal-arrows':
      body = <>{prev}<span className="pg__counter">{page} / {pageCount}</span>{next}</>;
      break;
    case 'pag.progress':
      body = (
        <>
          {prev}<div className="pg__bar"><span style={{ width: `${(page / pageCount) * 100}%` }} /></div>{next}
        </>
      );
      break;
    case 'pag.numbered-chips':
      body = pages.map((p) => <button key={p} className="pg__num-chip" data-active={p === page} onClick={() => go(p)}>{p}</button>);
      break;
    case 'pag.cursor-blocks':
      body = <>{prev}{pages.slice(0, 4).map((p) => <button key={p} className="pg__block" data-active={p === page} onClick={() => go(p)}>{p}</button>)}{next}</>;
      break;
    case 'pag.numbers-arrows':
      body = <>{prev}{pages.map((p) => <button key={p} className="pg__num" data-active={p === page} onClick={() => go(p)}>{p}</button>)}{next}</>;
      break;
    case 'pag.numbers':
    default:
      body = pages.map((p) => <button key={p} className="pg__num" data-active={p === page} onClick={() => go(p)}>{p}</button>);
      break;
  }

  return <nav className="pg" data-pg={id} aria-label="Pagination">{body}</nav>;
}