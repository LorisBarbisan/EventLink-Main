import { createHmac, randomBytes } from "crypto";
import { db } from "../config/db";
import { webhooks } from "../../../shared/schema";
import type { WebhookEvent } from "../../../shared/schema";
import { eq, and } from "drizzle-orm";

export interface WebhookPayload {
  event: WebhookEvent;
  timestamp: string;
  data: Record<string, unknown>;
}

function generateSecret(): string {
  return "whsec_" + randomBytes(24).toString("hex");
}

function sign(secret: string, body: string): string {
  return "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
}

/** Create a new webhook endpoint for a company. Returns the signing secret once. */
export async function createWebhook(
  companyId: number,
  url: string,
  events: WebhookEvent[]
): Promise<{ id: number; secret: string }> {
  const secret = generateSecret();
  const [row] = await db
    .insert(webhooks)
    .values({ company_id: companyId, url, events, secret })
    .returning({ id: webhooks.id });
  return { id: row.id, secret };
}

/** List all webhooks for a company (secrets are never returned). */
export async function listWebhooks(companyId: number) {
  const rows = await db
    .select({
      id: webhooks.id,
      url: webhooks.url,
      events: webhooks.events,
      is_active: webhooks.is_active,
      created_at: webhooks.created_at,
      last_fired_at: webhooks.last_fired_at,
      last_error: webhooks.last_error,
    })
    .from(webhooks)
    .where(eq(webhooks.company_id, companyId))
    .orderBy(webhooks.created_at);
  return rows;
}

/** Delete a webhook. Returns false if not found or not owned. */
export async function deleteWebhook(webhookId: number, companyId: number): Promise<boolean> {
  const result = await db
    .delete(webhooks)
    .where(and(eq(webhooks.id, webhookId), eq(webhooks.company_id, companyId)))
    .returning({ id: webhooks.id });
  return result.length > 0;
}

/** Toggle a webhook active/inactive. */
export async function setWebhookActive(
  webhookId: number,
  companyId: number,
  active: boolean
): Promise<boolean> {
  const result = await db
    .update(webhooks)
    .set({ is_active: active })
    .where(and(eq(webhooks.id, webhookId), eq(webhooks.company_id, companyId)))
    .returning({ id: webhooks.id });
  return result.length > 0;
}

/**
 * Fire an event to all active webhooks for a company that subscribe to it.
 * Non-blocking — returns immediately; delivery happens in the background.
 * Retries up to 3 times with exponential backoff (5s, 30s, 5min).
 */
export function fireWebhookEvent(
  companyId: number,
  event: WebhookEvent,
  data: Record<string, unknown>
): void {
  // Intentionally not awaited — fire and forget
  deliverEvent(companyId, event, data).catch((err) => {
    console.error(`[webhook] Delivery loop error for company ${companyId} event ${event}:`, err);
  });
}

async function deliverEvent(
  companyId: number,
  event: WebhookEvent,
  data: Record<string, unknown>
): Promise<void> {
  const rows = await db
    .select({ id: webhooks.id, url: webhooks.url, secret: webhooks.secret })
    .from(webhooks)
    .where(and(eq(webhooks.company_id, companyId), eq(webhooks.is_active, true)));

  const targets = rows.filter((r) => (r as any).events?.includes(event) !== false);
  if (targets.length === 0) return;

  const payload: WebhookPayload = {
    event,
    timestamp: new Date().toISOString(),
    data,
  };
  const body = JSON.stringify(payload);

  for (const target of targets) {
    deliverToEndpoint(target.id, target.url, target.secret, body, event).catch(() => {});
  }
}

const RETRY_DELAYS_MS = [5_000, 30_000, 300_000];

async function deliverToEndpoint(
  webhookId: number,
  url: string,
  secret: string,
  body: string,
  event: WebhookEvent,
  attempt = 0
): Promise<void> {
  const signature = sign(secret, body);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-EventLink-Signature": signature,
        "X-EventLink-Event": event,
        "User-Agent": "EventLink-Webhooks/1.0",
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });

    if (response.ok) {
      await db
        .update(webhooks)
        .set({ last_fired_at: new Date(), last_error: null })
        .where(eq(webhooks.id, webhookId));
      return;
    }

    throw new Error(`HTTP ${response.status}`);
  } catch (err: any) {
    const errorMsg = err?.message ?? String(err);
    console.warn(
      `[webhook] Delivery failed (attempt ${attempt + 1}) webhook=${webhookId} url=${url}: ${errorMsg}`
    );

    await db
      .update(webhooks)
      .set({ last_error: `attempt ${attempt + 1}: ${errorMsg}` })
      .where(eq(webhooks.id, webhookId));

    if (attempt < RETRY_DELAYS_MS.length) {
      setTimeout(() => {
        deliverToEndpoint(webhookId, url, secret, body, event, attempt + 1).catch(() => {});
      }, RETRY_DELAYS_MS[attempt]);
    }
  }
}
