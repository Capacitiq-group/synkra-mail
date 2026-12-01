import { useState } from 'react';
import '../styles/index.css';
import type { SiteSystem } from '../tokens/types';
import { LANGUAGE_LIST, defaultSiteSystem, enabledStyles } from '../tokens';
import { ThemeProvider, SiteSystemRoot, useSiteSystem } from '../theme/ThemeProvider';
import { Button } from '../components/Button';
import { Pagination } from '../components/Pagination';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { Surface } from '../components/Surface';
import { Field } from '../components/Field';
import { Hero, HERO_VARIANTS } from '../sections/Hero';
import { About, ABOUT_VARIANTS } from '../sections/About';
import { Services, SERVICES_VARIANTS } from '../sections/Services';
import { Gallery, GALLERY_VARIANTS } from '../sections/Gallery';
import type { CollectionBinding } from '../contracts/binding';

const IMG = (seed: string) => `https://picsum.photos/seed/${seed}/900/700`;

const servicesBinding: CollectionBinding<any> = {
  mode: 'hybrid',
  app: 'shop',
  collection: 'service_products',
  status: 'ready',
  deepLink: { label: 'Open Shop app', href: '/admin/apps/shop' },
  records: [
    { id: 's1', title: 'Brand photography', description: 'Half-day shoot with edited deliverables.', fromPriceCents: 450000, currency: 'ZAR', bookable: true, quoteOnly: false, icon: '◉', category: 'Visual' },
    { id: 's2', title: 'Website build', description: 'Five-page site on the builder platform.', fromPriceCents: 1250000, currency: 'ZAR', bookable: false, quoteOnly: true, icon: '▤', category: 'Digital' },
    { id: 's3', title: 'Monthly retainer', description: 'Ongoing content and support.', fromPriceCents: 280000, currency: 'ZAR', bookable: true, quoteOnly: false, icon: '↻', category: 'Digital' },
  ],
};

