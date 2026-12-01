import type { ReactNode } from 'react';
import type { CollectionBinding } from '../contracts/binding';
import type {
  BlogPostRecord, CartLine, FormSpec, JobRecord, OrderSummaryRecord,
  PortfolioRecord, ServiceRecord, TestimonialRecord,
} from '../contracts/records';
import { lineTotalCents } from '../contracts/records';
import { Hero, type HeroContent, type HeroVariant } from '../sections/Hero';
import { About } from '../sections/About';
import { Services, type ServicesVariant } from '../sections/Services';
import { Gallery } from '../sections/Gallery';
import { Portfolio, type PortfolioVariant } from '../sections/Portfolio';
import { Shop, type ShopVariant } from '../sections/Shop';
import { ProductDetail, type ProductDetailVariant } from '../sections/ProductDetail';
import { Cart, type CartVariant } from '../sections/Cart';
import { Checkout, type CheckoutVariant } from '../sections/Checkout';
import { OrderConfirmation, type OrderConfirmVariant } from '../sections/OrderConfirmation';
import { Newsletter, type NewsletterVariant } from '../sections/Newsletter';
import { Forms, type FormsVariant } from '../sections/Forms';
import { Contact, type ContactVariant } from '../sections/Contact';
import { Booking, type BookingVariant } from '../sections/Booking';
import { Team, type TeamVariant } from '../sections/Team';
import { MemberProfile, type MemberProfileVariant } from '../sections/MemberProfile';
import { Blog, type BlogVariant } from '../sections/Blog';
import { BlogPost, type BlogPostVariant } from '../sections/BlogPost';
import { Testimonials, type TestimonialsVariant } from '../sections/Testimonials';
import { StatsBand, type StatsVariant } from '../sections/StatsBand';
import { LogoStrip, type LogoStripVariant } from '../sections/LogoStrip';
import { Faq, type FaqVariant } from '../sections/Faq';
import { Pricing, type PricingVariant } from '../sections/Pricing';
import { CtaBanner, type CtaVariant } from '../sections/CtaBanner';
import { JobsBoard, type JobsBoardVariant } from '../sections/JobsBoard';
import { JobPost, type JobPostVariant } from '../sections/JobPost';
import { NotFound, type NotFoundVariant } from '../sections/UtilityPages';
import { SearchResults, type SearchResultsVariant } from '../sections/UtilityPages';
import { LegalPage, type LegalVariant } from '../sections/UtilityPages';
import { Consent, type ConsentVariant } from '../sections/Chrome';
import { AnnouncementBar, type AnnouncementVariant } from '../sections/Chrome';
import { MobileNav, type MobileNavVariant } from '../sections/Chrome';

const IMG = (seed: string) => `https://picsum.photos/seed/${seed}/900/700`;

/* ---------- demo records (SA-flavoured, ZAR) ---------- */

const products = [
  { id: 'p1', slug: 'fynbos-roast', title: 'Fynbos Roast — 1kg', description: 'Dark roast, honeybush notes.', priceCents: 32000, currency: 'ZAR' as const, images: [{ src: IMG('coffee1'), alt: 'Coffee bag' }], kind: 'physical' as const, inStock: true },
  { id: 'p2', slug: 'karoo-mug', title: 'Karoo Stoneware Mug', description: 'Hand-thrown, 350ml.', priceCents: 18500, currency: 'ZAR' as const, images: [{ src: IMG('mug'), alt: 'Ceramic mug' }], kind: 'physical' as const, inStock: true },
  { id: 'p3', slug: 'studio-print', title: 'Kloof Street — A2 Print', priceCents: 45000, currency: 'ZAR' as const, images: [{ src: IMG('print'), alt: 'Art print' }], kind: 'physical' as const, inStock: false },
  { id: 'p4', slug: 'sites-course', title: 'Build Your Own Site — Course', description: 'Self-paced, 6 modules.', priceCents: 129900, currency: 'ZAR' as const, images: [{ src: IMG('course'), alt: 'Course cover' }], kind: 'digital' as const, inStock: true },
  { id: 'p5', slug: 'brand-sprint', title: 'Brand Sprint (2 weeks)', description: 'Logo, palette, type system.', priceCents: 450000, currency: 'ZAR' as const, images: [{ src: IMG('brand'), alt: 'Brand sprint' }], kind: 'service' as const, inStock: true, bookable: true },
  { id: 'p6', slug: 'ubuntu-hoodie', title: 'Ubuntu Hoodie', priceCents: 89900, currency: 'ZAR' as const, images: [{ src: IMG('hoodie'), alt: 'Hoodie' }], kind: 'physical' as const, inStock: true },
];

const shopBinding: CollectionBinding<(typeof products)[number]> = {
  mode: 'app', app: 'shop', collection: 'products', status: 'ready', records: products,
  deepLink: { label: 'Open Shop app', href: '/admin/apps/shop' },
};

