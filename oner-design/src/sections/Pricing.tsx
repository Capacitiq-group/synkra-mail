import type { Cta } from '../contracts/section';
import { Button } from '../components/Button';

export type PricingVariant =
  | 'pr.three-tier' | 'pr.toggle-monthly' | 'pr.table-compare' | 'pr.cards-highlight' | 'pr.glass-tiers'
  | 'pr.slider-usage' | 'pr.minimal-two' | 'pr.enterprise-split' | 'pr.bento-tiers' | 'pr.package-list'
  | 'pr.quote-tier' | 'pr.paywall-preview';

export const PRICING_VARIANTS: readonly PricingVariant[] = [
  'pr.three-tier', 'pr.toggle-monthly', 'pr.table-compare', 'pr.cards-highlight', 'pr.glass-tiers',
  'pr.slider-usage', 'pr.minimal-two', 'pr.enterprise-split', 'pr.bento-tiers', 'pr.package-list',
  'pr.quote-tier', 'pr.paywall-preview',
];

export interface PricingTier {
  id: string;
  name: string;
  /** ZAR cents per month; omit for quote-only tiers. */
  monthlyCents?: number;
  /** ZAR cents per month billed annually (toggle). */
  annualCents?: number;
  periodNote?: string;
  features: string[];
  highlighted?: boolean;
  cta: Cta;
  /** quote tiers render a contact CTA instead of a price (pr.quote-tier). */
  quoteOnly?: boolean;
}

/** §5.18 — editor content for simple tiers; purchasable plans link to the Shop app.
 * Currency follows South African rand conventions (R-format, no decimals). */
export interface PricingContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
  tiers: PricingTier[];
  /** Feature matrix for pr.table-compare. */
  compare?: { feature: string; values: boolean[] }[];
}

export interface PricingProps {
  variant: PricingVariant;
  content: PricingContent;
}

const zar = (c: number) =>
  new Intl.NumberFormat('en-ZA', { style: 'currency', currency: 'ZAR', maximumFractionDigits: 0 }).format(c / 100);

const priceOf = (t: PricingTier) =>
  t.quoteOnly || t.monthlyCents == null ? 'POA' : zar(t.monthlyCents);

export function Pricing({ variant, content }: PricingProps) {
  const tiers = content.tiers;

  const card = (t: PricingTier) => (
    <article key={t.id} className="pr__card" data-highlight={t.highlighted || undefined}>
      <h3>{t.name}</h3>
      <p className="pr__price">{priceOf(t)}{t.monthlyCents != null && <span className="pr__period">/{t.periodNote ?? 'month'}</span>}</p>
      <ul className="pr__features">
        {t.features.map((f) => <li key={f}>{f}</li>)}
      </ul>
      <Button block href={t.cta.href} tone={t.highlighted ? 'primary' : 'secondary'}>{t.cta.label}</Button>
    </article>
  );

  return (
    <section className="sec pr" data-pr={variant}>
      <div className="sec__inner">
        <header className="pr__head">
          {content.eyebrow && <p className="pr__eyebrow">{content.eyebrow}</p>}
          <h2>{content.heading}</h2>
          {content.intro && <p className="pr__intro">{content.intro}</p>}
        </header>

        {(variant === 'pr.three-tier' || variant === 'pr.toggle-monthly' || variant === 'pr.cards-highlight'
          || variant === 'pr.glass-tiers' || variant === 'pr.bento-tiers' || variant === 'pr.minimal-two'
          || variant === 'pr.quote-tier' || variant === 'pr.paywall-preview') && (
          <div className="pr__cards" data-mode={variant}>
            {tiers.map(card)}
          </div>
        )}

        {variant === 'pr.toggle-monthly' && (
          <p className="pr__toggle-hint" role="note">Annual billing saves two months — shown prices are monthly.</p>
        )}

        {variant === 'pr.table-compare' && (
          <table className="pr__table">
            <thead>
              <tr><th scope="col">Feature</th>{tiers.map((t) => <th key={t.id} scope="col">{t.name}</th>)}</tr>
            </thead>
            <tbody>
              {(content.compare ?? []).map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{row.feature}</th>
                  {row.values.map((v, i) => <td key={i}>{v ? '✓' : '—'}</td>)}
                </tr>
              ))}
              <tr>
                <th scope="row">Price</th>
                {tiers.map((t) => <td key={t.id}>{priceOf(t)}</td>)}
              </tr>
            </tbody>
          </table>
        )}

        {variant === 'pr.slider-usage' && (
          <div className="pr__slider">
            <label htmlFor="usage">Monthly orders</label>
            <input id="usage" type="range" min="0" max="1000" step="50" defaultValue="200" />
            <p className="pr__slider-note">Pricing scales with your usage — the app calculates the exact tier at checkout.</p>
            <div className="pr__cards" data-mode="row">{tiers.map(card)}</div>
          </div>
        )}

        {variant === 'pr.enterprise-split' && (
          <div className="pr__split">
            <div className="pr__cards" data-mode="row">{tiers.filter((t) => !t.quoteOnly).map(card)}</div>
            <div className="pr__enterprise">
              {tiers.filter((t) => t.quoteOnly).map(card)}
            </div>
          </div>
        )}

        {variant === 'pr.package-list' && (
          <ol className="pr__packages">
            {tiers.map((t) => (
              <li key={t.id}>
                <div><h3>{t.name}</h3><p>{t.features.join(' · ')}</p></div>
                <span className="pr__price">{priceOf(t)}</span>
                <Button styleId="btn.text" href={t.cta.href}>{t.cta.label}</Button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
