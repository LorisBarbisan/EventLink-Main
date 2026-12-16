/**
 * Closing and erasing an account (promised on /your-data and in privacy
 * policy section 8):
 *
 *  1. Close: the account is hidden and can't be used, but nothing personal is
 *     deleted. Signing back in within CLOSURE_GRACE_DAYS reopens it.
 *  2. Erase (nightly, after the grace period; or at once on request): the
 *     person's own data is deleted, including Books, and the account row is
 *     anonymised to "Deleted user". The row stays so other people's records
 *     (bookings, ratings they gave, message threads) keep making sense.
 */

export const CLOSURE_GRACE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** An erased account's email: unique, undeliverable, and starts "deleted_" (search filters rely on that). */
export function erasedEmail(userId: number): string {
  return `deleted_${userId}@deleted.invalid`;
}

export function isErased(email: string | null | undefined): boolean {
  return !!email && email.endsWith("@deleted.invalid");
}

type ClosureState = { deleted_at: Date | string | null; email: string | null | undefined };

function closedAt(user: ClosureState): number | null {
  if (!user.deleted_at) return null;
  const t = new Date(user.deleted_at).getTime();
  return Number.isFinite(t) ? t : null;
}

/** Closed, not yet erased, and still inside the grace period: signing in reopens it. */
export function canReopen(user: ClosureState, now: number = Date.now()): boolean {
  const at = closedAt(user);
  return at !== null && !isErased(user.email) && now - at < CLOSURE_GRACE_DAYS * DAY_MS;
}

/** Closed for the full grace period and not erased yet. */
export function erasureDue(user: ClosureState, now: number = Date.now()): boolean {
  const at = closedAt(user);
  return at !== null && !isErased(user.email) && now - at >= CLOSURE_GRACE_DAYS * DAY_MS;
}

/** The date the account will be erased, for the closing screen and emails. */
export function erasureDate(closed: Date | string): Date {
  return new Date(new Date(closed).getTime() + CLOSURE_GRACE_DAYS * DAY_MS);
}

/**
 * Every foreign key to users.id, and what erasing the account does with it.
 * account-closure.test.ts fails if a new one appears unclassified, so a new
 * feature can't quietly keep someone's data after they've gone.
 *
 * "erase": rows deleted (in ERASE_ORDER order).
 * "keep": rows stay, pointing at the anonymised "Deleted user" account,
 *         because they belong to, or are shared with, someone else.
 */