const portfolioItems: PortfolioRecord[] = [
  { id: 'pf1', title: 'Veld & Verde rebrand', client: 'Veld & Verde', media: { src: IMG('veld'), alt: 'Brand system' }, description: 'Full identity and packaging for a regenerative farm co-op.', tags: ['Branding'], completedAt: '2026' },
  { id: 'pf2', title: 'Soweto Sounds festival', client: 'Soweto Sounds', media: { src: IMG('soweto'), alt: 'Festival poster' }, description: 'Campaign, wayfinding and merch.', tags: ['Campaign'], completedAt: '2025' },
  { id: 'pf3', title: 'Braai Bot app', client: 'Braai Bot', media: { src: IMG('braai'), alt: 'App screens' }, description: 'Product design for a cooking timer app.', tags: ['Product'], completedAt: '2025' },
  { id: 'pf4', title: 'Karoo Trail packaging', client: 'Karoo Trail Co.', media: { src: IMG('karoo'), alt: 'Packaging range' }, description: 'Range packaging for hiking snacks.', tags: ['Packaging'], completedAt: '2024' },
];
const portfolioBinding: CollectionBinding<PortfolioRecord> = {
  mode: 'app', app: 'portfolio', collection: 'items', status: 'ready', records: portfolioItems,
  deepLink: { label: 'Open Portfolio app', href: '/admin/apps/portfolio' },
};

const servicesBinding: CollectionBinding<ServiceRecord> = {
  mode: 'hybrid', app: 'shop', collection: 'service_products', status: 'ready',
  deepLink: { label: 'Open Shop app', href: '/admin/apps/shop' },
  records: [
    { id: 's1', title: 'Brand photography', description: 'Half-day shoot with edited deliverables.', fromPriceCents: 450000, currency: 'ZAR', bookable: true, quoteOnly: false, icon: '◉', category: 'Visual' },
    { id: 's2', title: 'Website build', description: 'Five-page site on the builder platform.', fromPriceCents: 1250000, currency: 'ZAR', bookable: false, quoteOnly: true, icon: '▤', category: 'Digital' },
    { id: 's3', title: 'Monthly retainer', description: 'Ongoing content and support.', fromPriceCents: 280000, currency: 'ZAR', bookable: true, quoteOnly: false, icon: '↻', category: 'Digital' },
  ],
};

const posts: BlogPostRecord[] = [
  { id: 'b1', slug: 'sites-for-sa-businesses', title: 'Why every SA small business needs a site this year', excerpt: 'Data, cost and the honest maths of getting online in 2026.', hero: { src: IMG('blog1'), alt: 'Workspace' }, author: { name: 'Thandi Mokoena' }, publishedAt: '2026-11-18', category: 'Guides', readingMinutes: 6, tags: ['business'], bodyHtml: '<p>Getting online used to be a luxury. Now it is the shop front, the phone book and the till. Here is the maths that makes it obvious.</p><h2>The cost side</h2><p>A five-page site on our builder costs less per month than a single magazine ad used to.</p>' },
  { id: 'b2', slug: 'pos-money-notes', title: 'POPIA for shop owners: the 5-minute version', excerpt: 'Consent, cookies and the WhatsApp opt-in, minus the legalese.', hero: { src: IMG('blog2'), alt: 'Notebook' }, author: { name: 'Lerato Dlamini' }, publishedAt: '2026-10-04', category: 'Compliance', readingMinutes: 4, bodyHtml: '<p>Consent is not a checkbox ritual — it is a promise you can keep. Start with the essentials.</p>' },
  { id: 'b3', slug: 'pudo-lockers-explained', title: 'Pudo lockers explained (and when to use them)', excerpt: 'Locker delivery is cheaper than courier for most baskets.', author: { name: 'Sipho Khumalo' }, publishedAt: '2026-09-12', category: 'Logistics', readingMinutes: 5, bodyHtml: '<p>Lockers win on price, couriers win on doorstep delight. Offer both.</p>' },
  { id: 'b4', slug: 'design-language-picks', title: 'Choosing a design language you will not regret', excerpt: 'Twelve languages, one honest test: your worst product photo.', hero: { src: IMG('blog4'), alt: 'Design tools' }, author: { name: 'Thandi Mokoena' }, publishedAt: '2026-08-02', category: 'Design', readingMinutes: 3, bodyHtml: '<p>Aurora is gorgeous — under good photography. If your photos are phone-shot, start with Monolith or Editorial.</p>' },
];
const blogBinding: CollectionBinding<BlogPostRecord> = {
  mode: 'app', app: 'blog', collection: 'posts', status: 'ready', records: posts,
  deepLink: { label: 'Open Blog app', href: '/admin/apps/blog' },
};

const jobs: JobRecord[] = [
  { id: 'j1', title: 'Senior product designer', department: 'Design', location: 'Cape Town (hybrid)', employment: 'permanent', salaryVisible: true, salaryRangeCents: [6500000, 8500000], closesOn: '2027-01-15', featured: true, status: 'open', applyHref: '/jobs/j1/apply' },
  { id: 'j2', title: 'Frontend engineer (React)', department: 'Engineering', location: 'Remote — SA', employment: 'permanent', salaryVisible: true, salaryRangeCents: [7000000, 9500000], closesOn: '2026-12-31', status: 'open', applyHref: '/jobs/j2/apply' },
  { id: 'j3', title: 'Support hero (weekends)', department: 'Customer', location: 'Johannesburg', employment: 'contract', salaryVisible: false, closesOn: '2027-02-01', status: 'open', applyHref: '/jobs/j3/apply' },
  { id: 'j4', title: 'Copy intern', department: 'Marketing', location: 'Cape Town', employment: 'internship', salaryVisible: true, salaryRangeCents: [1500000, 2000000], closesOn: '2026-12-10', status: 'open', applyHref: '/jobs/j4/apply' },
];
const jobsBinding: CollectionBinding<JobRecord> = {
  mode: 'app', app: 'jobs', collection: 'listings', status: 'ready', records: jobs,
  deepLink: { label: 'Open Jobs app', href: '/admin/apps/jobs' },
};

