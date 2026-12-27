export type PaidPlan = 'plus' | 'pro';
export type BillingPeriod = 'monthly' | 'yearly';

export const PAYMENT_PROMO_END_DATE = '2027-01-15T23:59:59+07:00';

export function getPlanAmountLak(
  plan: PaidPlan,
  billingPeriod: BillingPeriod,
  now = Date.now()
): number {
  if (billingPeriod === 'yearly') return plan === 'plus' ? 390_000 : 990_000;

  const isPromoActive = now < new Date(PAYMENT_PROMO_END_DATE).getTime();
  if (plan === 'plus') return isPromoActive ? 49_000 : 79_000;
  return isPromoActive ? 129_000 : 169_000;
}
