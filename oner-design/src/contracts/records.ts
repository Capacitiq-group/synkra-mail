/** §8.5 — record schemas from the app backends. */

export interface ProductRecord {
  id: string;
  slug: string;
  title: string;
  description?: string;
  priceCents: number;
  currency: 'ZAR';
  images: { src: string; alt: string }[];
  kind: 'physical' | 'service' | 'digital';
  inStock: boolean;
  bookable?: boolean;
}

export interface ServiceRecord {
  id: string;
  title: string;
  description?: string;
  fromPriceCents?: number;
  currency: 'ZAR';
  icon?: string;
  image?: { src: string; alt: string };
  bookable: boolean;
  quoteOnly: boolean;
  category?: string;
}

export interface TeamMemberRecord {
  id: string;
  name: string;
  role: string;
  avatar?: { src: string; alt: string };
  bio?: string;
}

export interface GalleryImageRecord {
  id: string;
  src: string;
  alt: string;
  caption?: string;
}

export interface BookingRecord {
  id: string;
  serviceId: string;
  startsAt: string;
  durationMinutes: number;
  status: 'pending' | 'confirmed' | 'cancelled';
}

/** ZAR formatting used by every commerce-facing section. */
export function formatZAR(cents: number): string {
  return new Intl.NumberFormat('en-ZA', { style: 'currency', currency: 'ZAR', maximumFractionDigits: 0 })
    .format(cents / 100);
}

/** §5.5 — Portfolio app record: title, client, media, description, tags, links. */
export interface PortfolioRecord {
  id: string;
  title: string;
  client?: string;
  media: { src: string; alt: string };
  description?: string;
  tags?: string[];
  links?: { label: string; href: string }[];
  completedAt?: string;
}

/** §5.16/5.17 — Jobs app record (R14: has a page, a status and dates → app record). */
export interface JobRecord {
  id: string;
  title: string;
  department: string;
  location: string;
  employment: 'permanent' | 'contract' | 'internship' | 'freelance';
  salaryVisible: boolean;
  /** [min, max] in ZAR cents per month. */
  salaryRangeCents?: [number, number];
  description?: string;
  responsibilities?: string[];
  applyHref?: string;
  closesOn?: string;
  featured?: boolean;
  status: 'open' | 'closed' | 'draft';
}

/** §5.23 — Blog app record; also the SEO content engine. */
export interface BlogPostRecord {
  id: string;
  slug: string;
  title: string;
  excerpt?: string;
  hero?: { src: string; alt: string };
  author: { name: string; avatar?: { src: string; alt: string } };
  publishedAt: string;
  category?: string;
  tags?: string[];
  readingMinutes?: number;
  /** Post-page surface only (app-owned rich body). */
  bodyHtml?: string;
}

/** §5.19 — shared ratings schema. POPIA default: first name + initial only. */
export interface TestimonialRecord {
  id: string;
  quote: string;
  /** Display-ready, privacy-shaped (e.g. "Thandi M."). */
  author: string;
  role?: string;
  rating: 1 | 2 | 3 | 4 | 5;
  avatar?: { src: string; alt: string };
  video?: { src: string; alt: string };
  /** editor = curated, shop = live product review feed. */
  source: 'editor' | 'shop';
}

/** §5.13 — Forms app configuration reaches the section as a form spec. */
export interface FormFieldSpec {
  id: string;
  label: string;
  type: 'text' | 'email' | 'tel' | 'textarea' | 'select' | 'checkbox' | 'file';
  required?: boolean;
  options?: string[];
  placeholder?: string;
  hint?: string;
}

export interface FormSpec {
  id: string;
  title?: string;
  fields: FormFieldSpec[];
  submitLabel?: string;
}

/** §5.8/5.9/5.10 — Shop cart and order shapes (surface sections). */
export interface CartLine {
  product: ProductRecord;
  qty: number;
}

export function lineTotalCents(line: CartLine): number {
  return line.product.priceCents * line.qty;
}

export interface OrderSummaryRecord {
  number: string;
  placedAt: string;
  lines: CartLine[];
  subtotalCents: number;
  deliveryCents: number;
  totalCents: number;
  currency: 'ZAR';
  deliveryMethod: 'courier' | 'pudo' | 'collect' | 'digital';
  deliveryLabel: string;
  paymentLabel: string;
  /** WhatsApp order-updates opt-in (POPIA-compliant) — rendered on every variant. */
  whatsappOptIn: boolean;
  timeline?: { label: string; done: boolean }[];
}

/** §5.24 — Bookings app: bookable slot from the availability calendar. */
export interface BookingSlotRecord {
  id: string;
  startsAt: string;
  durationMinutes: number;
  spotsLeft?: number;
}