const testimonials: TestimonialRecord[] = [
  { id: 't1', quote: 'We launched on a Saturday and took our first online order before the braai was done.', author: 'Nomsa D.', role: 'Owner, Fynbos Coffee', rating: 5, source: 'editor' },
  { id: 't2', quote: 'The Pudo checkout option cut our delivery costs by a third. Customers love the lockers.', author: 'Pieter v.d. M.', role: 'Karoo Trail Co.', rating: 5, source: 'editor' },
  { id: 't3', quote: 'Booking deposits used to be a spreadsheet nightmare. Now the site handles it.', author: 'Ayanda N.', role: 'Studio on Kloof', rating: 4, source: 'editor' },
  { id: 't4', quote: 'Site was live in an afternoon. Support answered on WhatsApp in ten minutes.', author: 'Johan R.', role: 'Plumber, Pretoria', rating: 5, source: 'shop' },
];
const testimonialsBinding: CollectionBinding<TestimonialRecord> = {
  mode: 'hybrid', status: 'ready', records: testimonials,
  deepLink: { label: 'Open reviews', href: '/admin/apps/shop/reviews' },
};

const slots = [
  { id: 'sl1', startsAt: '2026-12-08T09:00:00+02:00', durationMinutes: 60, spotsLeft: 3 },
  { id: 'sl2', startsAt: '2026-12-08T11:00:00+02:00', durationMinutes: 60, spotsLeft: 1 },
  { id: 'sl3', startsAt: '2026-12-09T14:00:00+02:00', durationMinutes: 90, spotsLeft: 5 },
  { id: 'sl4', startsAt: '2026-12-10T10:00:00+02:00', durationMinutes: 60 },
];
const bookingBinding: CollectionBinding<(typeof slots)[number]> = {
  mode: 'app', app: 'bookings', collection: 'slots', status: 'ready', records: slots,
  deepLink: { label: 'Open Bookings app', href: '/admin/apps/bookings' },
};

const contactFormSpec: FormSpec = {
  id: 'contact-quote', title: 'Send us a message',
  fields: [
    { id: 'name', label: 'Full name', type: 'text', required: true, placeholder: 'Thandi Mokoena' },
    { id: 'email', label: 'Email', type: 'email', required: true, placeholder: 'you@company.co.za' },
    { id: 'phone', label: 'Mobile', type: 'tel', hint: 'For WhatsApp updates' },
    { id: 'service', label: 'What do you need?', type: 'select', required: true, options: ['A new site', 'A shop', 'Bookings', 'Something else'] },
    { id: 'brief', label: 'Tell us about your project', type: 'textarea', required: true },
    { id: 'logo', label: 'Existing logo or photos', type: 'file', hint: 'PNG, JPG or PDF up to 10MB' },
    { id: 'consent', label: 'I am happy to be contacted about this enquiry', type: 'checkbox', required: true },
  ],
  submitLabel: 'Send enquiry',
};

const teamMembers = [
  { id: 't-1', name: 'Thandi Mokoena', role: 'Founder', avatar: { src: IMG('thandi'), alt: 'Thandi' }, bio: 'Started the studio because good websites were priced like luxury goods.' },
  { id: 't-2', name: 'Sipho Khumalo', role: 'Head of Build', avatar: { src: IMG('sipho'), alt: 'Sipho' }, bio: 'Ships sites faster than the kettle boils.' },
  { id: 't-3', name: 'Nadia Patel', role: 'Design', avatar: { src: IMG('nadia'), alt: 'Nadia' }, bio: 'Believes white space is not wasted space.' },
  { id: 't-4', name: 'Lerato Dlamini', role: 'Support', avatar: { src: IMG('lerato'), alt: 'Lerato' }, bio: 'Answers on WhatsApp before the second ring.' },
];

const cartLines: CartLine[] = [
  { product: products[0], qty: 2 },
  { product: products[1], qty: 1 },
];
const cartSubtotal = cartLines.reduce((sum, l) => sum + lineTotalCents(l), 0);

const order: OrderSummaryRecord = {
  number: 'ORD-2481', placedAt: '2026-12-01', lines: cartLines,
  subtotalCents: cartSubtotal, deliveryCents: 0, totalCents: cartSubtotal,
  currency: 'ZAR', deliveryMethod: 'pudo', deliveryLabel: 'Pudo locker — Braamfontein',
  paymentLabel: 'SnapScan', whatsappOptIn: true,
  timeline: [
    { label: 'Order placed', done: true }, { label: 'Packed', done: false },
    { label: 'In transit', done: false }, { label: 'Ready at locker', done: false },
  ],
};

