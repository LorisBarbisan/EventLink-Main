import type { Request, Response } from "express";
import { db } from "../config/db";
import {
  bookings,
  calendar_connections,
  earnings_entries,
  freelancer_date_availability,
  jobs,
} from "@shared/schema";
import { and, eq, gte, inArray, isNull, lte, ne } from "drizzle-orm";
import { parseBulkAvailability } from "@shared/bulk-availability";
import { createOAuthState, verifyOAuthState } from "../lib/oauth-state";
import {
  getGoogleAuthUrl,
  connectGoogleCalendar,
  fetchExternalGoogleEvents,
} from "../services/googleCalendar.service";
import {
  syncAllBookings,
  disconnectCalendar,
  syncAvailabilityDay,
} from "../services/calendarSync.service";
import { SITE_URL } from "../config/site";

// ── Status ─────────────────────────────────────────────────────────────────

export async function getCalendarStatus(req: Request, res: Response): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const [conn] = await db
    .select({
      provider: calendar_connections.provider,
      status: calendar_connections.status,
      last_error: calendar_connections.last_error,
      push_bookings: calendar_connections.push_bookings,
      push_availability: calendar_connections.push_availability,
      read_external: calendar_connections.read_external,
      last_write_sync_at: calendar_connections.last_write_sync_at,
      last_read_sync_at: calendar_connections.last_read_sync_at,
    })
    .from(calendar_connections)
    .where(eq(calendar_connections.user_id, userId))
    .limit(1);

  res.json({ connected: !!conn, connection: conn ?? null });
}

// ── Google OAuth ────────────────────────────────────────────────────────────

export function initiateGoogleConnect(req: Request, res: Response): void {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const state = createOAuthState(res, { uid: userId, purpose: "calendar" });
  res.redirect(getGoogleAuthUrl(state));
}

export async function googleCallback(req: Request, res: Response): Promise<void> {
  const { ok, payload } = verifyOAuthState(req, res);
  const code = req.query.code as string | undefined;

  if (!ok || !code || payload.purpose !== "calendar") {
    res.redirect(`${SITE_URL}/dashboard?tab=books&section=calendar&calError=invalid_state`);
    return;
  }

  try {
    await connectGoogleCalendar(payload.uid as number, code);
    await syncAllBookings(payload.uid as number);
    res.redirect(`${SITE_URL}/dashboard?tab=books&section=calendar&calSuccess=google`);
  } catch (err) {
    console.error("[calendar] Google connect failed:", err);
    res.redirect(`${SITE_URL}/dashboard?tab=books&section=calendar&calError=google_connect`);
  }
}

// ── Manual sync ─────────────────────────────────────────────────────────────

export async function triggerSync(req: Request, res: Response): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    await syncAllBookings(userId);
    res.json({ ok: true });
  } catch (err) {
    console.error("[calendar] Sync failed:", err);
    res.status(500).json({ error: "Sync failed" });
  }
}

// ── Disconnect ──────────────────────────────────────────────────────────────

export async function disconnect(req: Request, res: Response): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    await disconnectCalendar(userId);
    res.json({ ok: true });
  } catch (err) {
    console.error("[calendar] Disconnect failed:", err);
    res.status(500).json({ error: "Disconnect failed" });
  }
}

// ── Update preferences ──────────────────────────────────────────────────────

export async function updatePreferences(req: Request, res: Response): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { push_bookings, push_availability, read_external } = req.body as {
    push_bookings?: boolean;
    push_availability?: boolean;
    read_external?: boolean;
  };

  await db
    .update(calendar_connections)
    .set({
      ...(push_bookings !== undefined && { push_bookings }),
      ...(push_availability !== undefined && { push_availability }),
      ...(read_external !== undefined && { read_external }),
      updated_at: new Date(),
    })
    .where(eq(calendar_connections.user_id, userId));

  res.json({ ok: true });
}

// ── Webhook handlers ────────────────────────────────────────────────────────

export async function googleWebhookHandler(req: Request, res: Response): Promise<void> {
  // Google sends a sync notification; acknowledge immediately then trigger read sync
  res.status(200).send();

  const channelId = req.headers["x-goog-channel-id"] as string | undefined;
  if (!channelId) return;

  // Find the connection by channel id
  const [conn] = await db
    .select({ user_id: calendar_connections.user_id })
    .from(calendar_connections)
    .where(eq(calendar_connections.webhook_channel_id, channelId))
    .limit(1);

  if (!conn) return;

  try {
    const { readExternalEvents } = await import("../services/calendarSync.service");
    await readExternalEvents(conn.user_id);
  } catch (err) {
    console.error("[calendar] Google webhook read failed:", err);
  }
}

// ── Availability ────────────────────────────────────────────────────────────

