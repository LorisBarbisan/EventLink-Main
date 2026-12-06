// ============================================================
// FMS Phase 1 — Booking Controller
// File: server/api/controllers/booking.controller.ts
// ============================================================

import { Request, Response } from "express";
import { db } from "../config/db";
import {
  bookings,
  bookingStatusHistory,
  jobs,
  users,
  freelancer_profiles,
  recruiter_profiles,
  earnings_entries,
  job_time_entries,
  expenses,
  invoices,
  mileage_trips,
  type BookingStatus,
  bookingStatusValues,
} from "../../../shared/schema";
import { eq, and, desc, or, isNull } from "drizzle-orm";
import { seedEntryFromBooking } from "../services/earnings.service";
import { storage } from "../../storage";

// The platform stores no phone numbers; the client renders phone conditionally,
// so booking endpoints return null to keep the response shape stable.
const NO_PHONE: string | null = null;

// ── Valid status transitions ───────────────────────────────
const VALID_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  enquired: ["confirmed", "cancelled"],
  confirmed: ["briefed", "cancelled"],
  briefed: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  if (to === "cancelled") return from !== "completed" && from !== "cancelled";
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

// ── Create a booking (employer initiates) ─────────────────
export async function createBooking(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const { jobId, freelancerId, agreedRate, callTime, venueAddress, employerNotes } = req.body;

    if (!jobId || !freelancerId) {
      return res.status(400).json({ error: "jobId and freelancerId are required" });
    }

    const [job] = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.recruiter_id, employerId)));

    if (!job) {
      return res.status(403).json({ error: "Job not found or not owned by you" });
    }

    const [freelancer] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, freelancerId), eq(users.role, "freelancer")));

    if (!freelancer) {
      return res.status(404).json({ error: "Freelancer not found" });
    }

    const [existing] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.jobId, jobId), eq(bookings.freelancerId, freelancerId)));

    if (existing) {
      return res.status(409).json({
        error: "A booking already exists for this job and freelancer",
        bookingId: existing.id,
      });
    }

    const [booking] = await db
      .insert(bookings)
      .values({
        jobId,
        employerId,
        freelancerId,
        status: "enquired",
        agreedRate: agreedRate ?? null,
        currency: job.currency ?? "GBP",
        callTime: callTime ?? null,
        venueAddress: venueAddress ?? null,
        employerNotes: employerNotes ?? null,
      })
      .returning();

    await db.insert(bookingStatusHistory).values({
      bookingId: booking.id,
      fromStatus: null,
      toStatus: "enquired",
      changedById: employerId,
      note: "Booking created",
    });

    return res.status(201).json(booking);
  } catch (error) {
    console.error("createBooking error:", error);
    return res.status(500).json({ error: "Failed to create booking" });
  }
}

// ── Get all bookings for the authenticated employer ────────
export async function getEmployerBookings(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;

    const rows = await db
      .select({
        booking: bookings,
        job: {
          id: jobs.id,
          title: jobs.title,
          location: jobs.location,
          eventDate: jobs.event_date,
          payRate: jobs.rate,
        },
        freelancer: {
          id: users.id,
          firstName: users.first_name,
          lastName: users.last_name,
          email: users.email,
          accountPhotoUrl: users.profile_photo_url,
          profilePhotoUrl: freelancer_profiles.profile_photo_url,
        },
      })
      .from(bookings)
      .innerJoin(jobs, eq(bookings.jobId, jobs.id))
      .innerJoin(users, eq(bookings.freelancerId, users.id))
      .leftJoin(freelancer_profiles, eq(freelancer_profiles.user_id, users.id))
      .where(eq(bookings.employerId, employerId))
      .orderBy(desc(bookings.updatedAt));

    const results = rows.map(({ booking, job, freelancer }) => ({
      booking,
      job,
      freelancer: {
        id: freelancer.id,
        firstName: freelancer.firstName,
        lastName: freelancer.lastName,
        email: freelancer.email,
        phone: NO_PHONE,
        profilePicture: freelancer.profilePhotoUrl ?? freelancer.accountPhotoUrl,
      },
    }));

    return res.json(results);
  } catch (error) {
    console.error("getEmployerBookings error:", error);
    return res.status(500).json({ error: "Failed to fetch bookings" });
  }
}

