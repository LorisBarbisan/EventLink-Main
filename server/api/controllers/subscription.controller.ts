import type { Request, Response } from "express";
import Stripe from "stripe";
import {
  stripe,
  createCheckoutSession,
  createPortalSession,
  resolvePlan,
} from "../services/stripe.service.js";
import { storage } from "../../storage.js";
import { sendEmail } from "../utils/emailService.js";
import {
  fmsTrialStartedEmail,
  fmsTrialEndingSoonEmail,
  fmsPaymentReceivedEmail,
  fmsPaymentFailedEmail,
  fmsSubscriptionCancelledEmail,
} from "../utils/emailTemplates.js";
import { SITE_URL } from "../config/site.js";

const billingUrl = () => `${SITE_URL}/employer-dashboard?tab=fms&section=billing`;

/** Fire-and-forget wrapper — a failed email must never fail the webhook response */
async function trySendBillingEmail(
  employerId: number,
  build: (name: string, email: string) => { subject: string; html: string }
) {
  try {
    const user = await storage.getUser(employerId);
    if (!user?.email) return;
    const name = user.first_name ?? "there";
    const { subject, html } = build(name, user.email);
    await sendEmail({ to: user.email, subject, html });
  } catch (err: any) {
    console.error("Billing email send failed:", err.message);
  }
}

export const createCheckout = async (req: Request, res: Response) => {
  try {
    const employerId = req.user?.id;
    if (!employerId) return res.status(401).json({ error: "Unauthorised" });
    const user = await storage.getUser(employerId);
    const profile = await storage.getRecruiterProfile(employerId);
    if (!user) return res.status(404).json({ error: "User not found" });
    const tier = req.body.tier === "teams" ? "teams" : "pro";
    const interval = req.body.interval === "year" ? "year" : "month";
    const name = (profile as any)?.company_name ?? user.first_name ?? "Employer";
    const url = await createCheckoutSession(employerId, user.email, name, tier, interval);
    return res.json({ url });
  } catch (err: any) {
    console.error("createCheckout error:", err.message);
    return res.status(500).json({ error: "Failed to create checkout session" });
  }
};

export const openPortal = async (req: Request, res: Response) => {
  try {
    const employerId = req.user?.id;
    if (!employerId) return res.status(401).json({ error: "Unauthorised" });
    const sub = await storage.getSubscription(employerId);
    if (!sub) return res.status(404).json({ error: "No subscription found" });
    const flow = req.body?.flow as "payment_method_update" | "subscription_cancel" | undefined;
    const url = await createPortalSession(sub.stripeCustomerId, flow, sub.stripeSubscriptionId);
    return res.json({ url });
  } catch (err: any) {
    console.error("openPortal error:", err.message);
    return res.status(500).json({ error: "Failed to open billing portal" });
  }
};

