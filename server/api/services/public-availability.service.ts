import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { bookings, earnings_entries, freelancer_date_availability, jobs } from "@shared/schema";
import {
  BUSY_WORK_STATUSES,
  buildPublicAvailability,
  datesBetween,
  jobBusyDates,
  PUBLIC_WINDOW_DAYS,
  type PublicAvailability,
} from "@shared/public-availability";
import { addDays, jobLastDay, parseCalendarDate, ukToday } from "@shared/job-dates";
import { db } from "../config/db";

/**
 * The public calendar for one freelancer: today to +90 days. Reads ONLY date,
 * status and updated_at from their marks — never the note — and only the
 * dates of their confirmed EventLink bookings and of the confirmed jobs they
 * keep in Books, never who or where. External calendar events are not read.
 */
export async function publicAvailabilityForFreelancer(
  freelancerId: number,
  from: string = ukToday(),
  to: string = addDays(from, PUBLIC_WINDOW_DAYS)
): Promise<PublicAvailability> {
  const [marks, booked, ownJobs] = await Promise.all([
    db
      .select({
        date: freelancer_date_availability.date,
        status: freelancer_date_availability.status,
        updated_at: freelancer_date_availability.updated_at,
      })
      .from(freelancer_date_availability)
      .where(
        and(
          eq(freelancer_date_availability.freelancer_id, freelancerId),
          gte(freelancer_date_availability.date, from),
          lte(freelancer_date_availability.date, to)
        )
      ),
    db
      .select({
        event_date: jobs.event_date,
        end_date: jobs.end_date,
        duration_type: jobs.duration_type,
        days: jobs.days,
      })
      .from(bookings)
      .innerJoin(jobs, eq(jobs.id, bookings.jobId))
      .where(
        and(
          eq(bookings.freelancerId, freelancerId),
          inArray(bookings.status, ["confirmed", "briefed", "completed"])
        )
      ),
    // Jobs they added themselves in Books and marked confirmed. Dates and
    // state only; EventLink jobs come from their booking above.
    db
      .select({
        work_date: earnings_entries.work_date,
        work_end_date: earnings_entries.work_end_date,
        work_status: earnings_entries.work_status,
        archived: earnings_entries.archived,
        booking_id: earnings_entries.booking_id,
      })
      .from(earnings_entries)
      .where(
        and(
          eq(earnings_entries.freelancer_id, freelancerId),
          eq(earnings_entries.archived, false),
          isNull(earnings_entries.booking_id),
          inArray(earnings_entries.work_status, [...BUSY_WORK_STATUSES]),
          lte(earnings_entries.work_date, to)
        )
      ),
  ]);

  const bookedDates: string[] = [];
  for (const b of booked) {
    const start = parseCalendarDate(b.event_date);
    const last = jobLastDay(b);
    if (!start || !last || last < from || start > to) continue;
    bookedDates.push(...datesBetween(start < from ? from : start, last > to ? to : last));
  }
  bookedDates.push(...jobBusyDates(ownJobs, from, to));
  return buildPublicAvailability({ from, to, marks, bookedDates });
}