// ── Get all bookings for the authenticated freelancer ──────
export async function getFreelancerBookings(req: Request, res: Response) {
  try {
    const freelancerId = req.user!.id;

    const rows = await db
      .select({
        booking: bookings,
        job: {
          id: jobs.id,
          title: jobs.title,
          location: jobs.location,
          eventDate: jobs.event_date,
          endDate: jobs.end_date,
          payRate: jobs.rate,
          posterType: jobs.poster_type,
          status: jobs.status,
          is_published: jobs.is_published,
        },
        employer: {
          id: users.id,
          firstName: users.first_name,
          lastName: users.last_name,
          email: users.email,
          companyName: recruiter_profiles.company_name,
          accountPhotoUrl: users.profile_photo_url,
          companyLogoUrl: recruiter_profiles.company_logo_url,
        },
        earningsEntryId: earnings_entries.id,
        entryStatus: earnings_entries.status,
        entryGrossPence: earnings_entries.gross_amount_pence,
        entryPaidPence: earnings_entries.paid_amount_pence,
        entryPaidDate: earnings_entries.paid_date,
        entryWorkDate: earnings_entries.work_date,
      })
      .from(bookings)
      .innerJoin(jobs, eq(bookings.jobId, jobs.id))
      .innerJoin(users, eq(bookings.employerId, users.id))
      .leftJoin(recruiter_profiles, eq(recruiter_profiles.user_id, users.id))
      .leftJoin(earnings_entries, eq(earnings_entries.booking_id, bookings.id))
      .where(eq(bookings.freelancerId, freelancerId))
      .orderBy(desc(bookings.updatedAt));

    const results = rows.map(
      ({
        booking,
        job,
        employer,
        earningsEntryId,
        entryStatus,
        entryGrossPence,
        entryPaidPence,
        entryPaidDate,
        entryWorkDate,
      }) => ({
        booking: {
          ...booking,
          earnings_entry_id: earningsEntryId ?? null,
          entry_status: entryStatus ?? null,
          entry_gross_pence: entryGrossPence ?? null,
          entry_paid_pence: entryPaidPence ?? null,
          entry_paid_date: entryPaidDate ?? null,
          // The job may have no date; the earnings entry for it usually does
          entry_work_date: entryWorkDate ?? null,
        },
        job,
        // A direct offer ("Send me a job"): a private, guest-posted job. These
        // arrived with no application and the employer may have no password yet.
        isDirectOffer: job.posterType === "guest" && !job.is_published,
        employer: {
          id: employer.id,
          firstName: employer.firstName,
          lastName: employer.lastName,
          email: employer.email,
          companyName: employer.companyName,
          profilePicture: employer.companyLogoUrl ?? employer.accountPhotoUrl,
        },
      })
    );

    return res.json(results);
  } catch (error) {
    console.error("getFreelancerBookings error:", error);
    return res.status(500).json({ error: "Failed to fetch bookings" });
  }
}

// ── Get a single booking with full history ─────────────────
export async function getBookingById(req: Request, res: Response) {
  try {
    const userId = req.user!.id;
    const bookingId = parseInt(req.params.id);

    if (isNaN(bookingId)) {
      return res.status(400).json({ error: "Invalid booking ID" });
    }

    const [row] = await db
      .select({
        booking: bookings,
        job: {
          id: jobs.id,
          title: jobs.title,
          location: jobs.location,
          eventDate: jobs.event_date,
          payRate: jobs.rate,
          description: jobs.description,
        },
        freelancer: {
          id: users.id,
          firstName: users.first_name,
          lastName: users.last_name,
          email: users.email,
        },
      })
      .from(bookings)
      .innerJoin(jobs, eq(bookings.jobId, jobs.id))
      .innerJoin(users, eq(bookings.freelancerId, users.id))
      .where(
        and(
          eq(bookings.id, bookingId),
          or(eq(bookings.employerId, userId), eq(bookings.freelancerId, userId))
        )
      );

    if (!row) {
      return res.status(404).json({ error: "Booking not found or access denied" });
    }

    const [employer] = await db
      .select({
        id: users.id,
        firstName: users.first_name,
        lastName: users.last_name,
        companyName: recruiter_profiles.company_name,
      })
      .from(users)
      .leftJoin(recruiter_profiles, eq(recruiter_profiles.user_id, users.id))
      .where(eq(users.id, row.booking.employerId))
      .limit(1);

    const result = {
      ...row,
      freelancer: { ...row.freelancer, phone: NO_PHONE },
      employer: employer ?? null,
    };

    const history = await db
      .select()
      .from(bookingStatusHistory)
      .where(eq(bookingStatusHistory.bookingId, bookingId))
      .orderBy(desc(bookingStatusHistory.createdAt));

    return res.json({ ...result, history });
  } catch (error) {
    console.error("getBookingById error:", error);
    return res.status(500).json({ error: "Failed to fetch booking" });
  }
}

