import type { FooterStyleId } from '../tokens/types';
import { useSiteSystem } from '../theme/ThemeProvider';
import { Button } from './Button';

export interface FooterColumn { title: string; links: { label: string; href: string }[]; }

export interface FooterProps {
  brand: string;
  blurb?: string;
  columns?: FooterColumn[];
  styleId?: FooterStyleId;
  socials?: { label: string; href: string }[];
  contact?: { email?: string; phone?: string; address?: string };
  legal?: string[];
}

export function Footer({
  brand, blurb, columns = [], styleId, socials = [], contact, legal = [],
}: FooterProps) {
  const { system } = useSiteSystem();
  const id = styleId ?? system.footer;

  return (
    <footer className="ft" data-ft={id}>
      <div className="ft__inner">
        <div className="ft__brand">
          <p className="ft__logo">{brand}</p>
          {blurb && <p className="ft__blurb">{blurb}</p>}
        </div>

        {(id === 'ft.newsletter' || id === 'ft.tiles') && (
          <form className="ft__newsletter" onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="ft-email">Subscribe to our newsletter</label>
            <div className="ft__newsletter-row">
              <input id="ft-email" type="email" placeholder="you@example.co.za" />
              <Button styleId={system.button}>Subscribe</Button>
            </div>
          </form>
        )}

        {id === 'ft.contact' && contact && (
          <address className="ft__contact">
            {contact.address && <span>{contact.address}</span>}
            {contact.phone && <a href={`tel:${contact.phone}`}>{contact.phone}</a>}
            {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
          </address>
        )}

        {columns.length > 0 && id !== 'ft.centered-min' && (
          <div className="ft__cols">
            {columns.map((col) => (
              <div key={col.title} className="ft__col">
                <p className="ft__col-title">{col.title}</p>
                <ul>{col.links.map((l) => <li key={l.label}><a href={l.href}>{l.label}</a></li>)}</ul>
              </div>
            ))}
          </div>
        )}

        {socials.length > 0 && (
          <ul className="ft__social">
            {socials.map((s) => <li key={s.label}><a href={s.href}>{s.label}</a></li>)}
          </ul>
        )}

        {(id === 'ft.legal' || legal.length > 0) && (
          <ul className="ft__legal">
            {legal.map((l) => <li key={l}><a href="#">{l}</a></li>)}
            <li className="ft__popia">POPIA compliant</li>
          </ul>
        )}

        <p className="ft__copy">© {new Date().getFullYear()} {brand}. All rights reserved.</p>
      </div>
    </footer>
  );
}