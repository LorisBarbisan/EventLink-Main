import { db } from "../config/db";
import { ukDate, ukToday } from "@shared/job-dates";
import { netOfInvoice } from "@shared/invoice-vat";
import { bookings, earnings_entries, jobs, job_applications } from "@shared/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { storage } from "../../storage";
import { EARNING_BOOKING_STATUSES, bookingNeedsEarningsEntry } from "../utils/booking-earnings";
import type { Booking, Invoice } from "@shared/schema";

interface JobRow {
  id: number;
  title: string;
  company: string;
  recruiter_id: number | null;
  currency: string | null;
  event_date: string | null;
  end_date: string | null;
  status?: string | null;
  rate?: string | null;
}

/**
 * Parse agreed_rate text to integer pence.
 * Returns { pence, needsReview } — needsReview is true when the string contains
 * more than one number (e.g. "£250-300") or when parsing fails.
 */
export function parseRatePence(agreedRate: string | null | undefined): {
  pence: number | null;
  needsReview: boolean;
} {
  if (!agreedRate) return { pence: null, needsReview: false };
  // Normalise thousand-separator commas (e.g. "£1,450") before splitting on digits
  const normalised = agreedRate.replace(/(\d),(\d{3})/g, "$1$2");
  const digitGroups = normalised.match(/\d+(?:\.\d+)?/g) ?? [];
  if (digitGroups.length === 0) return { pence: null, needsReview: false };
  if (digitGroups.length === 1) {
    const n = parseFloat(digitGroups[0]);
    return isNaN(n)
      ? { pence: null, needsReview: true }
      : { pence: Math.round(n * 100), needsReview: false };
  }

  // Two or more numbers. A range ("250-300", "£250 - £300", "250 to 300") is
  // genuinely ambiguous, so leave it for review.
  const isRange = /\d\s*(?:[-–—]|to|or)\s*£?\s*\d/i.test(normalised);

  // But "a clear day rate and duration" is not: a rate like "£250/day for 3
  // days" has two numbers only because the duration is written into the text.
  // The day rate is the number attached to the day unit; the duration itself
  // comes from the booking's event dates (daySpan), not from here. Pull that
  // number out so the entry isn't left blank.
  if (!isRange) {
    const dayRate = normalised.match(/£?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*|per\s+|a\s+)d(?:ay)?\b/i);
    if (dayRate) {
      const n = parseFloat(dayRate[1]);
      if (!isNaN(n)) return { pence: Math.round(n * 100), needsReview: false };
    }
  }

  return { pence: null, needsReview: true };
}