// ── Update booking status ──────────────────────────────────
export async function updateBookingStatus(req: Request, res: Response) {
  try {
    const userId = req.user!.id;
    const bookingId = parseInt(req.params.id);
    const { status, note, cancellationReason } = req.body;

    if (isNaN(bookingId)) {
      return res.status(400).json({ error: "Invalid booking ID" });
    }

    if (!bookingStatusValues.includes(status as BookingStatus)) {
      return res
        .status(400)
        .json({ error: `Invalid status. Must be one of: ${bookingStatusValues.join(", ")}` });
    }

    const [booking] = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.id, bookingId),
          or(eq(bookings.employerId, userId), eq(bookings.freelancerId, userId))
        )
      );

    if (!booking) {
      return res.status(404).json({ error: "Booking not found or access denied" });
    }

    const fromStatus = booking.status as BookingStatus;
    const toStatus = status as BookingStatus;

    if (!canTransition(fromStatus, toStatus)) {
      return res.status(400).json({
        error: `Cannot transition from '${fromStatus}' to '${toStatus}'`,
        allowedTransitions: VALID_TRANSITIONS[fromStatus],
      });
    }

    const cancelledBy =
      toStatus === "cancelled" ? (userId === booking.employerId ? "employer" : "freelancer") : null;

    const [updated] = await db
      .update(bookings)
      .set({
        status: toStatus,
        updatedAt: new Date(),
        ...(toStatus === "cancelled" && {
          cancellationReason: cancellationReason ?? null,
          cancelledBy,
        }),
      })
      .where(eq(bookings.id, bookingId))
      .returning();

    await db.insert(bookingStatusHistory).values({
      bookingId,
      fromStatus,
      toStatus,
      changedById: userId,
      note: note ?? null,
    });

    if (["confirmed", "briefed", "completed"].includes(toStatus)) {
      const [job] = await db
        .select({
          id: jobs.id,
          title: jobs.title,
          company: jobs.company,
          recruiter_id: jobs.recruiter_id,
          currency: jobs.currency,
          event_date: jobs.event_date,
          end_date: jobs.end_date,
        })
        .from(jobs)
        .where(eq(jobs.id, updated.jobId));
      if (job) {
        seedEntryFromBooking(updated, job).catch((err) =>
          console.error(`seedEntryFromBooking failed for booking ${bookingId}:`, err)
        );
      }
    }

    if (toStatus === "cancelled") {
      storage
        .getEarningsEntryByBooking(bookingId)
        .then((entry) => {
          if (entry && !entry.invoice_id) {
            storage
              .updateEarningsEntry(entry.id, { archived: true })
              .catch((err) =>
                console.error(`archive earnings entry failed for booking ${bookingId}:`, err)
              );
          }
        })
        .catch((err) =>
          console.error(`getEarningsEntryByBooking failed for booking ${bookingId}:`, err)
        );
    }

    return res.json(updated);
  } catch (error) {
    console.error("updateBookingStatus error:", error);
    return res.status(500).json({ error: "Failed to update booking status" });
  }
}

