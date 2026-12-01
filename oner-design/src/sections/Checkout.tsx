import type { ReactNode } from 'react';
import type { CheckoutStepId } from '../contracts/checkout';
import { CHECKOUT_PRESETS } from '../contracts/checkout';
import { Button } from '../components/Button';
import { Field } from '../components/Field';

export type CheckoutVariant =
  | 'ck.express' | 'ck.quick' | 'ck.standard' | 'ck.detailed' | 'ck.full' | 'ck.split-summary'
  | 'ck.onepage' | 'ck.wizard-bar' | 'ck.glass-flow' | 'ck.minimal-flow' | 'ck.mobile-first' | 'ck.b2b';

export const CHECKOUT_VARIANTS: readonly CheckoutVariant[] = [
  'ck.express', 'ck.quick', 'ck.standard', 'ck.detailed', 'ck.full', 'ck.split-summary',
  'ck.onepage', 'ck.wizard-bar', 'ck.glass-flow', 'ck.minimal-flow', 'ck.mobile-first', 'ck.b2b',
];

export interface CheckoutContent {
  heading: string;
  consentLabel?: string;
  /** B2B only: quote / purchase-order fields for business buyers. */
  b2b?: boolean;
}

export interface CheckoutProps {
  variant: CheckoutVariant;
  content: CheckoutContent;
  /** Order totals shown in summaries (surface:shop owns the numbers). */
  totalCents: number;
  totalLabel?: string;
}

const VARIANT_PRESET: Record<CheckoutVariant, string> = {
  'ck.express': 'express-2', 'ck.quick': 'standard-3', 'ck.standard': 'full-4', 'ck.detailed': 'full-4',
  'ck.full': 'enterprise-5', 'ck.split-summary': 'full-4', 'ck.onepage': 'standard-3',
  'ck.wizard-bar': 'full-4', 'ck.glass-flow': 'full-4', 'ck.minimal-flow': 'standard-3',
  'ck.mobile-first': 'standard-3', 'ck.b2b': 'full-4',
};

const STEP_FIELDS: Record<CheckoutStepId, ReactNode> = {
  contact: (
    <>
      <Field label="Full name" autoComplete="name" />
      <Field label="Email" type="email" autoComplete="email" />
      <Field label="Mobile number" type="tel" autoComplete="tel" hint="For delivery updates" />
    </>
  ),
  address: (
    <>
      <Field label="Street address" autoComplete="street-address" />
      <Field label="City" autoComplete="address-level2" />
      <Field label="Postal code" autoComplete="postal-code" />
    </>
  ),
  delivery: (
    <fieldset className="ck__options">
      <legend>Delivery method</legend>
      <label><input type="radio" name="delivery" defaultChecked /> Courier (1–3 days)</label>
      <label><input type="radio" name="delivery" /> Pudo locker</label>
      <label><input type="radio" name="delivery" /> Pickup point</label>
      <label><input type="radio" name="delivery" /> Collect in store</label>
    </fieldset>
  ),
  payment: (
    <fieldset className="ck__options">
      <legend>Payment</legend>
      <label><input type="radio" name="payment" defaultChecked /> Card</label>
      <label><input type="radio" name="payment" /> EFT</label>
      <label><input type="radio" name="payment" /> SnapScan</label>
      <label><input type="radio" name="payment" /> PayFast</label>
    </fieldset>
  ),
  review: (
    <p className="ck__review">Check your details, then place your order. You can still change delivery in the previous step.</p>
  ),
  confirm: (
    <p className="ck__review">Confirm your booking. A deposit invoice will be emailed to you.</p>
  ),
};

export function Checkout({ variant, content, totalCents, totalLabel = 'Total' }: CheckoutProps) {
  const preset = CHECKOUT_PRESETS.find((p) => p.id === VARIANT_PRESET[variant]) ?? CHECKOUT_PRESETS[2];
  const stepper = !(variant === 'ck.onepage');
  const summary = variant === 'ck.split-summary' || variant === 'ck.onepage' || variant === 'ck.b2b' || variant === 'ck.glass-flow';

  return (
    <section className="sec ck" data-ck={variant}>
      <div className="sec__inner">
        <h2 className="ck__title">{content.heading}</h2>

        {stepper && (
          <ol className="ck__steps" data-bar={variant === 'ck.wizard-bar' || undefined}>
            {preset.steps.map((s, i) => (
              <li key={s.id} data-active={i === 0 || undefined}>
                <span className="ck__step-num">{i + 1}</span>
                <span className="ck__step-label">{s.label}</span>
              </li>
            ))}
          </ol>
        )}

        <div className="ck__body" data-summary={summary || undefined}>
          <div className="ck__steps-form">
            {variant === 'ck.onepage'
              ? preset.steps.map((s) => (
                  <details key={s.id} open={s === preset.steps[0]} className="ck__acc">
                    <summary>{s.label}</summary>
                    {STEP_FIELDS[s.id]}
                  </details>
                ))
              : STEP_FIELDS[preset.steps[0].id]}

            {content.b2b || variant === 'ck.b2b' ? (
              <>
                <Field label="Company name" />
                <Field label="Purchase order number" hint="Optional — for approved accounts" />
              </>
            ) : null}

            {/* POPIA consent is mandatory in every preset (§5.9, R18). */}
            <label className="ck__consent">
              <input type="checkbox" required />
              {content.consentLabel ?? 'I agree to the processing of my personal information in line with POPIA and the privacy policy.'}
            </label>

            {!summary && <Button block href="/checkout/pay">Continue to payment</Button>}
          </div>

          {summary && (
            <aside className="ck__summary" data-glass={variant === 'ck.glass-flow' || undefined}>
              <dl><dt>{totalLabel}</dt><dd>{new Intl.NumberFormat('en-ZA', { style: 'currency', currency: 'ZAR', maximumFractionDigits: 0 }).format(totalCents / 100)}</dd></dl>
              <Button block href="/checkout/pay">Pay now</Button>
            </aside>
          )}
        </div>
      </div>
    </section>
  );
}