export const getSubscriptionStatus = async (req: Request, res: Response) => {
  try {
    const employerId = req.user?.id;
    if (!employerId) return res.status(401).json({ error: "Unauthorised" });

    // When Stripe is not configured, treat all employers as subscribed so
    // FMS features are accessible (dev / self-hosted without payment setup)
    if (!process.env.STRIPE_SECRET_KEY) {
      return res.json({ subscribed: true, tier: "pro", interval: "month", status: "active" });
    }

    // Allow specific emails to bypass Stripe (comma-separated env var)
    const alwaysPro = (process.env.FMS_ALWAYS_PRO_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean);
    // Force specific emails to appear as free/unsubscribed (useful for test accounts)
    const alwaysFree = (process.env.FMS_ALWAYS_FREE_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean);
    const user = await storage.getUser(employerId);
    if (user?.email && alwaysPro.includes(user.email)) {
      return res.json({ subscribed: true, tier: "pro", interval: "month", status: "active" });
    }

    const sub = await storage.getSubscription(employerId);

    // alwaysFree: only suppress when there is no real Stripe subscription. Once the
    // user actually pays, a real subscription row exists and we show that instead.
    if (user?.email && alwaysFree.includes(user.email)) {
      const hasRealSub =
        sub?.stripeSubscriptionId && !sub.stripeSubscriptionId.startsWith("dev_bypass_");
      if (!hasRealSub) {
        return res.json({ subscribed: false, tier: null, interval: null, status: null });
      }
    }
    if (!sub) return res.json({ subscribed: false, tier: null, interval: null, status: null });

    // If currentPeriodEnd is missing (subscriptions created before the webhook populated it),
    // fetch it live from Stripe and backfill the DB row.
    let currentPeriodEnd = sub.currentPeriodEnd;
    if (!currentPeriodEnd && sub.stripeSubscriptionId) {
      try {
        const stripeSub = await stripe.subscriptions.retrieve(sub.stripeSubscriptionId);
        const periodEnd = (stripeSub as any).current_period_end;
        if (periodEnd) {
          currentPeriodEnd = new Date(periodEnd * 1000);
          await storage.upsertSubscription({
            employerId,
            stripeCustomerId: sub.stripeCustomerId,
            currentPeriodEnd,
            status: sub.status,
          });
        }
      } catch {
        // non-fatal — just show the fallback text
      }
    }

    return res.json({
      subscribed: sub.status === "active" || sub.status === "trialing",
      tier: sub.tier,
      interval: sub.interval,
      status: sub.status,
      trialEndsAt: sub.trialEndsAt,
      currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      pastDueSince: sub.pastDueSince,
    });
  } catch (err: any) {
    console.error("getSubscriptionStatus error:", err.message);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const listInvoices = async (req: Request, res: Response) => {
  try {
    const employerId = req.user?.id;
    if (!employerId) return res.status(401).json({ error: "Unauthorised" });
    const sub = await storage.getSubscription(employerId);
    if (!sub?.stripeCustomerId) return res.json({ invoices: [] });
    const result = await stripe.invoices.list({
      customer: sub.stripeCustomerId,
      limit: 24,
    });
    const invoices = result.data.map((inv) => ({
      id: inv.id,
      date: inv.created,
      amountPaid: inv.amount_paid,
      currency: inv.currency,
      status: inv.status,
      pdfUrl: inv.invoice_pdf,
      hostedUrl: inv.hosted_invoice_url,
    }));
    return res.json({ invoices });
  } catch (err: any) {
    console.error("listInvoices error:", err.message);
    return res.status(500).json({ error: "Failed to fetch invoices" });
  }
};

export const handleWebhook = async (req: Request, res: Response) => {
  const sig = req.headers["stripe-signature"] as string;
  // Each Stripe endpoint has its own signing secret. This handler is mounted at
  // /api/subscription/webhook, separately from /api/stripe/webhook, so it needs
  // its own. The fallback keeps environments configured before the split working.
  const webhookSecret =
    process.env.STRIPE_SUBSCRIPTION_WEBHOOK_SECRET ?? process.env.STRIPE_WEBHOOK_SECRET!;
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err: any) {
    console.error("Webhook signature verification failed:", err.message);
    return res.status(400).json({ error: `Webhook error: ${err.message}` });
  }
  try {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        const employerId = parseInt(sub.metadata?.employerId ?? "0");
        if (!employerId) break;
        const priceId = sub.items.data[0]?.price?.id ?? "";
        const plan = resolvePlan(priceId);
        if (!plan) {
          console.error(
            `Unrecognised Stripe price "${priceId}" on subscription ${sub.id} for employer ${employerId} — recording as pro/month. Check the STRIPE_*_PRICE_ID_* variables.`
          );
        }
        const tier = plan?.tier ?? "pro";
        const interval = plan?.interval ?? "month";
        await storage.upsertSubscription({
          employerId,
          stripeCustomerId: sub.customer as string,
          stripeSubscriptionId: sub.id,
          tier,
          interval,
          status: sub.status as any,
          trialEndsAt: sub.trial_end ? new Date(sub.trial_end * 1000) : null,
          currentPeriodEnd: (sub as any).current_period_end
            ? new Date((sub as any).current_period_end * 1000)
            : null,
          cancelAtPeriodEnd: sub.cancel_at_period_end,
        });
        if (tier === "teams") {
          try {
            const employer = await storage.getUser(employerId);
            const profile = await storage.getRecruiterProfile(employerId);
            const teamName = profile?.company_name ?? employer?.first_name ?? "My Team";
            await storage.createTeamAccount(employerId, teamName);
          } catch (teamErr: any) {
            console.error("Auto-create team account failed:", teamErr.message);
          }
        }
        // Send trial-started email on first creation only
        if (
          event.type === "customer.subscription.created" &&
          sub.status === "trialing" &&
          sub.trial_end
        ) {
          const trialEndsAt = new Date(sub.trial_end * 1000);
          const tierLabel = tier === "teams" ? "Teams" : "Pro";
          trySendBillingEmail(employerId, (name) =>
            fmsTrialStartedEmail({
              recipientName: name,
              recipientEmail: "",
              tier: tierLabel,
              trialEndsAt,
              billingUrl: billingUrl(),
            })
          );
        }
        // Keep users.subscription_tier in sync so JWT reflects current access
        await storage.updateSubscriptionTier(
          employerId,
          sub.status === "active" || sub.status === "trialing" ? "pro" : "free"
        );
        console.log(`Subscription ${event.type} for employer ${employerId}`);
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const employerId = parseInt(sub.metadata?.employerId ?? "0");
        if (!employerId) break;
        const accessEndsAt = (sub as any).current_period_end
          ? new Date((sub as any).current_period_end * 1000)
          : null;
        await storage.upsertSubscription({
          employerId,
          stripeCustomerId: sub.customer as string,
          stripeSubscriptionId: sub.id,
          status: "canceled",
          cancelAtPeriodEnd: false,
        });
        await storage.updateSubscriptionTier(employerId, "free");
        trySendBillingEmail(employerId, (name) =>
          fmsSubscriptionCancelledEmail({
            recipientName: name,
            recipientEmail: "",
            accessEndsAt,
            billingUrl: billingUrl(),
          })
        );
        console.log(`Subscription cancelled for employer ${employerId}`);
        break;
      }
      case "customer.subscription.trial_will_end": {
        const sub = event.data.object as Stripe.Subscription;
        const employerId = parseInt(sub.metadata?.employerId ?? "0");
        if (!employerId) break;
        if (sub.trial_end) {
          const trialEndsAt = new Date(sub.trial_end * 1000);
          const priceId = sub.items.data[0]?.price?.id ?? "";
          const plan = resolvePlan(priceId);
          const tierLabel = plan?.tier === "teams" ? "Teams" : "Pro";
          trySendBillingEmail(employerId, (name) =>
            fmsTrialEndingSoonEmail({
              recipientName: name,
              recipientEmail: "",
              tier: tierLabel,
              trialEndsAt,
              billingUrl: billingUrl(),
            })
          );
        }
        break;
      }
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = invoice.customer as string;
        const existing = await storage.getSubscriptionByStripeCustomerId(customerId);
        if (existing) {
          const pastDueSince = existing.pastDueSince ?? new Date();
          await storage.upsertSubscription({
            employerId: existing.employerId,
            stripeCustomerId: customerId,
            status: "past_due",
            // Only stamp the time on the first failure; don't reset the clock on retries
            pastDueSince,
          });
          const gracePeriodEnds = new Date(pastDueSince.getTime() + 14 * 24 * 60 * 60 * 1000);
          trySendBillingEmail(existing.employerId, (name) =>
            fmsPaymentFailedEmail({
              recipientName: name,
              recipientEmail: "",
              gracePeriodEnds,
              billingUrl: billingUrl(),
            })
          );
        }
        break;
      }
      case "invoice.payment_succeeded": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = invoice.customer as string;
        const existing = await storage.getSubscriptionByStripeCustomerId(customerId);
        if (existing && existing.status === "past_due") {
          await storage.upsertSubscription({
            employerId: existing.employerId,
            stripeCustomerId: customerId,
            status: "active",
            pastDueSince: null,
          });
          await storage.updateSubscriptionTier(existing.employerId, "pro");
        }
        // Send payment received email for all successful charges (not just recovery)
        if (existing && invoice.amount_paid > 0) {
          const amountFormatted = `£${(invoice.amount_paid / 100).toFixed(2)}`;
          const invoiceUrl = invoice.hosted_invoice_url ?? undefined;
          trySendBillingEmail(existing.employerId, (name) =>
            fmsPaymentReceivedEmail({
              recipientName: name,
              recipientEmail: "",
              amountFormatted,
              invoiceUrl,
              billingUrl: billingUrl(),
            })
          );
        }
        break;
      }
      default:
        console.log(`Unhandled Stripe event: ${event.type}`);
    }
    return res.json({ received: true });
  } catch (err: any) {
    console.error("Webhook processing error:", err.message);
    return res.status(500).json({ error: "Webhook processing failed" });
  }
};
