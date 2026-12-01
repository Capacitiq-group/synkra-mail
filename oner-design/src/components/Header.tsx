import React from 'react';
import type { HeaderStyleId } from '../tokens/types';
import { useSiteSystem } from '../theme/ThemeProvider';

export interface NavItem { label: string; href: string; children?: NavItem[]; }
export interface HeaderProps {
  brand: string;
  nav: NavItem[];
  styleId?: HeaderStyleId;
  announcement?: string;
  utility?: React.ReactNode;
  cartCount?: number;
  cta?: { label: string; href: string };
}

/**
 * One tree, twelve layouts. Parts are repositioned by CSS per data-hd variant —
 * the layout inside each variant stays locked (§7.A).
 */
export function Header({
  brand, nav, styleId, announcement, utility, cartCount = 0, cta,
}: HeaderProps) {
  const { system } = useSiteSystem();
  const id = styleId ?? system.header;

  return (
    <header className="hd" data-hd={id}>
      {(id === 'hd.announce' || announcement) && (
        <div className="hd__announce">{announcement ?? 'Free delivery on orders over R650'}</div>
      )}
      {id === 'hd.two-tier' && (
        <div className="hd__utility">{utility ?? <><span>Mon–Fri 08:00–17:00</span><span>+27 11 000 0000</span></>}</div>
      )}
      <div className="hd__bar">
        <a className="hd__brand" href="/">{brand}</a>

        <nav className="hd__nav" aria-label="Primary">
          <ul className="hd__nav-list">
            {nav.map((item) => (
              <li key={item.label} className="hd__nav-item">
                <a href={item.href}>{item.label}</a>
                {id === 'hd.mega' && item.children?.length ? (
                  <ul className="hd__mega">
                    {item.children.map((c) => <li key={c.label}><a href={c.href}>{c.label}</a></li>)}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </nav>

        <div className="hd__actions">
          {id === 'hd.appbar' && <input className="hd__search" placeholder="Search products" aria-label="Search" />}
          {id === 'hd.appbar' && <a className="hd__icon" href="/account" aria-label="Account">◍</a>}
          {id === 'hd.appbar' && <a className="hd__icon" href="/cart" aria-label="Cart">▤<span className="hd__badge">{cartCount}</span></a>}
          {cta && <a className="btn hd__cta" data-btn={system.button} href={cta.href}>{cta.label}</a>}
          {(id === 'hd.icon-only' || id === 'hd.sidebar') && (
            <button className="hd__burger" aria-label="Menu">☰</button>
          )}
        </div>
      </div>
    </header>
  );
}