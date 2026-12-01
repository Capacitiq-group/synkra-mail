import type { OrderSummaryRecord } from '../contracts/records';
import { formatZAR } from '../contracts/records';
import { Button } from '../components/Button';

export type OrderConfirmVariant =
  | 'oc.classic' | 'oc.receipt-card' | 'oc.next-steps' | 'oc.track';

export const ORDER_CONFIRM_VARIANTS: readonly OrderConfirmVariant[] = [
  'oc.classic', 'oc.receipt-card', 'oc.next-steps', 'oc.track',
];

export interface OrderConfirmContent {
  heading: string;
  message?: string;
  continueLabel?: string;
}

export interface OrderConfirmProps {
  variant: OrderConfirmVariant;
  content: OrderConfirmContent;
  /** surface:shop — order data from the Shop app; style chosen in builder (§5.10). */
  order: OrderSummaryRecord;
}

export function OrderConfirmation({ variant, content, order }: OrderConfirmProps) {
  const lines = (
    <ul className="oc__lines">
      {order.lines.map((l) => (
        <li key={l.product.id}>
          <span>{l.product.title} × {l.qty}</span>
          <span>{formatZAR(l.product.priceCents * l.qty)}</span>
        </li>
      ))}
      <li className="oc__delivery"><span>Delivery — {order.deliveryLabel}</span><span>{order.deliveryCents === 0 ? 'Free' : formatZAR(order.deliveryCents)}</span></li>
      <li className="oc__total"><span>Total</span><span>{formatZAR(order.totalCents)}</span></li>
    </ul>
  );

  const whatsapp = (
    /* Every variant includes the WhatsApp order-updates opt-in (POPIA-compliant, §5.10). */
    <label className="oc__whatsapp">
      <input type="checkbox" defaultChecked={order.whatsappOptIn} />
      WhatsApp me order updates (you can unsubscribe any time — see our privacy policy).
    </label>
  );

  const steps = order.timeline ?? [
    { label: 'Order placed', done: true },
    { label: 'Packed', done: false },
    { label: 'In transit', done: false },
    { label: 'Delivered', done: false },
  ];

  return (
    <section className="sec oc" data-oc={variant}>
      <div className="sec__inner">
        <header className="oc__head">
          <h2>{content.heading}</h2>
          {content.message && <p>{content.message}</p>}
          <p className="oc__number">Order {order.number} · {order.placedAt}</p>
        </header>

        {variant === 'oc.classic' && <div className="oc__card">{lines}{whatsapp}</div>}

        {variant === 'oc.receipt-card' && (
          <div className="oc__card oc__receipt">
            <p className="oc__brand">Receipt</p>
            {lines}
            <p className="oc__paid">
              Paid with {order.paymentLabel} — thank you, {order.deliveryMethod === 'collect' ? 'see you at pickup' : 'your order is on its way'}.
            </p>
            {whatsapp}
          </div>
        )}

        {variant === 'oc.next-steps' && (
          <div className="oc__card">
            <ol className="oc__next">
              <li><h3>Check your email</h3><p>Your order confirmation and invoice are on their way.</p></li>
              <li><h3>We pack it</h3><p>You will get a tracking number as soon as it ships.</p></li>
              <li><h3>{order.deliveryMethod === 'collect' ? 'Collect it' : 'Receive it'}</h3><p>{order.deliveryLabel}</p></li>
            </ol>
            {lines}
            {whatsapp}
            <Button href="/shop">{content.continueLabel ?? 'Continue shopping'}</Button>
          </div>
        )}

        {variant === 'oc.track' && (
          <div className="oc__card">
            <ol className="oc__timeline">
              {steps.map((s) => (
                <li key={s.label} data-done={s.done || undefined}>
                  <span className="oc__dot" aria-hidden />
                  <span>{s.label}</span>
                </li>
              ))}
            </ol>
            {lines}
            {whatsapp}
          </div>
        )}
      </div>
    </section>
  );
}
