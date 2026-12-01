import { useState } from 'react';
import '../styles/index.css';
import type { SiteSystem } from '../tokens/types';
import { LANGUAGE_LIST, defaultSiteSystem, enabledStyles } from '../tokens';
import {
  BREADCRUMB_STYLE_IDS, BUTTON_STYLE_IDS, FIELD_STYLE_IDS, FOOTER_STYLE_IDS,
  HEADER_STYLE_IDS, IMAGE_STYLE_IDS, PAGINATION_STYLE_IDS, PALETTE_SEED_IDS,
  SURFACE_STYLE_IDS, FONT_PAIRING_IDS,
} from '../tokens/catalog';
import { ThemeProvider, SiteSystemRoot, useSiteSystem } from '../theme/ThemeProvider';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { Surface } from '../components/Surface';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { TreatedImage } from '../components/TreatedImage';
import { SECTION_REGISTRY, VARIANT_COUNT } from './registry';

const IMG = (seed: string) => `https://picsum.photos/seed/${seed}/900/700`;

/** The eight component token categories, sourced from the guarded catalog. */
const CATEGORIES: { key: keyof SiteSystem; label: string; all: readonly string[] }[] = [
  { key: 'button', label: 'Button', all: BUTTON_STYLE_IDS },
  { key: 'pagination', label: 'Pagination', all: PAGINATION_STYLE_IDS },
  { key: 'breadcrumb', label: 'Breadcrumbs', all: BREADCRUMB_STYLE_IDS },
  { key: 'header', label: 'Header', all: HEADER_STYLE_IDS },
  { key: 'footer', label: 'Footer', all: FOOTER_STYLE_IDS },
  { key: 'card', label: 'Card / surface', all: SURFACE_STYLE_IDS },
  { key: 'field', label: 'Form field', all: FIELD_STYLE_IDS },
  { key: 'image', label: 'Image treatment', all: IMAGE_STYLE_IDS },
];

