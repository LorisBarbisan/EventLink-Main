import { and, eq, inArray, isNotNull, isNull, lt, not, or, sql } from "drizzle-orm";
import { getTableConfig, PgTable, type PgColumn } from "drizzle-orm/pg-core";
import * as schema from "@shared/schema";
import {
  conversations,
  cv_parsed_data,
  freelancer_billing_profiles,
  freelancer_documents,
  freelancer_profiles,
  import_batches,
  invoices,
  job_applications,
  jobs,
  kit_item_files,
  kit_items,
  messages,
  rating_requests,
  ratings,
  receipts,
  recruiter_profiles,
  user_blocks,
  user_reports,
  users,
} from "@shared/schema";
import {
  CLOSURE_GRACE_DAYS,
  ERASE_ORDER,
  canReopen,
  erasedEmail,
  isErased,
} from "@shared/account-closure";
import { db } from "../config/db";
import { cache } from "../utils/cache.util";
import { ObjectStorageService } from "../utils/object-storage";
import { deleteLocally, isLocalPath } from "../utils/local-storage-fallback";
import { reportError } from "../utils/error-reporting";

/**
 * Account closing, reopening and erasure. The rules are in
 * shared/account-closure.ts; what users are told is on /your-data and in
 * privacy policy section 8. Keep all three in step.
 */

function forgetCachedUser(user: { id: number; email: string | null }) {
  cache.delete(`user:${user.id}`);
  cache.delete(`user_with_profile:${user.id}`);
  if (user.email) cache.delete(`user:email:${user.email.toLowerCase()}`);
}

const OPEN_APPLICATION = ["applied", "reviewed", "shortlisted", "invited"] as const;

/**
 * Close an account. Nothing personal is deleted: the person can sign back in
 * within the grace period and find everything as they left it. Meanwhile the
 * account is hidden (every listing filters users.deleted_at), can't be
 * messaged, and its sign-in tokens stop working (auth middleware).
 */
export async function closeAccount(userId: number): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw new Error("User not found");
  if (user.deleted_at) return; // already closed

  const now = new Date();
  await db.transaction(async (tx) => {
    // Tell the people they've been talking to.
    const threads = await tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        or(
          eq(conversations.participant_one_id, userId),
          eq(conversations.participant_two_id, userId)
        )
      );
    for (const t of threads) {
      await tx.insert(messages).values({
        conversation_id: t.id,
        sender_id: null,
        content: "This user has closed their account and can no longer receive messages.",
        is_read: false,
        is_system_message: true,
      });
      await tx
        .update(conversations)
        .set({ last_message_at: now })
        .where(eq(conversations.id, t.id));
    }

    // Their job posts close (kept: bookings point at them).
    await tx
      .update(jobs)
      .set({ deleted_at: now, status: "closed", updated_at: now })
      .where(and(eq(jobs.recruiter_id, userId), isNull(jobs.deleted_at)));

    // Open applications are withdrawn; hired ones (and their ratings) stay.
    await tx
      .update(job_applications)
      .set({ status: "declined", updated_at: now })
      .where(
        and(
          eq(job_applications.freelancer_id, userId),
          inArray(job_applications.status, [...OPEN_APPLICATION])
        )
      );

    // Safety records (privacy policy 3.7): reports they made lose their name;
    // reports about them stay; blocks either way go.
    await tx
      .update(user_reports)
      .set({ reporter_id: null, updated_at: now })
      .where(eq(user_reports.reporter_id, userId));
    await tx
      .delete(user_blocks)
      .where(or(eq(user_blocks.blocker_id, userId), eq(user_blocks.blocked_id, userId)));

    await tx.update(users).set({ deleted_at: now, updated_at: now }).where(eq(users.id, userId));
  });
  forgetCachedUser(user);
}

/** Reopen a closed account that's still inside the grace period. */
export async function reopenAccount(user: {
  id: number;
  email: string | null;
  deleted_at: Date | string | null;
}): Promise<boolean> {
  if (!canReopen({ deleted_at: user.deleted_at, email: user.email })) return false;
  await db
    .update(users)
    .set({ deleted_at: null, updated_at: new Date() })
    .where(eq(users.id, user.id));
  forgetCachedUser(user);
  return true;
}

// ── Erasure ────────────────────────────────────────────────────────────────

/** "table.column" -> the drizzle table and column, from the schema itself. */
function resolveLink(link: string): { table: PgTable; column: PgColumn } {
  const [tableName, columnName] = link.split(".");
  for (const value of Object.values(schema)) {
    if (!(value instanceof PgTable)) continue;
    const config = getTableConfig(value);
    if (config.name !== tableName) continue;
    const column = config.columns.find((c) => c.name === columnName);
    if (column) return { table: value, column };
  }
  throw new Error(`account erasure: unknown link ${link}`);
}

/** Stored file keys only: never external URLs (e.g. a Google photo) or inline data. */
function storedKey(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^(https?:|data:)/i.test(value)) return null;
  return value;
}

