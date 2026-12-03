/**
 * Display prices for the EventLink FMS.
 *
 * Single source of truth for what the pricing page and the billing panel show.
 * These are display figures only — Stripe is authoritative for what is actually
 * charged, and each figure here must match the amount on the corresponding
 * Stripe price:
 *
 *   pro.month    → STRIPE_PRO_PRICE_ID_MONTHLY
 *   pro.year     → STRIPE_PRO_PRICE_ID_YEARLY
 *   teams.month  → STRIPE_TEAMS_PRICE_ID_MONTHLY
 *   teams.year   → STRIPE_TEAMS_PRICE_ID_YEARLY
 */

export type FmsTier = "pro" | "teams";
export type BillingInterval = "month" | "year";

export const BILLING_INTERVALS: BillingInterval[] = ["month", "year"];

interface PlanPrice {
  /** Amount in whole pounds, for arithmetic. */
  amount: number;
  /** Formatted for display. */
  display: string;
}

interface Plan {
  name: string;
  price: Record<BillingInterval, PlanPrice>;
}

export const FMS_PLANS: Record<FmsTier, Plan> = {
  pro: {
    name: "Pro",
    price: {
      month: { amount: 35, display: "£35" },
      year: { amount: 350, display: "£350" },
    },
  },
  teams: {
    name: "Teams",
    price: {
      month: { amount: 70, display: "£70" },
      year: { amount: 700, display: "£700" },
    },
  },
};

export function planName(tier: FmsTier | string | null): string {
  if (tier === "teams") return FMS_PLANS.teams.name;
  return FMS_PLANS.pro.name;
}

export function planPrice(
  tier: FmsTier | string | null,
  interval: BillingInterval | string | null
): string {
  const plan = tier === "teams" ? FMS_PLANS.teams : FMS_PLANS.pro;
  return interval === "year" ? plan.price.year.display : plan.price.month.display;
}

/** "per month" / "per year", for prose. */
export function intervalLabel(interval: BillingInterval | string | null): string {
  return interval === "year" ? "per year" : "per month";
}

/** Whole months saved by paying yearly, or 0 when there is no saving. */
export function monthsSavedYearly(tier: FmsTier): number {
  const { month, year } = FMS_PLANS[tier].price;
  if (month.amount <= 0) return 0;
  const saving = month.amount * 12 - year.amount;
  return saving > 0 ? Math.round(saving / month.amount) : 0;
}
