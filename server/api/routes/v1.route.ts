/**
 * Public API v1 — machine-to-machine, authenticated by short-lived bearer tokens.
 *
 * Authentication: POST /api/api-keys/token to exchange key+secret for a token,
 * then pass it as "Authorization: Bearer <token>" on every subsequent request.
 *
 * Every endpoint enforces two gates:
 *   1. The key's scope  (what this integration is permitted to request)
 *   2. The freelancer's grant  (what each person has permitted this company to see)
 *
 * Phase 1 — read-only: bookings, crew, availability.
 * Writes and webhooks are Phase 2 (next epic).
 */

import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticateApiToken, requireScope } from "../middleware/api-auth.middleware";
import { db } from "../config/db";
import {
  bookings,
  jobs,
  users,
  saved_freelancers,
  freelancer_profiles,
  freelancer_date_availability,
  freelancer_grants,
} from "../../../shared/schema";
import { eq, and, gt, isNull, inArray } from "drizzle-orm";
import { storage } from "../../storage.js";
import { WEBHOOK_EVENTS } from "../../../shared/schema";
import type { WebhookEvent } from "../../../shared/schema";
import {
  createWebhook,
  listWebhooks,
  deleteWebhook,
  setWebhookActive,
} from "../services/webhook.service";

const router = Router();

