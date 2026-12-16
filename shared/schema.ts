import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  date,
  decimal,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { DOCUMENT_TYPES, type DocumentType } from "./credentials";

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull().unique(),
    password: text("password"), // Made nullable for social auth users
    role: text("role").notNull().$type<"freelancer" | "recruiter" | "admin">(),
    first_name: text("first_name"),
    last_name: text("last_name"),
    email_verified: boolean("email_verified").default(false).notNull(),
    // Set when SendGrid reports a hard bounce or spam complaint: email to this
    // address stops (except verification / password reset) until cleared.
    email_suppressed_at: timestamp("email_suppressed_at", { withTimezone: true }),
    email_suppression_reason: text("email_suppression_reason").$type<
      "bounced" | "spam_complaint"
    >(),
    email_verification_token: text("email_verification_token"),
    email_verification_expires: timestamp("email_verification_expires"),
    // A requested change of address, waiting for the link sent to it
    pending_email: text("pending_email"),
    pending_email_token: text("pending_email_token"),
    pending_email_expires: timestamp("pending_email_expires", { withTimezone: true }),
    password_reset_token: text("password_reset_token"),
    password_reset_expires: timestamp("password_reset_expires", { withTimezone: true }),
    // Social auth fields
    auth_provider: text("auth_provider")
      .default("email")
      .$type<"email" | "google" | "facebook" | "linkedin">(),
    google_id: text("google_id"),
    facebook_id: text("facebook_id"),
    linkedin_id: text("linkedin_id"),
    profile_photo_url: text("profile_photo_url"), // For social auth profile photos
    last_login_method: text("last_login_method").$type<
      "email" | "google" | "facebook" | "linkedin" | "apple"
    >(),
    last_login_at: timestamp("last_login_at", { withTimezone: true }),
    // Soft delete support for account deletion conversations
    deleted_at: timestamp("deleted_at", { withTimezone: true }), // NULL = active user, timestamp = deleted user
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    status: text("status").default("pending").notNull(),
    welcome_email_sent: boolean("welcome_email_sent").default(false).notNull(),
    marketing_emails_opt_out: boolean("marketing_emails_opt_out").default(false).notNull(),
    // Separate from marketing: a reminder about the freelancer's own expiring
    // credential is a service message about their own data, not direct marketing.
    credential_reminders_opt_out: boolean("credential_reminders_opt_out").default(false).notNull(),
    unsubscribe_token: text("unsubscribe_token"),
    job_alerts_opt_out: boolean("job_alerts_opt_out").default(false), // Freelancer has unsubscribed from job alert emails
    last_job_alert_sent_at: timestamp("last_job_alert_sent_at", { withTimezone: true }), // Timestamp of last job alert email sent
    job_alert_frequency_preference: text("job_alert_frequency_preference")
      .default("instant")
      .$type<"instant" | "weekly" | "none">(), // 'instant' = include in batch, 'none' = no automated emails
    created_via: text("created_via"), // 'email' | 'google' | 'guest_job_post' | etc.
    posting_suspended_at: timestamp("posting_suspended_at", { withTimezone: true }),
    // Stripe / subscription columns added via migration 0017.
    stripe_customer_id: text("stripe_customer_id"),
    stripe_subscription_id: text("stripe_subscription_id"),
    subscription_tier: text("subscription_tier").default("free").$type<"free" | "pro">(),
    subscription_expires_at: timestamp("subscription_expires_at", { withTimezone: true }),
    id_verified: boolean("id_verified").default(false).notNull(),
    stripe_identity_session_id: text("stripe_identity_session_id"),
    // Contextual help system preference: "full" keeps both the passive hint layer
    // and the discovery layer, "hover_only" keeps passive hints but silences the
    // discovery layer, "off" disables everything. On by default.
    help_mode: text("help_mode").default("full").$type<"full" | "hover_only" | "off">(),
  },
  (table) => ({
    statusCheck: check(
      "users_status_check",
      sql`${table.status} IN ('pending', 'active', 'deactivated')`
    ),
    // Partial unique index — matches the live DB definition exactly so drizzle-kit
    // does not propose to swap a regular unique constraint for this on every push.
    unsubscribeTokenUnique: uniqueIndex("users_unsubscribe_token_unique")
      .on(table.unsubscribe_token)
      .where(sql`${table.unsubscribe_token} IS NOT NULL`),
  })
);

/** Express session store (`connect-pg-simple`, `tableName: user_sessions`). Rows are written by the session middleware, not app code. */
export const user_sessions = pgTable(
  "user_sessions",
  {
    sid: varchar("sid").notNull(),
    sess: json("sess").notNull(),
    expire: timestamp("expire", { precision: 6, withTimezone: false }).notNull(),
  },
  (table) => ({
    pk: primaryKey({ name: "session_pkey", columns: [table.sid] }),
    expireIdx: index("IDX_session_expire").on(table.expire),
  })
);

export const freelancer_profiles = pgTable(
  "freelancer_profiles",
  {
    id: serial("id").primaryKey(),
    user_id: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    first_name: text("first_name"),
    last_name: text("last_name"),
    title: text("title"),
    superpower: text("superpower"), // Short standout skill (e.g. "vMix Operator")
    bio: text("bio"),
    location: text("location"),
    country: text("country"),
    state_province: text("state_province"), // US state / Canadian province or territory (required for those countries)
    experience_years: integer("experience_years"),
    skills: text("skills").array(),
    linkedin_url: text("linkedin_url"),
    website_url: text("website_url"),
    availability_status: text("availability_status")
      .default("available")
      .$type<"available" | "busy" | "unavailable">(),
    profile_photo_url: text("profile_photo_url"),
    cv_file_url: text("cv_file_url"),
    cv_file_name: text("cv_file_name"),
    cv_file_type: text("cv_file_type"),
    cv_file_size: integer("cv_file_size"),
    profile_is_public: boolean("profile_is_public").notNull().default(true),
    // On by default: show the availability calendar on the profile and card
    show_calendar_publicly: boolean("show_calendar_publicly").notNull().default(true),
    // On by default: accept direct job offers via the "Send me a job" link.
    // Off closes that inbox — the offer page 404s and the endpoint rejects.
    accepts_direct_offers: boolean("accepts_direct_offers").notNull().default(true),
    reference_token: text("reference_token"), // UUID for public reference request link
    // Separate token for direct ("invited") rating links — never the reference token
    rating_invite_token: text("rating_invite_token"),
    slug: text("slug"), // SEO-friendly URL slug e.g. james-harris-sound-engineer
    custom_slug: text("custom_slug"), // User-chosen vanity URL e.g. john-smith
    is_demo: boolean("is_demo").notNull().default(false), // Internal seed/demo/test record — excluded from public search results and the sitemap
    // Structured CV-derived fields (confirmed by freelancer from CV parsing)
    work_history: jsonb("work_history"), // JSON array of {jobTitle, company, dates, details}
    education_history: jsonb("education_history"), // JSON array of {qualification, institution, dates}
    certifications: text("certifications").array(), // Array of certification names
    phone: text("phone"), // Pro: contact phone shown on business card
    contact_email: text("contact_email"), // Pro: contact email shown on business card (overrides account email)
    card_dark_mode: boolean("card_dark_mode").default(false), // Pro: freelancer's card dark mode preference
    profile_theme: json("profile_theme").$type<{
      accent?: string;
      font?: "inter" | "playfair" | "poppins" | "space-grotesk";
      section_order?: string[];
      hidden_sections?: string[];
    }>(), // Pro: profile appearance customisation
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    titleIdx: index("freelancer_profiles_title_idx").on(table.title),
    locationIdx: index("freelancer_profiles_location_idx").on(table.location),
    availabilityIdx: index("freelancer_profiles_availability_idx").on(table.availability_status),
  })
);

