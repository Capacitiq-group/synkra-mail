import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { TreatedImage } from '../components/TreatedImage';

export type NewsletterVariant =
  | 'ns.inline-bar' | 'ns.banner' | 'ns.footer-form' | 'ns.modal-lite' | 'ns.glass-card'
  | 'ns.split-image' | 'ns.popup-minimal' | 'ns.inline-block' | 'ns.reward' | 'ns.whatsapp-optin'
  | 'ns.bigtype' | 'ns.card-grid';

export const NEWSLETTER_VARIANTS: readonly NewsletterVariant[] = [
  'ns.inline-bar', 'ns.banner', 'ns.footer-form', 'ns.modal-lite', 'ns.glass-card',
  'ns.split-image', 'ns.popup-minimal', 'ns.inline-block', 'ns.reward', 'ns.whatsapp-optin',
  'ns.bigtype', 'ns.card-grid',
];

export interface NewsletterContent {
  eyebrow?: string;
  heading: string;
  message?: string;
  submitLabel?: string;
  placeholder?: string;
  /** Discount hook for ns.reward. */
  reward?: string;
  privacyHref?: string;
}

export interface NewsletterProps {
  variant: NewsletterVariant;
  content: NewsletterContent;
}

/** §5.11 — app:email. Subscribers, double opt-in and consent records live in the app;
 * POPIA: every variant renders the consent checkbox and links the privacy policy. */
export function Newsletter({ variant, content }: NewsletterProps) {
  const consent = (
    <label className="ns__consent">
      <input type="checkbox" required />
      I agree to receive this newsletter and accept the processing of my details under POPIA
      {content.privacyHref && <> — <a href={content.privacyHref}>privacy policy</a></>}.
    </label>
  );

  const form = (
    <form className="ns__form" onSubmit={(e) => e.preventDefault()}>
      {variant === 'ns.inline-bar' || variant === 'ns.footer-form' || variant === 'ns.inline-block' ? (
        <div className="ns__inline-fields">
          <input type="email" placeholder={content.placeholder ?? 'you@company.co.za'} aria-label="Email address" required />
          {consent}
          <Button>{content.submitLabel ?? 'Subscribe'}</Button>
        </div>
      ) : (
        <>
          <Field label="Email address" type="email" placeholder={content.placeholder ?? 'you@company.co.za'} />
          {consent}
          <Button block>{content.submitLabel ?? 'Subscribe'}</Button>
        </>
      )}
    </form>
  );

  const copy = (
    <>
      {content.eyebrow && <p className="ns__eyebrow">{content.eyebrow}</p>}
      <h2>{content.heading}</h2>
      {content.message && <p className="ns__message">{content.message}</p>}
      {variant === 'ns.reward' && content.reward && <p className="ns__reward">{content.reward}</p>}
    </>
  );

  if (variant === 'ns.modal-lite' || variant === 'ns.popup-minimal') {
    return (
      <div className="ns ns--modal" data-ns={variant} role="dialog" aria-modal="false" aria-label="Newsletter signup">
        <div className="ns__modal-card" data-glass={variant === 'ns.modal-lite' || undefined}>
          {copy}
          {form}
        </div>
      </div>
    );
  }

  return (
    <section className="sec ns" data-ns={variant}>
      <div className="sec__inner">
        {variant === 'ns.split-image' && (
          <div className="ns__split">
            <TreatedImage src="https://picsum.photos/seed/newsletter/900/700" alt="Newsletter" ratio="4 / 3" />
            <div className="ns__split-body">{copy}{form}</div>
          </div>
        )}

        {(variant === 'ns.inline-bar' || variant === 'ns.footer-form') && (
          <div className="ns__bar" data-min={variant === 'ns.footer-form' || undefined}>{copy}{form}</div>
        )}

        {variant === 'ns.banner' && (
          <div className="ns__banner">{copy}{form}</div>
        )}

        {(variant === 'ns.glass-card' || variant === 'ns.card-grid' || variant === 'ns.reward') && (
          <div className="ns__card" data-glass={variant === 'ns.glass-card' || undefined} data-grid={variant === 'ns.card-grid' || undefined}>
            {copy}
            {form}
            {variant === 'ns.card-grid' && (
              <ul className="ns__socials" aria-label="Follow us">
                <li>Instagram</li><li>Facebook</li><li>X</li><li>LinkedIn</li>
              </ul>
            )}
          </div>
        )}

        {variant === 'ns.inline-block' && <div className="ns__block">{copy}{form}</div>}

        {variant === 'ns.whatsapp-optin' && (
          <div className="ns__bar" data-wa>
            {copy}
            <form className="ns__form" onSubmit={(e) => e.preventDefault()}>
              <Field label="Mobile number" type="tel" placeholder="+27 82 000 0000" hint="Standard rates apply; unsubscribe any time with STOP." />
              <label className="ns__consent">
                <input type="checkbox" required />
                I agree to WhatsApp updates under POPIA
                {content.privacyHref && <> — <a href={content.privacyHref}>privacy policy</a></>}.
              </label>
              <Button block>{content.submitLabel ?? 'Join on WhatsApp'}</Button>
            </form>
          </div>
        )}

        {variant === 'ns.bigtype' && (
          <div className="ns__bigtype">
            <h2>{content.heading}</h2>
            <form className="ns__form" onSubmit={(e) => e.preventDefault()}>
              <div className="ns__inline-fields">
                <input type="email" placeholder={content.placeholder ?? 'you@company.co.za'} aria-label="Email address" required />
                <Button>{content.submitLabel ?? 'Subscribe'}</Button>
              </div>
              {consent}
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
