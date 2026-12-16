/**
 * Marking many days' availability at once (the calendar's multi-select).
 * The request is checked here so the server and its tests share one rule.
 */

export const AVAILABILITY_STATUSES = ["available", "tentative", "unavailable"] as const;
export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number];

/** A year of days is the most one request may mark. */
export const MAX_BULK_DAYS = 366;

export type BulkAvailability =
  | { ok: true; dates: string[]; status: AvailabilityStatus | "clear"; note: string | null }
  | { ok: false; error: string };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(d: string): boolean {
  if (!ISO_DATE.test(d)) return false;
  const [y, m, day] = d.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === day;
}

/**
 * { dates, status, note? } → the distinct, sorted dates and what to do with
 * them. status "clear" removes the marks. Any bad date fails the whole
 * request rather than marking some days and not others.
 */
export function parseBulkAvailability(body: unknown): BulkAvailability {
  const b = (body ?? {}) as { dates?: unknown; status?: unknown; note?: unknown };
  if (!Array.isArray(b.dates) || b.dates.length === 0) {
    return { ok: false, error: "Choose at least one day" };
  }
  const dates = [...new Set(b.dates.map((d) => String(d).trim()))].sort();
  if (dates.length > MAX_BULK_DAYS) {
    return { ok: false, error: `Choose ${MAX_BULK_DAYS} days or fewer at a time` };
  }
  const bad = dates.find((d) => !isRealDate(d));
  if (bad) return { ok: false, error: `Not a date: ${bad}` };

  const status = b.status;
  if (status !== "clear" && !(AVAILABILITY_STATUSES as readonly unknown[]).includes(status)) {
    return { ok: false, error: "Status must be available, tentative, unavailable or clear" };
  }
  const note = typeof b.note === "string" && b.note.trim() ? b.note.trim().slice(0, 500) : null;
  return { ok: true, dates, status: status as AvailabilityStatus | "clear", note };
}
