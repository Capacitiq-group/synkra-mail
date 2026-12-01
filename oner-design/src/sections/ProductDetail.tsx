import type { ProductRecord } from '../contracts/records';
import { formatZAR } from '../contracts/records';
import { Button } from '../components/Button';
import { TreatedImage } from '../components/TreatedImage';

export type ProductDetailVariant =
  | 'pd.classic-two-col' | 'pd.gallery-left' | 'pd.stacked' | 'pd.glass-panel' | 'pd.fullbleed-hero'
  | 'pd.tabs-detail' | 'pd.sticky-buy' | 'pd.bento-info' | 'pd.zoom-showcase' | 'pd.minimal-lux'
  | 'pd.bundle-view' | 'pd.quote-service';

export const PRODUCT_DETAIL_VARIANTS: readonly ProductDetailVariant[] = [
  'pd.classic-two-col', 'pd.gallery-left', 'pd.stacked', 'pd.glass-panel', 'pd.fullbleed-hero',
  'pd.tabs-detail', 'pd.sticky-buy', 'pd.bento-info', 'pd.zoom-showcase', 'pd.minimal-lux',
  'pd.bundle-view', 'pd.quote-service',
];

export interface ProductDetailProps {
  variant: ProductDetailVariant;
  /** surface:shop — every field comes from the product record; merchant picks style only (§5.7). */
  product: ProductRecord;
}

export function ProductDetail({ variant, product }: ProductDetailProps) {
  const images = product.images.length > 0
    ? product.images
    : [{ src: `https://picsum.photos/seed/${product.slug}/900/700`, alt: product.title }];
  const quote = variant === 'pd.quote-service' || product.kind === 'service';

  const buyPanel = (
    <div className="pd__buy">
      <h1>{product.title}</h1>
      <p className="pd__price">{quote ? 'Quote on request' : formatZAR(product.priceCents)}</p>
      {product.description && <p className="pd__desc">{product.description}</p>}
      {product.bookable && <p className="pd__note">Bookable service</p>}
      {quote
        ? <Button block href={`/quote/${product.slug}`}>Request a quote</Button>
        : <Button block href={`/cart/add/${product.slug}`} aria-disabled={!product.inStock}>
            {product.inStock ? 'Add to cart' : 'Out of stock'}
          </Button>}
      <ul className="pd__meta">
        <li>Delivery: courier, Pudo locker or pickup</li>
        <li>Pay with card, EFT, SnapScan or PayFast</li>
      </ul>
    </div>
  );

  const gallery = (
    <div className="pd__gallery" data-rail={variant === 'pd.gallery-left'}>
      {images.map((im, i) => (
        <TreatedImage key={im.src} src={im.src} alt={im.alt} ratio="4 / 3" styleId={variant === 'pd.zoom-showcase' && i === 0 ? 'im.shadow' : undefined} />
      ))}
    </div>
  );

  return (
    <section className="sec pd" data-pd={variant}>
      <div className="sec__inner">

        {(variant === 'pd.classic-two-col' || variant === 'pd.glass-panel' || variant === 'pd.sticky-buy' || variant === 'pd.quote-service') && (
          <div className="pd__two-col" data-glass={variant === 'pd.glass-panel' || undefined} data-sticky={variant === 'pd.sticky-buy' || undefined}>
            {gallery}
            {buyPanel}
          </div>
        )}

        {variant === 'pd.gallery-left' && (
          <div className="pd__two-col" data-rail-first>{gallery}{buyPanel}</div>
        )}

        {variant === 'pd.stacked' && (
          <div className="pd__stacked">{gallery}{buyPanel}</div>
        )}

        {variant === 'pd.fullbleed-hero' && (
          <>
            <div className="pd__hero"><TreatedImage src={images[0].src} alt={images[0].alt} ratio="21 / 9" styleId="im.fullbleed" /></div>
            <div className="pd__below">{buyPanel}</div>
          </>
        )}

        {variant === 'pd.tabs-detail' && (
          <div className="pd__tabs">
            <details open><summary>Description</summary>{product.description && <p>{product.description}</p>}{gallery}</details>
            <details><summary>Specs</summary><ul className="pd__meta"><li>Kind: {product.kind}</li><li>Stock: {product.inStock ? 'in stock' : 'sold out'}</li></ul></details>
            <details><summary>Delivery & payment</summary><ul className="pd__meta"><li>Courier / Pudo locker / pickup</li><li>Card, EFT, SnapScan, PayFast</li></ul></details>
          </div>
        )}

        {variant === 'pd.bento-info' && (
          <div className="pd__bento">
            <div className="pd__tile" data-span="media">{gallery}</div>
            <div className="pd__tile">{buyPanel}</div>
            <div className="pd__tile"><h3>Delivery</h3><p>Courier, Pudo locker or pickup anywhere in SA.</p></div>
            <div className="pd__tile"><h3>Payments</h3><p>Card, EFT, SnapScan and PayFast.</p></div>
          </div>
        )}

        {variant === 'pd.zoom-showcase' && (
          <div className="pd__showcase">{gallery}<div className="pd__below">{buyPanel}</div></div>
        )}

        {variant === 'pd.minimal-lux' && (
          <div className="pd__lux">
            <TreatedImage src={images[0].src} alt={images[0].alt} ratio="1 / 1" />
            {buyPanel}
          </div>
        )}

        {variant === 'pd.bundle-view' && (
          <div className="pd__two-col">
            {gallery}
            <div className="pd__buy">
              <h1>{product.title}</h1>
              <p className="pd__price">{formatZAR(product.priceCents)}</p>
              <fieldset className="pd__bundle">
                <legend>Options</legend>
                {['Standard', 'Bundle + save 15%', 'Pro kit'].map((o, i) => (
                  <label key={o}><input type="radio" name={`opt-${product.id}`} defaultChecked={i === 0} /> {o}</label>
                ))}
              </fieldset>
              <Button block href={`/cart/add/${product.slug}`}>{product.inStock ? 'Add to cart' : 'Out of stock'}</Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