// Per-IP rate limit tighter than the global one — 300 req / 15 min per key
const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  keyGenerator: (req) => String((req as any).companyId ?? req.ip),
  message: { error: "Rate limit exceeded. Try again in 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(apiRateLimit);
router.use(authenticateApiToken);

// ── Helper: resolve granted freelancer ids ────────────────────────────────────
// Returns the set of freelancer ids that have an active grant to this company.
// Every endpoint that may return standing freelancer data must intersect with this set.
async function grantedFreelancerIds(companyId: number): Promise<Set<number>> {
  const rows = await db
    .select({ freelancerId: freelancer_grants.freelancer_id })
    .from(freelancer_grants)
    .where(and(eq(freelancer_grants.company_id, companyId), isNull(freelancer_grants.revoked_at)));
  return new Set(rows.map((r) => r.freelancerId));
}

// ── GET /api/v1/bookings ──────────────────────────────────────────────────────
// Returns bookings for this company. updated_since (ISO 8601) enables cursoring.
// Baseline: booking identity is always returned; freelancer personal data
// requires crew.personal.read scope AND a grant.
router.get("/bookings", requireScope("bookings.read"), async (req, res) => {
  try {
    const companyId = (req as any).companyId as number;
    const scopes: string[] = (req as any).apiScopes ?? [];
    const updatedSince = req.query.updated_since as string | undefined;

    const granted = await grantedFreelancerIds(companyId);

    const conditions: ReturnType<typeof eq>[] = [eq(bookings.employerId, companyId)];
    if (updatedSince) {
      const since = new Date(updatedSince);
      if (isNaN(since.getTime())) {
        return res.status(400).json({ error: "Invalid updated_since date" });
      }
      conditions.push(gt(bookings.updatedAt, since));
    }

    const rows = await db
      .select({
        id: bookings.id,
        status: bookings.status,
        createdAt: bookings.createdAt,
        updatedAt: bookings.updatedAt,
        freelancerId: bookings.freelancerId,
        jobId: bookings.jobId,
        agreedRate: bookings.agreedRate,
        callTime: bookings.callTime,
        venueAddress: bookings.venueAddress,
        jobTitle: jobs.title,
        jobEventDate: jobs.event_date,
        jobLocation: jobs.location,
        freelancerFirstName: users.first_name,
        freelancerLastName: users.last_name,
        freelancerEmail: users.email,
      })
      .from(bookings)
      .innerJoin(jobs, eq(bookings.jobId, jobs.id))
      .innerJoin(users, eq(bookings.freelancerId, users.id))
      .where(and(...conditions));

    const hasPersonal = scopes.includes("crew.personal.read");

    const result = rows.map((row) => {
      const hasGrant = granted.has(row.freelancerId);
      return {
        id: row.id,
        status: row.status,
        created_at: row.createdAt,
        updated_at: row.updatedAt,
        job: {
          id: row.jobId,
          title: row.jobTitle,
          event_date: row.jobEventDate,
          location: row.jobLocation,
        },
        freelancer: {
          id: row.freelancerId,
          first_name: row.freelancerFirstName,
          last_name: row.freelancerLastName,
          // Email only if personal scope + grant
          email: hasPersonal && hasGrant ? row.freelancerEmail : null,
        },
        agreed_rate: row.agreedRate,
        call_time: row.callTime,
        venue_address: row.venueAddress,
      };
    });

    return res.json({
      data: result,
      meta: { count: result.length, updated_since: updatedSince ?? null },
    });
  } catch (error) {
    console.error("v1/bookings error:", error);
    return res.status(500).json({ error: "Failed to fetch bookings" });
  }
});

// ── GET /api/v1/crew ──────────────────────────────────────────────────────────
// Returns saved freelancers for this company.
// Requires crew.read scope; personal details require crew.personal.read + grant.
// Soft-deleted (removed_at IS NOT NULL) are included so cursors can detect removal.
router.get("/crew", requireScope("crew.read"), async (req, res) => {
  try {
    const companyId = (req as any).companyId as number;
    const scopes: string[] = (req as any).apiScopes ?? [];
    const updatedSince = req.query.updated_since as string | undefined;

    const granted = await grantedFreelancerIds(companyId);

    const conditions: ReturnType<typeof eq>[] = [eq(saved_freelancers.recruiter_id, companyId)];
    if (updatedSince) {
      const since = new Date(updatedSince);
      if (isNaN(since.getTime())) {
        return res.status(400).json({ error: "Invalid updated_since date" });
      }
      conditions.push(gt(saved_freelancers.updated_at, since));
    }

    const rows = await db
      .select({
        id: saved_freelancers.id,
        freelancerId: saved_freelancers.freelancer_id,
        createdAt: saved_freelancers.created_at,
        updatedAt: saved_freelancers.updated_at,
        removedAt: saved_freelancers.removed_at,
        firstName: users.first_name,
        lastName: users.last_name,
        email: users.email,
        location: freelancer_profiles.location,
        bio: freelancer_profiles.bio,
      })
      .from(saved_freelancers)
      .innerJoin(users, eq(saved_freelancers.freelancer_id, users.id))
      .leftJoin(freelancer_profiles, eq(freelancer_profiles.user_id, users.id))
      .where(and(...conditions));

    const hasPersonal = scopes.includes("crew.personal.read");

    const result = rows.map((row) => {
      const hasGrant = granted.has(row.freelancerId);
      return {
        id: row.freelancerId,
        saved_at: row.createdAt,
        updated_at: row.updatedAt,
        removed_at: row.removedAt,
        first_name: row.firstName,
        last_name: row.lastName,
        // Personal fields: only if scope + grant
        email: hasPersonal && hasGrant ? row.email : null,
        location: hasPersonal && hasGrant ? row.location : null,
        bio: hasPersonal && hasGrant ? row.bio : null,
      };
    });

    return res.json({
      data: result,
      meta: { count: result.length, updated_since: updatedSince ?? null },
    });
  } catch (error) {
    console.error("v1/crew error:", error);
    return res.status(500).json({ error: "Failed to fetch crew" });
  }
});

// ── GET /api/v1/availability ──────────────────────────────────────────────────
// Returns availability for granted freelancers only.
// Requires availability.read scope.
router.get("/availability", requireScope("availability.read"), async (req, res) => {
  try {
    const companyId = (req as any).companyId as number;
    const updatedSince = req.query.updated_since as string | undefined;

    const granted = await grantedFreelancerIds(companyId);

    if (granted.size === 0) {
      return res.json({ data: [], meta: { count: 0, updated_since: updatedSince ?? null } });
    }

    const conditions: ReturnType<typeof eq>[] = [
      inArray(freelancer_date_availability.freelancer_id, [...granted]),
    ];

    if (updatedSince) {
      const since = new Date(updatedSince);
      if (isNaN(since.getTime())) {
        return res.status(400).json({ error: "Invalid updated_since date" });
      }
      conditions.push(gt(freelancer_date_availability.updated_at, since));
    }

    const rows = await db
      .select({
        freelancer_id: freelancer_date_availability.freelancer_id,
        date: freelancer_date_availability.date,
        status: freelancer_date_availability.status,
        updated_at: freelancer_date_availability.updated_at,
      })
      .from(freelancer_date_availability)
      .where(and(...conditions));

    return res.json({
      data: rows.map((r) => ({
        freelancer_id: r.freelancer_id,
        date: r.date,
        status: r.status,
        updated_at: r.updated_at,
      })),
      meta: { count: rows.length, updated_since: updatedSince ?? null },
    });
  } catch (error) {
    console.error("v1/availability error:", error);
    return res.status(500).json({ error: "Failed to fetch availability" });
  }
});

// ── GET /api/v1/webhooks ──────────────────────────────────────────────────────
router.get("/webhooks", requireScope("webhooks.manage"), async (req, res) => {
  try {
    const companyId = (req as any).companyId as number;
    const rows = await listWebhooks(companyId);
    return res.json({ data: rows, meta: { count: rows.length } });
  } catch (error) {
    console.error("v1/webhooks GET error:", error);
    return res.status(500).json({ error: "Failed to list webhooks" });
  }
});

// ── POST /api/v1/webhooks ─────────────────────────────────────────────────────
router.post("/webhooks", requireScope("webhooks.manage"), async (req, res) => {
  try {
    const companyId = (req as any).companyId as number;
    const { url, events } = req.body;

    if (!url || typeof url !== "string") {
      return res.status(400).json({ error: "url is required" });
    }
    if (!Array.isArray(events) || events.length === 0) {
      return res.status(400).json({ error: "events must be a non-empty array" });
    }
    const invalid = events.filter(
      (e: string) => !(WEBHOOK_EVENTS as readonly string[]).includes(e)
    );
    if (invalid.length > 0) {
      return res.status(400).json({
        error: `Unknown event types: ${invalid.join(", ")}`,
        valid_events: WEBHOOK_EVENTS,
      });
    }

    const { id, secret } = await createWebhook(companyId, url, events as WebhookEvent[]);
    return res.status(201).json({
      id,
      url,
      events,
      is_active: true,
      secret,
      secret_note:
        "Save this secret — it is shown once only. Use it to verify the X-EventLink-Signature header on incoming requests.",
    });
  } catch (error) {
    console.error("v1/webhooks POST error:", error);
    return res.status(500).json({ error: "Failed to create webhook" });
  }
});

// ── PATCH /api/v1/webhooks/:id ────────────────────────────────────────────────
router.patch("/webhooks/:id", requireScope("webhooks.manage"), async (req, res) => {
  try {
    const companyId = (req as any).companyId as number;
    const webhookId = parseInt(req.params.id);
    if (isNaN(webhookId)) return res.status(400).json({ error: "Invalid webhook ID" });

    const { is_active } = req.body;
    if (typeof is_active !== "boolean") {
      return res.status(400).json({ error: "is_active (boolean) is required" });
    }

    const updated = await setWebhookActive(webhookId, companyId, is_active);
    if (!updated) return res.status(404).json({ error: "Webhook not found" });
    return res.json({ id: webhookId, is_active });
  } catch (error) {
    console.error("v1/webhooks PATCH error:", error);
    return res.status(500).json({ error: "Failed to update webhook" });
  }
});

// ── DELETE /api/v1/webhooks/:id ───────────────────────────────────────────────
router.delete("/webhooks/:id", requireScope("webhooks.manage"), async (req, res) => {
  try {
    const companyId = (req as any).companyId as number;
    const webhookId = parseInt(req.params.id);
    if (isNaN(webhookId)) return res.status(400).json({ error: "Invalid webhook ID" });

    const deleted = await deleteWebhook(webhookId, companyId);
    if (!deleted) return res.status(404).json({ error: "Webhook not found" });
    return res.status(204).send();
  } catch (error) {
    console.error("v1/webhooks DELETE error:", error);
    return res.status(500).json({ error: "Failed to delete webhook" });
  }
});

// ── POST /api/v1/bookings/:id/brief ──────────────────────────────────────────
// Send a brief for a confirmed booking. Requires bookings.write scope.
// Reuses the same brief creation + email logic as the UI brief controller.
router.post("/bookings/:id/brief", requireScope("bookings.write"), async (req, res) => {
  try {
    const companyId = (req as any).companyId as number;
    const bookingId = parseInt(req.params.id);
    if (isNaN(bookingId)) return res.status(400).json({ error: "Invalid booking ID" });

    const booking = await storage.getBookingById(bookingId);
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (booking.employerId !== companyId) return res.status(403).json({ error: "Forbidden" });
    if (booking.status !== "confirmed" && booking.status !== "briefed") {
      return res
        .status(400)
        .json({ error: "Can only send briefs for confirmed or briefed bookings" });
    }

    let eventTitle: string = req.body.event_title ?? "";
    let eventDate: string = req.body.event_date ?? "";
    if (!eventTitle && booking.jobId) {
      const job = await storage.getJobById(booking.jobId);
      if (job) eventTitle = job.title ?? "";
    }
    if (!eventDate && booking.eventDate) eventDate = String(booking.eventDate);
    if (!eventTitle) return res.status(400).json({ error: "event_title is required" });
    if (!eventDate) return res.status(400).json({ error: "event_date is required" });

    const brief = await storage.createBrief({
      bookingId,
      employerId: companyId,
      freelancerId: booking.freelancerId,
      eventTitle,
      eventDate,
      callTime: req.body.call_time ?? booking.callTime ?? null,
      venueAddress: req.body.venue_address ?? booking.venueAddress ?? null,
      roleRequired: req.body.role_required ?? null,
      agreedRate: req.body.agreed_rate ?? booking.agreedRate ?? null,
      details: req.body.details ?? null,
      dresscode: req.body.dresscode ?? null,
      parkingInfo: req.body.parking_info ?? null,
      contactOnDay: req.body.contact_on_day ?? null,
      scheduleNotes: req.body.schedule_notes ?? null,
    });

    await storage.updateBookingStatus(bookingId, "briefed", companyId, "Brief sent via API");

    const employer = await storage.getRecruiterProfile(companyId);
    const freelancer = await storage.getUser(booking.freelancerId);
    const profile = await storage.getFreelancerProfile(booking.freelancerId);
    const firstName = (profile as any)?.first_name ?? freelancer?.first_name ?? "there";
    const baseUrl = req.protocol + "://" + req.get("host");

    const { sendEmail } = await import("../utils/emailService.js");
    const { generateBriefEmail } = await import("../utils/emailTemplates.js");
    const briefWithAttachments = await storage.getBriefByBookingId(bookingId);
    const html = generateBriefEmail({
      freelancerFirstName: firstName,
      employerName: employer?.company_name ?? "Your employer",
      eventTitle: brief.eventTitle,
      eventDate: brief.eventDate,
      callTime: brief.callTime ?? undefined,
      venueAddress: brief.venueAddress ?? undefined,
      roleRequired: brief.roleRequired ?? undefined,
      agreedRate: brief.agreedRate ?? undefined,
      details: brief.details ?? undefined,
      dresscode: brief.dresscode ?? undefined,
      parkingInfo: brief.parkingInfo ?? undefined,
      contactOnDay: brief.contactOnDay ?? undefined,
      scheduleNotes: brief.scheduleNotes ?? undefined,
      hasAttachments: (briefWithAttachments?.attachments?.length ?? 0) > 0,
      acknowledgeToken: brief.token,
      baseUrl,
    });

    if (freelancer?.email) {
      await sendEmail({
        to: freelancer.email,
        subject: `Job brief: ${brief.eventTitle} on ${brief.eventDate}`,
        html,
      });
    }

    return res.status(201).json({
      brief_id: brief.id,
      booking_id: bookingId,
      status: "briefed",
      event_title: brief.eventTitle,
      event_date: brief.eventDate,
    });
  } catch (error: any) {
    console.error("v1/bookings/:id/brief error:", error.message);
    if (error.message === "A brief has already been sent for this booking") {
      return res.status(409).json({ error: error.message });
    }
    return res.status(500).json({ error: "Failed to send brief" });
  }
});

// ── POST /api/v1/crew/:freelancerId/messages ─────────────────────────────────
// Send a direct message to a saved freelancer. Requires crew.write scope.
// The message appears in the EventLink inbox on both sides.
router.post("/crew/:freelancerId/messages", requireScope("crew.write"), async (req, res) => {
  try {
    const companyId = (req as any).companyId as number;
    const freelancerId = parseInt(req.params.freelancerId);
    if (isNaN(freelancerId)) return res.status(400).json({ error: "Invalid freelancer ID" });

    const { content } = req.body;
    if (!content || typeof content !== "string" || !content.trim()) {
      return res.status(400).json({ error: "content is required" });
    }

    // Verify the freelancer is in this company's saved roster
    const [saved] = await db
      .select({ id: saved_freelancers.id })
      .from(saved_freelancers)
      .where(
        and(
          eq(saved_freelancers.recruiter_id, companyId),
          eq(saved_freelancers.freelancer_id, freelancerId),
          isNull(saved_freelancers.removed_at)
        )
      )
      .limit(1);

    if (!saved) {
      return res
        .status(403)
        .json({ error: "Freelancer not in your crew roster or access not permitted" });
    }

    // Verify freelancer exists and is not deleted
    const freelancer = await storage.getUser(freelancerId);
    if (!freelancer) return res.status(404).json({ error: "Freelancer not found" });

    const validation = await storage.canSendMessageToUser(companyId, freelancerId);
    if (!validation.canSend) return res.status(403).json({ error: validation.error });

    const conversation = await storage.getOrCreateConversation(companyId, freelancerId);

    const message = await storage.sendMessage({
      conversation_id: conversation.id,
      sender_id: companyId,
      content: content.trim(),
      is_read: false,
      is_system_message: false,
    });

    // Notify the freelancer via WebSocket and notification
    if (!(await storage.isUserDeleted(freelancerId))) {
      try {
        const { wsService } = await import("../websocket/websocketService.js");
        wsService.broadcastNewMessage(
          freelancerId,
          message,
          { id: companyId } as any,
          conversation.id
        );
        wsService.broadcastConversationUpdated(freelancerId, conversation.id);
      } catch {
        /* non-blocking */
      }

      const employer = await storage.getRecruiterProfile(companyId);
      const senderName = employer?.company_name ?? "Your employer";

      await storage.createNotification({
        user_id: freelancerId,
        type: "new_message",
        title: "New Message",
        message: `You have a new message from ${senderName}`,
        related_entity_type: "message",
        related_entity_id: message.id,
        action_url: `/dashboard?tab=messages&conversation=${conversation.id}`,
        metadata: JSON.stringify({ sender_id: companyId, conversation_id: conversation.id }),
      });

      try {
        const { emailService } = await import("../utils/emailNotificationService.js");
        emailService
          .sendMessageNotification({
            recipientId: freelancerId,
            recipientEmail: freelancer.email,
            recipientName:
              `${freelancer.first_name ?? ""} ${freelancer.last_name ?? ""}`.trim() ||
              freelancer.email,
            senderName,
            messagePreview: content.substring(0, 100),
            conversationId: conversation.id,
          })
          .catch(() => {});
      } catch {
        /* non-blocking */
      }
    }

    return res.status(201).json({
      conversation_id: conversation.id,
      message_id: message.id,
    });
  } catch (error: any) {
    console.error("v1/crew/:id/messages error:", error.message);
    return res.status(500).json({ error: "Failed to send message" });
  }
});

export default router;
