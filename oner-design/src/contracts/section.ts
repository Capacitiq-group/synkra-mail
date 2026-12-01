import type { ReactNode } from 'react';

export type BindingMode = 'editor' | 'app' | 'surface' | 'hybrid';

/** §7.A — a section can be reordered, duplicated, hidden, deleted — never re-arranged from inside. */
export const LAYOUT_LOCKED = 'locked' as const;

export interface SectionDefinition<C, V extends string> {
  readonly id: string;
  readonly category: string;
  readonly binding: BindingMode;
  /** The catalog variants (Section 5). Layout only; locked internally. */
  readonly variants: readonly V[];
  /** Which content keys the editor exposes (§7.C). */
  readonly editable: readonly (keyof C & string)[];
  readonly defaults: C;
  readonly layout: typeof LAYOUT_LOCKED;
  /** App sections declare the owning app so empty states can deep-link. */
  readonly app?: 'shop' | 'bookings' | 'jobs' | 'portfolio' | 'forms' | 'blog' | 'email';
}

export interface SectionInstance<C, V extends string> {
  readonly id: string;
  readonly definitionId: string;
  variant: V;
  content: C;
  hidden: boolean;
  /** Locked by the template preset; the merchant can hide but not delete. */
  locked: boolean;
}

export interface Cta { label: string; href: string; }
export interface MediaRef { src: string; alt: string; }
export interface StatItem { value: string; label: string; }
export interface SectionChrome { deepLink?: { label: string; href: string }; }

export type SectionRenderer<C, V extends string> =
  (props: { variant: V; content: C; chrome?: SectionChrome }) => ReactNode;