async function filesOf(userId: number): Promise<string[]> {
  const keys: Array<string | null | undefined> = [];
  const push = (rows: Array<Record<string, string | null>>) =>
    rows.forEach((r) => keys.push(...Object.values(r)));

  push(
    await db
      .select({ cv: freelancer_profiles.cv_file_url, photo: freelancer_profiles.profile_photo_url })
      .from(freelancer_profiles)
      .where(eq(freelancer_profiles.user_id, userId))
  );
  push(
    await db
      .select({ logo: recruiter_profiles.company_logo_url })
      .from(recruiter_profiles)
      .where(eq(recruiter_profiles.user_id, userId))
  );
  push(
    await db
      .select({ cv: cv_parsed_data.cv_file_url })
      .from(cv_parsed_data)
      .where(eq(cv_parsed_data.user_id, userId))
  );
  push(
    await db
      .select({ f: freelancer_documents.file_url })
      .from(freelancer_documents)
      .where(eq(freelancer_documents.freelancer_id, userId))
  );
  push(
    await db
      .select({ f: receipts.file_key })
      .from(receipts)
      .where(eq(receipts.freelancer_id, userId))
  );
  push(
    await db
      .select({ f: kit_item_files.file_key })
      .from(kit_item_files)
      .innerJoin(kit_items, eq(kit_items.id, kit_item_files.kit_item_id))
      .where(eq(kit_items.freelancer_id, userId))
  );
  push(
    await db
      .select({ f: import_batches.file_key })
      .from(import_batches)
      .where(eq(import_batches.freelancer_id, userId))
  );
  push(
    await db
      .select({ f: invoices.pdf_key })
      .from(invoices)
      .where(eq(invoices.freelancer_id, userId))
  );
  push(
    await db
      .select({ f: freelancer_billing_profiles.logo_url })
      .from(freelancer_billing_profiles)
      .where(eq(freelancer_billing_profiles.user_id, userId))
  );
  push(await db.select({ f: users.profile_photo_url }).from(users).where(eq(users.id, userId)));

  return [...new Set(keys.map(storedKey).filter((k): k is string => !!k))];
}

async function deleteFile(key: string): Promise<void> {
  if (isLocalPath(key)) await deleteLocally(key);
  else await ObjectStorageService.deleteObject(key);
}

/**
 * Erase an account: delete everything that is the person's own (Books,
 * profile, documents, CV, settings) and their stored files, then anonymise
 * the account row to "Deleted user". Records shared with other people stay
 * (see USER_LINKS). Closes the account first if it isn't already, so an
 * admin can erase on request straight away.
 */
export async function eraseAccount(userId: number): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw new Error("User not found");
  if (isErased(user.email)) return;
  if (!user.deleted_at) await closeAccount(userId);

  const files = await filesOf(userId);
  const now = new Date();

  await db.transaction(async (tx) => {
    // Applications: ratings and rating requests hang off them (cascade), so
    // one that carries either stays with the person's own words blanked; the
    // rest go.
    const rated = sql`(EXISTS (SELECT 1 FROM ${ratings} WHERE ${ratings.job_application_id} = ${job_applications.id})
      OR EXISTS (SELECT 1 FROM ${rating_requests} WHERE ${rating_requests.job_application_id} = ${job_applications.id}))`;
    await tx
      .delete(job_applications)
      .where(and(eq(job_applications.freelancer_id, userId), not(rated)));
    await tx
      .update(job_applications)
      .set({ cover_letter: null, freelancer_response: null, earnings_entry_id: null })
      .where(eq(job_applications.freelancer_id, userId));

    for (const link of ERASE_ORDER) {
      const { table, column } = resolveLink(link);
      await tx.delete(table).where(eq(column, userId));
    }
    await tx
      .update(users)
      .set({
        email: erasedEmail(userId),
        password: null,
        first_name: "Deleted",
        last_name: "user",
        email_verification_token: null,
        email_verification_expires: null,
        pending_email: null,
        pending_email_token: null,
        pending_email_expires: null,
        password_reset_token: null,
        password_reset_expires: null,
        google_id: null,
        facebook_id: null,
        linkedin_id: null,
        profile_photo_url: null,
        unsubscribe_token: null,
        stripe_customer_id: null,
        stripe_subscription_id: null,
        stripe_identity_session_id: null,
        marketing_emails_opt_out: true,
        credential_reminders_opt_out: true,
        job_alerts_opt_out: true,
        updated_at: now,
      })
      .where(eq(users.id, userId));
  });
  forgetCachedUser(user);

  // Files last: the rows are already gone, so a failure here only leaves an
  // unreferenced file behind, which is reported for a manual clean-up.
  const failed: string[] = [];
  for (const key of files) {
    try {
      await deleteFile(key);
    } catch {
      failed.push(key);
    }
  }
  if (failed.length) {
    reportError(new Error("account erasure: some files could not be deleted"), {
      tags: { kind: "account-erasure" },
      extra: { userId, failedCount: failed.length },
    });
  }
  console.log(`🗑️ Erased account ${userId} (${files.length - failed.length} files deleted)`);
}

/**
 * Nightly: erase every account closed for the full grace period, including
 * accounts deleted before the grace period existed (their Books data was
 * kept; their email was mangled to deleted_<id>_<email>).
 */
export async function eraseDueAccounts(): Promise<number> {
  const due = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        isNotNull(users.deleted_at),
        lt(users.deleted_at, sql`now() - make_interval(days => ${CLOSURE_GRACE_DAYS})`),
        not(sql`${users.email} LIKE '%@deleted.invalid'`)
      )
    );
  let erased = 0;
  for (const { id } of due) {
    try {
      await eraseAccount(id);
      erased++;
    } catch (err) {
      reportError(err, { tags: { kind: "account-erasure" }, extra: { userId: id } });
    }
  }
  if (due.length) console.log(`🗑️ Account erasure: ${erased} of ${due.length} erased`);
  return erased;
}
