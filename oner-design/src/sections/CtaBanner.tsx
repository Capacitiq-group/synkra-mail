import type { Cta, MediaRef } from '../contracts/section';
import { Button } from '../components/Button';
import { TreatedImage } from '../components/TreatedImage';

export type CtaVariant =
  | 'ct.center' | 'ct.split' | 'ct.gradient' | 'ct.glass'
  | 'ct.image-bg' | 'ct.countdown' | 'ct.whatsapp' | 'ct.bigtype';

export const CTA_VARIANTS: readonly CtaVariant[] = [
  'ct.center', 'ct.split', 'ct.gradient', 'ct.glass',
  'ct.image-bg', 'ct.countdown', 'ct.whatsapp', 'ct.bigtype',
];

export interface CtaBannerContent {
  eyebrow?: string;
  headline: string;
  message?: string;
  ctas: Cta[];
  media?: MediaRef;
  /** Promo deadline for ct.countdown (ISO date). */
  deadline?: string;
  whatsappNumber?: string;
}

export interface CtaBannerProps {
  variant: CtaVariant;
  content: CtaBannerContent;
}

/** §5.22 — conversion banner between sections or before the footer. */
export function CtaBanner({ variant, content }: CtaBannerProps) {
  const actions = (
    <div className="ctb__actions">
      {content.ctas.map((c, i) => (
        <Button key={c.label} href={c.href} tone={i === 0 ? 'primary' : 'secondary'}>{c.label}</Button>
      ))}
    </div>
  );

  if (variant === 'ct.whatsapp' && content.whatsappNumber) {
    return (
      <section className="sec ctb ctb--wa" data-ctb={variant}>
        <div className="sec__inner ctb__wa">
          <div>
            <h2>{content.headline}</h2>
            {content.message && <p>{content.message}</p>}
          </div>
          <Button href={`https://wa.me/${content.whatsappNumber.replace(/\D/g, '')}`}>Chat on WhatsApp</Button>
        </div>
      </section>
    );
  }

  return (
    <section className="sec ctb" data-ctb={variant}>
      {variant === 'ct.image-bg' && content.media && (
        <div className="ctb__bg">
          <TreatedImage src={content.media.src} alt={content.media.alt} ratio="21 / 9" styleId="im.fullbleed" />
          <span className="ctb__scrim" aria-hidden />
        </div>
      )}
      <div className={`sec__inner ctb__inner${variant === 'ct.split' ? ' ctb__split-inner' : ''}`}>
        {variant === 'ct.split' ? (
          <div className="ctb__split">
            <div>
              {content.eyebrow && <p className="ctb__eyebrow">{content.eyebrow}</p>}
              <h2>{content.headline}</h2>
            </div>
            {actions}
          </div>
        ) : (
          <div className="ctb__center">
            {content.eyebrow && <p className="ctb__eyebrow">{content.eyebrow}</p>}
            <h2 className={variant === 'ct.bigtype' ? 'ctb__bigtype' : undefined}>{content.headline}</h2>
            {content.message && <p className="ctb__message">{content.message}</p>}
            {variant === 'ct.countdown' && content.deadline && (
              <p className="ctb__countdown" role="timer">
                Ends {new Date(content.deadline).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            )}
            {actions}
          </div>
        )}
      </div>
    </section>
  );
}
