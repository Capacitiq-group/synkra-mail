import type { ReactNode } from 'react';
import type { BindingMode } from './section';

export type AppId = 'shop' | 'bookings' | 'jobs' | 'portfolio' | 'forms' | 'blog' | 'email';

/** §8.4 — how app data reaches a section. Copy in the editor, records in the app. */
export interface CollectionBinding<T> {
  readonly mode: BindingMode;
  readonly app?: AppId;
  readonly collection?: string;
  readonly status: 'ready' | 'empty' | 'loading' | 'error';
  readonly records: readonly T[];
  /** Friendly deep link into the owning app for empty app-bound sections. */
  readonly deepLink?: { label: string; href: string };
  readonly error?: string;
}

export function boundRecords<T>(b: CollectionBinding<T>): readonly T[] {
  return b.status === 'ready' ? b.records : [];
}

export function isAppBound(mode: BindingMode): boolean {
  return mode === 'app' || mode === 'hybrid';
}

export interface EmptyStateProps {
  title: string;
  body: string;
  deepLink?: { label: string; href: string };
  children?: ReactNode;
}