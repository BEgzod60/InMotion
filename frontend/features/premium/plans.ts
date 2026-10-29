/**
 * Subscription plans come from the API (`GET /plans`) and are managed in the
 * admin panel at /admin/plans. This file only holds their shape and the price
 * formatter.
 */
export interface Plan {
  id: string;
  slug: string;
  name: string;
  price_per_day: number;
  price_per_month: number;
  tagline: string | null;
  features: string[];
  cta_label: string;
  is_recommended: boolean;
  is_active: boolean;
  order: number;
}

/** 75000 -> "75 000" (a plain space, the way so'm prices are written here). */
export function formatPrice(amount: number): string {
  return String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
