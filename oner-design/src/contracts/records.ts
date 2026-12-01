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