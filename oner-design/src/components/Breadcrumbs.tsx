import type { BreadcrumbStyleId } from '../tokens/types';
import { useSiteSystem } from '../theme/ThemeProvider';

export interface Crumb { label: string; href?: string; }

export function Breadcrumbs({ items, styleId }: { items: Crumb[]; styleId?: BreadcrumbStyleId }) {
  const { system } = useSiteSystem();
  const id = styleId ?? system.breadcrumb;
  if (id === 'bc.hidden') return null;

  if (id === 'bc.back-only') {
    const parent = items[items.length - 2] ?? items[0];
    return (
      <nav className="bc" data-bc={id} aria-label="Breadcrumb">
        <a className="bc__back" href={parent?.href ?? '#'}>← {parent?.label ?? 'Back'}</a>
      </nav>
    );
  }

  if (id === 'bc.stacked') {
    const parent = items[items.length - 2];
    const current = items[items.length - 1];
    return (
      <nav className="bc" data-bc={id} aria-label="Breadcrumb">
        {parent && <a className="bc__parent" href={parent.href ?? '#'}>{parent.label}</a>}
        <span className="bc__current">{current?.label}</span>
      </nav>
    );
  }

  return (
    <nav className="bc" data-bc={id} aria-label="Breadcrumb">
      <ol className="bc__list">
        {id === 'bc.icon-home' && <li className="bc__home" aria-hidden>⌂</li>}
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="bc__item">
              {last || !item.href
                ? <span className="bc__current" aria-current={last ? 'page' : undefined}>{item.label}</span>
                : <a className="bc__link" href={item.href}>{item.label}</a>}
              {!last && <span className="bc__sep" aria-hidden />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}