export const USER_LINKS: Record<string, "erase" | "keep"> = {
  // The person's own data
  "freelancer_profiles.user_id": "erase",
  "recruiter_profiles.user_id": "erase",
  "message_user_states.user_id": "erase",
  "notifications.user_id": "erase",
  "notification_preferences.user_id": "erase",
  "job_alert_filters.user_id": "erase",
  "profile_nudge_emails.user_id": "erase",
  "cv_parsed_data.user_id": "erase",
  "freelancer_documents.freelancer_id": "erase",
  "credential_backfill_campaign.user_id": "erase",
  "saved_freelancers.recruiter_id": "erase",
  "saved_freelancers.freelancer_id": "erase",
  "freelancer_references.freelancer_id": "erase",
  "reference_requests.freelancer_id": "erase",
  "reference_reports.reporter_id": "erase",
  "team_members.company_id": "erase",
  "team_members.user_id": "erase",
  "freelancer_billing_profiles.user_id": "erase",
  "vat_payments.freelancer_id": "erase",
  "invoices.freelancer_id": "erase",
  "earnings_clients.freelancer_id": "erase",
  "earnings_roles.freelancer_id": "erase",
  "earnings_entries.freelancer_id": "erase",
  "job_time_entries.freelancer_id": "erase",
  "kit_items.freelancer_id": "erase",
  "expense_categories.freelancer_id": "erase",
  "expenses.freelancer_id": "erase",
  "receipts.freelancer_id": "erase",
  "saved_places.freelancer_id": "erase",
  "mileage_trips.freelancer_id": "erase",
  "help_user_state.user_id": "erase",
  "help_route_visits.user_id": "erase",
  "calendar_connections.user_id": "erase",
  "freelancer_date_availability.freelancer_id": "erase",
  "import_batches.freelancer_id": "erase",
  "import_mappings.freelancer_id": "erase",
  "books_audit_log.freelancer_id": "erase",
  "books_usage_events.user_id": "erase",
  "user_blocks.blocker_id": "erase",
  "user_blocks.blocked_id": "erase",

  // Shared with, or owned by, other people
  "jobs.recruiter_id": "keep", // closed at day 0; bookings point at them
  "jobs.posted_by_user_id": "keep",
  "jobs.moderated_by_user_id": "keep",
  "conversations.participant_one_id": "keep", // the other person's thread
  "conversations.participant_two_id": "keep",
  "messages.sender_id": "keep",
  // Ratings and rating requests hang off applications (cascade), so an
  // application with a rating stays, its own text blanked; the rest are
  // deleted. eraseAccount handles this one itself, not via ERASE_ORDER.
  "job_applications.freelancer_id": "keep",
  "ratings.recruiter_id": "keep", // ratings an employer gave crew stay with the crew
  "ratings.freelancer_id": "keep",
  "rating_requests.freelancer_id": "keep",
  "rating_requests.recruiter_id": "keep",
  "bookings.employer_id": "keep", // the other side's booking history
  "bookings.freelancer_id": "keep",
  "booking_status_history.changed_by_id": "keep",
  "job_documents.uploaded_by_user_id": "keep",
  "earnings_clients.employer_user_id": "keep", // another freelancer's client record
  "freelancer_references.eventlink_user_id": "keep", // a reference given to someone else
  "feedback.user_id": "keep",
  "feedback.admin_user_id": "keep",
  "email_notification_logs.user_id": "keep",
  "help_content_overrides.updated_by": "keep",
  "user_reports.reporter_id": "keep", // set to null at closing (policy 3.7)
};

/**
 * Delete order for the "erase" links: a row must go before anything it
 * points at that has no cascade (reference_requests -> freelancer_references).
 */
export const ERASE_ORDER: readonly string[] = [
  "reference_requests.freelancer_id",
  "reference_reports.reporter_id",
  "freelancer_references.freelancer_id",
  "job_time_entries.freelancer_id",
  "mileage_trips.freelancer_id",
  "receipts.freelancer_id",
  "kit_items.freelancer_id", // kit_item_files cascade from kit_items
  "expenses.freelancer_id",
  "expense_categories.freelancer_id",
  "saved_places.freelancer_id",
  "earnings_entries.freelancer_id",
  "earnings_roles.freelancer_id",
  "earnings_clients.freelancer_id",
  "invoices.freelancer_id",
  "vat_payments.freelancer_id",
  "freelancer_billing_profiles.user_id",
  "import_mappings.freelancer_id",
  "import_batches.freelancer_id",
  "books_audit_log.freelancer_id",
  "books_usage_events.user_id",
  "freelancer_documents.freelancer_id",
  "credential_backfill_campaign.user_id",
  "cv_parsed_data.user_id",
  "freelancer_date_availability.freelancer_id",
  "calendar_connections.user_id",
  "help_user_state.user_id",
  "help_route_visits.user_id",
  "notifications.user_id",
  "notification_preferences.user_id",
  "job_alert_filters.user_id",
  "profile_nudge_emails.user_id",
  "saved_freelancers.recruiter_id",
  "saved_freelancers.freelancer_id",
  "message_user_states.user_id",
  "user_blocks.blocker_id",
  "user_blocks.blocked_id",
  "team_members.company_id",
  "team_members.user_id",
  "freelancer_profiles.user_id",
  "recruiter_profiles.user_id",
];