export const recruiter_profiles = pgTable("recruiter_profiles", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  company_name: text("company_name").notNull(),
  contact_name: text("contact_name"),
  company_type: text("company_type"),
  location: text("location"),
  country: text("country"),
  state_province: text("state_province"), // US state / Canadian province or territory (required for those countries)
  description: text("description"),
  website_url: text("website_url"),
  linkedin_url: text("linkedin_url"),
  instagram_url: text("instagram_url"),
  twitter_url: text("twitter_url"),
  facebook_url: text("facebook_url"),
  company_logo_url: text("company_logo_url"), // No character limit for base64 image data
  slug: text("slug"), // SEO-friendly URL slug e.g. live-nation
  next_job_number: integer("next_job_number").notNull().default(1), // Per-employer job number counter
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const jobs = pgTable("jobs", {
  id: serial("id").primaryKey(),
  recruiter_id: integer("recruiter_id").references(() => users.id, { onDelete: "cascade" }), // Company owner id; nullable for external jobs
  posted_by_user_id: integer("posted_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }), // User who created the posting — receives application alerts (legacy rows: company owner)
  title: text("title").notNull(),
  company: text("company").notNull(),
  location: text("location").notNull(),
  country: text("country"),
  currency: text("currency").default("GBP"),
  type: text("type")
    .notNull()
    .$type<"full-time" | "part-time" | "contract" | "temporary" | "freelance" | "external">(),
  contract_type: text("contract_type"), // Specific contract type when type is 'contract'
  rate: text("rate").notNull(),
  description: text("description").notNull(),
  // Calendar dates (migration 0048 made these real `date` columns; mode
  // "string" keeps them YYYY-MM-DD strings in TypeScript)
  event_date: date("event_date", { mode: "string" }), // Start date of the event/job
  end_date: date("end_date", { mode: "string" }), // Optional end date of the event/job
  // Job duration fields - user can choose one of three options
  duration_type: text("duration_type").$type<"time" | "days" | "hours" | null>(), // Which duration option was selected
  start_time: text("start_time"), // Optional start time (e.g., "09:00")
  end_time: text("end_time"), // Optional end time (e.g., "17:00")
  days: integer("days"), // Number of days if duration_type = 'days'
  hours: integer("hours"), // Number of hours if duration_type = 'hours'
  status: text("status")
    .default("enquiry_quote")
    .$type<
      | "enquiry_quote"
      | "pencil"
      | "provisional"
      | "confirmed"
      | "in_progress"
      | "completed"
      | "cancelled"
    >(),
  is_published: boolean("is_published").default(false).notNull(),
  // How many people the job needs. Filled is derived (hired applications), never stored.
  positions: integer("positions").notNull().default(1),
  // Job-level completion — the posting, not the bookings (those complete by date)
  completed_at: timestamp("completed_at", { withTimezone: true }),
  completion_snoozed_on: date("completion_snoozed_on"),
  deleted_at: timestamp("deleted_at", { withTimezone: true }), // NULL = live; timestamp = soft-deleted by employer/admin (applications are preserved)
  external_id: text("external_id"), // For external job IDs (reed_123, adzuna_456)
  external_source: text("external_source").$type<
    "reed" | "adzuna" | "jooble" | "careerjet" | "jsearch" | null
  >(), // Source of external job
  external_url: text("external_url"), // URL to original job posting
  posted_date: text("posted_date"), // Original posting date from external source
  slug: text("slug"), // SEO-friendly URL slug e.g. sound-engineer-london-4821
  job_number: text("job_number"), // Auto-assigned employer-scoped reference e.g. J-0001
  external_job_ref: text("external_job_ref"), // Reference from an external system connecting via API
  last_notified_at: timestamp("last_notified_at", { withTimezone: true }), // When admin last sent "Notify Freelancers" for this job
  notification_batch_window: text("notification_batch_window").$type<
    "morning" | "afternoon" | null
  >(), // Batch window assignment; cleared after send
  notification_sent_at: timestamp("notification_sent_at", { withTimezone: true }), // When automated batch notification was sent
  is_urgent: boolean("is_urgent").default(false), // true when event date is within 48h of publication
  is_freelancer_posted: boolean("is_freelancer_posted").default(false).notNull(),
  poster_type: text("poster_type")
    .notNull()
    .default("company")
    .$type<"company" | "freelancer" | "guest">(),
  moderation_status: text("moderation_status")
    .notNull()
    .default("approved")
    .$type<"pending" | "approved" | "rejected">(),
  moderated_at: timestamp("moderated_at", { withTimezone: true }),
  moderated_by_user_id: integer("moderated_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  moderation_note: text("moderation_note"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const job_applications = pgTable(
  "job_applications",
  {
    id: serial("id").primaryKey(),
    job_id: integer("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status")
      .default("applied")
      .$type<
        "applied" | "reviewed" | "shortlisted" | "rejected" | "hired" | "invited" | "declined"
      >(),
    cover_letter: text("cover_letter"),
    rejection_message: text("rejection_message"), // Message explaining rejection (recruiter -> freelancer)
    invitation_message: text("invitation_message"), // Message sent with invitation (recruiter -> freelancer)
    freelancer_response: text("freelancer_response"), // Response message when declining (freelancer -> recruiter)
    freelancer_deleted: boolean("freelancer_deleted").default(false).notNull(), // Soft delete flag for freelancer view
    recruiter_deleted: boolean("recruiter_deleted").default(false).notNull(), // Soft delete flag for recruiter view
    applied_at: timestamp("applied_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    closure_email_sent: boolean("closure_email_sent").notNull().default(false),
    closure_email_sent_at: timestamp("closure_email_sent_at", { withTimezone: true }),
    earnings_entry_id: integer("earnings_entry_id").references(() => earnings_entries.id, {
      onDelete: "set null",
    }),
  },
  (t) => ({
    // (job_id, status): applicants lists, and the hire count under the job-row lock.
    // Its leftmost prefix also serves lookups by job_id alone. Migration 0047.
    jobStatusIdx: index("job_applications_job_status_idx").on(t.job_id, t.status),
    freelancerIdx: index("job_applications_freelancer_idx").on(t.freelancer_id),
    // One application per freelancer per job (migration 0049)
    jobFreelancerUnique: uniqueIndex("job_applications_job_freelancer_unique").on(
      t.job_id,
      t.freelancer_id
    ),
  })
);

export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  participant_one_id: integer("participant_one_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  participant_two_id: integer("participant_two_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  participant_one_deleted: boolean("participant_one_deleted").default(false).notNull(), // Soft delete flag for participant one
  participant_two_deleted: boolean("participant_two_deleted").default(false).notNull(), // Soft delete flag for participant two
  participant_one_deleted_at: timestamp("participant_one_deleted_at", { withTimezone: true }), // Timestamp when participant one deleted (null = not deleted)
  participant_two_deleted_at: timestamp("participant_two_deleted_at", { withTimezone: true }), // Timestamp when participant two deleted (null = not deleted)
  last_message_at: timestamp("last_message_at", { withTimezone: true }).defaultNow().notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  // null = an ordinary conversation; "support" = an admin's replies to that
  // user's feedback or contact messages, kept apart from broadcasts and shown
  // in the admin dashboard's Messages tab (migration 0057)
  kind: text("kind").$type<"support">(),
});

export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    conversation_id: integer("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    sender_id: integer("sender_id").references(() => users.id, { onDelete: "cascade" }), // Made nullable for system messages
    content: text("content").notNull(),
    is_read: boolean("is_read").default(false).notNull(),
    is_system_message: boolean("is_system_message").default(false).notNull(), // For account deletion and other system notifications
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    // Opening a thread: lookup and ordering in one index. Migration 0047.
    conversationIdx: index("messages_conversation_idx").on(t.conversation_id, t.created_at),
  })
);

export const message_user_states = pgTable("message_user_states", {
  id: serial("id").primaryKey(),
  message_id: integer("message_id")
    .notNull()
    .references(() => messages.id, { onDelete: "cascade" }),
  user_id: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  deleted_at: timestamp("deleted_at").defaultNow().notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const message_attachments = pgTable("message_attachments", {
  id: serial("id").primaryKey(),
  message_id: integer("message_id")
    .notNull()
    .references(() => messages.id, { onDelete: "cascade" }),
  object_path: text("object_path").notNull(), // Path to file in object storage (e.g., "/objects/uuid")
  original_filename: text("original_filename").notNull(), // Original filename from user
  file_type: text("file_type").notNull(), // MIME type (e.g., "application/pdf", "image/jpeg")
  file_size: integer("file_size").notNull(), // Size in bytes
  scan_status: text("scan_status")
    .default("pending")
    .$type<"pending" | "safe" | "unsafe" | "error">(),
  scan_result: text("scan_result"), // JSON string with scan details
  moderation_status: text("moderation_status")
    .default("pending")
    .$type<"pending" | "approved" | "rejected" | "error">(),
  moderation_result: text("moderation_result"), // JSON string with moderation details
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  type: text("type")
    .notNull()
    .$type<
      | "application_update"
      | "new_message"
      | "job_update"
      | "profile_view"
      | "rating_received"
      | "rating_request"
      | "system"
      | "feedback"
      | "contact_message"
      | "credential_expiry"
    >(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  is_read: boolean("is_read").default(false).notNull(),
  priority: text("priority").default("normal").$type<"low" | "normal" | "high" | "urgent">(),
  related_entity_type: text("related_entity_type").$type<
    "job" | "application" | "message" | "profile" | "rating" | null
  >(),
  related_entity_id: integer("related_entity_id"),
  action_url: text("action_url"), // URL to navigate to when clicked
  metadata: text("metadata"), // JSON string for additional data
  expires_at: timestamp("expires_at", { withTimezone: true }), // Optional expiration for temporary notifications
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const ratings = pgTable(
  "ratings",
  {
    id: serial("id").primaryKey(),
    job_application_id: integer("job_application_id").references(() => job_applications.id, {
      onDelete: "cascade",
    }), // Made nullable for standalone reviews
    recruiter_id: integer("recruiter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull().$type<1 | 2 | 3 | 4 | 5>(), // 1-5 stars
    review: text("review"), // Optional written review
    status: text("status").default("active").notNull().$type<"active" | "flagged" | "removed">(),
    flag: text("flag"), // Reason for reporting: "spam", "harassment", etc.
    admin_notes: text("admin_notes"), // Notes from admin moderation
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    statusCheck: check(
      "ratings_status_check",
      sql`${table.status} IN ('active', 'flagged', 'removed')`
    ),
  })
);

export const rating_requests = pgTable("rating_requests", {
  id: serial("id").primaryKey(),
  job_application_id: integer("job_application_id")
    .notNull()
    .references(() => job_applications.id, { onDelete: "cascade" }),
  freelancer_id: integer("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  recruiter_id: integer("recruiter_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  status: text("status").default("pending").$type<"pending" | "completed" | "declined">(),
  requested_at: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
  responded_at: timestamp("responded_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Schema for email/password registration (password required)
export const insertUserSchema = createInsertSchema(users)
  .pick({
    email: true,
    password: true,
    role: true,
    first_name: true,
    last_name: true,
  })
  .extend({
    password: z.string().min(1, "Password is required"),
  });

// Schema for social auth registration
export const insertSocialUserSchema = createInsertSchema(users)
  .pick({
    email: true,
    role: true,
    first_name: true,
    last_name: true,
    auth_provider: true,
    google_id: true,
    facebook_id: true,
    linkedin_id: true,
    profile_photo_url: true,
  })
  .extend({
    password: z.string().optional(),
  });

export const insertFreelancerProfileSchema = createInsertSchema(freelancer_profiles)
  .omit({
    id: true,
    created_at: true,
    updated_at: true,
  })
  .extend({
    user_id: z.number(),
    superpower: z.string().max(40).optional().nullable(),
    hourly_rate: z
      .number()
      .nullable()
      .transform((val) => (val ? val.toString() : null)),
  });

export const insertRecruiterProfileSchema = createInsertSchema(recruiter_profiles)
  .omit({
    id: true,
    created_at: true,
    updated_at: true,
  })
  .extend({
    user_id: z.number(),
  });

/** A job date: YYYY-MM-DD, or empty → null (a form's blank field). */
const calendarDateField = z.preprocess(
  (v) => (v === "" || v === undefined ? null : v),
  z
    .string()
    .regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, "Use a date like 2026-11-19")
    .nullable()
    .optional()
);

export const insertJobSchema = createInsertSchema(jobs)
  .omit({
    id: true,
    created_at: true,
    updated_at: true,
  })
  .extend({
    recruiter_id: z.number(),
    company: z.string().min(1, "Company name is required"),
    title: z.string().min(1, "Job title is required"),
    location: z.string().min(1, "Location is required"),
    country: z.string().min(1, "Country is required"),
    rate: z.string().min(1, "Rate is required"),
    description: z.string().optional().default(""),
    type: z.string().optional().default("freelance"),
    event_date: calendarDateField,
    end_date: calendarDateField,
    positions: z.coerce
      .number()
      .int("Enter a whole number of people")
      .min(1, "At least one person")
      .max(50, "Up to 50 people per job")
      .optional(),
  });

export const insertFreelancerJobSchema = createInsertSchema(jobs)
  .omit({
    id: true,
    created_at: true,
    updated_at: true,
    recruiter_id: true,
    posted_by_user_id: true,
    is_freelancer_posted: true,
    external_id: true,
    external_source: true,
    external_url: true,
    posted_date: true,
    last_notified_at: true,
    notification_batch_window: true,
    notification_sent_at: true,
  })
  .extend({
    title: z.string().min(1, "Job title is required"),
    location: z.string().min(1, "Location is required"),
    country: z.string().min(1, "Country is required"),
    rate: z.string().min(1, "Rate is required"),
    description: z.string().optional().default(""),
    type: z.string().optional().default("freelance"),
    company: z.string().optional(),
    event_date: calendarDateField,
    end_date: calendarDateField,
  });

export const insertJobApplicationSchema = createInsertSchema(job_applications)
  .omit({
    id: true,
    applied_at: true,
    updated_at: true,
    freelancer_deleted: true, // Auto-generated field
    recruiter_deleted: true, // Auto-generated field
  })
  .extend({
    job_id: z.number(),
    freelancer_id: z.number(),
  });

export const insertMessageUserStateSchema = createInsertSchema(message_user_states).omit({
  id: true,
  created_at: true,
  deleted_at: true, // Auto-generated field
});

export const insertConversationSchema = createInsertSchema(conversations)
  .omit({
    id: true,
    created_at: true,
    last_message_at: true,
  })
  .extend({
    participant_one_id: z.number(),
    participant_two_id: z.number(),
  });

export const insertMessageSchema = createInsertSchema(messages)
  .omit({
    id: true,
    created_at: true,
  })
  .extend({
    conversation_id: z.number(),
    sender_id: z.number().nullable().optional(), // Made optional for system messages
    is_system_message: z.boolean().optional().default(false),
  });

export const insertNotificationSchema = createInsertSchema(notifications)
  .omit({
    id: true,
    created_at: true,
  })
  .extend({
    user_id: z.number(),
  });

export const insertRatingSchema = createInsertSchema(ratings)
  .omit({
    id: true,
    created_at: true,
    updated_at: true,
    status: true,
    flag: true,
    admin_notes: true,
  })
  .extend({
    job_application_id: z.number().optional().nullable(),
    recruiter_id: z.number(),
    freelancer_id: z.number(),
    rating: z.number().min(1).max(5),
    review: z.string().max(500, "Review must be 500 characters or less").optional().nullable(),
  });

// Feedback table for admin dashboard
export const feedback = pgTable(
  "feedback",
  {
    id: serial("id").primaryKey(),
    user_id: integer("user_id").references(() => users.id, { onDelete: "set null" }), // Nullable for guest users
    feedback_type: text("feedback_type")
      .notNull()
      .$type<"malfunction" | "feature-missing" | "suggestion" | "other">(),
    message: text("message").notNull(),
    page_url: text("page_url"),
    source: text("source").$type<"header" | "popup">(),
    user_email: text("user_email"), // Store email for guest users
    user_name: text("user_name"), // Store name for guest users or logged-in users
    status: text("status")
      .default("pending")
      .$type<"pending" | "in_review" | "resolved" | "closed">(),
    admin_response: text("admin_response"),
    admin_user_id: integer("admin_user_id").references(() => users.id, { onDelete: "set null" }),
    priority: text("priority").default("normal").$type<"low" | "normal" | "high" | "urgent">(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    resolved_at: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => ({
    createdAtIdx: index("feedback_created_at_idx").on(table.created_at),
  })
);

export const contact_messages = pgTable(
  "contact_messages",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: text("status").default("pending").$type<"pending" | "replied" | "resolved">(),
    ip_address: text("ip_address"), // For rate limiting and spam prevention
    user_agent: text("user_agent"), // Browser/device information
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    createdAtIdx: index("contact_messages_created_at_idx").on(table.created_at),
  })
);

// Email notification preferences for users
export const notification_preferences = pgTable("notification_preferences", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  // Email notification toggles
  email_messages: boolean("email_messages").default(true).notNull(), // New internal messages
  email_application_updates: boolean("email_application_updates").default(true).notNull(), // Application status changes (freelancers only)
  email_job_updates: boolean("email_job_updates").default(true).notNull(), // New applications on posted jobs (recruiters only)
  email_job_alerts: boolean("email_job_alerts").default(true).notNull(), // New job posts matching filters
  email_rating_requests: boolean("email_rating_requests").default(true).notNull(), // Rating requests
  email_system_updates: boolean("email_system_updates").default(true).notNull(), // Platform updates and announcements
  // Future: digest mode settings
  digest_mode: text("digest_mode").default("instant").$type<"instant" | "daily" | "weekly">(),
  digest_time: text("digest_time").default("09:00"), // Time to send daily digest (HH:MM format)
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Job alert filters for personalized job notifications
export const job_alert_filters = pgTable("job_alert_filters", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  // Filter criteria
  skills: text("skills").array(), // Array of skills to match
  locations: text("locations").array(), // Array of locations to match
  date_from: text("date_from"), // Start date range (YYYY-MM-DD)
  date_to: text("date_to"), // End date range (YYYY-MM-DD)
  job_types: text("job_types").array(), // Array of job types to match
  keywords: text("keywords").array(), // Array of keywords to search in title/description
  location_radius_km: integer("location_radius_km").default(30), // Radius in km for geographic location matching (10, 30, 60, 100)
  is_active: boolean("is_active").default(true).notNull(), // Whether this filter is active
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Log of sent email notifications for debugging and tracking
export const email_notification_logs = pgTable("email_notification_logs", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id").references(() => users.id, { onDelete: "set null" }), // Nullable in case user is deleted
  email: text("email").notNull(), // Email address where notification was sent
  notification_type: text("notification_type")
    .notNull()
    .$type<
      "message" | "application_update" | "job_update" | "job_alert" | "rating_request" | "system"
    >(),
  subject: text("subject").notNull(),
  status: text("status").notNull().$type<"sent" | "failed" | "bounced">(),
  error_message: text("error_message"), // Error details if failed
  related_entity_type: text("related_entity_type").$type<
    "job" | "application" | "message" | "rating" | null
  >(),
  related_entity_id: integer("related_entity_id"), // ID of related entity (job, application, etc.)
  metadata: text("metadata"), // JSON string for additional data
  sent_at: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
});

// Tracks the "complete your profile" nudge drip series sent to freelancers who
// signed up but have not created a profile. One row per user, created on the
// first nudge. Kept in its own table so the scheduler's tracking never touches
// the users select path.
export const profile_nudge_emails = pgTable("profile_nudge_emails", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  nudge_1_sent_at: timestamp("nudge_1_sent_at", { withTimezone: true }),
  nudge_2_sent_at: timestamp("nudge_2_sent_at", { withTimezone: true }),
  nudge_3_sent_at: timestamp("nudge_3_sent_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// CV parsed data - stores extracted information from CV in draft state until confirmed
export const cv_parsed_data = pgTable("cv_parsed_data", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  // Parsing status
  status: text("status")
    .default("pending")
    .notNull()
    .$type<"pending" | "parsing" | "completed" | "failed" | "confirmed" | "rejected">(),
  error_message: text("error_message"), // Error details if parsing failed
  // Extracted fields (stored as JSON for flexibility)
  extracted_full_name: text("extracted_full_name"),
  extracted_title: text("extracted_title"),
  extracted_skills: text("extracted_skills").array(), // Array of skills
  extracted_bio: text("extracted_bio"),
  extracted_location: text("extracted_location"),
  extracted_country: text("extracted_country"),
  extracted_experience_years: integer("extracted_experience_years"),
  extracted_education: text("extracted_education"), // JSON string for education history
  extracted_work_history: text("extracted_work_history"), // JSON string for work experience
  extracted_certifications: text("extracted_certifications").array(), // Array of certifications
  // Pipeline stage data
  section_data: text("section_data"), // JSON: detected sections (headerBlock, summaryBlock, etc.)
  confidence_data: text("confidence_data"), // JSON: per-field confidence scores
  // Tracking
  cv_file_url: text("cv_file_url"), // Reference to the CV that was parsed
  parsed_at: timestamp("parsed_at", { withTimezone: true }),
  confirmed_at: timestamp("confirmed_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertCvParsedDataSchema = createInsertSchema(cv_parsed_data)
  .omit({
    id: true,
    created_at: true,
    updated_at: true,
    parsed_at: true,
    confirmed_at: true,
  })
  .extend({
    user_id: z.number(),
  });

export type CvParsedData = typeof cv_parsed_data.$inferSelect;
export type InsertCvParsedData = z.infer<typeof insertCvParsedDataSchema>;

export const insertRatingRequestSchema = createInsertSchema(rating_requests)
  .omit({
    id: true,
    requested_at: true,
    created_at: true,
    updated_at: true,
  })
  .extend({
    job_application_id: z.number(),
    freelancer_id: z.number(),
    recruiter_id: z.number(),
  });

export const insertFeedbackSchema = createInsertSchema(feedback).omit({
  id: true,
  created_at: true,
  updated_at: true,
  resolved_at: true,
});

export const insertContactMessageSchema = createInsertSchema(contact_messages)
  .omit({
    id: true,
    created_at: true,
    status: true,
  })
  .extend({
    name: z.string().min(1, "Name is required"),
    email: z.string().email("Valid email is required"),
    subject: z.string().min(1, "Subject is required"),
    message: z.string().min(10, "Message must be at least 10 characters"),
  });

export const insertMessageAttachmentSchema = createInsertSchema(message_attachments).omit({
  id: true,
  created_at: true,
});

export const insertNotificationPreferencesSchema = createInsertSchema(notification_preferences)
  .omit({
    id: true,
    created_at: true,
    updated_at: true,
  })
  .extend({
    user_id: z.number(),
  });

export const insertJobAlertFilterSchema = createInsertSchema(job_alert_filters)
  .omit({
    id: true,
    created_at: true,
    updated_at: true,
  })
  .extend({
    user_id: z.number(),
  });

export const insertEmailNotificationLogSchema = createInsertSchema(email_notification_logs).omit({
  id: true,
  sent_at: true,
});

// Job link view tracking for social sharing analytics
export const job_link_views = pgTable(
  "job_link_views",
  {
    id: serial("id").primaryKey(),
    job_id: integer("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    source: text("source").$type<
      "direct" | "linkedin" | "whatsapp" | "email" | "facebook" | "twitter" | "copy" | "other"
    >(),
    referrer: text("referrer"),
    user_agent: text("user_agent"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    jobIdIdx: index("job_link_views_job_id_idx").on(table.job_id),
    createdAtIdx: index("job_link_views_created_at_idx").on(table.created_at),
  })
);

export const insertJobLinkViewSchema = createInsertSchema(job_link_views).omit({
  id: true,
  created_at: true,
});

// Credential vocabulary and status helpers live in ./credentials — a
// drizzle-free module so the client can import their runtime values without
// pulling the ORM. Re-exported here so existing "@shared/schema" imports keep
// working; DOCUMENT_TYPES / DocumentType are also imported at the top of this
// file for use in the table and insert-schema definitions below.
export * from "./credentials";

// Freelancer documents/certifications table
export const freelancer_documents = pgTable(
  "freelancer_documents",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    document_type: text("document_type").notNull().$type<DocumentType>(),
    custom_type_name: text("custom_type_name"),
    file_url: text("file_url").notNull(),
    original_filename: text("original_filename").notNull(),
    file_size: integer("file_size").notNull(),
    file_type: text("file_type").notNull(),
    uploaded_at: timestamp("uploaded_at", { withTimezone: true }).defaultNow().notNull(),
    // Credential register (Epic 1). expiry_date is nullable even though the new
    // upload form makes it mandatory — null marks the backlog the backfill works
    // through. Never backfill with a guessed value.
    issuing_body: text("issuing_body"),
    reference_number: text("reference_number"), // card or policy number
    issue_date: date("issue_date"),
    expiry_date: date("expiry_date"),
    expiry_source: text("expiry_source").$type<"entered" | "derived" | "not_applicable">(),
    verification_status: text("verification_status")
      .$type<"self_declared" | "document_on_file" | "scheme_verified">()
      .notNull()
      .default("document_on_file"),
    superseded_by_id: integer("superseded_by_id"), // self-ref; renewal chain
    archived_at: timestamp("archived_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    freelancerIdx: index("freelancer_documents_freelancer_idx").on(table.freelancer_id),
    expiryIdx: index("freelancer_documents_expiry_idx").on(table.expiry_date),
  })
);

export const insertFreelancerDocumentSchema = createInsertSchema(freelancer_documents)
  .omit({
    id: true,
    uploaded_at: true,
    // Server-managed — never set from the client upload payload.
    verification_status: true,
    superseded_by_id: true,
    archived_at: true,
  })
  .extend({
    freelancer_id: z.number(),
    document_type: z.enum(DOCUMENT_TYPES),
    custom_type_name: z.string().max(50).nullable().optional(),
    file_url: z.string().min(1),
    original_filename: z.string().min(1),
    file_size: z.number().positive(),
    file_type: z.string().min(1),
    // Credential register fields (ISO yyyy-mm-dd strings for the date columns).
    issuing_body: z.string().max(120).nullable().optional(),
    reference_number: z.string().max(120).nullable().optional(),
    issue_date: z.string().nullable().optional(),
    expiry_date: z.string().nullable().optional(),
    expiry_source: z.enum(["entered", "derived", "not_applicable"]).nullable().optional(),
  });

// Renewal-reminder ledger (Epic 2). One row per (document, stage) acts as the
// idempotency guard — the unique index means a double cron run inserts nothing
// twice — and records which rungs of the ladder a credential has been through.
export const credential_reminders = pgTable(
  "credential_reminders",
  {
    id: serial("id").primaryKey(),
    document_id: integer("document_id")
      .notNull()
      .references(() => freelancer_documents.id, { onDelete: "cascade" }),
    stage: text("stage").$type<"d90" | "d30" | "d7" | "day_of" | "overdue">().notNull(),
    sent_at: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    uniq: uniqueIndex("credential_reminders_doc_stage_idx").on(t.document_id, t.stage),
  })
);

export type CredentialReminder = typeof credential_reminders.$inferSelect;
export type CredentialReminderStage = "d90" | "d30" | "d7" | "day_of" | "overdue";

// One-off backfill campaign ledger (Epic 2) — tracks which freelancers have been
// asked to date their undated credentials, so the 10-day follow-up goes only to
// round-1 recipients who still haven't, and then stops. One row per freelancer.
export const credential_backfill_campaign = pgTable("credential_backfill_campaign", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  round1_sent_at: timestamp("round1_sent_at", { withTimezone: true }),
  round2_sent_at: timestamp("round2_sent_at", { withTimezone: true }),
});

export type CredentialBackfillCampaign = typeof credential_backfill_campaign.$inferSelect;

export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertSocialUser = z.infer<typeof insertSocialUserSchema>;
export type User = typeof users.$inferSelect;
export type FreelancerProfile = typeof freelancer_profiles.$inferSelect;
export type RecruiterProfile = typeof recruiter_profiles.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type InsertFreelancerProfile = z.infer<typeof insertFreelancerProfileSchema>;
export type InsertRecruiterProfile = z.infer<typeof insertRecruiterProfileSchema>;
export type InsertJob = z.infer<typeof insertJobSchema>;
export type JobApplication = typeof job_applications.$inferSelect;
export type Feedback = typeof feedback.$inferSelect;
export type InsertFeedback = z.infer<typeof insertFeedbackSchema>;
export type InsertJobApplication = z.infer<typeof insertJobApplicationSchema>;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type MessageUserState = typeof message_user_states.$inferSelect;
export type MessageAttachment = typeof message_attachments.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type InsertMessageUserState = z.infer<typeof insertMessageUserStateSchema>;
export type InsertMessageAttachment = z.infer<typeof insertMessageAttachmentSchema>;
export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Rating = typeof ratings.$inferSelect;
export type InsertRating = z.infer<typeof insertRatingSchema>;
export type RatingRequest = typeof rating_requests.$inferSelect;
export type InsertRatingRequest = z.infer<typeof insertRatingRequestSchema>;
export type ContactMessage = typeof contact_messages.$inferSelect;
export type InsertContactMessage = z.infer<typeof insertContactMessageSchema>;
export type NotificationPreferences = typeof notification_preferences.$inferSelect;
export type InsertNotificationPreferences = z.infer<typeof insertNotificationPreferencesSchema>;
export type JobAlertFilter = typeof job_alert_filters.$inferSelect;
export type InsertJobAlertFilter = z.infer<typeof insertJobAlertFilterSchema>;
export type EmailNotificationLog = typeof email_notification_logs.$inferSelect;
export type InsertEmailNotificationLog = z.infer<typeof insertEmailNotificationLogSchema>;
export type FreelancerDocument = typeof freelancer_documents.$inferSelect;
export type InsertFreelancerDocument = z.infer<typeof insertFreelancerDocumentSchema>;
export type JobLinkView = typeof job_link_views.$inferSelect;
export type InsertJobLinkView = z.infer<typeof insertJobLinkViewSchema>;

export const saved_freelancers = pgTable(
  "saved_freelancers",
  {
    id: serial("id").primaryKey(),
    recruiter_id: integer("recruiter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    removed_at: timestamp("removed_at", { withTimezone: true }),
  },
  (table) => ({
    recruiterIdx: index("saved_freelancers_recruiter_idx").on(table.recruiter_id),
    // Real unique constraint (not just a named index) so concurrent inserts are safe
    uniquePair: uniqueIndex("saved_freelancers_pair_unique").on(
      table.recruiter_id,
      table.freelancer_id
    ),
  })
);

export const insertSavedFreelancerSchema = createInsertSchema(saved_freelancers).omit({
  id: true,
  created_at: true,
  updated_at: true,
  removed_at: true,
});

export type SavedFreelancer = typeof saved_freelancers.$inferSelect;
export type InsertSavedFreelancer = z.infer<typeof insertSavedFreelancerSchema>;

// Freelancer References (external reputation building)
export const freelancer_references = pgTable("freelancer_references", {
  id: serial("id").primaryKey(),
  freelancer_id: integer("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  referee_name: text("referee_name"),
  referee_organisation: text("referee_organisation"),
  referee_email: text("referee_email"),
  referee_role: text("referee_role"),
  q1_confirmed: boolean("q1_confirmed").notNull(),
  q2_rating: text("q2_rating").$type<"excellent" | "good" | "mixed" | "prefer_not_to_say">(),
  q3_would_work_again: text("q3_would_work_again").$type<
    "absolutely" | "yes" | "unlikely" | "prefer_not_to_say"
  >(),
  comment: text("comment"),
  badge_result: text("badge_result").$type<
    "highly_recommended" | "recommended" | "verified_private" | "work_history_confirmed" | "flagged"
  >(),
  is_flagged: boolean("is_flagged").default(false).notNull(),
  verification_type: text("verification_type")
    .$type<"none" | "email" | "linkedin" | "eventlink_member">()
    .default("none")
    .notNull(),
  verified_email: text("verified_email"),
  email_domain: text("email_domain"),
  domain_trust_level: text("domain_trust_level").$type<"high" | "medium" | "low">(),
  linkedin_name: text("linkedin_name"),
  linkedin_title: text("linkedin_title"),
  linkedin_company: text("linkedin_company"),
  linkedin_profile_id: text("linkedin_profile_id"),
  eventlink_user_id: integer("eventlink_user_id").references(() => users.id),
  verification_token: text("verification_token"),
  verification_timestamp: timestamp("verification_timestamp", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertFreelancerReferenceSchema = createInsertSchema(freelancer_references).omit({
  id: true,
  badge_result: true,
  is_flagged: true,
  verification_type: true,
  verified_email: true,
  email_domain: true,
  domain_trust_level: true,
  linkedin_name: true,
  linkedin_title: true,
  linkedin_company: true,
  linkedin_profile_id: true,
  eventlink_user_id: true,
  verification_token: true,
  verification_timestamp: true,
  created_at: true,
});

export type FreelancerReference = typeof freelancer_references.$inferSelect;
export type InsertFreelancerReference = z.infer<typeof insertFreelancerReferenceSchema>;

// Reference Requests (tracking sent/pending/completed)
export const reference_requests = pgTable("reference_requests", {
  id: serial("id").primaryKey(),
  freelancer_id: integer("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  referee_email: text("referee_email").notNull(),
  referee_name: text("referee_name"),
  status: text("status")
    .$type<"pending" | "completed" | "cancelled">()
    .default("pending")
    .notNull(),
  reminder_sent: boolean("reminder_sent").default(false).notNull(),
  reminder_sent_at: timestamp("reminder_sent_at", { withTimezone: true }),
  reference_id: integer("reference_id").references(() => freelancer_references.id),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertReferenceRequestSchema = createInsertSchema(reference_requests).omit({
  id: true,
  status: true,
  reminder_sent: true,
  reminder_sent_at: true,
  reference_id: true,
  created_at: true,
});

export type ReferenceRequest = typeof reference_requests.$inferSelect;
export type InsertReferenceRequest = z.infer<typeof insertReferenceRequestSchema>;

// Reference Reports (employer flagging suspicious references)
export const reference_reports = pgTable("reference_reports", {
  id: serial("id").primaryKey(),
  reference_id: integer("reference_id")
    .notNull()
    .references(() => freelancer_references.id, { onDelete: "cascade" }),
  reporter_id: integer("reporter_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reason: text("reason"),
  status: text("status").$type<"pending" | "reviewed" | "dismissed">().default("pending").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertReferenceReportSchema = createInsertSchema(reference_reports).omit({
  id: true,
  status: true,
  created_at: true,
});

export type ReferenceReport = typeof reference_reports.$inferSelect;
export type InsertReferenceReport = z.infer<typeof insertReferenceReportSchema>;

// ============================================================
// FMS Phase 1 — Bookings
// ============================================================

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    employerId: integer("employer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    freelancerId: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("enquired"),
    agreedRate: text("agreed_rate"),
    currency: text("currency").default("GBP"), // Copied from the job's currency at booking creation
    callTime: text("call_time"),
    venueAddress: text("venue_address"),
    employerNotes: text("employer_notes"),
    cancellationReason: text("cancellation_reason"),
    cancelledBy: text("cancelled_by"),
    // A freelancer can report a direct offer they consider abusive. Surfaced in
    // the admin direct-offers view; not a moderation gate.
    reported_at: timestamp("reported_at", { withTimezone: true }),
    report_reason: text("report_reason"),
    // FMS: IR35 & calendar
    eventDate: text("event_date"),
    googleEventId: text("google_event_id"),
    outlookEventId: text("outlook_event_id"),
    ir35Status: text("ir35_status")
      .$type<"not_assessed" | "inside" | "outside" | "undetermined">()
      .default("not_assessed"),
    ir35AssessedAt: timestamp("ir35_assessed_at", { withTimezone: true }),
    ir35Notes: text("ir35_notes"),
    // FMS: Role & budget
    roleRequired: text("role_required"),
    skillTags: text("skill_tags").array(),
    agreedBudget: integer("agreed_budget"),
    actualCost: integer("actual_cost"),
    expenses: integer("expenses"),
    budgetNotes: text("budget_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    jobFreelancerUnique: unique("bookings_job_freelancer_unique").on(
      table.jobId,
      table.freelancerId
    ),
    employerIdIdx: index("bookings_employer_id_idx").on(table.employerId),
    freelancerIdIdx: index("bookings_freelancer_id_idx").on(table.freelancerId),
    jobIdIdx: index("bookings_job_id_idx").on(table.jobId),
    statusIdx: index("bookings_status_idx").on(table.status),
  })
);

export const bookingStatusHistory = pgTable(
  "booking_status_history",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    changedById: integer("changed_by_id")
      .notNull()
      .references(() => users.id),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    bookingIdIdx: index("booking_history_booking_id_idx").on(table.bookingId),
  })
);

export const insertBookingSchema = createInsertSchema(bookings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const updateBookingSchema = createInsertSchema(bookings)
  .omit({ id: true, jobId: true, employerId: true, freelancerId: true, createdAt: true })
  .partial();

export const bookingStatusValues = [
  "enquired",
  "confirmed",
  "briefed",
  "completed",
  "cancelled",
] as const;

export type BookingStatus = (typeof bookingStatusValues)[number];

export type Booking = typeof bookings.$inferSelect;
export type InsertBooking = typeof bookings.$inferInsert;
export type BookingStatusHistory = typeof bookingStatusHistory.$inferSelect;

// ============================================================
// Team Members
// ============================================================

export const teamMembers = pgTable(
  "team_members",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    role: text("role").notNull().default("manager"),
    invitedEmail: text("invited_email").notNull(),
    inviteToken: text("invite_token").unique(),
    inviteAccepted: boolean("invite_accepted").notNull().default(false),
    inviteSentAt: timestamp("invite_sent_at", { withTimezone: true }).defaultNow(),
    inviteAcceptedAt: timestamp("invite_accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    userUnique: unique("team_members_user_unique").on(table.userId),
    companyIdIdx: index("team_members_company_id_idx").on(table.companyId),
    userIdIdx: index("team_members_user_id_idx").on(table.userId),
    inviteTokenIdx: index("team_members_invite_token_idx").on(table.inviteToken),
  })
);

export type TeamMember = typeof teamMembers.$inferSelect;
export type InsertTeamMember = typeof teamMembers.$inferInsert;

// ============================================================
// Job Documents
// ============================================================

export const jobDocuments = pgTable(
  "job_documents",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    uploadedByUserId: integer("uploaded_by_user_id")
      .notNull()
      .references(() => users.id),
    fileName: text("file_name").notNull(),
    fileKey: text("file_key").notNull().unique(),
    fileSize: integer("file_size"),
    fileType: text("file_type"),
    documentType: text("document_type").notNull().default("other"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    jobIdIdx: index("job_documents_job_id_idx").on(table.jobId),
    uploadedByIdx: index("job_documents_uploaded_by_idx").on(table.uploadedByUserId),
  })
);

export type JobDocument = typeof jobDocuments.$inferSelect;
export type InsertJobDocument = typeof jobDocuments.$inferInsert;

// ============================================================
// Guest Job Posting — Draft holding area (Phase 1)
// ============================================================

export const job_drafts = pgTable(
  "job_drafts",
  {
    id: serial("id").primaryKey(),
    payload: jsonb("payload").notNull(), // Full job form data
    contact_name: text("contact_name").notNull(),
    contact_email: text("contact_email").notNull(), // Stored lowercase
    token_hash: text("token_hash").notNull().unique(), // SHA-256 of the magic-link token
    ip_address: text("ip_address"),
    user_agent: text("user_agent"),
    terms_version: text("terms_version").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumed_at: timestamp("consumed_at", { withTimezone: true }), // Stamped when magic link is clicked
    published_job_id: integer("published_job_id").references(() => jobs.id, {
      onDelete: "set null",
    }),
    nudge_sent_at: timestamp("nudge_sent_at", { withTimezone: true }), // When reminder email was sent
  },
  (table) => ({
    emailIdx: index("job_drafts_email_idx").on(table.contact_email),
    expiryIdx: index("job_drafts_expiry_idx").on(table.expires_at),
  })
);

export const insertJobDraftSchema = createInsertSchema(job_drafts).omit({
  id: true,
  created_at: true,
  consumed_at: true,
  published_job_id: true,
  nudge_sent_at: true,
});

export type JobDraft = typeof job_drafts.$inferSelect;
export type InsertJobDraft = z.infer<typeof insertJobDraftSchema>;

// One-time token that lets a guest view a specific application without logging in
export const guest_application_tokens = pgTable("guest_application_tokens", {
  id: serial("id").primaryKey(),
  token_hash: text("token_hash").notNull().unique(),
  application_id: integer("application_id")
    .notNull()
    .references(() => job_applications.id, { onDelete: "cascade" }),
  job_id: integer("job_id")
    .notNull()
    .references(() => jobs.id, { onDelete: "cascade" }),
  guest_email: text("guest_email").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
  viewed_at: timestamp("viewed_at", { withTimezone: true }),
});

export type GuestApplicationToken = typeof guest_application_tokens.$inferSelect;

// ── Invoice / Billing ──────────────────────────────────────────────────────────

export const freelancer_billing_profiles = pgTable("freelancer_billing_profiles", {
  id: serial("id").primaryKey(),
  user_id: integer("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  trading_name: text("trading_name"),
  address_line1: text("address_line1"),
  address_line2: text("address_line2"),
  city: text("city"),
  postcode: text("postcode"),
  country: text("country"),
  phone: text("phone"),
  email: text("email"),
  utr: text("utr"),
  company_number: text("company_number"),
  bank_account_name: text("bank_account_name"),
  bank_sort_code: text("bank_sort_code"),
  bank_account_number: text("bank_account_number"),
  bank_iban: text("bank_iban"),
  payment_terms_days: integer("payment_terms_days").notNull().default(30),
  invoice_prefix: text("invoice_prefix").notNull().default("INV"),
  next_invoice_number: integer("next_invoice_number").notNull().default(1),
  invoice_footer_note: text("invoice_footer_note"),
  vat_registered: boolean("vat_registered").notNull().default(false),
  vat_number: text("vat_number"),
  /** 20, 5 or 0 — applied to every invoice when vat_registered */
  vat_rate_pct: integer("vat_rate_pct").notNull().default(20),
  /** How VAT is accounted for (migration 0053); see shared/vat-return.ts */
  vat_scheme: text("vat_scheme")
    .notNull()
    .default("standard")
    .$type<"standard" | "cash" | "flat_rate">(),
  /** HMRC quarter pattern: 1 = Mar/Jun/Sep/Dec, 2 = Apr/Jul/Oct/Jan, 3 = May/Aug/Nov/Feb */
  vat_stagger: integer("vat_stagger").notNull().default(1),
  /** Flat Rate Scheme percentage in basis points (1250 = 12.5%); null otherwise */
  vat_flat_rate_bp: integer("vat_flat_rate_bp"),
  logo_url: text("logo_url"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * What a VAT-registered freelancer actually paid to (positive) or received
 * from (negative) HMRC for one VAT quarter. One row per quarter. Recorded for
 * their own reference beside the computed return; not part of the books'
 * totals, which exclude VAT.
 */
export const vat_payments = pgTable(
  "vat_payments",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    period_start: date("period_start").notNull(),
    period_end: date("period_end").notNull(),
    amount_pence: bigint("amount_pence", { mode: "number" }).notNull(),
    paid_date: date("paid_date").notNull(),
    notes: text("notes"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    periodKey: uniqueIndex("vat_payments_freelancer_period_key").on(t.freelancer_id, t.period_end),
  })
);

export type VatPayment = typeof vat_payments.$inferSelect;

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  freelancer_id: integer("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  booking_id: integer("booking_id").references(() => bookings.id, { onDelete: "set null" }),
  job_id: integer("job_id").references(() => jobs.id, { onDelete: "set null" }),
  invoice_number: text("invoice_number").notNull(),
  status: text("status")
    .notNull()
    .default("draft")
    .$type<"draft" | "sent" | "paid" | "overdue" | "cancelled">(),
  from_details: jsonb("from_details").notNull(),
  to_details: jsonb("to_details").notNull(),
  line_items: jsonb("line_items").notNull(),
  currency: text("currency").notNull().default("GBP"),
  subtotal_pence: bigint("subtotal_pence", { mode: "number" }).notNull(),
  vat_pence: bigint("vat_pence", { mode: "number" }).notNull().default(0),
  total_pence: bigint("total_pence", { mode: "number" }).notNull(),
  issue_date: date("issue_date"),
  due_date: date("due_date"),
  sent_at: timestamp("sent_at", { withTimezone: true }),
  sent_message_id: integer("sent_message_id").references(() => messages.id, {
    onDelete: "set null",
  }),
  marked_sent_externally: boolean("marked_sent_externally").notNull().default(false),
  paid_at: timestamp("paid_at", { withTimezone: true }),
  paid_amount_pence: bigint("paid_amount_pence", { mode: "number" }),
  notes: text("notes"),
  po_number: text("po_number"),
  pdf_key: text("pdf_key"),
  replaces_invoice_id: integer("replaces_invoice_id"),
  archived: boolean("archived").default(false).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const invoice_reminders = pgTable("invoice_reminders", {
  id: serial("id").primaryKey(),
  invoice_id: integer("invoice_id")
    .notNull()
    .references(() => invoices.id, { onDelete: "cascade" }),
  stage: text("stage")
    .notNull()
    .$type<"due_soon" | "overdue_1" | "overdue_7" | "overdue_14" | "final">(),
  action: text("action").notNull().$type<"sent" | "copied" | "dismissed" | "snoozed">(),
  message_id: integer("message_id").references(() => messages.id, { onDelete: "set null" }),
  actioned_at: timestamp("actioned_at", { withTimezone: true }).defaultNow().notNull(),
});

export type FreelancerBillingProfile = typeof freelancer_billing_profiles.$inferSelect;
export type InsertFreelancerBillingProfile = typeof freelancer_billing_profiles.$inferInsert;
export type Invoice = typeof invoices.$inferSelect;
export type InsertInvoice = typeof invoices.$inferInsert;
export type InvoiceReminder = typeof invoice_reminders.$inferSelect;

// ── Earnings / Books ──────────────────────────────────────────────────────────

export const earnings_clients = pgTable(
  "earnings_clients",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    normalised_name: text("normalised_name").notNull(),
    employer_user_id: integer("employer_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    contact_name: text("contact_name"),
    contact_email: text("contact_email"),
    address_line1: text("address_line1"),
    address_line2: text("address_line2"),
    city: text("city"),
    postcode: text("postcode"),
    country: text("country"),
    accounts_email: text("accounts_email"),
    payment_terms_days: integer("payment_terms_days"),
    requires_po: boolean("requires_po").notNull().default(false),
    vat_number: text("vat_number"),
    notes: text("notes"),
    archived: boolean("archived").notNull().default(false),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    uniqueName: unique("earnings_clients_freelancer_name_unique").on(
      t.freelancer_id,
      t.normalised_name
    ),
    freelancerIdx: index("earnings_clients_freelancer_idx").on(t.freelancer_id),
  })
);

export const earnings_roles = pgTable("earnings_roles", {
  id: serial("id").primaryKey(),
  freelancer_id: integer("freelancer_id").references(() => users.id, { onDelete: "cascade" }), // NULL = system role
  label: text("label").notNull(),
  sort_order: integer("sort_order").notNull().default(0),
  archived: boolean("archived").notNull().default(false),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const earnings_entries = pgTable(
  "earnings_entries",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    client_id: integer("client_id").references(() => earnings_clients.id, {
      onDelete: "set null",
    }),
    role_id: integer("role_id").references(() => earnings_roles.id, { onDelete: "set null" }),
    source: text("source")
      .notNull()
      .default("manual")
      .$type<"booking" | "invoice" | "manual" | "imported">(),
    // Undo and provenance (migration 0038). Archived rows are hard-deleted by a
    // nightly sweep 30 days after archived_at.
    archived_at: timestamp("archived_at", { withTimezone: true }),
    archived_by_batch_id: integer("archived_by_batch_id").references(() => import_batches.id, {
      onDelete: "set null",
    }),
    import_batch_id: integer("import_batch_id").references(() => import_batches.id, {
      onDelete: "set null",
    }),
    booking_id: integer("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    invoice_id: integer("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    description: text("description").notNull(),
    venue: text("venue"),
    work_date: date("work_date").notNull(),
    work_end_date: date("work_end_date"),
    quantity: decimal("quantity", { precision: 10, scale: 2 }).notNull().default("1"),
    unit: text("unit").notNull().default("day").$type<"day" | "hour" | "job">(),
    unit_amount_pence: bigint("unit_amount_pence", { mode: "number" }),
    gross_amount_pence: bigint("gross_amount_pence", { mode: "number" }).notNull(),
    expenses_rebilled_pence: bigint("expenses_rebilled_pence", { mode: "number" })
      .notNull()
      .default(0),
    deductions_pence: bigint("deductions_pence", { mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("GBP"),
    status: text("status")
      .notNull()
      .default("expected")
      .$type<"expected" | "invoiced" | "overdue" | "paid" | "written_off">(),
    invoiced_date: date("invoiced_date"),
    paid_date: date("paid_date"),
    paid_amount_pence: bigint("paid_amount_pence", { mode: "number" }),
    needs_review: boolean("needs_review").notNull().default(false),
    review_reason: text("review_reason").$type<
      "unparsed_amount" | "ambiguous_amount" | "assumed_date" | "zero_amount"
    >(),
    rate_raw: text("rate_raw"),
    notes: text("notes"),
    // NULL = ordinary earnings line; NOT NULL = scheduled gig (calendar + My Jobs)
    work_status: text("work_status").$type<"pencilled" | "confirmed" | "completed" | "cancelled">(),
    call_time: text("call_time"),
    venue_address: text("venue_address"),
    // Overtime calculation fields (PR 3)
    standard_hours_per_day: integer("standard_hours_per_day"),
    overtime_rate_pence: integer("overtime_rate_pence"),
    // The freelancer's own overtime figure for the job; when set it wins over
    // what the logged days give (see billableOvertime in shared/overtime.ts).
    overtime_hours_confirmed: decimal("overtime_hours_confirmed", { precision: 6, scale: 2 }),
    archived: boolean("archived").notNull().default(false),
    job_ref: text("job_ref"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    workDateIdx: index("earnings_entries_freelancer_work_date_idx").on(
      t.freelancer_id,
      t.work_date
    ),
    paidDateIdx: index("earnings_entries_freelancer_paid_date_idx").on(
      t.freelancer_id,
      t.paid_date
    ),
    clientIdx: index("earnings_entries_client_idx").on(t.freelancer_id, t.client_id),
    statusIdx: index("earnings_entries_status_idx").on(t.freelancer_id, t.status),
    bookingUnique: uniqueIndex("earnings_entries_booking_unique")
      .on(t.booking_id)
      .where(sql`${t.booking_id} IS NOT NULL`),
    invoiceUnique: uniqueIndex("earnings_entries_invoice_unique")
      .on(t.invoice_id)
      .where(sql`${t.invoice_id} IS NOT NULL`),
    workStatusDateIdx: index("earnings_work_status_date_idx")
      .on(t.freelancer_id, t.work_status, t.work_date)
      .where(sql`${t.work_status} IS NOT NULL`),
  })
);

// ── Job time entries ──────────────────────────────────────────────────────────

export const job_time_entries = pgTable(
  "job_time_entries",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    earnings_entry_id: integer("earnings_entry_id")
      .notNull()
      .references(() => earnings_entries.id, { onDelete: "cascade" }),
    work_date: date("work_date").notNull(),
    start_time: text("start_time").notNull(), // "08:00"
    finish_time: text("finish_time").notNull(), // "21:30"
    break_minutes: integer("break_minutes").notNull().default(0),
    notes: text("notes"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    freelancerDateIdx: index("job_time_freelancer_date_idx").on(t.freelancer_id, t.work_date),
    entryIdx: index("job_time_entry_idx").on(t.earnings_entry_id),
  })
);

// ── Kit register ──────────────────────────────────────────────────────────────

export const kit_items = pgTable(
  "kit_items",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category")
      .notNull()
      .default("other")
      .$type<
        | "audio"
        | "lighting"
        | "video"
        | "computing"
        | "networking"
        | "rigging"
        | "cable"
        | "case"
        | "vehicle"
        | "tools"
        | "other"
      >(),
    manufacturer: text("manufacturer"),
    model: text("model"),
    serial_number: text("serial_number"),
    quantity: integer("quantity").notNull().default(1),
    purchase_date: date("purchase_date"),
    purchase_price_pence: bigint("purchase_price_pence", { mode: "number" }),
    currency: text("currency").notNull().default("GBP"),
    supplier: text("supplier"),
    funding_method: text("funding_method")
      .notNull()
      .default("purchased")
      .$type<"purchased" | "finance" | "gift" | "pre_existing">(),
    business_use_percent: integer("business_use_percent").notNull().default(100),
    replacement_value_pence: bigint("replacement_value_pence", { mode: "number" }),
    condition_notes: text("condition_notes"),
    status: text("status")
      .notNull()
      .default("in_service")
      .$type<"in_service" | "sold" | "disposed" | "lost" | "stolen">(),
    disposal_date: date("disposal_date"),
    disposal_proceeds_pence: bigint("disposal_proceeds_pence", { mode: "number" }),
    disposal_notes: text("disposal_notes"),
    // Links to the records that carry the money (see shared/kit-tax.ts). Kit
    // values never feed totals directly. Migration 0037.
    expense_id: integer("expense_id").references(() => expenses.id, { onDelete: "set null" }),
    expense_prompt_dismissed: boolean("expense_prompt_dismissed").notNull().default(false),
    // "No, already recorded" on the sale offer (migration 0039)
    disposal_prompt_dismissed: boolean("disposal_prompt_dismissed").notNull().default(false),
    disposal_entry_id: integer("disposal_entry_id").references(() => earnings_entries.id, {
      onDelete: "set null",
    }),
    archived: boolean("archived").notNull().default(false),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    freelancerIdx: index("kit_items_freelancer_idx").on(t.freelancer_id),
    statusIdx: index("kit_items_status_idx").on(t.freelancer_id, t.status),
  })
);

export const kit_item_files = pgTable("kit_item_files", {
  id: serial("id").primaryKey(),
  kit_item_id: integer("kit_item_id")
    .notNull()
    .references(() => kit_items.id, { onDelete: "cascade" }),
  file_key: text("file_key").notNull(),
  file_name: text("file_name").notNull(),
  mime_type: text("mime_type"),
  size_bytes: integer("size_bytes"),
  kind: text("kind")
    .notNull()
    .default("receipt")
    .$type<"receipt" | "photo" | "warranty" | "other">(),
  scan_status: text("scan_status")
    .notNull()
    .default("pending")
    .$type<"pending" | "safe" | "unsafe" | "error">(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ── Expense categories ────────────────────────────────────────────────────────

export const expense_categories = pgTable(
  "expense_categories",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    normalised_name: text("normalised_name").notNull(),
    is_system: boolean("is_system").notNull().default(false),
    sort_order: integer("sort_order").notNull().default(0),
    archived: boolean("archived").notNull().default(false),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    freelancerIdx: index("expense_categories_freelancer_idx").on(t.freelancer_id),
    uniqueName: uniqueIndex("expense_categories_freelancer_name_unique").on(
      t.freelancer_id,
      t.normalised_name
    ),
  })
);

// ── Expenses ──────────────────────────────────────────────────────────────────

export const expenses = pgTable(
  "expenses",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category_id: integer("category_id").references(() => expense_categories.id, {
      onDelete: "set null",
    }),
    booking_id: integer("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    earnings_entry_id: integer("earnings_entry_id").references(() => earnings_entries.id, {
      onDelete: "set null",
    }),
    source: text("source")
      .notNull()
      .default("manual")
      .$type<"manual" | "receipt" | "bank" | "imported">(),
    // Undo and provenance (migration 0038). Archived rows are hard-deleted by a
    // nightly sweep 30 days after archived_at.
    archived_at: timestamp("archived_at", { withTimezone: true }),
    archived_by_batch_id: integer("archived_by_batch_id").references(() => import_batches.id, {
      onDelete: "set null",
    }),
    import_batch_id: integer("import_batch_id").references(() => import_batches.id, {
      onDelete: "set null",
    }),
    supplier: text("supplier"),
    description: text("description").notNull(),
    expense_date: date("expense_date").notNull(),
    net_amount_pence: bigint("net_amount_pence", { mode: "number" }).notNull(),
    vat_amount_pence: bigint("vat_amount_pence", { mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("GBP"),
    payment_method: text("payment_method").$type<"card" | "cash" | "bank_transfer" | "other">(),
    business_use_percent: integer("business_use_percent").notNull().default(100),
    billable_to_client: boolean("billable_to_client").notNull().default(false),
    rebilled: boolean("rebilled").notNull().default(false),
    allowable: boolean("allowable").notNull().default(true),
    notes: text("notes"),
    archived: boolean("archived").notNull().default(false),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    dateIdx: index("expenses_freelancer_date_idx").on(t.freelancer_id, t.expense_date),
    categoryIdx: index("expenses_freelancer_category_idx").on(t.freelancer_id, t.category_id),
    bookingIdx: index("expenses_booking_idx").on(t.booking_id),
    billableIdx: index("expenses_billable_idx").on(t.freelancer_id, t.billable_to_client),
  })
);

export type EarningsClient = typeof earnings_clients.$inferSelect;
export type InsertEarningsClient = typeof earnings_clients.$inferInsert;
export type EarningsRole = typeof earnings_roles.$inferSelect;
export type InsertEarningsRole = typeof earnings_roles.$inferInsert;
export type EarningsEntry = typeof earnings_entries.$inferSelect;
export type InsertEarningsEntry = typeof earnings_entries.$inferInsert;
export type KitItem = typeof kit_items.$inferSelect;
export type InsertKitItem = typeof kit_items.$inferInsert;
export type KitItemFile = typeof kit_item_files.$inferSelect;
export type InsertInvoiceReminder = typeof invoice_reminders.$inferInsert;
// ── Receipts ──────────────────────────────────────────────────────────────────

export const receipts = pgTable(
  "receipts",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expense_id: integer("expense_id").references(() => expenses.id, { onDelete: "set null" }),
    file_key: text("file_key").notNull(),
    file_name: text("file_name").notNull(),
    mime_type: text("mime_type").notNull(),
    size_bytes: integer("size_bytes").notNull(),
    captured_at: timestamp("captured_at", { withTimezone: true }).defaultNow().notNull(),
    // The day the receipt is for (editable on capture), and an optional note
    receipt_date: date("receipt_date"),
    note: text("note"),
    ocr_status: text("ocr_status")
      .notNull()
      .default("none")
      .$type<"none" | "pending" | "done" | "failed">(),
    ocr_payload: jsonb("ocr_payload"),
    archived: boolean("archived").notNull().default(false),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    freelancerIdx: index("receipts_freelancer_idx").on(t.freelancer_id, t.captured_at),
    expenseIdx: index("receipts_expense_idx").on(t.expense_id),
    unattachedIdx: index("receipts_unattached_idx").on(t.freelancer_id, t.expense_id),
  })
);

export type ExpenseCategory = typeof expense_categories.$inferSelect;
export type InsertExpenseCategory = typeof expense_categories.$inferInsert;
export type Expense = typeof expenses.$inferSelect;
export type InsertExpense = typeof expenses.$inferInsert;
export type Receipt = typeof receipts.$inferSelect;
export type InsertReceipt = typeof receipts.$inferInsert;

// ── Mileage ───────────────────────────────────────────────────────────────────

/** HMRC approved mileage rates (pence per mile). Effective from a date. */
export const mileage_rates = pgTable(
  "mileage_rates",
  {
    id: serial("id").primaryKey(),
    vehicle_type: text("vehicle_type")
      .notNull()
      .$type<"car" | "motorcycle" | "bicycle">()
      .default("car"),
    /** Pence per mile for the first threshold miles in a tax year (e.g. 45p) */
    rate_pence: integer("rate_pence").notNull(),
    /** If set, a lower rate applies beyond this many miles in the tax year (e.g. 25p after 10 000) */
    threshold_miles: integer("threshold_miles"),
    /** Pence per mile beyond the threshold */
    rate_above_pence: integer("rate_above_pence"),
    effective_from: date("effective_from").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    // Unique since migration 0052: one rate per vehicle per start date
    vehicleFromKey: uniqueIndex("mileage_rates_vehicle_from_key").on(
      t.vehicle_type,
      t.effective_from
    ),
  })
);

/** Saved places for quick trip entry (home, office, client sites). */
export const saved_places = pgTable("saved_places", {
  id: serial("id").primaryKey(),
  freelancer_id: integer("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  address: text("address"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Individual mileage trips. */
export const mileage_trips = pgTable(
  "mileage_trips",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    trip_date: date("trip_date").notNull(),
    from_place: text("from_place").notNull(),
    to_place: text("to_place").notNull(),
    miles: integer("miles").notNull(), // stored as integer miles (no half-miles needed)
    purpose: text("purpose").notNull(),
    vehicle_type: text("vehicle_type")
      .notNull()
      .$type<"car" | "motorcycle" | "bicycle">()
      .default("car"),
    /** Pence reimbursement calculated at log time (snapshot of rate) */
    amount_pence: integer("amount_pence").notNull(),
    /** Rate used for the first-band calculation */
    rate_pence: integer("rate_pence").notNull(),
    /** Rate used if trip crossed the threshold (null if not) */
    rate_above_pence: integer("rate_above_pence"),
    booking_id: integer("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    earnings_entry_id: integer("earnings_entry_id").references(() => earnings_entries.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    archived: boolean("archived").notNull().default(false),
    billable_to_client: boolean("billable_to_client").notNull().default(false),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    dateIdx: index("mileage_trips_freelancer_date_idx").on(t.freelancer_id, t.trip_date),
    bookingIdx: index("mileage_trips_booking_idx").on(t.booking_id),
    earningsEntryIdx: index("mileage_trips_earnings_entry_idx").on(t.earnings_entry_id),
    billableIdx: index("mileage_trips_billable_idx").on(t.freelancer_id, t.billable_to_client),
  })
);

export type MileageRate = typeof mileage_rates.$inferSelect;
export type InsertMileageRate = typeof mileage_rates.$inferInsert;
export type SavedPlace = typeof saved_places.$inferSelect;
export type InsertSavedPlace = typeof saved_places.$inferInsert;
export type MileageTrip = typeof mileage_trips.$inferSelect;
export type InsertMileageTrip = typeof mileage_trips.$inferInsert;
// ============================================================
// Contextual help system ("talking clouds")
// ============================================================

// Per-user, per-help-key interaction state (seen / dismissed / completed).
export const help_user_state = pgTable(
  "help_user_state",
  {
    id: serial("id").primaryKey(),
    user_id: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    help_key: text("help_key").notNull(),
    seen_count: integer("seen_count").notNull().default(0),
    last_seen_at: timestamp("last_seen_at", { withTimezone: true }),
    dismissed_count: integer("dismissed_count").notNull().default(0),
    dismissed_at: timestamp("dismissed_at", { withTimezone: true }),
    // Set when the user actually used the thing the hint describes.
    completed_at: timestamp("completed_at", { withTimezone: true }),
    // Entry version at the time of the last interaction (for re-show on rewrite).
    content_version: integer("content_version").notNull().default(1),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userKeyUnique: unique("help_user_state_user_key_unique").on(t.user_id, t.help_key),
    userIdx: index("help_user_state_user_idx").on(t.user_id),
  })
);

// Per-user, per-route-pattern visit counts (drives the eager-then-reactive speed model).
export const help_route_visits = pgTable(
  "help_route_visits",
  {
    id: serial("id").primaryKey(),
    user_id: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    route: text("route").notNull(), // wouter pattern, e.g. "/jobs/:id"
    visit_count: integer("visit_count").notNull().default(0),
    first_visited_at: timestamp("first_visited_at", { withTimezone: true }).defaultNow().notNull(),
    last_visited_at: timestamp("last_visited_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userRouteUnique: unique("help_route_visits_user_route_unique").on(t.user_id, t.route),
  })
);

// Admin-editable copy overrides, merged over the code registry (override wins).
export const help_content_overrides = pgTable("help_content_overrides", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  title: text("title"),
  body: text("body"),
  learn_more_href: text("learn_more_href"),
  detail: jsonb("detail").$type<{
    paragraphs: string[];
    canDo?: string[];
    cannotDo?: string[];
    seeAlso?: string[];
    manualOrder?: number;
  }>(),
  version: integer("version").notNull().default(1),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  updated_by: integer("updated_by").references(() => users.id, { onDelete: "set null" }),
});

export const insertHelpUserStateSchema = createInsertSchema(help_user_state).omit({
  id: true,
  updated_at: true,
});
export const insertHelpRouteVisitSchema = createInsertSchema(help_route_visits).omit({
  id: true,
});
export const insertHelpContentOverrideSchema = createInsertSchema(help_content_overrides).omit({
  id: true,
  updated_at: true,
});

export type HelpUserState = typeof help_user_state.$inferSelect;
export type HelpRouteVisit = typeof help_route_visits.$inferSelect;
export type HelpContentOverride = typeof help_content_overrides.$inferSelect;
export type HelpMode = "full" | "hover_only" | "off";

// ============================================================
// Calendar sync
// ============================================================

export const calendar_connections = pgTable(
  "calendar_connections",
  {
    id: serial("id").primaryKey(),
    user_id: integer("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().$type<"google" | "outlook">(),

    // AES-256-GCM encrypted: "iv:tag:ciphertext" base64-delimited
    access_token_encrypted: text("access_token_encrypted").notNull(),
    refresh_token_encrypted: text("refresh_token_encrypted"),
    token_expires_at: timestamp("token_expires_at", { withTimezone: true }),
    calendar_id: text("calendar_id"),

    // read path: incremental-sync cursors
    sync_token: text("sync_token"),
    delta_link: text("delta_link"),
    // webhook registration
    webhook_channel_id: text("webhook_channel_id"),
    webhook_resource_id: text("webhook_resource_id"),
    webhook_subscription_id: text("webhook_subscription_id"),
    webhook_expires_at: timestamp("webhook_expires_at", { withTimezone: true }),
    last_read_sync_at: timestamp("last_read_sync_at", { withTimezone: true }),
    last_write_sync_at: timestamp("last_write_sync_at", { withTimezone: true }),

    // JSON map of bookingId (string) → provider event id — avoids a join table
    booking_event_ids: jsonb("booking_event_ids").notNull().default({}),

    push_bookings: boolean("push_bookings").notNull().default(true),
    push_availability: boolean("push_availability").notNull().default(true),
    read_external: boolean("read_external").notNull().default(true),

    status: text("status")
      .notNull()
      .default("active")
      .$type<"active" | "needs_reconnect" | "error">(),
    last_error: text("last_error"),

    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userIdx: index("calendar_connections_user_idx").on(t.user_id),
    webhookIdx: index("calendar_connections_webhook_expiry_idx").on(t.webhook_expires_at),
  })
);

export const freelancer_date_availability = pgTable(
  "freelancer_date_availability",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    status: text("status").notNull().$type<"available" | "tentative" | "unavailable">(),
    note: text("note"),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    unique: uniqueIndex("fda_freelancer_date_unique").on(t.freelancer_id, t.date),
    dateIdx: index("fda_freelancer_date_idx").on(t.freelancer_id, t.date),
  })
);

export type CalendarConnection = typeof calendar_connections.$inferSelect;
export type InsertCalendarConnection = typeof calendar_connections.$inferInsert;
export type FreelancerDateAvailability = typeof freelancer_date_availability.$inferSelect;
export type InsertFreelancerDateAvailability = typeof freelancer_date_availability.$inferInsert;

// ── Historical accounts import (Epic — Import pipeline) ──────────────────────

export const import_batches = pgTable(
  "import_batches",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    source: text("source")
      .notNull()
      .default("unknown")
      .$type<
        "quickbooks" | "xero" | "freeagent" | "bank_csv" | "spreadsheet" | "pdf" | "unknown"
      >(),
    file_key: text("file_key").notNull(),
    file_name: text("file_name").notNull(),
    mime_type: text("mime_type").notNull(),
    size_bytes: integer("size_bytes").notNull(),
    status: text("status")
      .notNull()
      .default("uploaded")
      .$type<
        | "uploaded"
        | "configuring"
        | "queued"
        | "parsing"
        | "review"
        | "committing"
        | "committed"
        | "rolled_back"
        | "failed"
      >(),
    // Fidelity cut-off: rows on or after this date import in full; earlier rows
    // are summarised. Defaults to start of previous tax year at configure time.
    full_fidelity_from: date("full_fidelity_from"),
    date_format: text("date_format"), // e.g. "DD/MM/YYYY" — confirmed, never inferred
    period_start: date("period_start"),
    period_end: date("period_end"),
    row_count: integer("row_count").notNull().default(0),
    committed_count: integer("committed_count").notNull().default(0),
    // Async parse fields
    parse_job_id: text("parse_job_id"),
    parse_started_at: timestamp("parse_started_at", { withTimezone: true }),
    parse_completed_at: timestamp("parse_completed_at", { withTimezone: true }),
    parse_progress: integer("parse_progress").notNull().default(0), // 0–100
    error: text("error"),
    committed_at: timestamp("committed_at", { withTimezone: true }),
    rolled_back_at: timestamp("rolled_back_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    freelancerIdx: index("import_batches_freelancer_idx").on(t.freelancer_id, t.created_at),
    statusIdx: index("import_batches_status_idx").on(t.status),
  })
);

export const import_rows = pgTable(
  "import_rows",
  {
    id: serial("id").primaryKey(),
    batch_id: integer("batch_id")
      .notNull()
      .references(() => import_batches.id, { onDelete: "cascade" }),
    row_number: integer("row_number").notNull(),
    raw: jsonb("raw").notNull(), // exactly as read from the file
    parsed: jsonb("parsed"), // normalised candidate
    target: text("target").$type<
      "expense" | "earnings" | "invoice" | "mileage" | "kit" | "skip" | "summary"
    >(),
    confidence: integer("confidence"), // 0–100
    issues: jsonb("issues"), // array of issue codes
    decision: text("decision")
      .notNull()
      .default("pending")
      .$type<"pending" | "approved" | "skipped" | "duplicate">(),
    // Populated after commit — used by rollback to find and delete created records
    created_record_table: text("created_record_table"),
    created_record_id: integer("created_record_id"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    batchIdx: index("import_rows_batch_idx").on(t.batch_id, t.row_number),
    decisionIdx: index("import_rows_decision_idx").on(t.batch_id, t.decision),
  })
);

export const import_mappings = pgTable("import_mappings", {
  id: serial("id").primaryKey(),
  // null = system mapping (is_system = true)
  freelancer_id: integer("freelancer_id").references(() => users.id, { onDelete: "cascade" }),
  signature: text("signature").notNull(), // sha256 of sorted, normalised header row
  source: text("source").notNull(),
  column_map: jsonb("column_map").notNull(), // { "Transaction Date": "expense_date", ... }
  category_map: jsonb("category_map"), // { "Office Supplies": "tools_consumables", ... }
  is_system: boolean("is_system").notNull().default(false),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ImportBatch = typeof import_batches.$inferSelect;
export type InsertImportBatch = typeof import_batches.$inferInsert;
export type ImportRow = typeof import_rows.$inferSelect;
export type InsertImportRow = typeof import_rows.$inferInsert;
export type ImportMapping = typeof import_mappings.$inferSelect;
export type InsertImportMapping = typeof import_mappings.$inferInsert;

// ── Tax rates ─────────────────────────────────────────────────────────────────

export const tax_rates = pgTable("tax_rates", {
  tax_year: text("tax_year").primaryKey(),
  effective_from: date("effective_from").notNull(),
  bands: jsonb("bands").notNull(),
  govuk_etag: text("govuk_etag"),
  govuk_checked_at: timestamp("govuk_checked_at", { withTimezone: true }),
  stale_flag: boolean("stale_flag").notNull().default(false),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type TaxRate = typeof tax_rates.$inferSelect;
export type InsertTaxRate = typeof tax_rates.$inferInsert;

// ── Books audit log ───────────────────────────────────────────────────────────

export const books_audit_log = pgTable("books_audit_log", {
  id: serial("id").primaryKey(),
  freelancer_id: integer("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  entity_type: text("entity_type").notNull().$type<"earnings_entry" | "expense" | "mileage_trip">(),
  entity_id: integer("entity_id").notNull(),
  action: text("action").notNull().$type<"created" | "updated" | "archived">(),
  summary: text("summary").notNull(),
  snapshot: jsonb("snapshot"),
  changed_at: timestamp("changed_at", { withTimezone: true }).defaultNow().notNull(),
});

export type BooksAuditLog = typeof books_audit_log.$inferSelect;
export type InsertBooksAuditLog = typeof books_audit_log.$inferInsert;

// ── Books usage log (migration 0041) ─────────────────────────────────────────
// Deliberately thin: fixed event name, the day only, the user. Pruned at 24 months.
export const books_usage_events = pgTable(
  "books_usage_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    user_id: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    event: text("event")
      .notNull()
      .$type<"workbook.downloaded" | "receipt.captured" | "receipt.filed">(),
    occurred_on: date("occurred_on").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userIdx: index("books_usage_events_user_idx").on(t.user_id, t.event),
    eventCheck: check(
      "books_usage_events_event_check",
      sql`${t.event} IN ('workbook.downloaded', 'receipt.captured', 'receipt.filed')`
    ),
  })
);

// ── Reporting and blocking a person (migration 0043) ─────────────────────────
// subject_id has NO foreign key on purpose: a report must survive the subject
// deleting their account (legitimate interest: safety records).
export const user_reports = pgTable(
  "user_reports",
  {
    id: serial("id").primaryKey(),
    reporter_id: integer("reporter_id").references(() => users.id, { onDelete: "set null" }),
    subject_id: integer("subject_id").notNull(),
    subject_name: text("subject_name"),
    category: text("category")
      .notNull()
      .$type<
        "unsafe_site" | "unpaid" | "no_show" | "abusive_messages" | "credentials_mismatch" | "other"
      >(),
    details: text("details"),
    conversation_id: integer("conversation_id"),
    booking_id: integer("booking_id"),
    status: text("status")
      .notNull()
      .default("open")
      .$type<"open" | "reviewing" | "actioned" | "dismissed">(),
    admin_notes: text("admin_notes"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    subjectIdx: index("user_reports_subject_idx").on(t.subject_id),
    statusIdx: index("user_reports_status_idx").on(t.status, t.created_at),
  })
);

export const user_blocks = pgTable(
  "user_blocks",
  {
    blocker_id: integer("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blocked_id: integer("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.blocker_id, t.blocked_id] }),
    blockedIdx: index("user_blocks_blocked_idx").on(t.blocked_id),
  })
);

export type UserReport = typeof user_reports.$inferSelect;
export type UserBlock = typeof user_blocks.$inferSelect;
export type BooksUsageEventRow = typeof books_usage_events.$inferSelect;

// ============================================================
// FMS — Team Accounts & Delegate Access
// ============================================================

export const team_accounts = pgTable("team_accounts", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const team_delegate_access = pgTable("team_delegate_access", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  delegatorUserId: integer("delegator_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  delegateUserId: integer("delegate_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  grantedByUserId: integer("granted_by_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type TeamAccount = typeof team_accounts.$inferSelect;
export type TeamDelegateAccess = typeof team_delegate_access.$inferSelect;

// ============================================================
// FMS — Employer Subscriptions
// ============================================================

export const subscriptions = pgTable("subscriptions", {
  id: serial("id").primaryKey(),
  employerId: integer("employer_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  stripeCustomerId: text("stripe_customer_id").notNull().unique(),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  tier: text("tier").$type<"pro" | "teams">().notNull().default("pro"),
  interval: text("interval").$type<"month" | "year">().notNull().default("month"),
  status: text("status")
    .notNull()
    .default("trialing")
    .$type<"trialing" | "active" | "past_due" | "canceled" | "incomplete">(),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
  pastDueSince: timestamp("past_due_since", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Subscription = typeof subscriptions.$inferSelect;

// ============================================================
// FMS — Briefs
// ============================================================

export const brief_templates = pgTable("brief_templates", {
  id: serial("id").primaryKey(),
  employerId: integer("employer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  details: text("details"),
  callTime: text("call_time"),
  venueAddress: text("venue_address"),
  roleRequired: text("role_required"),
  dresscode: text("dresscode"),
  parkingInfo: text("parking_info"),
  contactOnDay: text("contact_on_day"),
  scheduleNotes: text("schedule_notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const briefs = pgTable("briefs", {
  id: serial("id").primaryKey(),
  bookingId: integer("booking_id")
    .notNull()
    .references(() => bookings.id, { onDelete: "cascade" }),
  employerId: integer("employer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  freelancerId: integer("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  eventTitle: text("event_title").notNull(),
  eventDate: text("event_date").notNull(),
  callTime: text("call_time"),
  venueAddress: text("venue_address"),
  roleRequired: text("role_required"),
  agreedRate: text("agreed_rate"),
  details: text("details"),
  dresscode: text("dresscode"),
  parkingInfo: text("parking_info"),
  contactOnDay: text("contact_on_day"),
  scheduleNotes: text("schedule_notes"),
  token: text("token").notNull().unique(),
  status: text("status").notNull().default("sent").$type<"sent" | "acknowledged">(),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  acknowledgementNote: text("acknowledgement_note"),
  sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const brief_attachments = pgTable("brief_attachments", {
  id: serial("id").primaryKey(),
  briefId: integer("brief_id")
    .notNull()
    .references(() => briefs.id, { onDelete: "cascade" }),
  objectPath: text("object_path").notNull(),
  originalFilename: text("original_filename").notNull(),
  fileType: text("file_type").notNull(),
  fileSize: integer("file_size").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertBriefTemplateSchema = createInsertSchema(brief_templates).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export const insertBriefSchema = createInsertSchema(briefs).omit({
  id: true,
  sentAt: true,
  createdAt: true,
  updatedAt: true,
});
export const insertBriefAttachmentSchema = createInsertSchema(brief_attachments).omit({
  id: true,
  createdAt: true,
});
export type BriefTemplate = typeof brief_templates.$inferSelect;
export type Brief = typeof briefs.$inferSelect;
export type BriefAttachment = typeof brief_attachments.$inferSelect;

// ============================================================
// FMS — Quotes & Employer Invoices
// ============================================================

export const quotes = pgTable("quotes", {
  id: serial("id").primaryKey(),
  employerId: integer("employer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  clientName: text("client_name").notNull(),
  clientEmail: text("client_email"),
  clientCompany: text("client_company"),
  clientAddress: text("client_address"),
  eventName: text("event_name").notNull(),
  eventDate: text("event_date"),
  venueAddress: text("venue_address"),
  quoteNumber: text("quote_number").notNull(),
  status: text("status")
    .notNull()
    .default("draft")
    .$type<"draft" | "sent" | "accepted" | "declined" | "expired">(),
  validUntil: text("valid_until"),
  currency: text("currency").notNull().default("GBP"),
  subtotal: integer("subtotal").notNull().default(0),
  vatRate: integer("vat_rate").notNull().default(20),
  vatAmount: integer("vat_amount").notNull().default(0),
  total: integer("total").notNull().default(0),
  discount: integer("discount").default(0),
  notes: text("notes"),
  terms: text("terms"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  acceptanceToken: text("acceptance_token"),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  acceptedByName: text("accepted_by_name"),
  acceptedByIp: text("accepted_by_ip"),
  bookingId: integer("booking_id").references(() => bookings.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const quote_line_items = pgTable("quote_line_items", {
  id: serial("id").primaryKey(),
  quoteId: integer("quote_id")
    .notNull()
    .references(() => quotes.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPrice: integer("unit_price").notNull().default(0),
  total: integer("total").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const fms_invoices = pgTable("fms_invoices", {
  id: serial("id").primaryKey(),
  employerId: integer("employer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  quoteId: integer("quote_id").references(() => quotes.id, { onDelete: "set null" }),
  bookingId: integer("booking_id").references(() => bookings.id, { onDelete: "set null" }),
  clientName: text("client_name").notNull(),
  clientEmail: text("client_email"),
  clientCompany: text("client_company"),
  clientAddress: text("client_address"),
  invoiceNumber: text("invoice_number").notNull(),
  status: text("status")
    .notNull()
    .default("draft")
    .$type<"draft" | "sent" | "paid" | "overdue" | "cancelled">(),
  currency: text("currency").notNull().default("GBP"),
  issueDate: text("issue_date").notNull(),
  dueDate: text("due_date").notNull(),
  subtotal: integer("subtotal").notNull().default(0),
  vatRate: integer("vat_rate").notNull().default(20),
  vatAmount: integer("vat_amount").notNull().default(0),
  total: integer("total").notNull().default(0),
  amountPaid: integer("amount_paid").default(0),
  notes: text("notes"),
  terms: text("terms"),
  stripePaymentLinkUrl: text("stripe_payment_link_url"),
  stripePaymentLinkId: text("stripe_payment_link_id"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  eventName: text("event_name"),
  eventDate: text("event_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const fms_invoice_line_items = pgTable("fms_invoice_line_items", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id")
    .notNull()
    .references(() => fms_invoices.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPrice: integer("unit_price").notNull().default(0),
  total: integer("total").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const insertQuoteSchema = createInsertSchema(quotes).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export const insertFmsInvoiceSchema = createInsertSchema(fms_invoices).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type Quote = typeof quotes.$inferSelect;
export type QuoteLineItem = typeof quote_line_items.$inferSelect;
export type FmsInvoice = typeof fms_invoices.$inferSelect;
export type FmsInvoiceLineItem = typeof fms_invoice_line_items.$inferSelect;

// ============================================================
// FMS — Availability Enquiries
// ============================================================

export const availability_enquiries = pgTable("availability_enquiries", {
  id: serial("id").primaryKey(),
  employerId: integer("employer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  jobId: integer("job_id").references(() => jobs.id, { onDelete: "set null" }),
  eventTitle: text("event_title").notNull(),
  eventDate: text("event_date").notNull(),
  eventEndDate: text("event_end_date"),
  callTime: text("call_time"),
  venueAddress: text("venue_address"),
  roleRequired: text("role_required"),
  agreedRate: text("agreed_rate"),
  additionalNotes: text("additional_notes"),
  status: text("status").notNull().default("active").$type<"active" | "closed" | "archived">(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const availability_responses = pgTable("availability_responses", {
  id: serial("id").primaryKey(),
  enquiryId: integer("enquiry_id")
    .notNull()
    .references(() => availability_enquiries.id, { onDelete: "cascade" }),
  freelancerId: integer("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  response: text("response").$type<"yes" | "no" | "maybe" | null>().default(null),
  responseNote: text("response_note"),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
  convertedToBookingId: integer("converted_to_booking_id").references(() => bookings.id, {
    onDelete: "set null",
  }),
  convertedAt: timestamp("converted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertAvailabilityEnquirySchema = createInsertSchema(availability_enquiries).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export const insertAvailabilityResponseSchema = createInsertSchema(availability_responses).omit({
  id: true,
  createdAt: true,
});
export type AvailabilityEnquiry = typeof availability_enquiries.$inferSelect;
export type AvailabilityResponse = typeof availability_responses.$inferSelect;

// ============================================================
// FMS — File Reports
// ============================================================

export const file_reports = pgTable("file_reports", {
  id: serial("id").primaryKey(),
  attachment_id: integer("attachment_id")
    .notNull()
    .references(() => message_attachments.id, { onDelete: "cascade" }),
  reporter_id: integer("reporter_id")
    .notNull()
    .references(() => users.id, { onDelete: "set null" }),
  report_reason: text("report_reason")
    .notNull()
    .$type<"malware" | "inappropriate" | "harassment" | "other">(),
  report_details: text("report_details"),
  status: text("status")
    .default("pending")
    .$type<"pending" | "under_review" | "resolved" | "dismissed">(),
  admin_notes: text("admin_notes"),
  admin_user_id: integer("admin_user_id").references(() => users.id, { onDelete: "set null" }),
  resolved_at: timestamp("resolved_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertFileReportSchema = createInsertSchema(file_reports).omit({
  id: true,
  created_at: true,
  updated_at: true,
});
export type FileReport = typeof file_reports.$inferSelect;

// ── Public API — machine authentication ──────────────────────────────────────
// Scopes follow TeamTrack's split: personal information and identity documents
// are separated from general crew data so a connector cannot see them without
// an explicit grant from each freelancer.

// Only scopes that are actively enforced by a v1 endpoint. Add a scope here
// only in the same PR that ships the endpoint guarding it — granting a scope
// before the guard exists means every key holding it silently gains access
// the day the endpoint ships, with no new consent from the freelancer.
export const API_SCOPES = [
  "bookings.read",
  "bookings.write",
  "crew.read",
  "crew.personal.read",
  "crew.write",
  "availability.read",
  "webhooks.manage",
] as const;

export type ApiScope = (typeof API_SCOPES)[number];

export const WEBHOOK_EVENTS = [
  "booking.status_changed",
  "booking.created",
  "brief.acknowledged",
  "message.received",
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

// api_keys: one row per integration created by an employer admin.
// The clear-text secret is shown once at creation and never stored.
// key_version increments on revocation so outstanding tokens fail immediately.
export const api_keys = pgTable(
  "api_keys",
  {
    id: serial("id").primaryKey(),
    company_id: integer("company_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    secret_hash: text("secret_hash").notNull(),
    scopes: text("scopes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    key_version: integer("key_version").notNull().default(0),
    created_by: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    last_used_at: timestamp("last_used_at", { withTimezone: true }),
    revoked_at: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => ({
    companyIdx: index("api_keys_company_idx").on(t.company_id),
    activeIdx: index("api_keys_active_idx")
      .on(t.company_id, t.revoked_at)
      .where(sql`${t.revoked_at} IS NULL`),
  })
);

// api_tokens: short-lived bearer tokens (30 min) issued in exchange for a key+secret.
// Embedding key_version in the token payload means a revocation increments the
// version and every previously issued token fails the version check.
export const api_tokens = pgTable(
  "api_tokens",
  {
    id: serial("id").primaryKey(),
    api_key_id: integer("api_key_id")
      .notNull()
      .references(() => api_keys.id, { onDelete: "cascade" }),
    token_hash: text("token_hash").notNull().unique(),
    key_version: integer("key_version").notNull(),
    expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    tokenIdx: index("api_tokens_hash_idx").on(t.token_hash),
    expiryIdx: index("api_tokens_expiry_idx").on(t.expires_at),
  })
);

export type ApiKey = typeof api_keys.$inferSelect;
export type InsertApiKey = typeof api_keys.$inferInsert;
export type ApiToken = typeof api_tokens.$inferSelect;

// ── Freelancer grants — per-company, per-scope consent ───────────────────────
// The grant is the ceiling; the key's scope is the window.
// A confirmed booking carries a baseline (identity + that booking) implicitly.
// Everything standing — availability, credentials, documents — needs a grant.

export const freelancer_grants = pgTable(
  "freelancer_grants",
  {
    id: serial("id").primaryKey(),
    freelancer_id: integer("freelancer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    company_id: integer("company_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    scopes: text("scopes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    granted_at: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
    revoked_at: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => ({
    pairIdx: uniqueIndex("freelancer_grants_pair_idx").on(t.freelancer_id, t.company_id),
    freelancerIdx: index("freelancer_grants_freelancer_idx").on(t.freelancer_id),
    companyIdx: index("freelancer_grants_company_idx").on(t.company_id),
    activeIdx: index("freelancer_grants_active_idx")
      .on(t.freelancer_id, t.company_id)
      .where(sql`${t.revoked_at} IS NULL`),
  })
);

export type FreelancerGrant = typeof freelancer_grants.$inferSelect;

// ── External references — idempotent connector sync ──────────────────────────
// Maps (company, system, entity_type, remote_id) → EventLink id.
// A connector can say "this is Rentman job 4821" and get the same EventLink
// job every time, even across re-syncs. Separate from jobs.external_id which
// is for aggregated job-board listings and has a closed source union.

export const external_refs = pgTable(
  "external_refs",
  {
    id: serial("id").primaryKey(),
    company_id: integer("company_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    system: text("system").notNull(),
    entity_type: text("entity_type")
      .notNull()
      .$type<"job" | "booking" | "freelancer" | "invoice">(),
    remote_id: text("remote_id").notNull(),
    eventlink_id: integer("eventlink_id").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    lookupIdx: uniqueIndex("external_refs_lookup_idx").on(
      t.company_id,
      t.system,
      t.entity_type,
      t.remote_id
    ),
    companyIdx: index("external_refs_company_idx").on(t.company_id, t.system, t.entity_type),
  })
);

export type ExternalRef = typeof external_refs.$inferSelect;

// ── Webhooks — outbound event delivery ───────────────────────────────────────
// One row per registered endpoint. The secret is stored server-side and used
// to sign every delivery (X-EventLink-Signature: sha256=<hmac>).
export const webhooks = pgTable(
  "webhooks",
  {
    id: serial("id").primaryKey(),
    company_id: integer("company_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    events: text("events")
      .array()
      .notNull()
      .default(sql`'{}'`),
    secret: text("secret").notNull(),
    is_active: boolean("is_active").notNull().default(true),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    last_fired_at: timestamp("last_fired_at", { withTimezone: true }),
    last_error: text("last_error"),
  },
  (t) => ({
    companyIdx: index("webhooks_company_idx").on(t.company_id),
    activeIdx: index("webhooks_active_idx")
      .on(t.company_id, t.is_active)
      .where(sql`${t.is_active} = true`),
  })
);

export type Webhook = typeof webhooks.$inferSelect;

// ── Work approvals (Epic 1 PR 2) ─────────────────────────────────────────────
// Absence = pending. Only approved / queried states are stored.
// Approve-after-query preserves queried_at and queried_note.
export const booking_work_approvals = pgTable(
  "booking_work_approvals",
  {
    id: serial("id").primaryKey(),
    booking_id: integer("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    block: text("block").notNull().$type<"hours" | "expenses" | "mileage">(),
    status: text("status").notNull().$type<"approved" | "queried">(),
    // Snapshot of the value being approved (minutes / pence / pence) at approval time.
    // NULL if approved with no data yet — the approval is a go-ahead for whatever comes.
    approved_value: integer("approved_value"),
    // Approve-after-query: these survive when the status is later set to 'approved'
    queried_at: timestamp("queried_at", { withTimezone: true }),
    queried_note: text("queried_note"),
    approved_at: timestamp("approved_at", { withTimezone: true }),
    approved_by_user_id: integer("approved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    // Real unique constraint — not just an index — so upserts are safe
    bookingBlockUniq: unique("booking_work_approvals_booking_block_uniq").on(t.booking_id, t.block),
    bookingIdx: index("booking_work_approvals_booking_idx").on(t.booking_id),
  })
);

export type BookingWorkApproval = typeof booking_work_approvals.$inferSelect;