export async function listAvailability(req: Request, res: Response): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { from, to } = req.query as { from?: string; to?: string };

  const rows = await (from && to
    ? db
        .select()
        .from(freelancer_date_availability)
        .where(
          and(
            eq(freelancer_date_availability.freelancer_id, userId),
            gte(freelancer_date_availability.date, from),
            lte(freelancer_date_availability.date, to)
          )
        )
    : db
        .select()
        .from(freelancer_date_availability)
        .where(eq(freelancer_date_availability.freelancer_id, userId)));

  // Merge job dates (Books entries + EventLink bookings) as synthetic "unavailable"
  if (from && to) {
    const manualDates = new Set(rows.map((r) => r.date));

    const expandDates = (start: string, end: string | null | undefined): string[] => {
      if (!end || end <= start) return [start];
      const dates: string[] = [];
      const cur = new Date(start + "T00:00:00Z");
      const last = new Date(end + "T00:00:00Z");
      while (cur <= last) {
        const y = cur.getUTCFullYear();
        const mo = String(cur.getUTCMonth() + 1).padStart(2, "0");
        const dy = String(cur.getUTCDate()).padStart(2, "0");
        dates.push(`${y}-${mo}-${dy}`);
        cur.setUTCDate(cur.getUTCDate() + 1);
      }
      return dates;
    };

    const gigs = await db
      .select({ date: earnings_entries.work_date, endDate: earnings_entries.work_end_date })
      .from(earnings_entries)
      .where(
        and(
          eq(earnings_entries.freelancer_id, userId),
          isNull(earnings_entries.archived_at),
          gte(earnings_entries.work_date, from),
          lte(earnings_entries.work_date, to)
        )
      );

    const bookingDates = await db
      .select({ date: jobs.event_date, endDate: jobs.end_date })
      .from(bookings)
      .innerJoin(jobs, eq(jobs.id, bookings.jobId))
      .where(
        and(
          eq(bookings.freelancerId, userId),
          ne(bookings.status, "cancelled"),
          gte(jobs.event_date, from),
          lte(jobs.event_date, to)
        )
      );

    for (const { date, endDate } of [...gigs, ...bookingDates]) {
      if (!date) continue;
      for (const d of expandDates(date, endDate)) {
        if (!manualDates.has(d)) {
          rows.push({
            id: 0,
            freelancer_id: userId,
            date: d,
            status: "unavailable",
            note: null,
            updated_at: new Date(0),
          });
          manualDates.add(d);
        }
      }
    }
  }

  res.json(rows);
}

export async function setAvailability(req: Request, res: Response): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { date, status, note } = req.body as {
    date: string;
    status: "available" | "tentative" | "unavailable";
    note?: string;
  };

  if (!date || !status) {
    res.status(400).json({ error: "date and status are required" });
    return;
  }

  const [row] = await db
    .insert(freelancer_date_availability)
    .values({ freelancer_id: userId, date, status, note: note ?? null })
    .onConflictDoUpdate({
      target: [freelancer_date_availability.freelancer_id, freelancer_date_availability.date],
      set: { status, note: note ?? null, updated_at: new Date() },
    })
    .returning();

  // Push to calendar if status is unavailable (and optionally tentative - user preference)
  if (status === "unavailable") {
    // Look for existing calendar event id in a simple per-user JSON store (use booking_event_ids pattern)
    const eventId = await syncAvailabilityDay(userId, date, null);
    // Store the returned event id for later delete/update (future enhancement)
    console.log(`[calendar] Availability ${date} -> eventId: ${eventId}`);
  }

  res.json(row);
}

// ── External Google Calendar events ────────────────────────────────────────

export async function getExternalEvents(req: Request, res: Response): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const [conn] = await db
    .select({
      read_external: calendar_connections.read_external,
      provider: calendar_connections.provider,
    })
    .from(calendar_connections)
    .where(eq(calendar_connections.user_id, userId))
    .limit(1);

  if (!conn?.read_external) {
    res.json([]);
    return;
  }

  const { from, to } = req.query as { from?: string; to?: string };
  if (!from || !to) {
    res.status(400).json({ error: "from and to query params are required" });
    return;
  }

  try {
    if (conn.provider === "google") {
      const events = await fetchExternalGoogleEvents(userId, from, to);
      res.json(events);
    } else {
      res.json([]);
    }
  } catch (err) {
    console.error("[calendar] fetchExternalGoogleEvents failed:", err);
    res.status(500).json({ error: "Failed to fetch external events" });
  }
}

/**
 * Mark (or clear) many days at once: { dates, status, note? }, status one of
 * available / tentative / unavailable / clear. One write for all the days;
 * "unavailable" days are pushed to a connected calendar like single days are,
 * in the background so a long selection doesn't hold the response.
 */
export async function setAvailabilityBulk(req: Request, res: Response): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const parsed = parseBulkAvailability(req.body);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  const { dates, status, note } = parsed;

  if (status === "clear") {
    await db
      .delete(freelancer_date_availability)
      .where(
        and(
          eq(freelancer_date_availability.freelancer_id, userId),
          inArray(freelancer_date_availability.date, dates)
        )
      );
    res.json({ ok: true, count: dates.length });
    return;
  }

  await db
    .insert(freelancer_date_availability)
    .values(dates.map((date) => ({ freelancer_id: userId, date, status, note })))
    .onConflictDoUpdate({
      target: [freelancer_date_availability.freelancer_id, freelancer_date_availability.date],
      set: { status, note, updated_at: new Date() },
    });

  if (status === "unavailable") {
    void (async () => {
      for (const date of dates) {
        await syncAvailabilityDay(userId, date, null).catch((err) =>
          console.error(`[calendar] bulk push failed for ${date}:`, err)
        );
      }
    })();
  }

  res.json({ ok: true, count: dates.length });
}

export async function deleteAvailability(req: Request, res: Response): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { date } = req.params;

  await db
    .delete(freelancer_date_availability)
    .where(
      and(
        eq(freelancer_date_availability.freelancer_id, userId),
        eq(freelancer_date_availability.date, date)
      )
    );

  res.json({ ok: true });
}
