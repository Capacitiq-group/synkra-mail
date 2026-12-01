import type { CollectionBinding } from '../contracts/binding';
import { boundRecords, isAppBound } from '../contracts/binding';
import type { ProductRecord } from '../contracts/records';
import { formatZAR } from '../contracts/records';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { TreatedImage } from '../components/TreatedImage';
import { Surface } from '../components/Surface';

export type ShopVariant =
  | 'sp.grid-3' | 'sp.grid-4' | 'sp.grid-2-large' | 'sp.list-rows' | 'sp.bento-mixed'
  | 'sp.carousel' | 'sp.sidebar-filter' | 'sp.top-filter-chips' | 'sp.compact-table'
  | 'sp.featured-banner' | 'sp.quick-view-grid' | 'sp.editorial';

export const SHOP_VARIANTS: readonly ShopVariant[] = [
  'sp.grid-3', 'sp.grid-4', 'sp.grid-2-large', 'sp.list-rows', 'sp.bento-mixed',
  'sp.carousel', 'sp.sidebar-filter', 'sp.top-filter-chips', 'sp.compact-table',
  'sp.featured-banner', 'sp.quick-view-grid', 'sp.editorial',
];

export interface ShopContent {
  eyebrow?: string;
  heading: string;
  subheading?: string;
  ctaLabel?: string;
  /** Editor-managed filter chip labels (the filter logic itself is Shop-app). */
  filters?: string[];
}

export interface ShopProps {
  variant: ShopVariant;
  content: ShopContent;
  /** app:shop — products always render live; copy around the grid is editable (§5.6). */
  binding: CollectionBinding<ProductRecord>;
}

export function Shop({ variant, content, binding }: ShopProps) {
  const products = boundRecords(binding);
  const empty = binding.status !== 'ready' || products.length === 0;

  const head = (
    <header className="sp__head">
      {content.eyebrow && <p className="sp__eyebrow">{content.eyebrow}</p>}
      <h2>{content.heading}</h2>
      {content.subheading && <p className="sp__sub">{content.subheading}</p>}
    </header>
  );

  const card = (p: ProductRecord, i: number) => (
    <Surface key={p.id} className="sp__card" image={p.images[0]} data-pos={i === 0 ? 'first' : undefined}>
      <div className="sp__card-body">
        {!p.inStock && <span className="sp__badge">Sold out</span>}
        <h3><a href={`/product/${p.slug}`}>{p.title}</a></h3>
        <p className="sp__price">{formatZAR(p.priceCents)}</p>
        <Button styleId={variant === 'sp.quick-view-grid' ? 'btn.text' : 'btn.icon-lead'} href={`/product/${p.slug}`}>
          {variant === 'sp.quick-view-grid' ? 'Quick add' : 'View'}
        </Button>
      </div>
    </Surface>
  );

  return (
    <section className="sec sp" data-sp={variant}>
      <div className="sec__inner">
        {empty && isAppBound(binding.mode) ? (
          <>
            {head}
            <EmptyState
              title="No products yet"
              body="Add your first product in the Shop app and it will appear here automatically."
              deepLink={binding.deepLink}
            />
          </>
        ) : (
          <>
            {head}

            {(variant === 'sp.grid-3' || variant === 'sp.grid-4' || variant === 'sp.grid-2-large'
              || variant === 'sp.quick-view-grid' || variant === 'sp.editorial') && (
              <div className="sp__grid" data-mode={variant}>{products.map(card)}</div>
            )}

            {variant === 'sp.list-rows' && (
              <ol className="sp__rows">
                {products.map((p) => (
                  <li key={p.id}>
                    {p.images[0] && <TreatedImage src={p.images[0].src} alt={p.images[0].alt} ratio="1 / 1" />}
                    <div><h3><a href={`/product/${p.slug}`}>{p.title}</a></h3>{p.description && <p>{p.description}</p>}</div>
                    <span className="sp__price">{formatZAR(p.priceCents)}</span>
                    <Button styleId="btn.icon-lead" href={`/product/${p.slug}`}>Buy</Button>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'sp.bento-mixed' && (
              <div className="sp__bento">
                {products.map((p, i) => (
                  <div key={p.id} className="sp__tile" data-size={i % 6 === 0 ? 'wide' : 'std'}>{card(p, i)}</div>
                ))}
              </div>
            )}

            {variant === 'sp.carousel' && (
              <div className="sp__carousel" role="list">{products.map((p, i) => <div key={p.id} role="listitem">{card(p, i)}</div>)}</div>
            )}

            {variant === 'sp.sidebar-filter' && (
              <div className="sp__with-sidebar">
                <aside className="sp__sidebar" aria-label="Product filters">
                  {(content.filters ?? []).map((f) => (
                    <label key={f} className="sp__filter"><input type="checkbox" /> {f}</label>
                  ))}
                </aside>
                <div className="sp__grid" data-mode="grid-3">{products.map(card)}</div>
              </div>
            )}

            {variant === 'sp.top-filter-chips' && (
              <>
                <div className="sp__chips">
                  {(content.filters ?? []).map((f, i) => (
                    <button key={f} className="sp__chip" data-active={i === 0}>{f}</button>
                  ))}
                </div>
                <div className="sp__grid" data-mode="grid-3">{products.map(card)}</div>
              </>
            )}

            {variant === 'sp.compact-table' && (
              <table className="sp__table">
                <thead><tr><th>Product</th><th>Details</th><th>Price</th><th>Stock</th><th /></tr></thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td><a href={`/product/${p.slug}`}>{p.title}</a></td>
                      <td>{p.description}</td>
                      <td>{formatZAR(p.priceCents)}</td>
                      <td>{p.inStock ? 'In stock' : 'Sold out'}</td>
                      <td>{p.inStock && <Button styleId="btn.text" href={`/product/${p.slug}`}>Buy</Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {variant === 'sp.featured-banner' && products[0] && (
              <>
                <div className="sp__banner">
                  <TreatedImage src={products[0].images[0]?.src} alt={products[0].images[0]?.alt ?? products[0].title} ratio="21 / 9" />
                  <div className="sp__banner-body">
                    <p className="sp__eyebrow">Featured</p>
                    <h3>{products[0].title}</h3>
                    <span className="sp__price">{formatZAR(products[0].priceCents)}</span>
                    <Button href={`/product/${products[0].slug}`}>Shop now</Button>
                  </div>
                </div>
                <div className="sp__grid" data-mode="grid-3">{products.slice(1).map(card)}</div>
              </>
            )}
          </>
        )}

        {!empty && content.ctaLabel && (
          <div className="sp__cta"><Button styleId="btn.outline" href="/shop">{content.ctaLabel}</Button></div>
        )}
      </div>
    </section>
  );
}