const heroContent: HeroContent = {
  eyebrow: 'Cape Town · since 2014',
  headline: 'Beautiful websites for South African businesses',
  subheadline: 'Pick a design language, add your content, and publish. Commerce, bookings and jobs built in.',
  ctas: [{ label: 'Start building', href: '/start' }, { label: 'See the catalog', href: '/catalog' }],
  media: { src: IMG('cityhero'), alt: 'City studio' },
  badges: ['No code', 'POPIA ready', 'ZAR pricing'],
  gallery: [{ src: IMG('g1'), alt: 'Work 1' }, { src: IMG('g2'), alt: 'Work 2' }, { src: IMG('g3'), alt: 'Work 3' }],
  stats: [{ value: '12', label: 'Design languages' }, { value: '290+', label: 'Section variants' }, { value: 'R0', label: 'Commission on sales' }],
};

export interface RegistryEntry {
  key: string;
  label: string;
  variants: readonly string[];
  /** Optional note shown in the picker. */
  note?: string;
  render: (variant: string) => ReactNode;
}

export const SECTION_REGISTRY: RegistryEntry[] = [
  { key: 'hero', label: 'Hero (§5.1)', variants: ['hr.center', 'hr.split-left', 'hr.split-right', 'hr.fullbleed', 'hr.video', 'hr.glass-panel', 'hr.minimal', 'hr.split-card', 'hr.stat-strip', 'hr.gradient', 'hr.collage', 'hr.search'], render: (v) => <Hero variant={v as HeroVariant} content={heroContent} /> },
  { key: 'about', label: 'About (§5.2)', variants: ['ab.centered', 'ab.split-photo', 'ab.values-grid', 'ab.timeline-story', 'ab.quote-banner', 'ab.stats-sidebar', 'ab.mag-columns', 'ab.founder-note', 'ab.gallery-strip', 'ab.split-video', 'ab.counters-row', 'ab.minimal-text'], render: (v) => <About variant={v as never} content={{ eyebrow: 'Our story', heading: 'Studio Ubuntu', intro: 'We help South African businesses look world-class online.', body: ['We started in a garage in Woodstock and never lost the habit of building things by hand.', 'Every site we ship comes from the same locked, tested library — so it works on day one and on day one thousand.'], media: { src: IMG('about'), alt: 'The studio team' }, values: [{ icon: '◆', title: 'Honest pricing', body: 'Flat rates in rand, no surprises, no lock-in.' }, { icon: '◈', title: 'Real support', body: 'WhatsApp a human, not a bot.' }, { icon: '◇', title: 'Local roots', body: 'Built for South African businesses.' }], stats: [{ value: '11 yrs', label: 'In business' }, { value: '2 400', label: 'Sites' }, { value: '98%', label: 'Renewals' }], timeline: [{ year: '2014', title: 'Founded', body: 'Two people and one laptop.' }, { year: '2019', title: 'First 500 sites', body: 'The library became a platform.' }, { year: '2026', title: 'v1 launch catalog', body: 'Twelve languages, one system.' }], quote: { text: 'The best website is the one you actually finish.', attribution: 'Thandi Mokoena, founder' }, founder: { name: 'Thandi Mokoena', role: 'Founder', avatar: { src: IMG('founder'), alt: 'Thandi' }, note: 'I started this studio because good websites were priced like luxury goods.\nWe fixed that.' }, gallery: [{ src: IMG('g1'), alt: '1' }, { src: IMG('g2'), alt: '2' }, { src: IMG('g3'), alt: '3' }], team: teamMembers, video: { src: 'https://cdn.coverr.co/videos/coverr-typing-on-a-laptop.mp4', alt: 'Inside the studio' }, pillars: [{ icon: '◆', title: 'Design', body: 'Twelve languages, one system.' }, { icon: '◈', title: 'Build', body: 'Locked layouts that never break.' }, { icon: '◇', title: 'Grow', body: 'Apps that plug in as you scale.' }] } as never } /> },
  { key: 'services', label: 'Services (§5.3)', variants: ['sv.grid-3', 'sv.list-detailed', 'sv.split-alternate', 'sv.pricing-hint', 'sv.tabs', 'sv.accordion', 'sv.process', 'sv.columns-mag', 'sv.cards-overlay', 'sv.compact-table', 'sv.bookable', 'sv.quotes'], render: (v) => <Services variant={v as ServicesVariant} content={{ eyebrow: 'What we do', heading: 'Services that ship', intro: 'From first sketch to live site.' }} binding={servicesBinding} /> },
  { key: 'gallery', label: 'Gallery (§5.4)', variants: ['gl.grid-uniform', 'gl.masonry', 'gl.slider', 'gl.lightbox-grid', 'gl.fullbleed-strip', 'gl.hover-reveal', 'gl.story-scroll', 'gl.mosaic', 'gl.two-col-large', 'gl.justified-rows', 'gl.polaroid-wall', 'gl.minimal-grid'], render: (v) => <Gallery variant={v as never} content={{ eyebrow: 'Look book', heading: 'Recent work', images: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `g${n}`, src: IMG(`gal${n}`), alt: `Gallery ${n}`, caption: `Shot ${n}` })) } as never} /> },
  { key: 'portfolio', label: 'Portfolio (§5.5) — app:portfolio', variants: ['pf.grid-cards', 'pf.list-rows', 'pf.featured-large', 'pf.masonry-detail', 'pf.slider-showcase', 'pf.hover-cards', 'pf.case-index', 'pf.split-thumb', 'pf.bento-tiles', 'pf.timeline-projects', 'pf.fullbleed-featured', 'pf.minimal-text'], render: (v) => <Portfolio variant={v as PortfolioVariant} content={{ eyebrow: 'Case studies', heading: 'Selected work', intro: 'Live bindings — these are Portfolio-app records.' }} binding={portfolioBinding} /> },
  { key: 'shop', label: 'Shop catalog (§5.6) — app:shop', variants: ['sp.grid-3', 'sp.grid-4', 'sp.grid-2-large', 'sp.list-rows', 'sp.bento-mixed', 'sp.carousel', 'sp.sidebar-filter', 'sp.top-filter-chips', 'sp.compact-table', 'sp.featured-banner', 'sp.quick-view-grid', 'sp.editorial'], render: (v) => <Shop variant={v as ShopVariant} content={{ eyebrow: 'Shop', heading: 'Browse the range', subheading: 'Shipped anywhere in South Africa.', ctaLabel: 'View all products', filters: ['Coffee', 'Homeware', 'Digital', 'Merch'] }} binding={shopBinding} /> },
  { key: 'product', label: 'Product detail (§5.7) — surface:shop', variants: ['pd.classic-two-col', 'pd.gallery-left', 'pd.stacked', 'pd.glass-panel', 'pd.fullbleed-hero', 'pd.tabs-detail', 'pd.sticky-buy', 'pd.bento-info', 'pd.zoom-showcase', 'pd.minimal-lux', 'pd.bundle-view', 'pd.quote-service'], render: (v) => <ProductDetail variant={v as ProductDetailVariant} product={products[4]} /> },
  { key: 'cart', label: 'Cart (§5.8) — surface:shop', variants: ['ct.drawer', 'ct.page-classic', 'ct.page-two-col', 'ct.minimal-line', 'ct.glass-summary', 'ct.empty-friendly'], render: (v) => <Cart variant={v as CartVariant} content={{ heading: 'Your cart', continueLabel: 'Continue shopping', checkoutLabel: 'Checkout' }} lines={cartLines} subtotalCents={cartSubtotal} /> },
  { key: 'checkout', label: 'Checkout (§5.9) — surface:shop', variants: ['ck.express', 'ck.quick', 'ck.standard', 'ck.detailed', 'ck.full', 'ck.split-summary', 'ck.onepage', 'ck.wizard-bar', 'ck.glass-flow', 'ck.minimal-flow', 'ck.mobile-first', 'ck.b2b'], render: (v) => <Checkout variant={v as CheckoutVariant} content={{ heading: 'Checkout' }} totalCents={cartSubtotal} /> },
  { key: 'order', label: 'Order confirmation (§5.10) — surface:shop', variants: ['oc.classic', 'oc.receipt-card', 'oc.next-steps', 'oc.track'], render: (v) => <OrderConfirmation variant={v as OrderConfirmVariant} content={{ heading: 'Thank you, Thandi!', message: 'Your order is confirmed — the kettle is on us.', continueLabel: 'Keep shopping' }} order={order} /> },
  { key: 'newsletter', label: 'Newsletter (§5.11) — app:email', variants: ['ns.inline-bar', 'ns.banner', 'ns.footer-form', 'ns.modal-lite', 'ns.glass-card', 'ns.split-image', 'ns.popup-minimal', 'ns.inline-block', 'ns.reward', 'ns.whatsapp-optin', 'ns.bigtype', 'ns.card-grid'], render: (v) => <Newsletter variant={v as NewsletterVariant} content={{ eyebrow: 'Stay in the loop', heading: 'One useful email a month', message: 'Launch checklists, SA e-commerce data, zero spam.', submitLabel: 'Subscribe', reward: 'Get 10% off your first order when you join.', privacyHref: '/privacy' }} /> },
  { key: 'forms', label: 'Forms (§5.13) — app:forms', variants: ['fm.single-column', 'fm.two-column', 'fm.card', 'fm.split-info', 'fm.wizard', 'fm.inline-compact', 'fm.glass', 'fm.sectioned', 'fm.upload-first', 'fm.contact-quote', 'fm.minimal-underline', 'fm.conversational'], render: (v) => <Forms variant={v as FormsVariant} content={{ eyebrow: 'Contact', heading: 'Tell us about your project', intro: 'Submissions land in the Forms app and the CRM.', info: [{ title: 'Fast replies', body: 'We answer within one business day — usually faster.' }, { title: 'No pressure', body: 'A quote is not a contract.' }] }} spec={contactFormSpec} /> },
  { key: 'contact', label: 'Contact (§5.15)', variants: ['cn.split-map', 'cn.info-cards', 'cn.full-map', 'cn.centered-cta', 'cn.multi-branch', 'cn.whatsapp-first', 'cn.classic-details', 'cn.glass-panel', 'cn.two-col-form', 'cn.hours-table', 'cn.appointment', 'cn.minimal-strip'], render: (v) => <Contact variant={v as ContactVariant} content={{ heading: 'Come say hello', intro: 'Studio 4, Kloof Street — or anywhere on WhatsApp.', address: '4 Kloof Street, Gardens, Cape Town, 8001', phone: '+27 21 555 0100', email: 'hello@studio-ubuntu.co.za', whatsapp: '+27 82 555 0100', hours: [{ day: 'Monday – Friday', open: '08:30 – 17:00' }, { day: 'Saturday', open: '09:00 – 13:00' }, { day: 'Sunday', open: 'Closed' }], branches: [{ name: 'Cape Town studio', address: '4 Kloof Street, Gardens', phone: '+27 21 555 0100' }, { name: 'Joburg satellite', address: '44 Stanley Ave, Milpark', phone: '+27 11 555 0200' }] }} formSpec={contactFormSpec} /> },
  { key: 'booking', label: 'Booking (§5.24) — app:bookings', variants: ['bk.calendar-card', 'bk.slot-picker', 'bk.staff-select', 'bk.wizard-steps', 'bk.inline-mini', 'bk.class-list', 'bk.glass-panel', 'bk.deposit-first'], render: (v) => <Booking variant={v as BookingVariant} content={{ eyebrow: 'Bookings', heading: 'Book a session', intro: 'Availability is live from the Bookings app.', depositNote: 'A 20% deposit confirms your slot — balance on the day.' }} binding={bookingBinding} services={servicesBinding.records} /> },
  { key: 'team', label: 'Team (§5.12)', variants: ['tm.grid-4-photo', 'tm.grid-3-card', 'tm.list-rows', 'tm.circle-row', 'tm.hover-bio', 'tm.masonry-photos', 'tm.departments', 'tm.featured-founder', 'tm.minimal-names', 'tm.bento-mixed', 'tm.slider', 'tm.cards-overlay'], render: (v) => <Team variant={v as TeamVariant} content={{ eyebrow: 'The humans', heading: 'Small team, big care', members: teamMembers, founderId: 't-1', departments: ['Design', 'Build'] }} /> },
  { key: 'member', label: 'Member profile (§5.12.1)', variants: ['mp.classic', 'mp.timeline', 'mp.quote-first', 'mp.split-photo', 'mp.minimal', 'mp.contact-cta'], render: (v) => <MemberProfile variant={v as MemberProfileVariant} member={teamMembers[0]} content={{ quote: 'The best website is the one you actually finish.', milestones: [{ year: '2014', note: 'First site shipped from a garage in Mowbray.' }, { year: '2019', note: 'Studio opens on Kloof Street.' }, { year: '2026', note: 'v1 launch catalog — twelve languages.' }], contactHref: '/contact' }} /> },
  { key: 'blog', label: 'Blog list (§5.23) — app:blog', variants: ['bl.grid-3', 'bl.featured-grid', 'bl.list-rows', 'bl.magazine', 'bl.masonry', 'bl.timeline', 'bl.category-tabs', 'bl.minimal-index'], render: (v) => <Blog variant={v as BlogVariant} content={{ eyebrow: 'Journal', heading: 'Notes from the studio' }} binding={blogBinding} /> },
  { key: 'post', label: 'Blog post (§5.23.1) — surface:blog', variants: ['bp.classic', 'bp.narrow-read', 'bp.hero-image', 'bp.magazine-columns', 'bp.sidebar-toc', 'bp.minimal-type', 'bp.author-banner', 'bp.related-inline'], render: (v) => <BlogPost variant={v as BlogPostVariant} post={posts[0]} related={posts.slice(1)} content={{ toc: [{ label: 'The maths', href: '#maths' }, { label: 'What it costs', href: '#costs' }, { label: 'Where to start', href: '#start' }] }} /> },
  { key: 'testimonials', label: 'Testimonials (§5.19) — hybrid', variants: ['ts.grid-cards', 'ts.slider', 'ts.featured-quote', 'ts.video-walls', 'ts.rating-summary', 'ts.logo-quotes', 'ts.masonry', 'ts.wall-of-love', 'ts.case-stat', 'ts.glass-cards', 'ts.rotating-spotlight', 'ts.review-feed'], render: (v) => <Testimonials variant={v as TestimonialsVariant} content={{ eyebrow: 'Proof', heading: 'South Africans, in their own words', averageRating: 4.8, ratingCount: 214, stats: [{ value: '2,400+', label: 'Sites launched' }, { value: '4.8/5', label: 'Average rating' }, { value: '10 min', label: 'Median support reply' }] }} binding={testimonialsBinding} /> },
  { key: 'stats', label: 'Stats band (§5.20)', variants: ['st.row-4', 'st.count-up', 'st.gradient-band', 'st.glass-over-media', 'st.minimal-rule', 'st.bento-cells'], render: (v) => <StatsBand variant={v as StatsVariant} content={{ stats: [{ value: '12', label: 'Design languages' }, { value: '290+', label: 'Section variants' }, { value: '2,400+', label: 'Sites launched' }, { value: '99.98%', label: 'Uptime' }], media: { src: IMG('statsbg'), alt: 'Studio' } }} /> },
  { key: 'logos', label: 'Logo strip (§5.21)', variants: ['lg.row-gray', 'lg.marquee', 'lg.grid-cells', 'lg.press-quotes', 'lg.partner-wall', 'lg.badge-row'], render: (v) => <LogoStrip variant={v as LogoStripVariant} content={{ eyebrow: 'Trusted across South Africa', logos: [{ name: 'Fynbos Coffee' }, { name: 'Karoo Trail Co.' }, { name: 'Braai Bot' }, { name: 'Soweto Sounds' }, { name: 'Studio on Kloof' }, { name: 'Veld & Verde', quote: '“The rebrand paid for itself in a season.”' }, { name: 'POPIA Institute', kind: 'Compliance badge' }, { name: 'PayStack Partner', kind: 'Payments' }] }} /> },
  { key: 'faq', label: 'FAQ (§5.14)', variants: ['fq.accordion', 'fq.two-col-accordion', 'fq.categories-tabs', 'fq.list-flat', 'fq.sidebar-index', 'fq.card-grid', 'fq.search-first', 'fq.numbered', 'fq.glass-cards', 'fq.split-icon', 'fq.timeline', 'fq.minimal-plus'], render: (v) => <Faq variant={v as FaqVariant} content={{ eyebrow: 'Answers', heading: 'Frequently asked', intro: 'Editor-managed Q&A pairs — one schema, twelve layouts.', items: [{ question: 'Can I move things inside a section?', answer: 'No — and that is the point. Layouts are locked so your site never looks broken. You pick the variant; we keep the design.', category: 'Builder', icon: '⌘' }, { question: 'How do payments work?', answer: 'Card, EFT, SnapScan and PayFast. Your money goes straight to your gateway — we take no commission.', category: 'Shop', icon: '₽' }, { question: 'Is my customer data POPIA-safe?', answer: 'Yes. Consent, cookies and the WhatsApp opt-in are built in on every relevant section.', category: 'Compliance', icon: '✓' }, { question: 'Can I switch design languages later?', answer: 'Any time — it is a remap, not a rebuild. Content moves with you and you preview before confirming.', category: 'Builder', icon: '↻' }, { question: 'What about delivery?', answer: 'Courier, Pudo lockers and pickup points are all first-class options in checkout.', category: 'Shop', icon: '▤' }], }} /> },
  { key: 'pricing', label: 'Pricing (§5.18)', variants: ['pr.three-tier', 'pr.toggle-monthly', 'pr.table-compare', 'pr.cards-highlight', 'pr.glass-tiers', 'pr.slider-usage', 'pr.minimal-two', 'pr.enterprise-split', 'pr.bento-tiers', 'pr.package-list', 'pr.quote-tier', 'pr.paywall-preview'], render: (v) => <Pricing variant={v as PricingVariant} content={{ eyebrow: 'Pricing', heading: 'Honest rand pricing', intro: 'VAT inclusive. No commission on your sales.', tiers: [{ id: 'starter', name: 'Starter', monthlyCents: 9900, annualCents: 99000, features: ['5 pages', 'Free sites.oner.co.za domain', 'Email support'], cta: { label: 'Start free', href: '/start' } }, { id: 'pro', name: 'Pro', monthlyCents: 24900, annualCents: 249000, features: ['Unlimited pages', 'Custom .co.za domain', 'Shop + bookings apps', 'Priority WhatsApp support'], highlighted: true, cta: { label: 'Go Pro', href: '/start' } }, { id: 'biz', name: 'Business', monthlyCents: 49900, features: ['Everything in Pro', 'Jobs board + blog', 'Multi-staff booking', 'Migration help'], cta: { label: 'Choose Business', href: '/start' } }, { id: 'ent', name: 'Enterprise', quoteOnly: true, features: ['SLA + onboarding', 'Custom apps', 'Dedicated manager'], cta: { label: 'Talk to sales', href: '/contact' } }], compare: [{ feature: 'Pages', values: [false, true, true, true] }, { feature: 'Shop app', values: [false, true, true, true] }, { feature: 'Jobs board', values: [false, false, true, true] }, { feature: 'SLA', values: [false, false, false, true] }] }} /> },
  { key: 'cta', label: 'CTA banner (§5.22)', variants: ['ct.center', 'ct.split', 'ct.gradient', 'ct.glass', 'ct.image-bg', 'ct.countdown', 'ct.whatsapp', 'ct.bigtype'], render: (v) => <CtaBanner variant={v as CtaVariant} content={{ eyebrow: 'Limited launch pricing', headline: 'Your site, live this weekend', message: 'Join 2,400+ South African businesses already online.', ctas: [{ label: 'Start building', href: '/start' }, { label: 'See pricing', href: '/pricing' }], media: { src: IMG('ctabg'), alt: 'Team working' }, deadline: '2027-01-31', whatsappNumber: '+27825550100' }} /> },
  { key: 'jobs', label: 'Jobs board (§5.16) — app:jobs', variants: ['jb.list-rows', 'jb.card-grid', 'jb.sidebar-departments', 'jb.search-first', 'jb.featured-pinned', 'jb.table-compact', 'jb.glass-cards', 'jb.grouped-location', 'jb.timeline-recent', 'jb.bento', 'jb.salary-visible', 'jb.minimal-index'], render: (v) => <JobsBoard variant={v as JobsBoardVariant} content={{ eyebrow: 'Careers', heading: 'Join us', intro: 'Live listings from the Jobs app.' }} binding={jobsBinding} /> },
  { key: 'jobpost', label: 'Job post (§5.17) — surface:jobs', variants: ['jd.classic-doc', 'jd.split-apply', 'jd.card-hero', 'jd.sections-tabs', 'jd.minimal-lux', 'jd.company-side', 'jd.qa-fold', 'jd.glass-panel', 'jd.timeline-role', 'jd.apply-first', 'jd.related-bottom', 'jd.print-friendly'], render: (v) => <JobPost variant={v as JobPostVariant} job={jobs[0]} content={{ companyName: 'Studio Ubuntu', aboutCompany: 'We build the platform South African businesses use to get online — and we ship every week.', responsibilities: ['Own the section catalog end-to-end', 'Pair with the design team on language skins', 'Keep the build register green', 'Mentor the copy intern'], faq: [{ question: 'Do I need to be in Cape Town?', answer: 'Design roles are hybrid; engineering is remote-SA.' }, { question: 'Is there a portfolio ask?', answer: 'Yes — shipped work beats school work.' }] }} related={jobs.slice(1, 3).map((j) => ({ id: j.id, title: j.title, href: `/jobs/${j.id}` }))} /> },
  { key: 'nf', label: '404 page (§5.25)', variants: ['nf.minimal', 'nf.playful', 'nf.search', 'nf.links'], render: (v) => <NotFound variant={v as NotFoundVariant} content={{ heading: 'This page wandered off', popularLinks: [{ label: 'Shop', href: '/shop' }, { label: 'Blog', href: '/blog' }, { label: 'Contact', href: '/contact' }] }} /> },
  { key: 'search', label: 'Search results (§5.25)', variants: ['sr.grid', 'sr.list', 'sr.mixed', 'sr.compact', 'sr.filters-left', 'sr.zero-friendly'], render: (v) => <SearchResults variant={v as SearchResultsVariant} query="coffee" results={[{ title: 'Fynbos Roast — 1kg', href: '/product/fynbos-roast', excerpt: 'Dark roast with honeybush notes.', kind: 'product' as const }, { title: 'Where to store beans (blog)', href: '/blog/beans', excerpt: 'Keep them airtight, out of the light.', kind: 'post' as const }, { title: 'Shop', href: '/shop', kind: 'page' as const }, { title: 'Coffee cart franchise', href: '/jobs/cart', kind: 'job' as const }]} /> },
  { key: 'legal', label: 'Legal page (§5.25)', variants: ['lp.doc', 'lp.toc-doc', 'lp.sections', 'lp.print'], render: (v) => <LegalPage variant={v as LegalVariant} content={{ title: 'Privacy Policy', updated: '1 December 2026', sections: [{ heading: 'What we collect', bodyHtml: '<p>Contact details you give us, and anonymous usage analytics.</p>' }, { heading: 'POPIA and you', bodyHtml: '<p>You may access, correct or delete your personal information at any time by emailing our information officer.</p>' }, { heading: 'Cookies', bodyHtml: '<p>Essential cookies keep the site working. Marketing cookies only run with your consent.</p>' }] }} /> },
  { key: 'consent', label: 'POPIA consent (§5.25) — mandatory', variants: ['cc.banner', 'cc.card', 'cc.footer-min', 'cc.settings'], render: (v) => <Consent variant={v as ConsentVariant} content={{ policyHref: '/privacy' }} /> },
  { key: 'announcement', label: 'Announcement bar (§5.25)', variants: ['an.solid', 'an.gradient', 'an.dismissible', 'an.countdown', 'an.glass', 'an.rotator'], render: (v) => <AnnouncementBar variant={v as AnnouncementVariant} content={{ messages: ['Free delivery on orders over R650', 'Launch special — 20% off Pro for 3 months', 'New: Pudo locker checkout'], href: '/pricing', deadline: '2027-01-31' }} /> },
  { key: 'mobilenav', label: 'Mobile navigation (§5.25)', variants: ['mn.drawer', 'mn.bottom-tab', 'mn.fullscreen', 'mn.glass-drawer', 'mn.accordion', 'mn.hub-grid'], render: (v) => <MobileNav variant={v as MobileNavVariant} content={{ brand: 'Studio Ubuntu', items: [{ label: 'Home', href: '/', icon: '⌂' }, { label: 'Shop', href: '/shop', icon: '▤' }, { label: 'Book', href: '/book', icon: '✓' }, { label: 'Blog', href: '/blog', icon: '✎' }, { label: 'Contact', href: '/contact', icon: '☎' }], ctaLabel: 'Get started', ctaHref: '/start' }} /> },
];

export const SECTION_COUNT = SECTION_REGISTRY.length;
export const VARIANT_COUNT = SECTION_REGISTRY.reduce((n, e) => n + e.variants.length, 0);
