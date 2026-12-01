import { useState } from 'react';
import { Button } from '../components/Button';

/* ============ §5.25 — POPIA consent chrome (cc.*) — platform requirement ============ */

export type ConsentVariant = 'cc.banner' | 'cc.card' | 'cc.footer-min' | 'cc.settings';
export const CONSENT_VARIANTS: readonly ConsentVariant[] = ['cc.banner', 'cc.card', 'cc.footer-min', 'cc.settings'];

export interface ConsentContent {
  message?: string;
  policyHref?: string;
  acceptLabel?: string;
  /** Toggle categories for cc.card / cc.settings. */
  categories?: { id: string; label: string; note?: string; locked?: boolean }[];
}

export function Consent({ variant, content }: { variant: ConsentVariant; content?: ConsentContent }) {
  const c = content ?? {};
  const categories = c.categories ?? [
    { id: 'essential', label: 'Essential', note: 'Required for the site to work', locked: true },
    { id: 'analytics', label: 'Analytics', note: 'Anonymous usage statistics' },
    { id: 'marketing', label: 'Marketing', note: 'Campaign and ad measurement' },
  ];
  const [prefs, setPrefs] = useState<Record<string, boolean>>({ analytics: true, marketing: false });

  const body = (
    <>
      <p>{c.message ?? 'We use cookies to run this site well and — only with your say-so — to measure marketing. POPIA gives you the control.'}</p>
      {c.policyHref && <a className="cc__policy" href={c.policyHref}>Privacy policy</a>}
    </>
  );

  if (variant === 'cc.banner') {
    return (
      <div className="cc cc--banner" data-cc={variant} role="dialog" aria-label="Cookie consent">
        {body}
        <div className="cc__actions">
          <Button>{c.acceptLabel ?? 'Accept all'}</Button>
          <Button tone="secondary">Essential only</Button>
        </div>
      </div>
    );
  }

  if (variant === 'cc.footer-min') {
    return (
      <div className="cc cc--footer" data-cc={variant}>
        {body}
        <Button styleId="btn.text">Cookie settings</Button>
      </div>
    );
  }

  return (
    <div className={variant === 'cc.card' ? 'sec cc' : 'sec cc'} data-cc={variant} role={variant === 'cc.settings' ? 'region' : undefined} aria-label="Consent preferences">
      <div className="cc__panel">
        <h2>{variant === 'cc.settings' ? 'Consent settings' : 'Your privacy choices'}</h2>
        {body}
        <ul className="cc__list">
          {categories.map((cat) => (
            <li key={cat.id}>
              <label>
                <input
                  type="checkbox"
                  checked={cat.locked ? true : prefs[cat.id] ?? false}
                  disabled={cat.locked}
                  onChange={(e) => setPrefs((p) => ({ ...p, [cat.id]: e.target.checked }))}
                />
                <div><strong>{cat.label}</strong>{cat.note && <p>{cat.note}</p>}</div>
              </label>
            </li>
          ))}
        </ul>
        <div className="cc__actions">
          <Button>Save choices</Button>
          <Button tone="secondary">Accept all</Button>
        </div>
      </div>
    </div>
  );
}

/* ============ §5.25 — announcement bar (an.*) ============ */

export type AnnouncementVariant = 'an.solid' | 'an.gradient' | 'an.dismissible' | 'an.countdown' | 'an.glass' | 'an.rotator';
export const ANNOUNCEMENT_VARIANTS: readonly AnnouncementVariant[] = [
  'an.solid', 'an.gradient', 'an.dismissible', 'an.countdown', 'an.glass', 'an.rotator',
];

export interface AnnouncementContent {
  messages: string[];
  href?: string;
  /** Deadline for an.countdown (ISO date). */
  deadline?: string;
}

export function AnnouncementBar({ variant, content }: { variant: AnnouncementVariant; content: AnnouncementContent }) {
  const [dismissed, setDismissed] = useState(false);
  const [idx, setIdx] = useState(0);
  if (dismissed) return null;
  const message = variant === 'an.rotator' ? content.messages[idx % content.messages.length] : content.messages[0];

  return (
    <aside className="an" data-an={variant}>
      <div className="an__text">
        {variant === 'an.countdown' && content.deadline && (
          <span className="an__deadline">
            Ends {new Date(content.deadline).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })} —
          </span>
        )}
        {variant === 'an.rotator' ? (
          <button className="an__rotate" onClick={() => setIdx((i) => i + 1)} aria-label="Next announcement">{message} ↻</button>
        ) : content.href ? <a href={content.href}>{message}</a> : <span>{message}</span>}
      </div>
      {variant === 'an.dismissible' && (
        <button className="an__close" onClick={() => setDismissed(true)} aria-label="Dismiss announcement">×</button>
      )}
    </aside>
  );
}

/* ============ §5.25 — mobile navigation (mn.*) ============ */

export type MobileNavVariant = 'mn.drawer' | 'mn.bottom-tab' | 'mn.fullscreen' | 'mn.glass-drawer' | 'mn.accordion' | 'mn.hub-grid';
export const MOBILE_NAV_VARIANTS: readonly MobileNavVariant[] = [
  'mn.drawer', 'mn.bottom-tab', 'mn.fullscreen', 'mn.glass-drawer', 'mn.accordion', 'mn.hub-grid',
];

export interface MobileNavContent {
  brand: string;
  items: { label: string; href: string; icon?: string }[];
  ctaLabel?: string;
  ctaHref?: string;
}

export function MobileNav({ variant, content }: { variant: MobileNavVariant; content: MobileNavContent }) {
  const items = content.items;

  if (variant === 'mn.bottom-tab') {
    return (
      <nav className="mn mn--tab" data-mn={variant} aria-label="Mobile navigation">
        {items.slice(0, 5).map((i) => (
          <a key={i.href} href={i.href}>{i.icon ?? '⌂'}<span>{i.label}</span></a>
        ))}
      </nav>
    );
  }

  return (
    <nav className="mn" data-mn={variant} aria-label="Mobile navigation">
      <header className="mn__bar">
        <strong className="mn__brand">{content.brand}</strong>
        <button className="mn__burger" aria-label="Open menu" aria-expanded="true"><span /><span /><span /></button>
      </header>

      {variant === 'mn.fullscreen' ? (
        <ul className="mn__full">
          {items.map((i) => <li key={i.href}><a href={i.href}>{i.label}</a></li>)}
          {content.ctaHref && <li><Button href={content.ctaHref}>{content.ctaLabel ?? 'Get started'}</Button></li>}
        </ul>
      ) : variant === 'mn.accordion' ? (
        <ul className="mn__acc">
          <li><details open><summary>Shop</summary><ul><li><a href="/shop">All products</a></li><li><a href="/shop/new">New arrivals</a></li></ul></details></li>
          {items.slice(1).map((i) => <li key={i.href}><a href={i.href}>{i.label}</a></li>)}
        </ul>
      ) : variant === 'mn.hub-grid' ? (
        <ul className="mn__hub">
          {items.map((i) => <li key={i.href}><a href={i.href}>{i.icon ?? '▣'}<span>{i.label}</span></a></li>)}
        </ul>
      ) : (
        <ul className="mn__drawer" data-glass={variant === 'mn.glass-drawer' || undefined}>
          {items.map((i) => <li key={i.href}><a href={i.href}>{i.label}</a></li>)}
          {content.ctaHref && <li><Button href={content.ctaHref}>{content.ctaLabel ?? 'Get started'}</Button></li>}
        </ul>
      )}
    </nav>
  );
}