function SectionPicker<T extends string>({
  label, options, value, onChange,
}: { label: string; options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <label className="demo__pick">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

function Playground() {
  const { system, set, reset } = useSiteSystem();
  const [page, setPage] = useState(2);
  const [hero, setHero] = useState<typeof HERO_VARIANTS[number]>('hr.split-left');
  const [about, setAbout] = useState<typeof ABOUT_VARIANTS[number]>('ab.values-grid');
  const [services, setServices] = useState<typeof SERVICES_VARIANTS[number]>('sv.grid-3');
  const [gallery, setGallery] = useState<typeof GALLERY_VARIANTS[number]>('gl.masonry');
  const [onlyEnabled, setOnlyEnabled] = useState(true);

  const opts = (cat: any, all: readonly string[]) =>
    (onlyEnabled ? enabledStyles(system.language, cat) : all) as string[];

  return (
    <div className="demo">
      <aside className="demo__panel">
        <h2>Onboarding — step 1 &amp; 2</h2>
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

        <SectionPicker label="Button" options={opts('button', ['btn.pill','btn.rounded','btn.sharp','btn.outline','btn.ghost','btn.glass','btn.gradient','btn.elevated','btn.neubrutal','btn.text','btn.icon-lead','btn.block'])} value={system.button} onChange={(v) => set({ button: v as any })} />
        <SectionPicker label="Pagination" options={opts('pagination', ['pag.numbers','pag.numbers-arrows','pag.dots','pag.dots-counter','pag.load-more','pag.infinite','pag.chunk','pag.pill-tabs','pag.minimal-arrows','pag.progress','pag.numbered-chips','pag.cursor-blocks'])} value={system.pagination} onChange={(v) => set({ pagination: v as any })} />
        <SectionPicker label="Breadcrumbs" options={opts('breadcrumb', ['bc.slash','bc.chevron','bc.dot','bc.arrow','bc.chips','bc.underline','bc.icon-home','bc.back-only','bc.stacked','bc.bordered','bc.glass','bc.hidden'])} value={system.breadcrumb} onChange={(v) => set({ breadcrumb: v as any })} />
        <SectionPicker label="Header" options={opts('header', ['hd.classic','hd.centered','hd.split','hd.stacked','hd.icon-only','hd.mega','hd.sidebar','hd.transparent','hd.glass','hd.announce','hd.two-tier','hd.appbar'])} value={system.header} onChange={(v) => set({ header: v as any })} />
        <SectionPicker label="Footer" options={opts('footer', ['ft.simple','ft.columns','ft.newsletter','ft.contact','ft.sitemap','ft.centered-min','ft.social','ft.split','ft.tiles','ft.legal','ft.bigtype','ft.compact'])} value={system.footer} onChange={(v) => set({ footer: v as any })} />
        <SectionPicker label="Card / surface" options={opts('card', ['sf.flat','sf.outlined','sf.soft','sf.elevated','sf.glass','sf.image-top','sf.overlay','sf.bento','sf.neubrutal','sf.gradient-edge','sf.divided','sf.accent-bar'])} value={system.card} onChange={(v) => set({ card: v as any })} />
        <SectionPicker label="Form field" options={opts('field', ['fl.outline','fl.filled','fl.underline','fl.rounded-lg','fl.glass','fl.boxed-label','fl.floating-label','fl.minimal','fl.pill','fl.sharp','fl.segmented','fl.card'])} value={system.field} onChange={(v) => set({ field: v as any })} />
        <SectionPicker label="Image treatment" options={opts('image', ['im.square','im.rounded','im.circle','im.arch','im.blob','im.duotone','im.grayscale-hover','im.shadow','im.border','im.polaroid','im.collage','im.fullbleed'])} value={system.image} onChange={(v) => set({ image: v as any })} />
        <SectionPicker label="Fonts" options={Object.keys({ 'playfair-inter':1,'dmserif-dmsans':1,'spacegrotesk-inter':1,'fraunces-worksans':1,'poppins-poppins':1,'merriweather-sourcesans':1,'montserrat-opensans':1,'lora-lato':1,'oswald-roboto':1,'baskerville-ptsans':1,'sora-manrope':1,'jetbrains-inter':1 })} value={system.fonts} onChange={(v) => set({ fonts: v as any })} />
        <SectionPicker label="Palette" options={Object.keys({ savanna:1,ocean:1,fynbos:1,karoo:1,'city-slate':1,indigo:1,sunset:1,forest:1,'gold-on-ink':1,monochrome:1,'pastel-pop':1,ubuntu:1 })} value={system.palette} onChange={(v) => set({ palette: v as any })} />
        <button className="demo__reset" onClick={() => reset()}>Reset to language defaults</button>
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
          <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Shop', href: '/shop' }, { label: 'Studio print' }]} />
        </div>

        <div className="demo__var">
          <SectionPicker label="Hero variant" options={HERO_VARIANTS} value={hero} onChange={setHero} />
          <SectionPicker label="About variant" options={ABOUT_VARIANTS} value={about} onChange={setAbout} />
          <SectionPicker label="Services variant" options={SERVICES_VARIANTS} value={services} onChange={setServices} />
          <SectionPicker label="Gallery variant" options={GALLERY_VARIANTS} value={gallery} onChange={setGallery} />
        </div>

        <Hero
          variant={hero}
          content={{
            eyebrow: 'Cape Town · since 2014',
            headline: 'Beautiful websites for South African businesses',
            subheadline: 'Pick a design language, add your content, and publish. Commerce, bookings and jobs built in.',
            ctas: [{ label: 'Start building', href: '/start' }, { label: 'See the catalog', href: '/catalog' }],
            media: { src: IMG('hero'), alt: 'Studio workspace' },
            video: { src: 'https://cdn.coverr.co/videos/coverr-typing-on-a-laptop.mp4', alt: 'Background loop' },
            badges: ['No code', 'POPIA ready', 'ZAR pricing'],
            stats: [{ value: '2 400+', label: 'Sites published' }, { value: '12', label: 'Design languages' }, { value: '70', label: 'Launch templates' }],
            gallery: [{ src: IMG('c1'), alt: 'Collage 1' }, { src: IMG('c2'), alt: 'Collage 2' }, { src: IMG('c3'), alt: 'Collage 3' }],
          }}
        />

        <About
          variant={about}
          content={{
            eyebrow: 'Who we are',
            heading: 'A small studio with a long memory',
            body: [
              'We started in a garage in Woodstock and never lost the habit of building things by hand.',
              'Every site we ship is built from the same locked, tested library — so it works on day one and on day one thousand.',
            ],
            media: { src: IMG('about'), alt: 'The studio team' },
            values: [
              { icon: '◆', title: 'Craft first', body: 'Details that hold up under scrutiny.' },
              { icon: '◈', title: 'Honest pricing', body: 'ZAR, no surprises, no lock-in.' },
              { icon: '◇', title: 'Local roots', body: 'Built for South African businesses.' },
            ],
            stats: [{ value: '11 yrs', label: 'In business' }, { value: '2 400', label: 'Sites' }, { value: '98%', label: 'Renewals' }],
            timeline: [
              { year: '2014', title: 'Founded', body: 'Two people and one laptop.' },
              { year: '2019', title: 'First 500 sites', body: 'The library became a platform.' },
              { year: '2026', title: 'v1 launch catalog', body: 'Twelve languages, one system.' },
            ],
            quote: { text: 'The best website is the one you actually finish.', attribution: 'Thandi Mokoena, founder' },
            founder: { name: 'Thandi Mokoena', role: 'Founder', avatar: { src: IMG('founder'), alt: 'Thandi' }, note: 'I started this studio because good websites were priced like luxury goods.\nWe fixed that.' },
            gallery: [{ src: IMG('g1'), alt: '1' }, { src: IMG('g2'), alt: '2' }, { src: IMG('g3'), alt: '3' }],
            team: [
              { id: 't1', name: 'Thandi M.', role: 'Founder', avatar: { src: IMG('t1'), alt: 'Thandi' } },
              { id: 't2', name: 'Sipho K.', role: 'Design', avatar: { src: IMG('t2'), alt: 'Sipho' } },
              { id: 't3', name: 'Nadia P.', role: 'Build', avatar: { src: IMG('t3'), alt: 'Nadia' } },
            ],
            video: { src: 'https://cdn.coverr.co/videos/coverr-typing-on-a-laptop.mp4', alt: 'Inside the studio' },
            pillars: [
              { icon: '◆', title: 'Design', body: 'Twelve languages, one system.' },
              { icon: '◈', title: 'Build', body: 'Locked layouts that never break.' },
              { icon: '◇', title: 'Grow', body: 'Apps that plug in as you scale.' },
            ],
          }}
        />

        <Services
          variant={services}
          binding={servicesBinding}
          content={{
            eyebrow: 'What we do',
            heading: 'Services',
            intro: 'Editor copy for the story, live records for anything bookable or quotable.',
            steps: [
              { title: 'Brief', body: 'Tell us what the site needs to do.' },
              { title: 'Pick', body: 'Choose a language and a template.' },
              { title: 'Publish', body: 'Go live with content inline.' },
            ],
          }}
        />

        <div className="sec"><div className="sec__inner demo__cards">
          {[1, 2, 3].map((i) => (
            <Surface key={i} image={{ src: IMG(`card${i}`), alt: `Card ${i}` }}>
              <h3>Surface {i}</h3>
              <p>Every card style is implemented once and skinned by the active language.</p>
              <Button styleId={i === 1 ? 'btn.icon-lead' : undefined} icon={i === 1 ? '→' : undefined}>View</Button>
            </Surface>
          ))}
        </div></div>

        <Gallery
          variant={gallery}
          content={{
            eyebrow: 'Selected work',
            heading: 'Gallery',
            images: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({
              id: `img-${i}`, src: IMG(`gal${i}`), alt: `Work ${i}`, caption: `Project ${i} — Cape Town`,
            })),
          }}
        />

        <div className="sec"><div className="sec__inner" style={{ display: 'grid', gap: '1.25rem', maxWidth: 460 }}>
          <Field label="Full name" placeholder=" " />
          <Field label="Email address" type="email" hint="We never share your address." placeholder=" " />
          <Field label="Phone" error="Please enter a South African number." placeholder=" " />
          <Button block>Send enquiry</Button>
        </div></div>

        <div className="sec"><div className="sec__inner">
          <Pagination page={page} pageCount={9} onChange={setPage} totalItems={104} pageSize={12} />
        </div></div>

        <Footer
          brand="Studio Ubuntu"
          blurb="Beautiful websites for South African businesses."
          styleId={system.footer}
          columns={[
            { title: 'Company', links: [{ label: 'About', href: '/about' }, { label: 'Team', href: '/team' }, { label: 'Jobs', href: '/jobs' }] },
            { title: 'Services', links: [{ label: 'Photography', href: '/s/photo' }, { label: 'Web builds', href: '/s/web' }] },
            { title: 'Legal', links: [{ label: 'Privacy', href: '/privacy' }, { label: 'Terms', href: '/terms' }] },
          ]}
          socials={[{ label: 'Instagram', href: '#' }, { label: 'LinkedIn', href: '#' }]}
          contact={{ email: 'hello@studio.co.za', phone: '+27 21 000 0000', address: 'Woodstock, Cape Town' }}
          legal={['Privacy policy', 'Terms of service', 'PAIA manual']}
        />
      </main>

      <style>{`
        .demo { display:grid; grid-template-columns: 20rem 1fr; min-height:100vh; }
        .demo__panel { position:sticky; top:0; height:100vh; overflow:auto; padding:1.25rem; border-right:1px solid var(--c-border); background:var(--c-surface); display:grid; gap:.75rem; align-content:start; font-size:.82rem; }
        .demo__panel h2 { font-size:.95rem; margin:0 0 .25rem; }
        .demo__pick { display:grid; gap:.25rem; }
        .demo__pick span { font-weight:600; color:var(--c-muted); font-size:.72rem; text-transform:uppercase; letter-spacing:.06em; }
        .demo__pick select { font:inherit; padding:.45em .6em; border-radius:6px; border:1px solid var(--c-border); background:var(--c-bg); color:inherit; }
        .demo__check { display:flex; gap:.5rem; align-items:center; font-size:.78rem; }
        .demo__reset { margin-top:.5rem; font:inherit; padding:.6em 1em; border-radius:6px; border:1px solid var(--c-border); background:var(--c-surface-alt); cursor:pointer; }
        .demo__canvas { min-width:0; }
        .demo__var { display:flex; gap:.75rem; flex-wrap:wrap; padding:1rem 1.25rem; max-width:1120px; margin-inline:auto; font-size:.78rem; }
        .demo__cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(16rem,1fr)); gap:1.5rem; }
        @media (max-width:60rem){ .demo { grid-template-columns:1fr; } .demo__panel { position:static; height:auto; } }
      `}</style>
    </div>
  );
}

export default function App() {
  const [system, setSystem] = useState<SiteSystem>(defaultSiteSystem('aurora'));
  return (
    <ThemeProvider system={system} onChange={setSystem}>
      <SiteSystemRoot system={system}>
        <Playground />
      </SiteSystemRoot>
    </ThemeProvider>
  );
}