// ── Report a direct offer (freelancer only) ───────────────
// The freelancer flags an offer they consider abusive. This records the report
// for admin oversight; it is not a moderation gate and does not change status.
export async function reportBooking(req: Request, res: Response) {
  try {
    const userId = req.user!.id;
    const bookingId = parseInt(req.params.id);
    const { reason } = req.body as { reason?: string };

    if (isNaN(bookingId)) {
      return res.status(400).json({ error: "Invalid booking ID" });
    }

    // Only the freelancer the offer was sent to can report it.
    const [booking] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), eq(bookings.freelancerId, userId)));

    if (!booking) {
      return res.status(404).json({ error: "Offer not found or access denied" });
    }

    const [updated] = await db
      .update(bookings)
      .set({
        reported_at: new Date(),
        report_reason: typeof reason === "string" && reason.trim() ? reason.trim() : "Reported",
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, bookingId))
      .returning();

    // A report is the only abuse control on the direct-offer link, so it must
    // reach an admin rather than terminate in a column. Fire-and-forget: a
    // notification failure must not fail the report.
    const reasonText =
      updated.report_reason && updated.report_reason !== "Reported"
        ? `: "${updated.report_reason}"`
        : "";
    storage
      .listAdminUserIds()
      .then((adminIds) =>
        Promise.all(
          adminIds.map((adminId) =>
            storage.createNotification({
              user_id: adminId,
              type: "system",
              title: "Direct offer reported",
              message: `A freelancer reported a direct offer${reasonText}. Review it in the admin direct-offers list.`,
              priority: "high",
              related_entity_type: "job",
              related_entity_id: booking.jobId,
              action_url: "/admin",
            } as any)
          )
        )
      )
      .catch((err) => console.error("Failed to notify admins of reported offer:", err));

    return res.json({ ok: true, booking: updated });
  } catch (error) {
    console.error("reportBooking error:", error);
    return res.status(500).json({ error: "Failed to report the offer" });
  }
}

// ── Update booking details (employer only) ─────────────────
export async function updateBookingDetails(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const bookingId = parseInt(req.params.id);
    const { agreedRate, callTime, venueAddress, employerNotes } = req.body;

    if (isNaN(bookingId)) {
      return res.status(400).json({ error: "Invalid booking ID" });
    }

    const [booking] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), eq(bookings.employerId, employerId)));

    if (!booking) {
      return res.status(404).json({ error: "Booking not found or not owned by you" });
    }

    if (booking.status === "completed" || booking.status === "cancelled") {
      return res.status(400).json({
        error: "Cannot update details on a completed or cancelled booking",
      });
    }

    const [updated] = await db
      .update(bookings)
      .set({
        ...(agreedRate !== undefined && { agreedRate }),
        ...(callTime !== undefined && { callTime }),
        ...(venueAddress !== undefined && { venueAddress }),
        ...(employerNotes !== undefined && { employerNotes }),
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, bookingId))
      .returning();

    return res.json(updated);
  } catch (error) {
    console.error("updateBookingDetails error:", error);
    return res.status(500).json({ error: "Failed to update booking details" });
  }
}

// ── Get bookings for a specific job (employer only) ────────
export async function getBookingsByJob(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const jobId = parseInt(req.params.jobId);

    if (isNaN(jobId)) {
      return res.status(400).json({ error: "Invalid job ID" });
    }

    const [job] = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.recruiter_id, employerId)));

    if (!job) {
      return res.status(403).json({ error: "Job not found or not owned by you" });
    }

    const rows = await db
      .select({
        booking: bookings,
        freelancer: {
          id: users.id,
          firstName: users.first_name,
          lastName: users.last_name,
          email: users.email,
          accountPhotoUrl: users.profile_photo_url,
          profilePhotoUrl: freelancer_profiles.profile_photo_url,
          primaryRole: freelancer_profiles.title,
        },
      })
      .from(bookings)
      .innerJoin(users, eq(bookings.freelancerId, users.id))
      .leftJoin(freelancer_profiles, eq(freelancer_profiles.user_id, users.id))
      .where(eq(bookings.jobId, jobId))
      .orderBy(desc(bookings.createdAt));

    const results = rows.map(({ booking, freelancer }) => ({
      booking,
      freelancer: {
        id: freelancer.id,
        firstName: freelancer.firstName,
        lastName: freelancer.lastName,
        email: freelancer.email,
        phone: NO_PHONE,
        profilePicture: freelancer.profilePhotoUrl ?? freelancer.accountPhotoUrl,
        primaryRole: freelancer.primaryRole,
      },
    }));

    return res.json(results);
  } catch (error) {
    console.error("getBookingsByJob error:", error);
    return res.status(500).json({ error: "Failed to fetch job bookings" });
  }
}