/** Number of calendar days in a date range (inclusive), minimum 1. */
function daySpan(start: string, end: string | null | undefined): number {
  if (!end || end <= start) return 1;
  const ms = new Date(end + "T00:00:00Z").getTime() - new Date(start + "T00:00:00Z").getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

/**
 * Create or update an earnings_entries row from a completed booking.
 * Idempotent — safe to call multiple times for the same booking.
 * Non-fatal: failures are logged and not re-thrown.
 */
export async function seedEntryFromBooking(booking: Booking, job: JobRow): Promise<void> {
  try {
    const existing = await storage.getEarningsEntryByBooking(booking.id);

    const { pence: ratePence, needsReview } = parseRatePence(booking.agreedRate || job.rate);
    const workDate = job.event_date || ukDate(booking.createdAt);
    const jobEndDate = job.end_date || null;
    const currency = booking.currency ?? job.currency ?? "GBP";
    const days = daySpan(workDate, jobEndDate);
    const unitAmountPence = ratePence;
    const grossPence = ratePence !== null ? ratePence * days : 0;

    // Resolve or create the client record for this employer
    const client = booking.employerId
      ? await storage.findOrCreateClientByEmployer(
          booking.freelancerId,
          booking.employerId,
          job.company
        )
      : await storage.findOrCreateClientByName(booking.freelancerId, job.company);

    let entryId: number;

    if (existing) {
      // Only update if still in expected/draft state — don't overwrite manual edits
      if (existing.status === "expected") {
        await storage.updateEarningsEntry(existing.id, {
          client_id: client.id,
          description: job.title,
          work_date: workDate,
          work_end_date: jobEndDate,
          quantity: String(days),
          unit: "day",
          unit_amount_pence: unitAmountPence ?? undefined,
          gross_amount_pence: grossPence,
          currency,
          needs_review: needsReview || ratePence === null,
          // This function only runs for active bookings (confirmed/briefed/
          // completed). If a previous cancellation archived the entry and the
          // booking was later re-confirmed, the expected income must reappear
          // in the Earnings sheet. Un-archive auto-managed (un-invoiced)
          // entries only — mirrors the cancel path, which archives the same set.
          ...(existing.archived && !existing.invoice_id
            ? { archived: false, archived_at: null }
            : {}),
        });
      }
      entryId = existing.id;
    } else {
      const created = await storage.createEarningsEntry({
        freelancer_id: booking.freelancerId,
        booking_id: booking.id,
        client_id: client.id,
        description: job.title,
        work_date: workDate,
        work_end_date: jobEndDate,
        quantity: String(days),
        unit: "day",
        unit_amount_pence: unitAmountPence ?? undefined,
        gross_amount_pence: grossPence,
        currency,
        status: "expected",
        work_status: "confirmed",
        needs_review: needsReview || ratePence === null,
        archived: false,
      });
      entryId = created.id;
    }

    // Mirror the link onto job_applications so the UI's earnings_entry_id filter
    // sees this booking as logged — runs for both create and update paths.
    try {
      const [app] = await db
        .select({ id: job_applications.id })
        .from(job_applications)
        .where(
          and(
            eq(job_applications.job_id, booking.jobId),
            eq(job_applications.freelancer_id, booking.freelancerId),
            inArray(job_applications.status as any, ["hired", "completed"])
          )
        )
        .limit(1);
      if (app) {
        await storage.linkJobApplicationEarning(app.id, entryId);
      }
    } catch {
      /* non-fatal */
    }
  } catch (err) {
    console.error(`seedEntryFromBooking failed for booking ${booking.id}:`, err);
    throw err;
  }
}

/**
 * Called after an invoice is created from a booking.
 * Sets invoice_id and invoiced_date on the matching earnings entry.
 * Non-fatal.
 */
export async function linkInvoiceToEntry(invoice: Invoice): Promise<void> {
  try {
    const invoicedDate = invoice.issue_date ?? ukToday();

    // Try to find the entry by booking first, then by invoice id
    const entry = invoice.booking_id
      ? await storage.getEarningsEntryByBooking(invoice.booking_id)
      : await storage.getEarningsEntryByInvoice(invoice.id);

    if (entry) {
      await storage.updateEarningsEntry(entry.id, {
        invoice_id: invoice.id,
        invoiced_date: invoicedDate,
      });
      return;
    }

    // No entry exists for this invoice — create a placeholder so it shows in "Owed to me"
    if (!invoice.booking_id) {
      const toDetails = invoice.to_details as Record<string, unknown> | null;
      const clientName =
        (toDetails?.company as string | undefined) ||
        (toDetails?.name as string | undefined) ||
        "Unknown";
      const client = await storage.findOrCreateClientByName(invoice.freelancer_id, clientName);
      await storage.createEarningsEntry({
        freelancer_id: invoice.freelancer_id,
        invoice_id: invoice.id,
        client_id: client.id,
        description: invoice.invoice_number,
        work_date: invoicedDate,
        quantity: "1",
        unit: "job",
        // Net of VAT: the VAT is collected for HMRC, not income
        gross_amount_pence: invoice.subtotal_pence,
        currency: invoice.currency ?? "GBP",
        status: "expected",
        invoiced_date: invoicedDate,
        archived: false,
      });
    }
  } catch (err) {
    console.error(`linkInvoiceToEntry failed for invoice ${invoice.id} (non-fatal):`, err);
  }
}

/**
 * Called after an invoice is marked paid.
 * Sets paid_date, paid_amount_pence, and status="paid" on the matching entry.
 * Non-fatal.
 */
export async function recordInvoicePaid(invoice: Invoice): Promise<void> {
  if (!invoice.id) return;
  try {
    const paidDate =
      invoice.paid_at instanceof Date
        ? ukDate(invoice.paid_at)
        : typeof invoice.paid_at === "string"
          ? (invoice.paid_at as string).slice(0, 10)
          : ukToday();

    const entry = await storage.getEarningsEntryByInvoice(invoice.id);
    if (entry) {
      await storage.updateEarningsEntry(entry.id, {
        status: "paid",
        paid_date: paidDate,
        paid_amount_pence: netOfInvoice(invoice, invoice.paid_amount_pence),
      });
      return;
    }

    // No linked earnings entry (e.g. blank invoice not from a booking) —
    // create one so the payment shows up in the Earnings sheet.
    const toDetails = invoice.to_details as Record<string, unknown> | null;
    const clientName =
      (toDetails?.company as string | undefined) ||
      (toDetails?.name as string | undefined) ||
      "Unknown";
    const workDate = invoice.issue_date ?? paidDate;

    const client = await storage.findOrCreateClientByName(invoice.freelancer_id, clientName);

    await storage.createEarningsEntry({
      freelancer_id: invoice.freelancer_id,
      invoice_id: invoice.id,
      client_id: client.id,
      description: invoice.invoice_number,
      work_date: workDate,
      quantity: "1",
      unit: "job",
      gross_amount_pence: invoice.subtotal_pence,
      currency: invoice.currency ?? "GBP",
      status: "paid",
      paid_date: paidDate,
      paid_amount_pence: netOfInvoice(invoice, invoice.paid_amount_pence),
      archived: false,
    });
  } catch (err) {
    console.error(`recordInvoicePaid failed for invoice ${invoice.id} (non-fatal):`, err);
  }
}

/**
 * Called after an invoice is cancelled.
 * Clears invoice_id and invoiced_date.  When `replacedBy` is true (correction
 * flow) all payment fields are also cleared so the replacement invoice can
 * re-establish the link cleanly.  When false (plain cancel) payment fields are
 * preserved for paid entries — cancelling paperwork must not erase the fact
 * that money arrived.
 * Non-fatal.
 */
export async function unlinkInvoiceFromEntry(
  invoiceId: number,
  opts: { replacedBy?: boolean } = {}
): Promise<void> {
  try {
    const entry = await storage.getEarningsEntryByInvoice(invoiceId);
    if (!entry) return;
    const clearPayment = opts.replacedBy || entry.status !== "paid";
    await storage.updateEarningsEntry(entry.id, {
      invoice_id: null,
      invoiced_date: null,
      ...(clearPayment ? { status: "expected", paid_date: null, paid_amount_pence: null } : {}),
    });
  } catch (err) {
    console.error(`unlinkInvoiceFromEntry failed for invoice ${invoiceId} (non-fatal):`, err);
  }
}

/**
 * Backfill and reconcile earnings entries for all bookings for a freelancer.
 * Idempotent — safe to call multiple times. For each booking:
 *   - Seeds a missing entry via seedEntryFromBooking (also writes the app link).
 *   - If the job is completed and the booking is not, advances the booking status.
 *   - If the job is completed and the entry work_status is not "completed", advances it.
 */
export async function backfillEarningsForFreelancer(freelancerId: number): Promise<{
  seeded: number;
  advanced: number;
  linked: number;
  already_ok: number;
  errors: number;
  total: number;
  error_bookings: number[];
}> {
  let seeded = 0;
  let advanced = 0;
  let linked = 0;
  let already_ok = 0;
  let errors = 0;
  const error_bookings: number[] = [];

  const allBookings = await db
    .select({
      booking: bookings,
      job: {
        id: jobs.id,
        title: jobs.title,
        company: jobs.company,
        recruiter_id: jobs.recruiter_id,
        currency: jobs.currency,
        event_date: jobs.event_date,
        end_date: jobs.end_date,
        status: jobs.status,
        rate: jobs.rate,
      },
    })
    .from(bookings)
    .leftJoin(jobs, eq(bookings.jobId, jobs.id))
    .where(
      and(
        eq(bookings.freelancerId, freelancerId),
        inArray(bookings.status, ["confirmed", "briefed", "completed"])
      )
    );

  for (const { booking, job: jobOrNull } of allBookings) {
    // Bookings with no linked job (null jobId or orphaned) get a fallback stub
    const job: JobRow = jobOrNull ?? {
      id: 0,
      title: "Job",
      company: "Unknown",
      recruiter_id: null,
      currency: booking.currency ?? "GBP",
      event_date: null,
      end_date: null,
      status: null,
    };
    try {
      const jobCompleted = (job.status as string) === "completed";

      // Advance booking status if the job is done but booking isn't
      if (jobCompleted && booking.status !== "completed") {
        await db
          .update(bookings)
          .set({ status: "completed", updatedAt: new Date() })
          .where(eq(bookings.id, booking.id));
        advanced++;
      }

      const existingBefore = await storage.getEarningsEntryByBooking(booking.id);

      // Always seed — idempotent, also writes job_applications.earnings_entry_id
      const effectiveBooking =
        jobCompleted && booking.status !== "completed"
          ? ({ ...booking, status: "completed" } as typeof booking)
          : booking;
      await seedEntryFromBooking(effectiveBooking, job);

      if (!existingBefore) {
        seeded++;
      } else {
        // Entry existed — check if work_status needs advancing
        if (jobCompleted && existingBefore.work_status !== "completed") {
          await storage.updateEarningsEntry(existingBefore.id, { work_status: "completed" });
          linked++;
        } else {
          already_ok++;
        }
      }
    } catch (err) {
      console.error(`backfillEarningsForFreelancer error for booking ${booking.id}:`, err);
      errors++;
      error_bookings.push(booking.id);
    }
  }

  return {
    seeded,
    advanced,
    linked,
    already_ok,
    errors,
    total: allBookings.length,
    error_bookings,
  };
}

/**
 * Seed the earnings entry for one booking by id, loading the booking and its
 * job. For callers that only have the id — notably a hire, which seeds after
 * its transaction commits. Never throws: a missing earnings row must not fail
 * the action that caused it (the nightly sweep and the Books screen retry).
 */
export async function seedEntryForBookingId(bookingId: number): Promise<boolean> {
  try {
    const [row] = await db
      .select({
        booking: bookings,
        job: {
          id: jobs.id,
          title: jobs.title,
          company: jobs.company,
          recruiter_id: jobs.recruiter_id,
          currency: jobs.currency,
          event_date: jobs.event_date,
          end_date: jobs.end_date,
          status: jobs.status,
          rate: jobs.rate,
        },
      })
      .from(bookings)
      .innerJoin(jobs, eq(bookings.jobId, jobs.id))
      .where(eq(bookings.id, bookingId));
    if (!row || !bookingNeedsEarningsEntry(row.booking.status)) {
      return false;
    }
    await seedEntryFromBooking(row.booking, row.job);
    return true;
  } catch (err) {
    console.error(`seedEntryForBookingId failed for booking ${bookingId} (non-fatal):`, err);
    return false;
  }
}

/**
 * The invariant: every booking at confirmed or beyond has an earnings entry.
 * Finds the ones that don't and seeds them — the safety net for any path that
 * moves a booking forward without seeding (there were three; one didn't).
 */
export async function seedMissingEarningsEntries(): Promise<{ missing: number; seeded: number }> {
  const missing = await db
    .select({ id: bookings.id })
    .from(bookings)
    .leftJoin(earnings_entries, eq(earnings_entries.booking_id, bookings.id))
    .where(
      and(inArray(bookings.status, [...EARNING_BOOKING_STATUSES]), isNull(earnings_entries.id))
    );
  let seeded = 0;
  for (const { id } of missing) {
    if (await seedEntryForBookingId(id)) seeded++;
  }
  return { missing: missing.length, seeded };
}