function SectionPicker({
  label, options, value, onChange,
}: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void }) {
  return (
    <label className="demo__pick">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

function Playground() {
  const { system, set, reset } = useSiteSystem();
  const [onlyEnabled, setOnlyEnabled] = useState(true);
  const [variants, setVariants] = useState<Record<string, string>>(
    () => Object.fromEntries(SECTION_REGISTRY.map((e) => [e.key, e.variants[0]])),
  );
  const setVariant = (key: string, v: string) => setVariants((prev) => ({ ...prev, [key]: v }));

  const opts = (cat: any, all: readonly string[]) =>
    (onlyEnabled ? enabledStyles(system.language, cat) : all) as string[];

  return (
    <div className="demo">
      <aside className="demo__panel">
        <h2>Onboarding — steps 1 &amp; 2</h2>
        <label className="demo__pick">
          <span>Design language</span>
          <select value={system.language} onChange={(e) => set({ language: e.target.value as any })}>
            {LANGUAGE_LIST.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
        <label className="demo__check">
          <input type="checkbox" checked={onlyEnabled} onChange={(e) => setOnlyEnabled(e.target.checked)} />
          Only show styles this language enables
        </label>

        {CATEGORIES.map((c) => (
          <SectionPicker
            key={c.key}
            label={c.label}
            options={opts(c.key, c.all)}
            value={system[c.key] as string}
            onChange={(v) => set({ [c.key]: v } as any)}
          />
        ))}
        <SectionPicker label="Fonts" options={FONT_PAIRING_IDS} value={system.fonts} onChange={(v) => set({ fonts: v as any })} />
        <SectionPicker label="Palette" options={PALETTE_SEED_IDS} value={system.palette} onChange={(v) => set({ palette: v as any })} />
        <button className="demo__reset" onClick={() => reset()}>Reset to language defaults</button>

        <p className="demo__count">
          {SECTION_REGISTRY.length} section categories · {VARIANT_COUNT} variants · 12 languages
        </p>
      </aside>

      <main className="demo__canvas">
        <Header
          brand="Studio Ubuntu"
          announcement="Free delivery on orders over R650"
          nav={[
            { label: 'Home', href: '/' },
            { label: 'About', href: '/about' },
            { label: 'Services', href: '/services', children: [{ label: 'Photography', href: '/s/photography' }, { label: 'Web builds', href: '/s/web' }] },
            { label: 'Work', href: '/work' },
            { label: 'Shop', href: '/shop' },
            { label: 'Contact', href: '/contact' },
          ]}
          cta={{ label: 'Book a call', href: '/book' }}
        />

        <div style={{ maxWidth: 1120, margin: '0 auto', padding: '0 1.25rem' }}>
          <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Catalog', href: '/catalog' }, { label: 'Playground' }]} />
        </div>

        {SECTION_REGISTRY.map((entry) => (
          <section key={entry.key} className="demo__entry" aria-label={entry.label}>
            <header className="demo__entry-head">
              <h2>{entry.label}</h2>
              <SectionPicker
                label="variant"
                options={entry.variants}
                value={variants[entry.key] ?? entry.variants[0]}
                onChange={(v) => setVariant(entry.key, v)}
              />
            </header>
            {entry.render(variants[entry.key] ?? entry.variants[0])}
          </section>
        ))}

        <div className="sec"><div className="sec__inner">
          <h2>Component samples</h2>
          <p style={{ color: 'var(--c-muted)' }}>
            Global styles are implemented once and skinned by the active language — cards, fields and images below
            follow the SiteSystem tokens you picked on the left.
          </p>
          <div className="demo__cards">
            {[1, 2, 3].map((i) => (
              <Surface key={i} image={{ src: IMG(`card${i}`), alt: `Card ${i}` }}>
                <h3>Surface {i}</h3>
                <p>Every card style is implemented once and skinned by the active language.</p>
                <Button styleId={i === 1 ? 'btn.icon-lead' : undefined} icon={i === 1 ? '→' : undefined}>View</Button>
              </Surface>
            ))}
          </div>
          <div className="demo__fields">
            <Field label="Full name" placeholder="Thandi Mokoena" />
            <Field label="Email address" type="email" hint="We never share your address." placeholder="you@company.co.za" />
            <Field label="Phone" error="Please enter a South African number." placeholder="+27 82 000 0000" />
            <Field label="Your story" textarea placeholder="Tell us about the business…" />
            <Button block>Send enquiry</Button>
          </div>
          <div className="demo__images">
            {(['im.square', 'im.rounded', 'im.circle', 'im.arch', 'im.polaroid'] as const).map((styleId, i) => (
              <figure key={styleId}>
                <TreatedImage src={IMG(`im-${i}`)} alt={`${styleId} treatment`} styleId={styleId} ratio="1 / 1" />
                <figcaption>{styleId}</figcaption>
              </figure>
            ))}
          </div>
        </div></div>

        <Footer
          brand="Studio Ubuntu"
          blurb="Websites for South African businesses — built on the Oner platform."
          columns={[
            { title: 'Product', links: [{ label: 'Builder', href: '/builder' }, { label: 'Pricing', href: '/pricing' }, { label: 'Apps', href: '/apps' }] },
            { title: 'Company', links: [{ label: 'About', href: '/about' }, { label: 'Careers', href: '/careers' }, { label: 'Contact', href: '/contact' }] },
          ]}
          contact={{ email: 'hello@studio-ubuntu.co.za', phone: '+27 21 555 0100', address: '4 Kloof Street, Gardens, Cape Town' }}
          socials={[{ label: 'Instagram', href: '#' }, { label: 'X', href: '#' }, { label: 'LinkedIn', href: '#' }]}
          legal={['© 2026 Studio Ubuntu (Pty) Ltd', 'VAT 4123456789', 'Privacy (POPIA)', 'Terms']}
        />
      </main>
    </div>
  );
}

export default function App() {
  const [system, setSystem] = useState<SiteSystem>(() => defaultSiteSystem('aurora'));
  return (
    <ThemeProvider system={system} onChange={setSystem}>
      <SiteSystemRoot system={system}>
        <Playground />
      </SiteSystemRoot>
    </ThemeProvider>
  );
}

/* Demo chrome styles (editor-only; sections themselves use tokens.css + the category styles). */
const demoStyles = `
.demo { display:grid; grid-template-columns: 20rem 1fr; min-height:100vh; }
.demo__panel { position:sticky; top:0; height:100vh; overflow:auto; padding:1.25rem; border-right:1px solid var(--c-border); background:var(--c-surface); display:grid; gap:.75rem; align-content:start; font-size:.82rem; }
.demo__panel h2 { font-size:.95rem; margin:0 0 .25rem; }
.demo__pick { display:grid; gap:.25rem; }
.demo__pick span { font-size:.68rem; text-transform:uppercase; letter-spacing:.1em; color:var(--c-muted); font-weight:700; }
.demo__pick select { font:inherit; padding:.4em .5em; border:1px solid var(--c-border); border-radius:6px; background:var(--c-surface); color:var(--c-text); }
.demo__check { display:flex; gap:.5rem; align-items:center; color:var(--c-muted); }
.demo__reset { margin-top:.5rem; font:inherit; padding:.6em 1em; border-radius:6px; border:1px solid var(--c-border); background:var(--c-surface-alt); cursor:pointer; color:var(--c-text); }
.demo__count { margin:1rem 0 0; color:var(--c-muted); font-size:.72rem; border-top:1px solid var(--c-border); padding-top:.75rem; }
.demo__canvas { min-width:0; }
.demo__entry { border-top:1px solid var(--c-border); }
.demo__entry-head { display:flex; gap:1rem; flex-wrap:wrap; align-items:center; justify-content:space-between; padding:1rem 1.25rem; background:var(--c-surface-alt); position:sticky; top:0; z-index:10; border-bottom:1px solid var(--c-border); }
.demo__entry-head h2 { font-size:.85rem; margin:0; font-family:var(--font-body); font-weight:700; letter-spacing:.02em; }
.demo__entry-head .demo__pick { grid-template-columns:auto 1fr; align-items:center; gap:.5rem; font-size:.75rem; }
.demo__entry-head .demo__pick span { font-weight:400; text-transform:none; letter-spacing:0; color:var(--c-muted); }
.demo__cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(16rem,1fr)); gap:1.5rem; }
.demo__fields { display:grid; gap:1.25rem; max-width:460px; margin-top:2rem; }
.demo__images { display:flex; flex-wrap:wrap; gap:1.5rem; margin-top:2rem; }
.demo__images figure { margin:0; text-align:center; width:150px; }
.demo__images figcaption { font-size:.72rem; color:var(--c-muted); margin-top:.4rem; }
@media (max-width:60rem){ .demo { grid-template-columns:1fr; } .demo__panel { position:static; height:auto; } .demo__entry-head { position:static; } }
`;
if (typeof document !== 'undefined') {
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: demoStyles }));
}