// ── Dashboard summary counts (employer) ───────────────────
export async function getBookingsSummary(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;

    const allBookings = await db
      .select({ status: bookings.status })
      .from(bookings)
      .where(eq(bookings.employerId, employerId));

    const summary = {
      total: allBookings.length,
      enquired: allBookings.filter((b) => b.status === "enquired").length,
      confirmed: allBookings.filter((b) => b.status === "confirmed").length,
      briefed: allBookings.filter((b) => b.status === "briefed").length,
      completed: allBookings.filter((b) => b.status === "completed").length,
      cancelled: allBookings.filter((b) => b.status === "cancelled").length,
    };

    return res.json(summary);
  } catch (error) {
    console.error("getBookingsSummary error:", error);
    return res.status(500).json({ error: "Failed to fetch bookings summary" });
  }
}

// ── Calendar view — bookings + jobs for employer ──────────
export async function getCalendarBookings(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;

    // All jobs for this employer (including those with no bookings yet)
    const allJobs = await db
      .select({
        id: jobs.id,
        title: jobs.title,
        eventDate: jobs.event_date,
        status: jobs.status,
        location: jobs.location,
        rate: jobs.rate,
        description: jobs.description,
      })
      .from(jobs)
      .where(and(eq(jobs.recruiter_id, employerId), isNull(jobs.deleted_at)));

    // Bookings for those jobs
    const rows = await db
      .select({
        bookingId: bookings.id,
        bookingStatus: bookings.status,
        bookingCreatedAt: bookings.createdAt,
        jobEventDate: jobs.event_date,
        firstName: users.first_name,
        lastName: users.last_name,
      })
      .from(bookings)
      .innerJoin(jobs, eq(bookings.jobId, jobs.id))
      .innerJoin(users, eq(bookings.freelancerId, users.id))
      .where(eq(bookings.employerId, employerId));

    const jobItems = allJobs.map((job) => ({
      calendarType: "job",
      id: job.id,
      title: job.title,
      eventDate: job.eventDate ? String(job.eventDate) : null,
      status: job.status,
      location: job.location,
      rate: job.rate,
      description: job.description,
    }));

    const bookingItems = rows.map((row) => ({
      calendarType: "booking",
      id: row.bookingId,
      freelancerName: `${row.firstName} ${row.lastName}`,
      eventDate: row.jobEventDate ? String(row.jobEventDate) : null,
      createdAt: row.bookingCreatedAt,
      status: row.bookingStatus,
    }));

    return res.json([...jobItems, ...bookingItems]);
  } catch (error) {
    console.error("getCalendarBookings error:", error);
    return res.status(500).json({ error: "Failed to fetch calendar data" });
  }
}

