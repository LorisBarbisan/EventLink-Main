import Stripe from "stripe";

const stripeKey = process.env.STRIPE_SECRET_KEY;
if (!stripeKey) {
  console.warn("⚠️  STRIPE_SECRET_KEY not set — Stripe subscription features are disabled");
}

export const stripe = new Stripe(stripeKey ?? "sk_test_disabled", {
  apiVersion: "2026-08-26.dahlia",
});

export type FmsTier = "pro" | "teams";
export type BillingInterval = "month" | "year";

export const FMS_TIERS: FmsTier[] = ["pro", "teams"];
export const BILLING_INTERVALS: BillingInterval[] = ["month", "year"];

/** First non-empty environment variable from the names given. */
function envPrice(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim()) return value.trim();
  }
  return "";
}

/**
 * Stripe price ids, by tier and billing interval.
 *
 * The monthly ids fall back to the original single-interval variable names so
 * that an environment configured before yearly billing existed keeps working.
 * Read on each call rather than at module load so tests can set the variables.
 */
function priceIds(): Record<FmsTier, Record<BillingInterval, string>> {
  return {
    pro: {
      month: envPrice("STRIPE_PRO_PRICE_ID_MONTHLY", "STRIPE_PRO_PRICE_ID"),
      year: envPrice("STRIPE_PRO_PRICE_ID_YEARLY"),
    },
    teams: {
      month: envPrice("STRIPE_TEAMS_PRICE_ID_MONTHLY", "STRIPE_TEAMS_PRICE_ID"),
      year: envPrice("STRIPE_TEAMS_PRICE_ID_YEARLY"),
    },
  };
}

export async function getOrCreateStripeCustomer(
  employerId: number,
  email: string,
  name: string
): Promise<string> {
  const { storage } = await import("../../storage.js");
  const existing = await storage.getSubscription(employerId);
  if (existing?.stripeCustomerId && !existing.stripeCustomerId.startsWith("dev_bypass_"))
    return existing.stripeCustomerId;
  const customer = await stripe.customers.create({
    email,
    name,
    metadata: { employerId: String(employerId) },
  });
  return customer.id;
}

export async function createCheckoutSession(
  employerId: number,
  email: string,
  name: string,
  tier: FmsTier,
  interval: BillingInterval = "month"
): Promise<string> {
  const customerId = await getOrCreateStripeCustomer(employerId, email, name);
  const priceId = priceIds()[tier][interval];
  if (!priceId) {
    throw new Error(`Price ID not configured for ${tier} billed by ${interval}`);
  }
  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",

    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: {
      trial_period_days: 14,
      metadata: { employerId: String(employerId), tier, interval },
    },
    success_url: `${process.env.APP_URL}/dashboard?tab=billing&subscribed=true`,
    cancel_url: `${process.env.APP_URL}/pricing?cancelled=true`,
    metadata: { employerId: String(employerId), tier, interval },
  });
  if (!session.url) throw new Error("No checkout URL returned from Stripe");
  return session.url;
}

export async function createPortalSession(
  stripeCustomerId: string,
  flow?: "payment_method_update" | "subscription_cancel",
  stripeSubscriptionId?: string | null
): Promise<string> {
  const session = await stripe.billingPortal.sessions.create({
    customer: stripeCustomerId,
    return_url: `${process.env.APP_URL}/dashboard?tab=billing`,
    ...(flow === "payment_method_update" && {
      flow_data: { type: "payment_method_update" },
    }),
    ...(flow === "subscription_cancel" &&
      stripeSubscriptionId && {
        flow_data: {
          type: "subscription_cancel",
          subscription_cancel: { subscription: stripeSubscriptionId },
        },
      }),
  });
  return session.url;
}

/**
 * Resolve a Stripe price id to the tier and interval it represents.
 *
 * Returns null when the id matches nothing configured. Callers must treat null
 * as "unknown" and fall back to the least generous plan — never guess upward.
 * Only non-empty, configured ids can match, so an unset environment variable
 * can no longer be matched by an empty price id.
 */
export function resolvePlan(
  priceId: string | null | undefined
): { tier: FmsTier; interval: BillingInterval } | null {
  const id = (priceId ?? "").trim();
  if (!id) return null;
  const ids = priceIds();
  for (const tier of FMS_TIERS) {
    for (const interval of BILLING_INTERVALS) {
      const configured = ids[tier][interval];
      if (configured && configured === id) return { tier, interval };
    }
  }
  return null;
}
