/** §8.6 — checkout presets: 2 to 5 steps, South African delivery and payment aware. */

export type DeliveryMethod = 'courier' | 'pudo' | 'collect' | 'digital';
export type PaymentMethod = 'card' | 'eft' | 'snapscan' | 'payfast' | 'cash-on-delivery' | 'invoice';

export interface CheckoutStep {
  id: 'contact' | 'address' | 'delivery' | 'payment' | 'review' | 'confirm';
  label: string;
}

export interface CheckoutPreset {
  id: string;
  label: string;
  steps: CheckoutStep[];
  delivery: DeliveryMethod[];
  payments: PaymentMethod[];
  /** POPIA consent is mandatory on every SA checkout preset. */
  popiaConsent: true;
}

const S = (id: CheckoutStep['id'], label: string): CheckoutStep => ({ id, label });

export type CheckoutStepId = CheckoutStep['id'];

export const CHECKOUT_PRESETS: CheckoutPreset[] = [
  {
    id: 'express-2',
    label: 'Express (2 steps)',
    steps: [S('contact', 'Contact & delivery'), S('payment', 'Payment')],
    delivery: ['pudo', 'digital'], payments: ['card', 'snapscan'], popiaConsent: true,
  },
  {
    id: 'standard-3',
    label: 'Standard (3 steps)',
    steps: [S('contact', 'Contact'), S('delivery', 'Delivery'), S('payment', 'Payment')],
    delivery: ['courier', 'pudo', 'collect'], payments: ['card', 'eft', 'snapscan'], popiaConsent: true,
  },
  {
    id: 'full-4',
    label: 'Full (4 steps)',
    steps: [S('contact', 'Contact'), S('delivery', 'Delivery'), S('payment', 'Payment'), S('review', 'Review & pay')],
    delivery: ['courier', 'pudo', 'collect'], payments: ['card', 'eft', 'payfast', 'invoice'], popiaConsent: true,
  },
  {
    id: 'services-4',
    label: 'Services (4 steps)',
    steps: [S('contact', 'Your details'), S('delivery', 'Service address'), S('payment', 'Deposit'), S('confirm', 'Confirm')],
    delivery: ['collect', 'digital'], payments: ['card', 'eft', 'invoice'], popiaConsent: true,
  },
  {
    id: 'enterprise-5',
    label: 'Enterprise (5 steps)',
    steps: [S('contact', 'Contact'), S('delivery', 'Delivery'), S('payment', 'Payment'), S('review', 'Review'), S('confirm', 'Confirm')],
    delivery: ['courier', 'pudo', 'collect'], payments: ['card', 'eft', 'payfast', 'invoice', 'cash-on-delivery'],
    popiaConsent: true,
  },
];