// ── Employer work record for a booking ───────────────────
// Returns hours (via earnings_entry traversal), billable expenses only,
// billable mileage only, and the invoice linked to this booking.
// Only the employer who owns the booking may call this.
export async function getBookingWorkRecord(req: Request, res: Response) {
  try {
    const employerId = req.companyId ?? req.user!.id;
    const bookingId = parseInt(req.params.id);

    if (isNaN(bookingId)) {
      return res.status(400).json({ error: "Invalid booking ID" });
    }

    // Assert ownership before reading any freelancer data
    const [booking] = await db
      .select({ id: bookings.id, freelancerId: bookings.freelancerId })
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), eq(bookings.employerId, employerId)))
      .limit(1);

    if (!booking) {
      return res.status(404).json({ error: "Booking not found or access denied" });
    }

    // Hours — traverse: bookings.id → earnings_entries.booking_id → job_time_entries
    const earningsEntry = await db
      .select({ id: earnings_entries.id })
      .from(earnings_entries)
      .where(
        and(
          eq(earnings_entries.booking_id, bookingId),
          eq(earnings_entries.freelancer_id, booking.freelancerId)
        )
      )
      .limit(1);

    let hours: {
      id: number;
      workDate: string;
      startTime: string;
      finishTime: string;
      breakMinutes: number;
      notes: string | null;
    }[] = [];
    const hoursSummary: { dayCount: number; totalMinutes: number } = {
      dayCount: 0,
      totalMinutes: 0,
    };

    if (earningsEntry.length > 0) {
      hours = await db
        .select({
          id: job_time_entries.id,
          workDate: job_time_entries.work_date,
          startTime: job_time_entries.start_time,
          finishTime: job_time_entries.finish_time,
          breakMinutes: job_time_entries.break_minutes,
          notes: job_time_entries.notes,
        })
        .from(job_time_entries)
        .where(eq(job_time_entries.earnings_entry_id, earningsEntry[0].id))
        .orderBy(job_time_entries.work_date);

      for (const h of hours) {
        const [startH, startM] = h.startTime.split(":").map(Number);
        const [endH, endM] = h.finishTime.split(":").map(Number);
        const worked = endH * 60 + endM - (startH * 60 + startM) - h.breakMinutes;
        if (worked > 0) hoursSummary.totalMinutes += worked;
      }
      hoursSummary.dayCount = hours.length;
    }

    // Expenses — billable_to_client only; never expose private expenses
    const billableExpenses = await db
      .select({
        id: expenses.id,
        description: expenses.description,
        expenseDate: expenses.expense_date,
        netAmountPence: expenses.net_amount_pence,
        vatAmountPence: expenses.vat_amount_pence,
        supplier: expenses.supplier,
        rebilled: expenses.rebilled,
      })
      .from(expenses)
      .where(
        and(
          eq(expenses.booking_id, bookingId),
          eq(expenses.freelancer_id, booking.freelancerId),
          eq(expenses.billable_to_client, true),
          eq(expenses.archived, false)
        )
      )
      .orderBy(expenses.expense_date);

    const expensesTotalPence = billableExpenses.reduce(
      (acc, e) => acc + e.netAmountPence + e.vatAmountPence,
      0
    );

    // Mileage — billable_to_client only; non-billable trips are never shown to employers
    const mileageRows = await db
      .select({
        id: mileage_trips.id,
        tripDate: mileage_trips.trip_date,
        fromPlace: mileage_trips.from_place,
        toPlace: mileage_trips.to_place,
        miles: mileage_trips.miles,
        amountPence: mileage_trips.amount_pence,
        purpose: mileage_trips.purpose,
      })
      .from(mileage_trips)
      .where(
        and(
          eq(mileage_trips.booking_id, bookingId),
          eq(mileage_trips.billable_to_client, true),
          eq(mileage_trips.archived, false)
        )
      );
    const billableMileage = mileageRows;
    const mileageTotalMiles = billableMileage.reduce((s, m) => s + m.miles, 0);
    const mileageTotalPence = billableMileage.reduce((s, m) => s + m.amountPence, 0);

    // Invoice linked to this booking (freelancer's invoice to this employer)
    const [invoice] = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoice_number,
        status: invoices.status,
        subtotalPence: invoices.subtotal_pence,
        vatPence: invoices.vat_pence,
        totalPence: invoices.total_pence,
        issueDate: invoices.issue_date,
        dueDate: invoices.due_date,
        sentAt: invoices.sent_at,
        paidAt: invoices.paid_at,
        paidAmountPence: invoices.paid_amount_pence,
        poNumber: invoices.po_number,
        pdfKey: invoices.pdf_key,
        currency: invoices.currency,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.booking_id, bookingId),
          eq(invoices.freelancer_id, booking.freelancerId),
          eq(invoices.archived, false)
        )
      )
      .orderBy(desc(invoices.created_at))
      .limit(1);

    return res.json({
      bookingId,
      hours: {
        entries: hours,
        summary: hoursSummary,
      },
      expenses: {
        items: billableExpenses,
        totalPence: expensesTotalPence,
      },
      mileage: {
        items: billableMileage,
        totalMiles: mileageTotalMiles,
        totalPence: mileageTotalPence,
      },
      invoice: invoice ?? null,
    });
  } catch (error) {
    console.error("getBookingWorkRecord error:", error);
    return res.status(500).json({ error: "Failed to fetch work record" });
  }
}
