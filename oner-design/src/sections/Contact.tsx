import type { FormSpec } from '../contracts/records';
import { Button } from '../components/Button';
import { Forms } from './Forms';
import { TreatedImage } from '../components/TreatedImage';

export type ContactVariant =
  | 'cn.split-map' | 'cn.info-cards' | 'cn.full-map' | 'cn.centered-cta' | 'cn.multi-branch'
  | 'cn.whatsapp-first' | 'cn.classic-details' | 'cn.glass-panel' | 'cn.two-col-form'
  | 'cn.hours-table' | 'cn.appointment' | 'cn.minimal-strip';

export const CONTACT_VARIANTS: readonly ContactVariant[] = [
  'cn.split-map', 'cn.info-cards', 'cn.full-map', 'cn.centered-cta', 'cn.multi-branch',
  'cn.whatsapp-first', 'cn.classic-details', 'cn.glass-panel', 'cn.two-col-form',
  'cn.hours-table', 'cn.appointment', 'cn.minimal-strip',
];

export interface ContactContent {
  heading: string;
  intro?: string;
  address?: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  hours?: { day: string; open: string }[];
  branches?: { name: string; address: string; phone: string }[];
}

export interface ContactProps {
  variant: ContactVariant;
  content: ContactContent;
  /** Forms-app-bound block embedded in the section (§5.15). */
  formSpec?: FormSpec;
  /** Email address receiving form submissions (shown in empty-state fallback). */
}

export function Contact({ variant, content, formSpec }: ContactProps) {
  const details = (
    <ul className="cn__details">
      {content.address && <li><strong>Address</strong><span>{content.address}</span></li>}
      {content.phone && <li><strong>Phone</strong><a href={`tel:${content.phone.replace(/\s/g, '')}`}>{content.phone}</a></li>}
      {content.email && <li><strong>Email</strong><a href={`mailto:${content.email}`}>{content.email}</a></li>}
      {content.whatsapp && <li><strong>WhatsApp</strong><a href={`https://wa.me/${content.whatsapp.replace(/\D/g, '')}`}>Chat to us</a></li>}
    </ul>
  );

  const hours = content.hours && (
    <table className="cn__hours">
      <tbody>
        {content.hours.map((h) => <tr key={h.day}><th scope="row">{h.day}</th><td>{h.open}</td></tr>)}
      </tbody>
    </table>
  );

  const map = (dataMode: string) => (
    <div className="cn__map" data-mode={dataMode} aria-label="Map placeholder">
      <TreatedImage src="https://picsum.photos/seed/mapsa/1000/620" alt="Map showing our location" ratio="16 / 10" styleId="im.fullbleed" />
    </div>
  );

  const form = formSpec && (
    <Forms
      variant={variant === 'cn.two-col-form' ? 'fm.two-column' : 'fm.single-column'}
      content={{ heading: 'Send us a message' }}
      spec={formSpec}
    />
  );

  return (
    <section className="sec cn" data-cn={variant}>
      <div className="sec__inner">
        <header className="cn__head">
          <h2>{content.heading}</h2>
          {content.intro && <p className="cn__intro">{content.intro}</p>}
        </header>

        {variant === 'cn.split-map' && (
          <div className="cn__split">{map('split')}<div className="cn__side">{details}{form}</div></div>
        )}

        {variant === 'cn.full-map' && (
          <div className="cn__fullmap">{map('full')}<div className="cn__overlay">{details}</div></div>
        )}

        {variant === 'cn.info-cards' && (
          (() => {
            const cards: { t: string; b: string }[] = [];
            if (content.address) cards.push({ t: 'Visit', b: content.address });
            if (content.phone) cards.push({ t: 'Call', b: content.phone });
            if (content.email) cards.push({ t: 'Write', b: content.email });
            if (content.whatsapp) cards.push({ t: 'WhatsApp', b: content.whatsapp });
            return (
              <div className="cn__cards">
                {cards.map((c) => (
                  <div key={c.t} className="cn__card"><h3>{c.t}</h3><p>{c.b}</p></div>
                ))}
              </div>
            );
          })()
        )}

        {variant === 'cn.centered-cta' && (
          <div className="cn__center">{details}{content.whatsapp && <Button href={`https://wa.me/${content.whatsapp.replace(/\D/g, '')}`}>Message us on WhatsApp</Button>}</div>
        )}

        {variant === 'cn.multi-branch' && (
          <ol className="cn__branches">
            {(content.branches ?? []).map((b) => (
              <li key={b.name}><h3>{b.name}</h3><p>{b.address}</p><a href={`tel:${b.phone.replace(/\s/g, '')}`}>{b.phone}</a></li>
            ))}
          </ol>
        )}

        {variant === 'cn.whatsapp-first' && content.whatsapp && (
          <div className="cn__wa-card">
            <p className="cn__eyebrow">Fastest reply</p>
            <h3>Chat to us on WhatsApp</h3>
            <p>Typically we answer within the hour during business hours.</p>
            <Button href={`https://wa.me/${content.whatsapp.replace(/\D/g, '')}`}>Start a chat</Button>
          </div>
        )}

        {variant === 'cn.classic-details' && <div className="cn__classic">{details}{hours}</div>}

        {variant === 'cn.glass-panel' && <div className="cn__panel" data-glass>{details}{form}</div>}

        {variant === 'cn.two-col-form' && <div className="cn__split">{form}{details}</div>}

        {variant === 'cn.hours-table' && <div className="cn__classic">{hours}{details}</div>}

        {variant === 'cn.appointment' && (
          <div className="cn__split">
            {details}
            <div className="cn__book">
              <h3>Book a visit</h3>
              <p>Pick a slot and we will confirm by WhatsApp.</p>
              <Button href="/booking">Open the calendar</Button>
            </div>
          </div>
        )}

        {variant === 'cn.minimal-strip' && (
          <p className="cn__strip">
            {content.email && <a href={`mailto:${content.email}`}>{content.email}</a>}
            {content.phone && <span aria-hidden> · </span>}
            {content.phone && <a href={`tel:${content.phone.replace(/\s/g, '')}`}>{content.phone}</a>}
          </p>
        )}
      </div>
    </section>
  );
}
