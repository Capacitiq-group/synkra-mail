import type { CartLine } from '../contracts/records';
import { formatZAR, lineTotalCents } from '../contracts/records';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { TreatedImage } from '../components/TreatedImage';

export type CartVariant =
  | 'ct.drawer' | 'ct.page-classic' | 'ct.page-two-col' | 'ct.minimal-line'
  | 'ct.glass-summary' | 'ct.empty-friendly';

export const CART_VARIANTS: readonly CartVariant[] = [
  'ct.drawer', 'ct.page-classic', 'ct.page-two-col', 'ct.minimal-line',
  'ct.glass-summary', 'ct.empty-friendly',
];

export interface CartContent {
  heading: string;
  continueLabel?: string;
  checkoutLabel?: string;
}

export interface CartProps {
  variant: CartVariant;
  content: CartContent;
  /** surface:shop — contents, totals and vouchers are Shop-app logic (§5.8). */
  lines: CartLine[];
  subtotalCents: number;
  drawerOpen?: boolean;
}

export function Cart({ variant, content, lines, subtotalCents, drawerOpen = true }: CartProps) {
  if (lines.length === 0) {
    return (
      <section className="sec cart" data-cart={variant}>
        <div className="sec__inner">
          <EmptyState
            title={variant === 'ct.empty-friendly' ? 'Your cart is having a rest' : 'Your cart is empty'}
            body="Add something lovely and it will show up here."
            deepLink={{ label: content.continueLabel ?? 'Continue shopping', href: '/shop' }}
          />
        </div>
      </section>
    );
  }

  const summary = (
    <div className="cart__summary" data-glass={variant === 'ct.glass-summary' || undefined}>
      <dl>
        <div><dt>Subtotal</dt><dd>{formatZAR(subtotalCents)}</dd></div>
        <div><dt>Delivery</dt><dd>Calculated at checkout</dd></div>
      </dl>
      <Button block href="/checkout">{content.checkoutLabel ?? 'Checkout'}</Button>
      <Button styleId="btn.text" href="/shop">{content.continueLabel ?? 'Continue shopping'}</Button>
    </div>
  );

  const lineList = (
    <ul className="cart__lines">
      {lines.map((l) => (
        <li key={l.product.id}>
          {l.product.images[0] && <TreatedImage src={l.product.images[0].src} alt={l.product.images[0].alt} ratio="1 / 1" />}
          <div className="cart__line-info">
            <h3>{l.product.title}</h3>
            <p>{formatZAR(l.product.priceCents)} × {l.qty}</p>
          </div>
          <span className="cart__line-total">{formatZAR(lineTotalCents(l))}</span>
        </li>
      ))}
    </ul>
  );

  if (variant === 'ct.drawer') {
    return (
      <aside className="cart cart--drawer" data-cart={variant} data-open={drawerOpen} aria-label="Shopping cart">
        <header className="cart__head"><h2>{content.heading}</h2></header>
        {lineList}
        {summary}
      </aside>
    );
  }

  return (
    <section className="sec cart" data-cart={variant}>
      <div className="sec__inner">
        <h2 className="cart__title">{content.heading}</h2>
        {variant === 'ct.page-two-col' || variant === 'ct.glass-summary' ? (
          <div className="cart__two-col">{lineList}{summary}</div>
        ) : (
          <>{lineList}{summary}</>
        )}
      </div>
    </section>
  );
}
