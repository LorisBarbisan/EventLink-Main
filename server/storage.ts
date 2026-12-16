import { normaliseRecordWrite } from "@shared/record-writes";
import { NON_PUBLIC_BADGE_RESULTS } from "@shared/references";
import { ukToday } from "@shared/job-dates";
import { datesBetween } from "@shared/public-availability";
import { messagingAllowed } from "@shared/safety";
import { billableOvertime, computeOvertime, type BillableOvertime } from "@shared/overtime";
import { user_blocks, user_reports } from "@shared/schema";

/** A user as the messaging queries select them — not every column of the row. */
type MessagingUser = Omit<
  User,
  | "credential_reminders_opt_out"
  | "help_mode"
  | "email_suppressed_at"
  | "email_suppression_reason"
  | "pending_email"
  | "pending_email_token"
  | "pending_email_expires"
>;
import {
  contact_messages,
  conversations,
  cv_parsed_data,
  email_notification_logs,
  feedback,
  freelancer_documents,
  DOCUMENT_TYPE_META,
  freelancer_profiles,
  job_alert_filters,
  job_applications,
  job_link_views,
  jobs,
  bookings,
  saved_freelancers,
  freelancer_references,
  message_attachments,
  message_user_states,
  messages,
  notification_preferences,
  notifications,
  rating_requests,
  ratings,
  recruiter_profiles,
  users,
  type ContactMessage,
  type Conversation,
  type CvParsedData,
  type EmailNotificationLog,
  type Feedback,
  type FreelancerDocument,
  type FreelancerProfile,
  type InsertCvParsedData,
  type InsertEmailNotificationLog,
  type InsertFeedback,
  type InsertFreelancerDocument,
  type InsertFreelancerProfile,
  type InsertJob,
  type InsertJobLinkView,
  type InsertJobAlertFilter,
  type InsertJobApplication,
  type InsertMessage,
  type InsertMessageAttachment,
  type InsertNotification,
  type InsertNotificationPreferences,
  type InsertRating,
  type InsertRatingRequest,
  type InsertRecruiterProfile,
  type InsertUser,
  type Job,
  type Booking,
  type JobAlertFilter,
  type JobApplication,
  type JobLinkView,
  type Message,
  type MessageAttachment,
  type Notification,
  type NotificationPreferences,
  type Rating,
  type RatingRequest,
  type RecruiterProfile,
  type SavedFreelancer,
  type FreelancerReference,
  type InsertFreelancerReference,
  type ReferenceRequest,
  type InsertReferenceRequest,
  type ReferenceReport,
  type InsertReferenceReport,
  reference_requests,
  reference_reports,
  teamMembers,
  job_drafts,
  type JobDraft,
  guest_application_tokens,
  type GuestApplicationToken,
  type User,
  freelancer_billing_profiles,
  invoices,
  invoice_reminders,
  earnings_clients,
  earnings_roles,
  earnings_entries,
  kit_items,
  kit_item_files,
  expense_categories,
  expenses,
  receipts,
  mileage_rates,
  saved_places,
  mileage_trips,
  job_time_entries,
  books_audit_log,
  type BooksAuditLog,
  type InsertBooksAuditLog,
  tax_rates,
  type TaxRate,
  type InsertTaxRate,
  type FreelancerBillingProfile,
  vat_payments,
  type VatPayment,
  type InsertFreelancerBillingProfile,
  type Invoice,
  type InsertInvoice,
  type InvoiceReminder,
  type InsertInvoiceReminder,
  type EarningsClient,
  type InsertEarningsClient,
  type EarningsRole,
  type InsertEarningsRole,
  type EarningsEntry,
  type InsertEarningsEntry,
  type KitItem,
  type InsertKitItem,
  type KitItemFile,
  type ExpenseCategory,
  type InsertExpenseCategory,
  type Expense,
  type InsertExpense,
  type Receipt,
  type InsertReceipt,
  type MileageRate,
  type SavedPlace,
  type InsertSavedPlace,
  type MileageTrip,
  type InsertMileageTrip,
  availability_enquiries,
  availability_responses,
  briefs,
  brief_attachments,
  brief_templates,
  fms_invoices as _fms_invoices,
  fms_invoice_line_items as _fms_invoice_line_items,
  type FmsInvoice as _FmsInvoice,
  type FmsInvoiceLineItem as _FmsInvoiceLineItem,
  quotes as _quotes,
  quote_line_items as _quote_line_items,
  type QuoteLineItem as _QuoteLineItem,
  team_delegate_access,
  type TeamDelegateAccess,
  subscriptions,
  team_accounts,
  type TeamAccount,
  bookingStatusHistory,
  type BookingStatusHistory as _BookingStatusHistory,
  freelancer_date_availability,
  type FreelancerDateAvailability,
} from "@shared/schema";
import type { InferSelectModel } from "drizzle-orm";
type JobTimeEntry = InferSelectModel<typeof job_time_entries>;
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  notInArray,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
  sum,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { randomBytes } from "crypto";
import { db } from "./api/config/db";
import { cache } from "./api/utils/cache.util";
import { countryCondition, countrySelectionCondition } from "./api/utils/country-filter";
import {
  freelancerKeywordCondition,
  freelancerLocationCondition,
} from "./api/utils/freelancer-search.util";

// User shapes that are safe to send to clients: never include password hashes or auth tokens.
export type PublicUserSummary = Pick<User, "id" | "role" | "first_name" | "last_name">;
export type SafeUser = Omit<
  User,
  | "password"
  | "email_verification_token"
  | "email_verification_expires"
  | "password_reset_token"
  | "password_reset_expires"
  | "unsubscribe_token"
>;

/** An ordinary conversation, or an admin support thread (see conversations.kind). */
export type ConversationKind = "direct" | "support";

export interface IStorage {
  // User management
  getUser(id: number): Promise<User | undefined>;
  getUserByEmail(email: string, opts?: { fresh?: boolean }): Promise<User | undefined>;
  getUserByStripeCustomerId(customerId: string): Promise<User | undefined>;
  createUser(
    user: InsertUser & { email_verification_token?: string; email_verification_expires?: Date }
  ): Promise<User>;
  updateUserPassword(userId: number, hashedPassword: string): Promise<void>;
  updateUserAccount(
    userId: number,
    accountData: { first_name?: string; last_name?: string }
  ): Promise<void>;
  deleteUserAccount(userId: number): Promise<void>;
  adminHardDeleteUser(userId: number): Promise<void>;
  isUserDeleted(userId: number): Promise<boolean>;
  markWelcomeEmailSent(userId: number): Promise<void>;
  getUserByUnsubscribeToken(token: string): Promise<User | undefined>;
  // Returns the user's unsubscribe token, generating and saving one if absent
  // (older/guest accounts have null tokens, which make unsubscribe links 404).
  getOrCreateUnsubscribeToken(userId: number): Promise<string>;
  setMarketingOptOut(userId: number): Promise<void>;
  setCredentialRemindersOptOut(userId: number): Promise<void>;
  canSendMessageToUser(
    senderId: number,
    recipientId: number
  ): Promise<{ canSend: boolean; error?: string }>;

  // Email verification methods
  verifyEmail(token: string): Promise<boolean>;
  updateUserVerificationToken(
    userId: number,
    token: string | null,
    expires: Date | null
  ): Promise<void>;

  // Social auth methods
  getUserBySocialProvider(
    provider: "google" | "facebook" | "linkedin",
    providerId: string
  ): Promise<User | undefined>;
  createSocialUser(user: any): Promise<User>;
  linkSocialProvider(
    userId: number,
    provider: "google" | "facebook" | "linkedin",
    providerId: string,
    profilePhotoUrl?: string
  ): Promise<void>;
  updateUserLastLogin(
    userId: number,
    method: "email" | "google" | "facebook" | "linkedin" | "apple"
  ): Promise<void>;

  // Freelancer profile management
  getFreelancerProfile(userId: number): Promise<FreelancerProfile | undefined>;
  getFreelancerProfileBySlug(slug: string): Promise<FreelancerProfile | undefined>;
  createFreelancerProfile(profile: InsertFreelancerProfile): Promise<FreelancerProfile>;
  updateFreelancerProfile(
    userId: number,
    profile: Partial<InsertFreelancerProfile>
  ): Promise<FreelancerProfile | undefined>;
  checkSlugAvailability(
    slug: string,
    excludeUserId?: number
  ): Promise<{ available: boolean; reason?: string }>;
  setFreelancerCustomSlug(
    userId: number,
    customSlug: string | null
  ): Promise<FreelancerProfile | undefined>;

  // Recruiter profile management
  getRecruiterProfile(userId: number): Promise<RecruiterProfile | undefined>;
  getRecruiterProfileBySlug(slug: string): Promise<RecruiterProfile | undefined>;
  getAllRecruiterProfilesWithUser(): Promise<Array<{ profile: RecruiterProfile; user: User }>>;
  createRecruiterProfile(profile: InsertRecruiterProfile): Promise<RecruiterProfile>;
  updateRecruiterProfile(
    userId: number,
    profile: Partial<InsertRecruiterProfile>
  ): Promise<RecruiterProfile | undefined>;

  // SEO slug lookups
  getJobBySlug(slug: string): Promise<Job | undefined>;
  getFreelancersByRole(role: string, limit?: number): Promise<FreelancerProfile[]>;
  getFreelancersByLocation(city: string, limit?: number): Promise<FreelancerProfile[]>;
  getJobsByRole(role: string, limit?: number): Promise<Job[]>;
  getJobsByLocation(city: string, limit?: number): Promise<Job[]>;

  // Job management
  getAllJobs(): Promise<Job[]>;
  getJobsByRecruiterId(recruiterId: number): Promise<Job[]>;
  getFreelancerPostedJobs(
    userId: number
  ): Promise<
    (Job & { application_count: number; shortlisted_count: number; hired_count: number })[]
  >;
  getJobById(jobId: number): Promise<Job | undefined>;
  createJob(job: InsertJob): Promise<Job>;
  /** Persist posted_by_user_id from recruiter_id when missing (legacy rows). */
  ensureJobPostedByUserId(
    job: Pick<Job, "id" | "posted_by_user_id" | "recruiter_id">
  ): Promise<number | null>;
  updateJob(jobId: number, job: Partial<InsertJob>): Promise<Job | undefined>;
  deleteJob(jobId: number): Promise<void>;
  softDeleteJob(jobId: number): Promise<void>;
  searchJobs(filters: {
    keyword?: string;
    location?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<Job[]>;

  // Job notification
  getFreelancersMatchingJob(job: Job): Promise<
    {
      userId: number;
      email: string;
      firstName: string | null;
      location: string | null;
      title: string | null;
    }[]
  >;
  updateJobLastNotifiedAt(jobId: number): Promise<void>;

  // External job management
  getJobByExternalId(externalId: string): Promise<Job | undefined>;
  createExternalJob(job: any): Promise<Job>;
  getExternalJobs(): Promise<Job[]>;
  deleteAllExternalJobs(): Promise<number>;
  getAllJobsSortedByDate(): Promise<Job[]>;

  getAdminJobs(
    page: number,
    limit: number,
    search?: string,
    status?: string,
    type?: string,
    sortBy?: string,
    sortOrder?: "asc" | "desc",
    country?: string
  ): Promise<{
    jobs: (Job & {
      application_count: number;
      hired_count: number;
      closure_email_count: number;
      notified_email_count: number;
      recruiter_email?: string;
      recruiter_name?: string;
    })[];
    total: number;
  }>;

  getAdminJobDetail(jobId: number): Promise<{
    job: Job & {
      recruiter_email?: string;
      recruiter_name?: string;
      application_count: number;
      hired_count: number;
    };
    applications: {
      id: number;
      freelancer_id: number;
      status: string;
      applied_at: Date;
      freelancer_name: string;
      freelancer_email: string;
      freelancer_title?: string | null;
    }[];
  } | null>;

  // Get all freelancer profiles for listings
  getAllFreelancerProfiles(): Promise<FreelancerProfile[]>;
  getSitemapFreelancerProfiles(): Promise<Array<{ user_id: number; updated_at: Date }>>;
  getFreelancerReferenceCount(userId: number): Promise<number>;
  getAllRecruiterProfiles(): Promise<RecruiterProfile[]>;
  searchFreelancers(filters: {
    keyword?: string;
    location?: string;
    country?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    results: Array<FreelancerProfile & { average_rating?: number; rating_count?: number }>;
    total: number;
    page: number;
    totalPages: number;
  }>;

  // Job application management
  createJobApplication(application: InsertJobApplication): Promise<JobApplication>;
  getFreelancerApplications(freelancerId: number): Promise<JobApplication[]>;
  linkJobApplicationEarning(appId: number, earningsEntryId: number | null): Promise<void>;
  getJobApplications(jobId: number): Promise<JobApplication[]>;
  getJobApplicationById(applicationId: number): Promise<JobApplication | undefined>;
  updateApplicationStatus(
    applicationId: number,
    status: "applied" | "reviewed" | "shortlisted" | "rejected" | "hired",
    rejectionMessage?: string
  ): Promise<JobApplication>;
  updateInvitationResponse(
    applicationId: number,
    status: "applied" | "declined",
    responseMessage?: string
  ): Promise<JobApplication>;
  // Soft delete methods for applications
  softDeleteApplication(applicationId: number, userRole: "freelancer" | "recruiter"): Promise<void>;
  getRecruiterApplications(recruiterId: number): Promise<JobApplication[]>;
  getRecruiterHiddenApplications(recruiterId: number): Promise<JobApplication[]>;

  // Messaging management
  getOrCreateConversation(
    userOneId: number,
    userTwoId: number,
    kind?: ConversationKind
  ): Promise<Conversation>;
  getConversationsByUserId(
    userId: number,
    opts?: { kind?: "support" }
  ): Promise<Array<Conversation & { otherUser: MessagingUser }>>;
  sendMessage(message: InsertMessage): Promise<Message>;
  getConversationMessages(
    conversationId: number
  ): Promise<Array<Message & { sender: MessagingUser; attachments?: MessageAttachment[] }>>;
  getConversationMessagesForUser(
    conversationId: number,
    userId: number
  ): Promise<Array<Message & { sender: MessagingUser; attachments?: MessageAttachment[] }>>;
  markMessagesAsRead(conversationId: number, userId: number): Promise<void>;
  getUnreadMessageCount(userId: number): Promise<number>;
  // Soft delete methods for messages
  markMessageDeletedForUser(messageId: number, userId: number): Promise<void>;
  // Soft delete methods for conversations
  deleteConversation(conversationId: number, userId: number): Promise<void>;

  // Message attachment management
  createMessageAttachment(attachment: InsertMessageAttachment): Promise<MessageAttachment>;
  getMessageAttachments(messageId: number): Promise<MessageAttachment[]>;
  getAttachmentById(attachmentId: number): Promise<MessageAttachment | undefined>;
  getMessageById(messageId: number): Promise<Message | undefined>;
  getMessageAttachmentById(attachmentId: number): Promise<MessageAttachment | undefined>;

  // Notification management
  createNotification(notification: InsertNotification): Promise<Notification>;
  getNotification(notificationId: number): Promise<Notification | undefined>;
  getUserNotifications(userId: number, limit?: number): Promise<Notification[]>;
  getUnreadNotificationCount(userId: number): Promise<number>;
  markNotificationAsRead(notificationId: number): Promise<void>;
  markAllNotificationsAsRead(userId: number): Promise<void>;
  deleteNotification(notificationId: number): Promise<void>;
  deleteExpiredNotifications(): Promise<void>;

  // Rating management
  createRating(rating: InsertRating): Promise<Rating>;
  getRatingById(ratingId: number): Promise<Rating | undefined>;
  getRatingByJobApplication(jobApplicationId: number): Promise<Rating | undefined>;
  getFreelancerRatings(
    freelancerId: number
  ): Promise<Array<Rating & { recruiter: PublicUserSummary; job_title?: string }>>;
  getFreelancerAverageRating(freelancerId: number): Promise<{ average: number; count: number }>;
  canRecruiterRateFreelancer(
    recruiterId: number,
    freelancerId: number,
    jobApplicationId: number
  ): Promise<boolean>;

  createRatingWithNotification(
    rating: InsertRating & { status?: string; flags?: string[] },
    notification: InsertNotification
  ): Promise<Rating>;

  updateRating(ratingId: number, updates: Partial<Rating>): Promise<Rating | undefined>;
  getAllRatings(filters?: {
    status?: string;
  }): Promise<Array<Rating & { recruiter: SafeUser; job_title?: string }>>;

  createRatingRequestWithNotification(
    request: InsertRatingRequest,
    notification: InsertNotification
  ): Promise<RatingRequest>;

  // Rating request management
  createRatingRequest(request: InsertRatingRequest): Promise<RatingRequest>;
  getRatingRequestByJobApplication(jobApplicationId: number): Promise<RatingRequest | undefined>;
  getRecruiterRatingRequests(
    recruiterId: number
  ): Promise<Array<RatingRequest & { freelancer: PublicUserSummary; job_title?: string }>>;
  getFreelancerRatingRequests(
    freelancerId: number
  ): Promise<Array<RatingRequest & { recruiter: PublicUserSummary; job_title?: string }>>;
  updateRatingRequestStatus(
    requestId: number,
    status: "completed" | "declined"
  ): Promise<RatingRequest>;

  // Feedback management for admin dashboard
  createFeedback(feedback: InsertFeedback): Promise<Feedback>;
  getAllFeedback(status?: string, type?: string): Promise<Array<Feedback & { user?: SafeUser }>>;
  getFeedbackById(id: number): Promise<Feedback | undefined>;
  updateFeedbackStatus(
    id: number,
    status: "pending" | "in_review" | "resolved" | "closed",
    adminUserId?: number
  ): Promise<Feedback>;
  addAdminResponse(id: number, response: string, adminUserId: number): Promise<Feedback>;
  getFeedbackByStatus(
    status: "pending" | "in_review" | "resolved" | "closed"
  ): Promise<Array<Feedback & { user?: SafeUser }>>;
  getFeedbackStats(): Promise<{
    total: number;
    pending: number;
    resolved: number;
    byType: Record<string, number>;
  }>;

  // Admin management
  updateUserRole(userId: number, role: "freelancer" | "recruiter" | "admin"): Promise<User>;
  getAdminUsers(): Promise<User[]>;
  getAllUsers(
    page: number,
    limit: number,
    search?: string,
    role?: string,
    status?: string,
    sortBy?: string,
    sortOrder?: "asc" | "desc",
    profileStatus?: string,
    country?: string
  ): Promise<{ users: (User & { profile_status?: string })[]; total: number }>;
  updateUserStatus(userId: number, status: string): Promise<User>;

  // Admin Teams management
  getAdminTeams(
    page: number,
    limit: number,
    search?: string
  ): Promise<{
    teams: Array<{
      company_user_id: number;
      company_name: string | null;
      owner_email: string;
      owner_first_name: string | null;
      owner_last_name: string | null;
      member_count: number;
      pending_invitations: number;
      active_jobs: number;
      closed_jobs: number;
      total_hired: number;
      created_at: Date;
    }>;
    total: number;
  }>;
  getAdminTeamDetail(companyUserId: number): Promise<{
    company: {
      company_user_id: number;
      company_name: string | null;
      owner_email: string;
      owner_first_name: string | null;
      owner_last_name: string | null;
      member_count: number;
      pending_invitations: number;
      active_jobs: number;
      closed_jobs: number;
      total_hired: number;
      created_at: Date;
      website_url: string | null;
      location: string | null;
      company_type: string | null;
    };
    members: Array<{
      id: number;
      user_id: number | null;
      email: string;
      name: string;
      role: string;
      joined_at: Date | null;
      invite_accepted: boolean;
      account_status: string | null;
      jobs_posted: number;
    }>;
    jobs: Array<{
      id: number;
      title: string;
      status: string | null;
      is_published: boolean;
      created_at: Date;
      application_count: number;
      hired_count: number;
      recruiter_name: string;
    }>;
  } | null>;

  // Category-specific notification counts
  getCategoryUnreadCounts(userId: number): Promise<{
    messages: number;
    applications: number;
    jobs: number;
    ratings: number;
    feedback: number;
    contact_messages: number;
    total: number;
  }>;

  // Admin analytics
  getAdminAnalytics(): Promise<{
    users: { total: number; active: number; thisMonth: number };
    jobs: { total: number; active: number; thisMonth: number };
    feedback: { pending: number };
    applications: { total: number; hired: number; thisMonth: number };
    recentActivity: Array<{
      type: "feedback" | "user" | "application";
      message: string;
      time: Date;
    }>;
  }>;

  // Mark category-specific notifications as read
  markCategoryNotificationsAsRead(
    userId: number,
    category: "messages" | "applications" | "jobs" | "ratings" | "feedback" | "contact_messages"
  ): Promise<void>;

  // Notification preferences management
  getNotificationPreferences(userId: number): Promise<NotificationPreferences | undefined>;
  createNotificationPreferences(userId: number): Promise<NotificationPreferences>;
  updateNotificationPreferences(
    userId: number,
    preferences: Partial<InsertNotificationPreferences>
  ): Promise<NotificationPreferences>;

  // Job alert filters management
  getJobAlertFilters(userId: number): Promise<JobAlertFilter[]>;
  createJobAlertFilter(filter: InsertJobAlertFilter): Promise<JobAlertFilter>;
  updateJobAlertFilter(
    filterId: number,
    filter: Partial<InsertJobAlertFilter>
  ): Promise<JobAlertFilter>;
  deleteJobAlertFilter(filterId: number): Promise<void>;

  // Email notification logging
  logEmailNotification(log: InsertEmailNotificationLog): Promise<EmailNotificationLog>;
  getEmailNotificationLogs(userId: number, limit?: number): Promise<EmailNotificationLog[]>;

  // Freelancer document/certification management
  getFreelancerDocuments(freelancerId: number): Promise<FreelancerDocument[]>;
  getFreelancerDocumentById(documentId: number): Promise<FreelancerDocument | undefined>;
  getFreelancerDocumentCount(freelancerId: number): Promise<number>;
  createFreelancerDocument(document: InsertFreelancerDocument): Promise<FreelancerDocument>;
  deleteFreelancerDocument(documentId: number, freelancerId: number): Promise<void>;
  getIncompleteCredentials(freelancerId: number): Promise<FreelancerDocument[]>;
  getAdminDocuments(): Promise<
    Array<{
      id: number;
      freelancer_id: number;
      freelancer_name: string;
      freelancer_email: string;
      document_type: string;
      custom_type_name: string | null;
      original_filename: string;
      issue_date: string | null;
      expiry_date: string | null;
      verification_status: string | null;
      uploaded_at: Date;
    }>
  >;
  adminSetDocumentDates(
    documentId: number,
    dates: {
      issue_date: string | null;
      expiry_date: string | null;
      expiry_source: "entered" | "not_applicable";
    }
  ): Promise<FreelancerDocument | undefined>;
  updateCredentialDates(
    documentId: number,
    freelancerId: number,
    dates: { issue_date: string | null; expiry_date: string; expiry_source: "entered" | "derived" }
  ): Promise<FreelancerDocument | undefined>;
  supersedeFreelancerDocument(
    oldDocumentId: number,
    newDocumentId: number,
    freelancerId: number
  ): Promise<void>;

  // Job link view tracking
  createJobLinkView(view: InsertJobLinkView): Promise<JobLinkView>;
  getJobLinkViewCount(jobId: number): Promise<number>;
  // CV parsed data management
  getCvParsedData(userId: number): Promise<CvParsedData | undefined>;
  createCvParsedData(data: InsertCvParsedData): Promise<CvParsedData>;
  updateCvParsedData(
    userId: number,
    data: Partial<CvParsedData>
  ): Promise<CvParsedData | undefined>;
  deleteCvParsedData(userId: number): Promise<void>;

  // Saved freelancers management
  saveFreelancer(recruiterId: number, freelancerId: number): Promise<SavedFreelancer>;
  unsaveFreelancer(recruiterId: number, freelancerId: number): Promise<void>;
  getSavedFreelancerIds(recruiterId: number): Promise<number[]>;
  getMyCrewFreelancers(
    recruiterId: number,
    filters?: {
      keyword?: string;
      location?: string;
      tab?: "all" | "saved" | "worked";
    }
  ): Promise<
    Array<
      FreelancerProfile & {
        isSaved: boolean;
        isWorkedWith: boolean;
        average_rating?: number;
        user_email?: string;
      }
    >
  >;

  // Freelancer references (reputation system)
  getOrCreateReferenceToken(userId: number): Promise<string>;
  getFreelancerByReferenceToken(
    token: string
  ): Promise<{ userId: number; firstName: string | null; lastName: string | null } | undefined>;
  createFreelancerReference(
    data: InsertFreelancerReference & {
      badge_result: string;
      is_flagged: boolean;
      [key: string]: any;
    }
  ): Promise<FreelancerReference>;
  getPublicReferences(freelancerId: number): Promise<FreelancerReference[]>;
  getReferenceById(id: number): Promise<FreelancerReference | undefined>;
  updateReferenceVerification(
    id: number,
    data: Partial<FreelancerReference>
  ): Promise<FreelancerReference | undefined>;
  getRecentReferencesByEmail(email: string, hoursBack: number): Promise<FreelancerReference[]>;

  // Reference requests
  createReferenceRequest(data: InsertReferenceRequest): Promise<ReferenceRequest>;
  getReferenceRequests(freelancerId: number): Promise<ReferenceRequest[]>;
  getReferenceRequestById(id: number): Promise<ReferenceRequest | undefined>;
  updateReferenceRequest(
    id: number,
    data: Partial<ReferenceRequest>
  ): Promise<ReferenceRequest | undefined>;
  getPendingReminders(daysSinceRequest: number): Promise<ReferenceRequest[]>;

  // Reference reports
  createReferenceReport(data: InsertReferenceReport): Promise<ReferenceReport>;
  getReferenceReports(referenceId: number): Promise<ReferenceReport[]>;

  // Cache management
  clearCache(): void;

  // Batch notification methods
  getJobsForBatchWindow(window: "morning" | "afternoon"): Promise<Job[]>;
  updateJobBatchNotification(
    jobId: number,
    batchWindow: string | null,
    sentAt: Date | null
  ): Promise<void>;
  updateJobUrgencyAndBatch(
    jobId: number,
    isUrgent: boolean,
    batchWindow: string | null
  ): Promise<void>;
  updateFreelancerLastJobAlertSent(userId: number): Promise<void>;
  getFreelancerJobAlertPrefs(userId: number): Promise<{
    jobAlertsOptOut: boolean;
    lastJobAlertSentAt: Date | null;
    jobAlertFrequencyPreference: string;
  }>;
  setJobNotificationSentAt(jobId: number): Promise<void>;
  setManualNotificationTimestamps(jobId: number, freelancerUserIds: number[]): Promise<void>;

  updateSubscriptionTier(userId: number, tier: "free" | "pro"): Promise<User | undefined>;
  updateStripeCustomer(
    userId: number,
    customerId: string,
    subscriptionId: string | null
  ): Promise<void>;
  updateIdVerified(userId: number, verified: boolean, sessionId?: string): Promise<void>;

  // Guest account upgrade
  upgradeGuestAccount(
    userId: number,
    data: {
      password: string;
      first_name: string;
      last_name: string;
      role: "freelancer" | "recruiter";
      email_verification_token: string;
      email_verification_expires: Date;
    }
  ): Promise<void>;

  // Guest job nudge
  getDraftsReadyForNudge(minAgeHours: number): Promise<JobDraft[]>;
  markDraftNudgeSent(draftId: number, newTokenHash: string): Promise<void>;

  // Guest job moderation
  getPendingGuestJobs(): Promise<(Job & { contact_email: string | null })[]>;
  moderateJob(
    jobId: number,
    decision: "approved" | "rejected",
    moderatorUserId: number,
    note?: string
  ): Promise<Job>;

  // Guest job drafts
  createJobDraft(data: {
    payload: object;
    contact_name: string;
    contact_email: string;
    token_hash: string;
    ip_address?: string;
    user_agent?: string;
    terms_version: string;
    expires_at: Date;
  }): Promise<JobDraft>;
  getJobDraftByTokenHash(tokenHash: string): Promise<JobDraft | undefined>;
  consumeJobDraft(draftId: number, publishedJobId: number): Promise<void>;
  // Mark a draft single-use without publishing a job (e.g. the target
  // freelancer turned their link off before the draft was confirmed).
  expireJobDraft(draftId: number): Promise<void>;
  createGuestApplicationToken(data: {
    token_hash: string;
    application_id: number;
    job_id: number;
    guest_email: string;
    expires_at: Date;
  }): Promise<GuestApplicationToken>;
  getGuestApplicationToken(tokenHash: string): Promise<GuestApplicationToken | undefined>;
  markGuestApplicationTokenViewed(tokenHash: string): Promise<void>;

  // Billing profiles
  getBillingProfile(
    userId: number
  ): Promise<import("@shared/schema").FreelancerBillingProfile | undefined>;
  upsertBillingProfile(
    userId: number,
    data: Partial<import("@shared/schema").InsertFreelancerBillingProfile>
  ): Promise<import("@shared/schema").FreelancerBillingProfile>;

  // VAT payments (one per freelancer per VAT quarter)
  listVatPayments(freelancerId: number): Promise<import("@shared/schema").VatPayment[]>;
  upsertVatPayment(
    freelancerId: number,
    data: {
      period_start: string;
      period_end: string;
      amount_pence: number;
      paid_date: string;
      notes: string | null;
    }
  ): Promise<import("@shared/schema").VatPayment>;
  deleteVatPayment(freelancerId: number, id: number): Promise<boolean>;

  // Invoices
  getInvoice(id: number): Promise<import("@shared/schema").Invoice | undefined>;
  getInvoicesByFreelancer(
    freelancerId: number,
    status?: string
  ): Promise<import("@shared/schema").Invoice[]>;
  getInvoiceByBooking(bookingId: number): Promise<import("@shared/schema").Invoice | undefined>;
  /** The booking (if any) linking a freelancer to a job — proof of a direct invitation. */
  getBookingByJobAndFreelancer(jobId: number, freelancerId: number): Promise<Booking | undefined>;
  createInvoice(
    data: import("@shared/schema").InsertInvoice
  ): Promise<import("@shared/schema").Invoice>;
  updateInvoice(
    id: number,
    data: Partial<import("@shared/schema").InsertInvoice>
  ): Promise<import("@shared/schema").Invoice | undefined>;
  allocateInvoiceNumber(billingProfileId: number): Promise<string>;
  markInvoiceSent(
    id: number,
    messageId: number,
    external: boolean
  ): Promise<import("@shared/schema").Invoice>;
  markInvoicePaid(
    id: number,
    amountPence?: number,
    paidAt?: Date
  ): Promise<import("@shared/schema").Invoice>;
  flipOverdueInvoices(): Promise<number>;

  // Invoice reminders
  getRemindersForInvoice(invoiceId: number): Promise<import("@shared/schema").InvoiceReminder[]>;
  recordReminder(
    data: import("@shared/schema").InsertInvoiceReminder
  ): Promise<import("@shared/schema").InvoiceReminder>;

  // Earnings clients
  listEarningsClients(freelancerId: number): Promise<EarningsClient[]>;
  listClientsWithStats(
    freelancerId: number
  ): Promise<(EarningsClient & { invoice_count: number; last_invoiced: string | null })[]>;
  getEarningsClient(id: number): Promise<EarningsClient | undefined>;
  createEarningsClient(data: InsertEarningsClient): Promise<EarningsClient>;
  updateEarningsClient(
    id: number,
    data: Partial<InsertEarningsClient>
  ): Promise<EarningsClient | undefined>;
  archiveEarningsClient(id: number): Promise<EarningsClient | undefined>;
  findNearMatchClient(
    freelancerId: number,
    name: string
  ): Promise<{ exact: EarningsClient | null; near: EarningsClient | null }>;
  findOrCreateClientByEmployer(
    freelancerId: number,
    employerUserId: number,
    name: string
  ): Promise<EarningsClient>;
  findOrCreateClientByName(freelancerId: number, name: string): Promise<EarningsClient>;

  // Earnings roles
  listEarningsRoles(freelancerId: number): Promise<EarningsRole[]>;
  createEarningsRole(data: InsertEarningsRole): Promise<EarningsRole>;
  updateEarningsRole(
    id: number,
    data: Partial<InsertEarningsRole>
  ): Promise<EarningsRole | undefined>;

  // Earnings entries
  listEarningsEntries(
    freelancerId: number,
    opts?: { status?: string; clientId?: number; roleId?: number; archived?: boolean }
  ): Promise<EarningsEntry[]>;
  listEarningsGigs(
    freelancerId: number,
    from: string,
    to: string
  ): Promise<(EarningsEntry & { client_name: string | null })[]>;
  getEarningsEntry(id: number): Promise<EarningsEntry | undefined>;
  getEarningsEntryWithClient(
    id: number
  ): Promise<(EarningsEntry & { client_name: string | null }) | undefined>;
  getEarningsEntryByBooking(bookingId: number): Promise<EarningsEntry | undefined>;
  getEarningsEntryByInvoice(invoiceId: number): Promise<EarningsEntry | undefined>;
  createEarningsEntry(data: InsertEarningsEntry): Promise<EarningsEntry>;
  updateEarningsEntry(
    id: number,
    data: Partial<InsertEarningsEntry>
  ): Promise<EarningsEntry | undefined>;
  earningsSummary(
    freelancerId: number,
    opts: {
      basis: "cash" | "accruals";
      from: string;
      to: string;
      groupBy?: "client" | "role" | "month";
      currency?: string;
    }
  ): Promise<{
    total_pence: number;
    deductions_pence: number;
    entry_count: number;
    groups: Array<{ key: string; label: string; total_pence: number; entry_count: number }>;
    excluded: {
      needs_review: number;
      needs_review_pence: number;
      unpaid: number;
      unpaid_pence: number;
      other_currency: number;
    };
  }>;

  /** Whether the freelancer has any earnings or expenses recorded (for export access). */
  hasBooksRecords(freelancerId: number): Promise<boolean>;

  // Kit items
  listKitItems(freelancerId: number, includeDisposed?: boolean): Promise<KitItem[]>;
  getKitItem(id: number): Promise<KitItem | undefined>;
  createKitItem(data: InsertKitItem): Promise<KitItem>;
  updateKitItem(id: number, data: Partial<InsertKitItem>): Promise<KitItem | undefined>;
  listKitItemFiles(kitItemId: number): Promise<KitItemFile[]>;
  createKitItemFile(data: Omit<KitItemFile, "id" | "created_at">): Promise<KitItemFile>;
  deleteKitItemFile(id: number): Promise<void>;

  // ── Expense categories ──────────────────────────────────────────────────────
  listExpenseCategories(freelancerId: number): Promise<ExpenseCategory[]>;
  createExpenseCategory(data: InsertExpenseCategory): Promise<ExpenseCategory>;
  updateExpenseCategory(
    id: number,
    freelancerId: number,
    data: Partial<InsertExpenseCategory>
  ): Promise<ExpenseCategory | undefined>;

  // ── Expenses ────────────────────────────────────────────────────────────────
  listExpenses(
    freelancerId: number,
    opts: {
      from?: string;
      to?: string;
      category_id?: number;
      booking_id?: number;
      earnings_entry_id?: number;
      billable_to_client?: boolean;
      page?: number;
    }
  ): Promise<{ expenses: Expense[]; total: number }>;
  /** All non-archived, billable, not-yet-rebilled expenses attached to a booking. */
  listBillableExpensesForBooking(freelancerId: number, bookingId: number): Promise<Expense[]>;
  getExpense(id: number): Promise<Expense | undefined>;
  createExpense(data: InsertExpense): Promise<Expense>;
  updateExpense(
    id: number,
    freelancerId: number,
    data: Partial<InsertExpense>
  ): Promise<Expense | undefined>;
  archiveExpense(id: number, freelancerId: number): Promise<void>;
  listExpensesForExport(
    freelancerId: number,
    from: string,
    to: string
  ): Promise<(Expense & { category_name: string | null })[]>;

  // ── Receipts ────────────────────────────────────────────────────────────────
  createReceipt(data: InsertReceipt): Promise<Receipt>;
  getReceipt(id: number): Promise<Receipt | undefined>;
  listReceiptsForExpense(expenseId: number, freelancerId: number): Promise<Receipt[]>;
  listUnattachedReceipts(freelancerId: number): Promise<Receipt[]>;
  countUnattachedReceipts(freelancerId: number): Promise<number>;
  attachReceipt(
    id: number,
    freelancerId: number,
    expenseId: number | null
  ): Promise<Receipt | undefined>;
  archiveReceipt(id: number, freelancerId: number): Promise<void>;
  // Mileage
  getActiveRates(vehicleType: string, tripDate: string): Promise<MileageRate | undefined>;
  listSavedPlaces(freelancerId: number): Promise<SavedPlace[]>;
  createSavedPlace(data: InsertSavedPlace): Promise<SavedPlace>;
  deleteSavedPlace(id: number, freelancerId: number): Promise<void>;
  listMileageTrips(
    freelancerId: number,
    from: string,
    to: string,
    opts?: { earnings_entry_id?: number }
  ): Promise<MileageTrip[]>;
  createMileageTrip(data: InsertMileageTrip): Promise<MileageTrip>;
  updateMileageTrip(
    id: number,
    freelancerId: number,
    data: Partial<InsertMileageTrip>
  ): Promise<MileageTrip | undefined>;
  archiveMileageTrip(id: number, freelancerId: number): Promise<void>;
  sumMileagePence(freelancerId: number, from: string, to: string): Promise<number>;

  // ── Books audit log ──────────────────────────────────────────────────────────
  appendAuditLog(data: InsertBooksAuditLog): Promise<BooksAuditLog>;
  listAuditLog(
    freelancerId: number,
    entityType: string,
    entityId: number
  ): Promise<BooksAuditLog[]>;

  // ── Tax rates ────────────────────────────────────────────────────────────────
  listTaxRates(): Promise<TaxRate[]>;
  getTaxRate(taxYear: string): Promise<TaxRate | undefined>;
  upsertTaxRate(data: InsertTaxRate): Promise<TaxRate>;

  // ── Overdue sync ─────────────────────────────────────────────────────────────
  /**
   * Promote invoiced earnings entries to "overdue" when their invoice due date
   * (or invoiced_date + payment_terms_days) has passed. Returns the count
   * of entries updated.
   */
  syncOverdueEntries(freelancerId: number): Promise<number>;
  /** Count of overdue earnings entries for a freelancer in a date range. */
  countOverdueEntries(
    freelancerId: number,
    from: string,
    to: string
  ): Promise<{ count: number; total_pence: number }>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: number): Promise<User | undefined> {
    const cacheKey = `user:${id}`;
    const cached = cache.get<User>(cacheKey);
    if (cached) return cached;

    const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (result[0]) {
      cache.set(cacheKey, result[0], 300); // Cache for 5 minutes
    }
    return result[0];
  }

  // Optimized method to get user with profile data in single query
  async getUserWithProfile(
    id: number
  ): Promise<(User & { profile?: FreelancerProfile | RecruiterProfile }) | undefined> {
    const cacheKey = `user_with_profile:${id}`;
    const cached = cache.get<User & { profile?: FreelancerProfile | RecruiterProfile }>(cacheKey);
    if (cached) return cached;

    const user = await this.getUser(id);
    if (!user) return undefined;

    let profile: FreelancerProfile | RecruiterProfile | undefined;
    if (user.role === "freelancer") {
      profile = await this.getFreelancerProfile(id);
    } else if (user.role === "recruiter") {
      profile = await this.getRecruiterProfile(id);
    }

    const result = { ...user, profile };
    cache.set(cacheKey, result, 300);
    return result;
  }

  async getUserByStripeCustomerId(customerId: string): Promise<User | undefined> {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.stripe_customer_id, customerId))
      .limit(1);
    return result[0];
  }

  async getUserByEmail(email: string, opts?: { fresh?: boolean }): Promise<User | undefined> {
    const normalizedEmail = email.toLowerCase();
    const cacheKey = `user:email:${normalizedEmail}`;
    // fresh: skip the cache (sign-in checks the password against the database)
    const cached = opts?.fresh ? undefined : cache.get<User>(cacheKey);
    if (cached) return cached;

    // Case-insensitive email comparison using SQL lower function
    const result = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(1);
    if (result[0]) {
      cache.set(cacheKey, result[0], 300); // Cache for 5 minutes
      // Also cache by ID for consistency
      cache.set(`user:${result[0].id}`, result[0], 300);
    }
    return result[0];
  }

  async createUser(
    user: InsertUser & { email_verification_token?: string; email_verification_expires?: Date }
  ): Promise<User> {
    const userData = {
      email: user.email,
      password: user.password,
      first_name: user.first_name,
      last_name: user.last_name,
      role: user.role as "freelancer" | "recruiter",
      email_verified: false,
      email_verification_token: user.email_verification_token,
      email_verification_expires: user.email_verification_expires,
      unsubscribe_token: randomBytes(32).toString("hex"),
    };
    const result = await db.insert(users).values(userData).returning();
    return result[0];
  }

  async verifyEmail(token: string): Promise<boolean> {
    try {
      const result = await db
        .select()
        .from(users)
        .where(eq(users.email_verification_token, token))
        .limit(1);

      if (!result[0]) return false;

      const user = result[0];

      // Check if token has expired
      if (user.email_verification_expires && new Date() > user.email_verification_expires) {
        return false;
      }

      // Update user as verified and clear verification token
      await db
        .update(users)
        .set({
          email_verified: true,
          email_verification_token: null,
          email_verification_expires: null,
          status: "active",
          updated_at: new Date(),
        })
        .where(eq(users.id, user.id));

      console.log(`[VERIFY_DEBUG] User ${user.id} updated. Set status=active, email_verified=true`);

      // Clear cache
      const normalizedEmail = user.email.toLowerCase();
      cache.delete(`user:${user.id}`);
      cache.delete(`user:email:${normalizedEmail}`);
      cache.delete(`user_with_profile:${user.id}`);

      return true;
    } catch (error) {
      console.error("Error verifying email:", error);
      return false;
    }
  }

  async updateUserStatus(userId: number, status: string): Promise<User> {
    const updates: Partial<User> = { status, updated_at: new Date() };

    // If activating, also verify email if not already verified
    if (status === "active") {
      updates.email_verified = true;
      updates.email_verification_token = null;
      updates.email_verification_expires = null;
    }

    const [updatedUser] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();

    if (updatedUser) {
      const normalizedEmail = updatedUser.email.toLowerCase();
      cache.delete(`user:${userId}`);
      cache.delete(`user:email:${normalizedEmail}`);
      cache.delete(`user_with_profile:${userId}`);
    }

    return updatedUser;
  }

  async updateUserVerificationToken(
    userId: number,
    token: string | null,
    expires: Date | null
  ): Promise<void> {
    await db
      .update(users)
      .set({
        email_verification_token: token,
        email_verification_expires: expires,
        updated_at: new Date(),
      })
      .where(eq(users.id, userId));

    // We need to clear cache because the user object (containing the token) matches
    // what is stored in the cache.
    cache.delete(`user:${userId}`);
    // We can't clear email cache easily without fetching user first,
    // or we can just accept that token fields might be stale in cache for 5 mins.
    // Given this is less critical than verification status, and we don't have the email handy
    // without an extra query, we'll skip clearing the email-key cache unless we fetch the user.
    // However, the caller (resendVerification) usually fetches the user right before this.
    // Ideally we should clear it.

    // To be safe and correct, let's just clear the ID cache.
    // Most lookups for critical data (like signin) use getUserByEmail, so this might not be enough.
    // BUT, updateUserVerificationToken is usually followed by sending email.
    // The immediate next step isn't usually a login that depends on the token.
    // So clearing user:{id} is a good start.
    // Actually, let's fetch the user to clear properly if we want 100% consistency.
    // But for now, fixing verifyEmail is the priority.
  }

  // Social auth methods
  async getUserBySocialProvider(
    provider: "google" | "facebook" | "linkedin",
    providerId: string
  ): Promise<User | undefined> {
    const cacheKey = `user:${provider}:${providerId}`;
    const cached = cache.get<User>(cacheKey);
    if (cached) return cached;

    let condition;
    switch (provider) {
      case "google":
        condition = eq(users.google_id, providerId);
        break;
      case "facebook":
        condition = eq(users.facebook_id, providerId);
        break;
      case "linkedin":
        condition = eq(users.linkedin_id, providerId);
        break;
    }

    const result = await db
      .select()
      .from(users)
      .where(and(condition, isNull(users.deleted_at)))
      .limit(1);
    if (result[0]) {
      cache.set(cacheKey, result[0], 300);
    }
    return result[0];
  }

  async createSocialUser(userData: {
    email: string;
    first_name?: string;
    last_name?: string;
    auth_provider: "google" | "facebook" | "linkedin";
    google_id?: string;
    facebook_id?: string;
    linkedin_id?: string;
    profile_photo_url?: string;
    email_verified: boolean;
    role: "freelancer" | "recruiter";
  }): Promise<User> {
    const user = {
      email: userData.email,
      first_name: userData.first_name,
      last_name: userData.last_name,
      password: null, // Social auth users don't have passwords
      role: userData.role,
      auth_provider: userData.auth_provider,
      google_id: userData.google_id,
      facebook_id: userData.facebook_id,
      linkedin_id: userData.linkedin_id,
      profile_photo_url: userData.profile_photo_url,
      email_verified: userData.email_verified,
      last_login_method: userData.auth_provider,
      last_login_at: new Date(),
      unsubscribe_token: randomBytes(32).toString("hex"),
    };

    const result = await db.insert(users).values(user).returning();

    // Clear cache since we added a new user
    cache.clearPattern("user:");

    return result[0];
  }

  async markWelcomeEmailSent(userId: number): Promise<void> {
    await db.update(users).set({ welcome_email_sent: true }).where(eq(users.id, userId));
  }

  async getUserByUnsubscribeToken(token: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.unsubscribe_token, token)).limit(1);
    return result[0];
  }

  async getOrCreateUnsubscribeToken(userId: number): Promise<string> {
    const [row] = await db
      .select({ token: users.unsubscribe_token })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (row?.token) return row.token;
    const token = randomBytes(32).toString("hex");
    await db.update(users).set({ unsubscribe_token: token }).where(eq(users.id, userId));
    return token;
  }

  async setMarketingOptOut(userId: number): Promise<void> {
    await db
      .update(users)
      .set({ marketing_emails_opt_out: true, updated_at: new Date() })
      .where(eq(users.id, userId));
    cache.delete(`user:${userId}`);
  }

  async setCredentialRemindersOptOut(userId: number): Promise<void> {
    await db
      .update(users)
      .set({ credential_reminders_opt_out: true, updated_at: new Date() })
      .where(eq(users.id, userId));
    cache.delete(`user:${userId}`);
  }

  async linkSocialProvider(
    userId: number,
    provider: "google" | "facebook" | "linkedin",
    providerId: string,
    profilePhotoUrl?: string
  ): Promise<void> {
    const updateData: any = { updated_at: new Date() };

    switch (provider) {
      case "google":
        updateData.google_id = providerId;
        break;
      case "facebook":
        updateData.facebook_id = providerId;
        break;
      case "linkedin":
        updateData.linkedin_id = providerId;
        break;
    }

    if (profilePhotoUrl) {
      updateData.profile_photo_url = profilePhotoUrl;
    }

    await db.update(users).set(updateData).where(eq(users.id, userId));

    // Clear cache for this user
    cache.clearPattern(`user:${userId}`);
    cache.clearPattern(`user:${provider}:`);
  }

  async updateUserLastLogin(
    userId: number,
    method: "email" | "google" | "facebook" | "linkedin" | "apple"
  ): Promise<void> {
    await db
      .update(users)
      .set({
        last_login_method: method,
        last_login_at: new Date(),
        updated_at: new Date(),
      })
      .where(eq(users.id, userId));

    // Clear cache for this user
    cache.clearPattern(`user:${userId}`);
  }

  /** Drop every cached copy of a user: by id, by email and with profile. */
  private forgetUser(userId: number, email?: string | null): void {
    cache.delete(`user:${userId}`);
    cache.delete(`user_with_profile:${userId}`);
    if (email) cache.delete(`user:email:${email.toLowerCase()}`);
  }

  async updateUserPassword(userId: number, hashedPassword: string): Promise<void> {
    const [row] = await db
      .update(users)
      .set({
        password: hashedPassword,
        updated_at: new Date(),
      })
      .where(eq(users.id, userId))
      .returning({ email: users.email });

    // Sign-in looks users up by email, so that copy must go too, or the old
    // password keeps working (and the new one fails) until the cache expires.
    this.forgetUser(userId, row?.email);
  }

  async setPasswordResetToken(email: string, token: string, expires: Date): Promise<boolean> {
    try {
      await db
        .update(users)
        .set({
          password_reset_token: token,
          password_reset_expires: expires,
          updated_at: new Date(),
        })
        .where(eq(users.email, email));
      return true;
    } catch (error) {
      console.error("Error setting password reset token:", error);
      return false;
    }
  }

  async validatePasswordResetToken(token: string): Promise<{ isValid: boolean; userId?: number }> {
    try {
      const result = await db
        .select()
        .from(users)
        .where(eq(users.password_reset_token, token))
        .limit(1);

      if (!result[0]) return { isValid: false };

      const user = result[0];

      // Check if token has expired
      if (user.password_reset_expires && new Date() > user.password_reset_expires) {
        return { isValid: false };
      }

      return { isValid: true, userId: user.id };
    } catch (error) {
      console.error("Error validating password reset token:", error);
      return { isValid: false };
    }
  }

  async resetPassword(
    userId: number,
    hashedPassword: string,
    role?: "freelancer" | "recruiter"
  ): Promise<boolean> {
    try {
      const updates: Record<string, unknown> = {
        password: hashedPassword,
        password_reset_token: null,
        password_reset_expires: null,
        email_verified: true,
        status: "active",
        updated_at: new Date(),
      };
      if (role) updates.role = role;
      const [row] = await db
        .update(users)
        .set(updates as any)
        .where(eq(users.id, userId))
        .returning({ email: users.email });

      // Including the by-email copy sign-in reads, or the old password keeps
      // working until the cache expires.
      this.forgetUser(userId, row?.email);

      return true;
    } catch (error) {
      console.error("Error resetting password:", error);
      return false;
    }
  }

  async updateUserAccount(
    userId: number,
    accountData: {
      first_name?: string;
      last_name?: string;
      role?: "freelancer" | "recruiter" | "admin";
    }
  ): Promise<void> {
    await db
      .update(users)
      .set({
        ...accountData,
        updated_at: new Date(),
      })
      .where(eq(users.id, userId));

    // Clear the user cache so getUser() returns fresh data
    const cacheKey = `user:${userId}`;
    cache.delete(cacheKey);
  }

  async getFreelancerProfile(userId: number): Promise<FreelancerProfile | undefined> {
    const cacheKey = `freelancer_profile:${userId}`;
    const cached = cache.get<FreelancerProfile>(cacheKey);
    if (cached) return cached;

    const result = await db
      .select()
      .from(freelancer_profiles)
      .where(eq(freelancer_profiles.user_id, userId))
      .limit(1);
    if (result[0]) {
      cache.set(cacheKey, result[0], 600); // Cache for 10 minutes (profiles change less frequently)
    }
    return result[0];
  }

  async getFreelancerProfileBySlug(slug: string): Promise<FreelancerProfile | undefined> {
    // Check custom_slug first (user-chosen vanity URL), then fall back to auto-generated slug
    const byCustom = await db
      .select()
      .from(freelancer_profiles)
      .where(eq((freelancer_profiles as any).custom_slug, slug))
      .limit(1);
    if (byCustom[0]) return byCustom[0];
    const result = await db
      .select()
      .from(freelancer_profiles)
      .where(eq(freelancer_profiles.slug, slug))
      .limit(1);
    return result[0];
  }

  async createFreelancerProfile(profile: InsertFreelancerProfile): Promise<FreelancerProfile> {
    const { generateFreelancerSlug, makeFreelancerSlugUnique } = await import(
      "./api/utils/slugify.js"
    );
    const baseSlug = generateFreelancerSlug(profile.first_name, profile.last_name, profile.title);
    const slug = baseSlug
      ? await makeFreelancerSlugUnique(baseSlug, async (s) => {
          const existing = await db
            .select()
            .from(freelancer_profiles)
            .where(eq(freelancer_profiles.slug, s))
            .limit(1);
          return existing.length > 0;
        })
      : null;

    // Resolve country from city if not provided
    let resolvedCountry = profile.country;
    if (!resolvedCountry && profile.location) {
      try {
        const { geocodeCity } = await import("./api/utils/backfill-slugs.js");
        resolvedCountry = (await geocodeCity(profile.location)) ?? undefined;
      } catch {
        // non-fatal — country stays empty
      }
    }

    const profileData = {
      user_id: profile.user_id,
      first_name: profile.first_name,
      last_name: profile.last_name,
      title: profile.title,
      superpower: profile.superpower,
      bio: profile.bio,
      location: profile.location,
      country: resolvedCountry,
      state_province: profile.state_province,
      experience_years: profile.experience_years,
      skills: profile.skills,
      linkedin_url: profile.linkedin_url,
      website_url: profile.website_url,
      availability_status: profile.availability_status as "available" | "busy" | "unavailable",
      profile_photo_url: profile.profile_photo_url,
      slug,
      // A new profile is public so the freelancer can be found and viewed.
      // Set it explicitly rather than trust the column default: that default
      // has drifted to false in the past, which quietly made every new
      // freelancer employer-only (their profile 404'd for everyone but them,
      // while still appearing in Find Crew).
      profile_is_public: true,
    };
    const result = await db.insert(freelancer_profiles).values([profileData]).returning();
    return result[0];
  }

  async updateFreelancerProfile(
    userId: number,
    profile: Partial<InsertFreelancerProfile>
  ): Promise<FreelancerProfile | undefined> {
    // Clear cache BEFORE update to prevent any race conditions
    const cacheKey = `freelancer_profile:${userId}`;
    cache.delete(cacheKey);

    const updateData: any = { updated_at: new Date() };

    // Only include defined fields
    if (profile.first_name !== undefined) updateData.first_name = profile.first_name;
    if (profile.last_name !== undefined) updateData.last_name = profile.last_name;
    if (profile.title !== undefined) updateData.title = profile.title;
    if (profile.superpower !== undefined) updateData.superpower = profile.superpower;
    if (profile.bio !== undefined) updateData.bio = profile.bio;
    if (profile.location !== undefined) updateData.location = profile.location;
    if (profile.country !== undefined) updateData.country = profile.country;
    if (profile.state_province !== undefined) updateData.state_province = profile.state_province;
    if (profile.experience_years !== undefined)
      updateData.experience_years = profile.experience_years;
    if (profile.skills !== undefined) updateData.skills = profile.skills;
    if (profile.linkedin_url !== undefined) updateData.linkedin_url = profile.linkedin_url;
    if (profile.website_url !== undefined) updateData.website_url = profile.website_url;
    if (profile.availability_status !== undefined)
      updateData.availability_status = profile.availability_status as
        | "available"
        | "busy"
        | "unavailable";
    if (profile.profile_photo_url !== undefined) {
      console.log(
        "Updating profile_photo_url:",
        profile.profile_photo_url ? profile.profile_photo_url.substring(0, 50) + "..." : "null"
      );
      updateData.profile_photo_url = profile.profile_photo_url;
    }

    if ((profile as any).profile_is_public !== undefined)
      updateData.profile_is_public = (profile as any).profile_is_public;
    if ((profile as any).show_calendar_publicly !== undefined)
      updateData.show_calendar_publicly = Boolean((profile as any).show_calendar_publicly);

    // CV fields
    if (profile.cv_file_url !== undefined) updateData.cv_file_url = profile.cv_file_url;
    if (profile.cv_file_name !== undefined) updateData.cv_file_name = profile.cv_file_name;
    if (profile.cv_file_type !== undefined) updateData.cv_file_type = profile.cv_file_type;
    if (profile.cv_file_size !== undefined) updateData.cv_file_size = profile.cv_file_size;

    // Pro card fields
    if ((profile as any).phone !== undefined) updateData.phone = (profile as any).phone;
    if ((profile as any).contact_email !== undefined)
      updateData.contact_email = (profile as any).contact_email;
    if ((profile as any).card_dark_mode !== undefined)
      updateData.card_dark_mode = (profile as any).card_dark_mode;
    if ((profile as any).profile_theme !== undefined)
      updateData.profile_theme = (profile as any).profile_theme;

    // CV-derived structured fields
    if ((profile as any).work_history !== undefined)
      updateData.work_history = (profile as any).work_history;
    if ((profile as any).education_history !== undefined)
      updateData.education_history = (profile as any).education_history;
    if ((profile as any).certifications !== undefined)
      updateData.certifications = (profile as any).certifications;

    const result = await db
      .update(freelancer_profiles)
      .set(updateData)
      .where(eq(freelancer_profiles.user_id, userId))
      .returning();

    // If no existing profile found, create one
    if (result.length === 0) {
      const newProfile = {
        user_id: userId,
        first_name: updateData.first_name || "",
        last_name: updateData.last_name || "",
        title: updateData.title || "",
        superpower: updateData.superpower || "",
        bio: updateData.bio || "",
        location: updateData.location || "",
        experience_years: updateData.experience_years || null,
        skills: updateData.skills || [],
        linkedin_url: updateData.linkedin_url || "",
        website_url: updateData.website_url || "",
        availability_status: updateData.availability_status || "available",
        profile_photo_url: updateData.profile_photo_url || "",
        cv_file_url: updateData.cv_file_url || null,
        cv_file_name: updateData.cv_file_name || null,
        cv_file_type: updateData.cv_file_type || null,
        cv_file_size: updateData.cv_file_size || null,
      };
      const createResult = await db.insert(freelancer_profiles).values([newProfile]).returning();
      return createResult[0];
    }

    return result[0];
  }

  async checkSlugAvailability(
    slug: string,
    excludeUserId?: number
  ): Promise<{ available: boolean; reason?: string }> {
    const RESERVED = new Set([
      "profile",
      "jobs",
      "dashboard",
      "messages",
      "settings",
      "admin",
      "login",
      "register",
      "signup",
      "api",
      "u",
      "auth",
      "logout",
      "freelancers",
      "recruiters",
      "search",
      "help",
      "about",
      "terms",
      "privacy",
      "pricing",
      "upgrade",
      "pro",
    ]);
    if (RESERVED.has(slug)) return { available: false, reason: "This username is reserved." };

    // Check freelancer custom_slug
    const fcRows = await db
      .select({ user_id: freelancer_profiles.user_id })
      .from(freelancer_profiles)
      .where(eq((freelancer_profiles as any).custom_slug, slug))
      .limit(1);
    if (fcRows.length > 0 && fcRows[0].user_id !== excludeUserId)
      return { available: false, reason: "This URL is already taken." };

    // Check freelancer auto-slug
    const fsRows = await db
      .select({ user_id: freelancer_profiles.user_id })
      .from(freelancer_profiles)
      .where(eq(freelancer_profiles.slug, slug))
      .limit(1);
    if (fsRows.length > 0 && fsRows[0].user_id !== excludeUserId)
      return { available: false, reason: "This URL is already taken." };

    // Check recruiter slug
    const rrRows = await db
      .select({ user_id: recruiter_profiles.user_id })
      .from(recruiter_profiles)
      .where(eq(recruiter_profiles.slug, slug))
      .limit(1);
    if (rrRows.length > 0 && rrRows[0].user_id !== excludeUserId)
      return { available: false, reason: "This URL is already taken." };

    return { available: true };
  }

  async setFreelancerCustomSlug(
    userId: number,
    customSlug: string | null
  ): Promise<FreelancerProfile | undefined> {
    const cacheKey = `freelancer_profile:${userId}`;
    cache.delete(cacheKey);
    const result = await db
      .update(freelancer_profiles)
      .set({ custom_slug: customSlug, updated_at: new Date() } as any)
      .where(eq(freelancer_profiles.user_id, userId))
      .returning();
    return result[0];
  }

  async getRecruiterProfile(userId: number): Promise<RecruiterProfile | undefined> {
    const result = await db
      .select()
      .from(recruiter_profiles)
      .where(eq(recruiter_profiles.user_id, userId))
      .orderBy(desc(recruiter_profiles.id))
      .limit(1);
    return result[0];
  }

  async getRecruiterProfileBySlug(slug: string): Promise<RecruiterProfile | undefined> {
    const result = await db
      .select()
      .from(recruiter_profiles)
      .where(eq(recruiter_profiles.slug, slug))
      .limit(1);
    return result[0];
  }

  async getAllRecruiterProfilesWithUser(): Promise<
    Array<{ profile: RecruiterProfile; user: User }>
  > {
    const result = await db
      .select({ profile: recruiter_profiles, user: users })
      .from(recruiter_profiles)
      .innerJoin(users, eq(recruiter_profiles.user_id, users.id))
      .where(isNull(users.deleted_at));
    return result;
  }

  async createRecruiterProfile(profile: InsertRecruiterProfile): Promise<RecruiterProfile> {
    const { generateEmployerSlug } = await import("./api/utils/slugify.js");
    const baseSlug = profile.company_name ? generateEmployerSlug(profile.company_name) : null;
    let slug: string | null = null;
    if (baseSlug) {
      let counter = 2;
      slug = baseSlug;
      while (
        (
          await db
            .select()
            .from(recruiter_profiles)
            .where(eq(recruiter_profiles.slug, slug))
            .limit(1)
        ).length > 0
      ) {
        slug = `${baseSlug}-${counter++}`;
      }
    }
    const result = await db
      .insert(recruiter_profiles)
      .values({ ...profile, slug } as any)
      .returning();
    return result[0];
  }

  async updateRecruiterProfile(
    userId: number,
    profile: Partial<InsertRecruiterProfile>
  ): Promise<RecruiterProfile | undefined> {
    const updateData: any = { updated_at: new Date() };

    // Only include defined fields
    if (profile.company_name !== undefined) updateData.company_name = profile.company_name;
    if (profile.contact_name !== undefined) updateData.contact_name = profile.contact_name;
    if (profile.company_type !== undefined) updateData.company_type = profile.company_type;
    if (profile.location !== undefined) updateData.location = profile.location;
    if (profile.country !== undefined) updateData.country = profile.country;
    if (profile.state_province !== undefined) updateData.state_province = profile.state_province;
    if (profile.description !== undefined) updateData.description = profile.description;
    if (profile.website_url !== undefined) updateData.website_url = profile.website_url;
    if (profile.linkedin_url !== undefined) updateData.linkedin_url = profile.linkedin_url;
    if (profile.company_logo_url !== undefined)
      updateData.company_logo_url = profile.company_logo_url;

    const result = await db
      .update(recruiter_profiles)
      .set(updateData)
      .where(eq(recruiter_profiles.user_id, userId))
      .returning();
    return result[0];
  }

  async getAllFreelancerProfiles(): Promise<FreelancerProfile[]> {
    // CRITICAL: Triple-check to ensure NO deleted user data appears anywhere
    // Join with users table to filter out deleted users with multiple safety checks
    const result = await db
      .select({
        id: freelancer_profiles.id,
        user_id: freelancer_profiles.user_id,
        first_name: freelancer_profiles.first_name,
        last_name: freelancer_profiles.last_name,
        title: freelancer_profiles.title,
        superpower: freelancer_profiles.superpower,
        bio: freelancer_profiles.bio,
        location: freelancer_profiles.location,
        country: freelancer_profiles.country,
        experience_years: freelancer_profiles.experience_years,
        skills: freelancer_profiles.skills,
        linkedin_url: freelancer_profiles.linkedin_url,
        website_url: freelancer_profiles.website_url,
        availability_status: freelancer_profiles.availability_status,
        profile_photo_url: freelancer_profiles.profile_photo_url,
        cv_file_url: freelancer_profiles.cv_file_url,
        cv_file_name: freelancer_profiles.cv_file_name,
        cv_file_type: freelancer_profiles.cv_file_type,
        cv_file_size: freelancer_profiles.cv_file_size,
        created_at: freelancer_profiles.created_at,
        updated_at: freelancer_profiles.updated_at,
      })
      .from(freelancer_profiles)
      .innerJoin(users, eq(freelancer_profiles.user_id, users.id))
      .where(
        and(
          isNull(users.deleted_at), // Primary check: user not marked as deleted
          sql`${users.email} NOT LIKE 'deleted_%'` // Secondary check: email not anonymized
        )
      );

    // Additional safeguard: Filter out any profiles with deleted user indicators
    const safeResult = result.filter((profile) => {
      return (
        profile.first_name &&
        profile.last_name &&
        !profile.first_name.toLowerCase().includes("deleted") &&
        !profile.last_name.toLowerCase().includes("deleted")
      );
    });

    return safeResult as unknown as FreelancerProfile[];
  }

  // Freelancer profiles eligible for the sitemap: real, public, non-demo records
  // that have actual content (a bio, at least one skill, or at least one
  // non-flagged reference). Bare "Complete Your Profile" shells are excluded.
  async getSitemapFreelancerProfiles(): Promise<Array<{ user_id: number; updated_at: Date }>> {
    const refCountsSq = db
      .select({
        freelancer_id: freelancer_references.freelancer_id,
        ref_count: sql<number>`COUNT(*)::int`.as("ref_count"),
      })
      .from(freelancer_references)
      .where(eq(freelancer_references.is_flagged, false))
      .groupBy(freelancer_references.freelancer_id)
      .as("ref_counts");

    return db
      .select({
        user_id: freelancer_profiles.user_id,
        updated_at: freelancer_profiles.updated_at,
      })
      .from(freelancer_profiles)
      .innerJoin(users, eq(freelancer_profiles.user_id, users.id))
      .leftJoin(refCountsSq, eq(freelancer_profiles.user_id, refCountsSq.freelancer_id))
      .where(
        and(
          isNull(users.deleted_at),
          sql`${users.email} NOT LIKE 'deleted_%'`,
          eq(freelancer_profiles.is_demo, false),
          eq(freelancer_profiles.profile_is_public, true),
          sql`(
            (${freelancer_profiles.bio} IS NOT NULL AND btrim(${freelancer_profiles.bio}) <> '')
            OR (${freelancer_profiles.skills} IS NOT NULL AND array_length(${freelancer_profiles.skills}, 1) > 0)
            OR COALESCE(${refCountsSq.ref_count}, 0) > 0
          )`
        )
      );
  }

  // Count of non-flagged references for a freelancer — used to decide whether a
  // profile page is substantive enough to be indexed by crawlers.
  async getFreelancerReferenceCount(userId: number): Promise<number> {
    const rows = await db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(freelancer_references)
      .where(
        and(
          eq(freelancer_references.freelancer_id, userId),
          eq(freelancer_references.is_flagged, false)
        )
      );
    return rows[0]?.count ?? 0;
  }

  async getAllRecruiterProfiles(): Promise<RecruiterProfile[]> {
    // Join with users table to filter out deleted users
    const result = await db
      .select({
        id: recruiter_profiles.id,
        user_id: recruiter_profiles.user_id,
        company_name: recruiter_profiles.company_name,
        contact_name: recruiter_profiles.contact_name,
        company_type: recruiter_profiles.company_type,
        location: recruiter_profiles.location,
        country: recruiter_profiles.country,
        description: recruiter_profiles.description,
        website_url: recruiter_profiles.website_url,
        linkedin_url: recruiter_profiles.linkedin_url,
        company_logo_url: recruiter_profiles.company_logo_url,
        created_at: recruiter_profiles.created_at,
        updated_at: recruiter_profiles.updated_at,
      })
      .from(recruiter_profiles)
      .innerJoin(users, eq(recruiter_profiles.user_id, users.id))
      .where(isNull(users.deleted_at)); // Only non-deleted users

    return result as unknown as RecruiterProfile[];
  }

  async searchFreelancers(filters: {
    keyword?: string;
    location?: string;
    country?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    results: Array<
      FreelancerProfile & {
        average_rating: number;
        rating_count: number;
        subscription_tier: string | null;
        user_email: string;
      }
    >;
    total: number;
    page: number;
    totalPages: number;
  }> {
    try {
      const { keyword, location, country, page = 1, limit = 20 } = filters;
      const EVENTLINK_EMAIL = "eventlink@eventlink.one";

      // Build conditions array
      const conditions = [];

      // Only show profiles from non-deleted users
      conditions.push(isNull(users.deleted_at));

      // Never surface internal seed/demo/test records in public search results
      conditions.push(eq(freelancer_profiles.is_demo, false));

      if (keyword?.trim()) {
        conditions.push(freelancerKeywordCondition(keyword));
      }

      if (location?.trim()) {
        conditions.push(freelancerLocationCondition(location));
      }

      if (country?.trim()) {
        conditions.push(countryCondition(freelancer_profiles.country, country));
      }

      // Always fetch EventLink profile separately (if it matches filters)
      const eventlinkConditions = [...conditions, sql`LOWER(${users.email}) = ${EVENTLINK_EMAIL}`];
      const eventlinkResult = await db
        .select({
          id: freelancer_profiles.id,
          user_id: freelancer_profiles.user_id,
          first_name: freelancer_profiles.first_name,
          last_name: freelancer_profiles.last_name,
          title: freelancer_profiles.title,
          superpower: freelancer_profiles.superpower,
          bio: freelancer_profiles.bio,
          location: freelancer_profiles.location,
          country: freelancer_profiles.country,
          experience_years: freelancer_profiles.experience_years,
          skills: freelancer_profiles.skills,
          linkedin_url: freelancer_profiles.linkedin_url,
          website_url: freelancer_profiles.website_url,
          availability_status: freelancer_profiles.availability_status,
          profile_photo_url: freelancer_profiles.profile_photo_url,
          cv_file_url: freelancer_profiles.cv_file_url,
          cv_file_name: freelancer_profiles.cv_file_name,
          cv_file_type: freelancer_profiles.cv_file_type,
          cv_file_size: freelancer_profiles.cv_file_size,
          created_at: freelancer_profiles.created_at,
          updated_at: freelancer_profiles.updated_at,
          user_email: users.email,
          subscription_tier: users.subscription_tier,
        })
        .from(freelancer_profiles)
        .innerJoin(users, eq(freelancer_profiles.user_id, users.id))
        .where(and(...eventlinkConditions))
        .limit(1);

      const hasEventlinkProfile = eventlinkResult.length > 0;

      // Exclude EventLink from regular results
      const excludeEventlinkConditions = [
        ...conditions,
        sql`LOWER(${users.email}) != ${EVENTLINK_EMAIL}`,
      ];

      // Get total count excluding EventLink
      const countResult = await db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(freelancer_profiles)
        .innerJoin(users, eq(freelancer_profiles.user_id, users.id))
        .where(and(...excludeEventlinkConditions));

      const othersCount = countResult[0]?.count || 0;
      // Total includes EventLink if it matches filters
      const total = hasEventlinkProfile ? othersCount + 1 : othersCount;

      // Calculate pagination
      // On page 1, we show EventLink + (limit-1) others
      // On other pages, we show 'limit' others with adjusted offset
      let effectiveLimit = limit;
      let effectiveOffset = 0;

      if (page === 1) {
        effectiveLimit = hasEventlinkProfile ? limit - 1 : limit;
        effectiveOffset = 0;
      } else {
        // For page 2+, offset needs to account for EventLink taking a slot on page 1
        effectiveLimit = limit;
        effectiveOffset = hasEventlinkProfile ? (page - 1) * limit - 1 : (page - 1) * limit;
      }

      const totalPages = Math.ceil(total / limit);

      // Subquery: count non-flagged references per freelancer
      const refCountsSq = db
        .select({
          freelancer_id: freelancer_references.freelancer_id,
          ref_count: sql<number>`COUNT(*)::int`.as("ref_count"),
        })
        .from(freelancer_references)
        .where(eq(freelancer_references.is_flagged, false))
        .groupBy(freelancer_references.freelancer_id)
        .as("ref_counts");

      // Subquery: 4-5 star job reviews per freelancer. These show on profiles as
      // Recommended / Highly Recommended, so they rank the same as a reference.
      const reviewCountsSq = db
        .select({
          freelancer_id: ratings.freelancer_id,
          review_count: sql<number>`COUNT(*)::int`.as("review_count"),
        })
        .from(ratings)
        .where(and(ne(ratings.status, "removed"), gte(ratings.rating, 4)))
        .groupBy(ratings.freelancer_id)
        .as("review_counts");

      // Fetch other results (excluding EventLink)
      // Order: most recommendations (references + 4-5 star reviews) first, then by join date (newest first)
      const otherResults = await db
        .select({
          id: freelancer_profiles.id,
          user_id: freelancer_profiles.user_id,
          first_name: freelancer_profiles.first_name,
          last_name: freelancer_profiles.last_name,
          title: freelancer_profiles.title,
          superpower: freelancer_profiles.superpower,
          bio: freelancer_profiles.bio,
          location: freelancer_profiles.location,
          country: freelancer_profiles.country,
          experience_years: freelancer_profiles.experience_years,
          skills: freelancer_profiles.skills,
          linkedin_url: freelancer_profiles.linkedin_url,
          website_url: freelancer_profiles.website_url,
          availability_status: freelancer_profiles.availability_status,
          profile_photo_url: freelancer_profiles.profile_photo_url,
          cv_file_url: freelancer_profiles.cv_file_url,
          cv_file_name: freelancer_profiles.cv_file_name,
          cv_file_type: freelancer_profiles.cv_file_type,
          cv_file_size: freelancer_profiles.cv_file_size,
          created_at: freelancer_profiles.created_at,
          updated_at: freelancer_profiles.updated_at,
          user_email: users.email,
          subscription_tier: users.subscription_tier,
        })
        .from(freelancer_profiles)
        .innerJoin(users, eq(freelancer_profiles.user_id, users.id))
        .leftJoin(refCountsSq, eq(freelancer_profiles.user_id, refCountsSq.freelancer_id))
        .leftJoin(reviewCountsSq, eq(freelancer_profiles.user_id, reviewCountsSq.freelancer_id))
        .where(and(...excludeEventlinkConditions))
        .orderBy(
          sql`COALESCE(${refCountsSq.ref_count}, 0) + COALESCE(${reviewCountsSq.review_count}, 0) DESC`,
          desc(freelancer_profiles.created_at)
        )
        .limit(effectiveLimit)
        .offset(effectiveOffset);

      // Combine results
      const allResults =
        page === 1 && hasEventlinkProfile ? [...eventlinkResult, ...otherResults] : otherResults;

      // Get ratings for all returned freelancers
      const resultsWithRatings = await Promise.all(
        allResults.map(async (profile) => {
          const ratingStats = await this.getFreelancerAverageRating(profile.user_id);
          return {
            ...profile,
            average_rating: ratingStats.average ?? 0,
            rating_count: ratingStats.count ?? 0,
          };
        })
      );

      return {
        results: resultsWithRatings as any,
        total,
        page,
        totalPages,
      };
    } catch (error) {
      console.error("Search freelancers error:", error);
      return {
        results: [],
        total: 0,
        page: 1,
        totalPages: 0,
      };
    }
  }

  // Helper method to calculate relevance score with weighted components
  // Weighting: 40% title, 30% skills, 20% bio, 10% rating (out of 100)
  private calculateRelevanceScore(
    profile: FreelancerProfile,
    searchTerm: string,
    rating: number
  ): number {
    let score = 0;

    // Title match: 40 points (40% weight)
    if (profile.title && profile.title.toLowerCase().includes(searchTerm)) {
      score += 40;
    }

    // Skills match: 30 points (30% weight)
    if (
      profile.skills &&
      profile.skills.some((skill) => skill.toLowerCase().includes(searchTerm))
    ) {
      score += 30;
    }

    // Bio match: 20 points (20% weight)
    if (profile.bio && profile.bio.toLowerCase().includes(searchTerm)) {
      score += 20;
    }

    // Rating contribution: 10 points max (10% weight)
    // Rating is 0-5 scale, so normalize to 0-10 points
    score += (rating / 5) * 10;

    return score;
  }

  // Job management methods

  async getAllJobs(): Promise<Job[]> {
    return await db.select().from(jobs).where(isNull(jobs.deleted_at));
  }

  async getAllJobsSortedByDate(): Promise<Job[]> {
    return await db
      .select()
      .from(jobs)
      .where(isNull(jobs.deleted_at))
      .orderBy(desc(jobs.created_at));
  }

  async getAdminJobs(
    page: number,
    limit: number,
    search?: string,
    status?: string,
    type?: string,
    sortBy?: string,
    sortOrder?: "asc" | "desc",
    country?: string
  ): Promise<{
    jobs: (Job & {
      application_count: number;
      hired_count: number;
      closure_email_count: number;
      notified_email_count: number;
      recruiter_email?: string;
      recruiter_name?: string;
    })[];
    total: number;
  }> {
    const offset = (page - 1) * limit;
    const conditions = [];

    // Exclude soft-deleted jobs from the admin job list
    conditions.push(isNull(jobs.deleted_at));

    if (search) {
      const searchLower = search.toLowerCase();
      conditions.push(
        or(
          ilike(jobs.title, `%${searchLower}%`),
          ilike(jobs.company, `%${searchLower}%`),
          ilike(jobs.location, `%${searchLower}%`)
        )
      );
    }

    if (status && status !== "all") {
      conditions.push(
        eq(
          jobs.status,
          status as
            | "enquiry_quote"
            | "pencil"
            | "provisional"
            | "confirmed"
            | "in_progress"
            | "completed"
            | "cancelled"
        )
      );
    }

    if (type && type !== "all") {
      if (type === "published") {
        conditions.push(eq(jobs.is_published, true));
      } else if (type === "private") {
        conditions.push(eq(jobs.is_published, false));
      } else if (type === "external") {
        conditions.push(isNotNull(jobs.external_source));
      } else if (type === "internal") {
        conditions.push(isNull(jobs.external_source));
      } else if (type === "freelancer") {
        conditions.push(eq(jobs.is_freelancer_posted, true));
      }
    }

    if (country?.trim() && country !== "all") {
      conditions.push(countryCondition(jobs.country, country));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countResult] = await db.select({ count: count() }).from(jobs).where(whereClause);
    const total = countResult.count;

    let jobRows;
    if (sortBy === "company" || sortBy === "location") {
      const col = sortBy === "company" ? jobs.company : jobs.location;
      const popularitySubquery = db
        .select({ value: col, cnt: count().as("cnt") })
        .from(jobs)
        .groupBy(col)
        .as("popularity");
      const joinCol = sortBy === "company" ? jobs.company : jobs.location;
      const orderDir = sortOrder === "asc" ? asc(sql`popularity.cnt`) : desc(sql`popularity.cnt`);
      jobRows = await db
        .select({ job: jobs })
        .from(jobs)
        .leftJoin(popularitySubquery, eq(joinCol, popularitySubquery.value))
        .where(whereClause)
        .orderBy(orderDir, asc(joinCol))
        .limit(limit)
        .offset(offset)
        .then((rows) => rows.map((r) => r.job));
    } else {
      const sortColumn = (() => {
        switch (sortBy) {
          case "title":
            return jobs.title;
          case "status":
            return jobs.status;
          case "created_at":
          default:
            return jobs.created_at;
        }
      })();
      const orderByClause = sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);
      jobRows = await db
        .select()
        .from(jobs)
        .where(whereClause)
        .orderBy(orderByClause)
        .limit(limit)
        .offset(offset);
    }

    const jobIds = jobRows.map((j) => j.id);
    const appCounts: Map<number, { total: number; hired: number; closureEmailCount: number }> =
      new Map();

    if (jobIds.length > 0) {
      const appStats = await db
        .select({
          job_id: job_applications.job_id,
          total: count(),
          hired: sql<number>`count(*) filter (where ${job_applications.status} = 'hired')`,
          closure_email_count: sql<number>`count(*) filter (where ${job_applications.closure_email_sent} = true)`,
        })
        .from(job_applications)
        .where(inArray(job_applications.job_id, jobIds))
        .groupBy(job_applications.job_id);

      for (const row of appStats) {
        appCounts.set(row.job_id, {
          total: row.total,
          hired: Number(row.hired),
          closureEmailCount: Number(row.closure_email_count),
        });
      }
    }

    // Count how many distinct users were notified by email about each job
    // (job-alert / "Notify freelancers" emails logged against the job).
    const notifiedCounts: Map<number, number> = new Map();
    if (jobIds.length > 0) {
      const notifyStats = await db
        .select({
          job_id: email_notification_logs.related_entity_id,
          notified: sql<number>`count(distinct ${email_notification_logs.user_id})`,
        })
        .from(email_notification_logs)
        .where(
          and(
            eq(email_notification_logs.related_entity_type, "job"),
            inArray(email_notification_logs.related_entity_id, jobIds),
            eq(email_notification_logs.status, "sent")
          )
        )
        .groupBy(email_notification_logs.related_entity_id);

      for (const row of notifyStats) {
        if (row.job_id !== null) {
          notifiedCounts.set(row.job_id, Number(row.notified));
        }
      }
    }

    const recruiterIds = jobRows
      .map((j) => j.recruiter_id)
      .filter((id): id is number => id !== null);
    const recruiterMap: Map<number, { email: string; name: string }> = new Map();

    if (recruiterIds.length > 0) {
      const uniqueIds = Array.from(new Set(recruiterIds));
      const recruiters = await db
        .select({
          id: users.id,
          email: users.email,
          first_name: users.first_name,
          last_name: users.last_name,
        })
        .from(users)
        .where(inArray(users.id, uniqueIds));

      for (const r of recruiters) {
        recruiterMap.set(r.id, {
          email: r.email,
          name: [r.first_name, r.last_name].filter(Boolean).join(" ") || r.email,
        });
      }
    }

    // Also look up freelancer posters (posted_by_user_id on freelancer-posted jobs)
    const posterIds = jobRows
      .filter((j) => j.is_freelancer_posted && j.posted_by_user_id !== null)
      .map((j) => j.posted_by_user_id as number);
    const posterMap: Map<number, { email: string; name: string }> = new Map();

    if (posterIds.length > 0) {
      const uniquePosterIds = Array.from(new Set(posterIds));
      const posters = await db
        .select({
          id: users.id,
          email: users.email,
          first_name: users.first_name,
          last_name: users.last_name,
        })
        .from(users)
        .where(inArray(users.id, uniquePosterIds));

      for (const p of posters) {
        posterMap.set(p.id, {
          email: p.email,
          name: [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email,
        });
      }
    }

    const enrichedJobs = jobRows.map((job) => {
      const counts = appCounts.get(job.id) || { total: 0, hired: 0, closureEmailCount: 0 };
      const recruiter = job.recruiter_id ? recruiterMap.get(job.recruiter_id) : undefined;
      const poster =
        job.is_freelancer_posted && job.posted_by_user_id
          ? posterMap.get(job.posted_by_user_id)
          : undefined;
      return {
        ...job,
        application_count: counts.total,
        hired_count: counts.hired,
        closure_email_count: counts.closureEmailCount,
        notified_email_count: notifiedCounts.get(job.id) ?? 0,
        recruiter_email: poster?.email ?? recruiter?.email,
        recruiter_name: poster?.name ?? recruiter?.name,
      };
    });

    return { jobs: enrichedJobs, total };
  }

  async getAdminJobDetail(jobId: number): Promise<{
    job: Job & {
      recruiter_email?: string;
      recruiter_name?: string;
      application_count: number;
      hired_count: number;
    };
    applications: {
      id: number;
      freelancer_id: number;
      status: string;
      applied_at: Date;
      freelancer_name: string;
      freelancer_email: string;
      freelancer_title?: string | null;
    }[];
  } | null> {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
    if (!job) return null;

    let recruiter_email: string | undefined;
    let recruiter_name: string | undefined;
    if (job.is_freelancer_posted && job.posted_by_user_id) {
      const [poster] = await db
        .select({ email: users.email, first_name: users.first_name, last_name: users.last_name })
        .from(users)
        .where(eq(users.id, job.posted_by_user_id))
        .limit(1);
      if (poster) {
        recruiter_email = poster.email;
        recruiter_name =
          [poster.first_name, poster.last_name].filter(Boolean).join(" ") || poster.email;
      }
    } else if (job.recruiter_id) {
      const [recruiter] = await db
        .select({ email: users.email, first_name: users.first_name, last_name: users.last_name })
        .from(users)
        .where(eq(users.id, job.recruiter_id))
        .limit(1);
      if (recruiter) {
        recruiter_email = recruiter.email;
        recruiter_name =
          [recruiter.first_name, recruiter.last_name].filter(Boolean).join(" ") || recruiter.email;
      }
    }

    const appRows = await db
      .select({
        id: job_applications.id,
        freelancer_id: job_applications.freelancer_id,
        status: job_applications.status,
        applied_at: job_applications.applied_at,
        email: users.email,
        first_name: users.first_name,
        last_name: users.last_name,
        title: freelancer_profiles.title,
      })
      .from(job_applications)
      .leftJoin(users, eq(job_applications.freelancer_id, users.id))
      .leftJoin(
        freelancer_profiles,
        eq(job_applications.freelancer_id, freelancer_profiles.user_id)
      )
      .where(eq(job_applications.job_id, jobId))
      .orderBy(desc(job_applications.applied_at));

    const totalApps = appRows.length;
    const hiredCount = appRows.filter((a) => a.status === "hired").length;

    const applications = appRows.map((a) => ({
      id: a.id,
      freelancer_id: a.freelancer_id,
      status: a.status || "applied",
      applied_at: a.applied_at,
      freelancer_name:
        [a.first_name, a.last_name].filter(Boolean).join(" ") || a.email || "Unknown",
      freelancer_email: a.email || "",
      freelancer_title: a.title,
    }));

    return {
      job: {
        ...job,
        recruiter_email,
        recruiter_name,
        application_count: totalApps,
        hired_count: hiredCount,
      },
      applications,
    };
  }

  // A read only. Expiring jobs is the daily scheduler's job, not a GET's.
  async getJobsByRecruiterId(recruiterId: number): Promise<Job[]> {
    return await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.recruiter_id, recruiterId), isNull(jobs.deleted_at)))
      .orderBy(desc(jobs.created_at));
  }

  async getFreelancerPostedJobs(
    userId: number
  ): Promise<
    (Job & { application_count: number; shortlisted_count: number; hired_count: number })[]
  > {
    const jobRows = await db
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.posted_by_user_id, userId),
          eq(jobs.poster_type, "freelancer"),
          isNull(jobs.deleted_at)
        )
      )
      .orderBy(desc(jobs.created_at));

    if (jobRows.length === 0) return [];

    const jobIds = jobRows.map((j) => j.id);
    const appStats = await db
      .select({
        job_id: job_applications.job_id,
        total: count(),
        shortlisted: sql<number>`count(*) filter (where ${job_applications.status} = 'shortlisted')`,
        hired: sql<number>`count(*) filter (where ${job_applications.status} = 'hired')`,
      })
      .from(job_applications)
      .where(inArray(job_applications.job_id, jobIds))
      .groupBy(job_applications.job_id);

    const statsMap = new Map(
      appStats.map((s) => [
        s.job_id,
        { total: s.total, shortlisted: Number(s.shortlisted), hired: Number(s.hired) },
      ])
    );

    return jobRows.map((job) => {
      const s = statsMap.get(job.id) ?? { total: 0, shortlisted: 0, hired: 0 };
      return {
        ...job,
        application_count: s.total,
        shortlisted_count: s.shortlisted,
        hired_count: s.hired,
      };
    });
  }

  async closeExpiredJobs(): Promise<number> {
    const today = ukToday();
    const result = await db
      .update(jobs)
      .set({ status: "completed", is_published: false, updated_at: new Date() })
      .where(
        and(
          or(eq(jobs.is_published, true), isNull(jobs.status)),
          sql`${jobs.event_date} IS NOT NULL AND ${jobs.event_date}::date <= ${today}::date`
        )
      )
      .returning();
    if (result.length > 0) {
      console.log(
        `Auto-closed ${result.length} expired job(s): ${result.map((j) => j.id).join(", ")}`
      );
      // Notify each closed job's applicants that it has closed (and that another
      // candidate may have been chosen). Idempotent via closure_email_sent, so a
      // job the daily cron also closes won't be emailed twice. Fire-and-forget so
      // this never slows down job listing/search, which also triggers this path.
      void import("./api/services/job-closure-email.service.js")
        .then(({ sendJobClosureEmails }) => {
          for (const j of result) {
            sendJobClosureEmails(j.id).catch((err) =>
              console.error(`Auto-close closure email error for job ${j.id}:`, err)
            );
          }
        })
        .catch((err) => console.error("Failed to load closure email service:", err));
    }
    return result.length;
  }

  async getJobById(jobId: number): Promise<Job | undefined> {
    const result = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), isNull(jobs.deleted_at)))
      .limit(1);
    return result[0];
  }

  async getJobBySlug(slug: string): Promise<Job | undefined> {
    const result = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.slug, slug), isNull(jobs.deleted_at)))
      .limit(1);
    return result[0];
  }

  async getFreelancersByRole(role: string, limit = 20): Promise<FreelancerProfile[]> {
    const result = await db
      .select({ fp: freelancer_profiles })
      .from(freelancer_profiles)
      .innerJoin(users, eq(freelancer_profiles.user_id, users.id))
      .where(and(ilike(freelancer_profiles.title, `%${role}%`), isNull(users.deleted_at)))
      .limit(limit);
    return result.map((r) => r.fp);
  }

  async getFreelancersByLocation(city: string, limit = 20): Promise<FreelancerProfile[]> {
    const result = await db
      .select({ fp: freelancer_profiles })
      .from(freelancer_profiles)
      .innerJoin(users, eq(freelancer_profiles.user_id, users.id))
      .where(and(ilike(freelancer_profiles.location, `%${city}%`), isNull(users.deleted_at)))
      .limit(limit);
    return result.map((r) => r.fp);
  }

  async getJobsByRole(role: string, limit = 20): Promise<Job[]> {
    const result = await db
      .select()
      .from(jobs)
      .where(
        and(ilike(jobs.title, `%${role}%`), eq(jobs.is_published, true), isNull(jobs.deleted_at))
      )
      .orderBy(desc(jobs.created_at))
      .limit(limit);
    return result;
  }

  async getJobsByLocation(city: string, limit = 20): Promise<Job[]> {
    const result = await db
      .select()
      .from(jobs)
      .where(
        and(ilike(jobs.location, `%${city}%`), eq(jobs.is_published, true), isNull(jobs.deleted_at))
      )
      .orderBy(desc(jobs.created_at))
      .limit(limit);
    return result;
  }

  async ensureJobPostedByUserId(
    job: Pick<Job, "id" | "posted_by_user_id" | "recruiter_id">
  ): Promise<number | null> {
    if (job.posted_by_user_id != null) {
      return job.posted_by_user_id;
    }
    if (job.recruiter_id == null) {
      return null;
    }
    const [updated] = await db
      .update(jobs)
      .set({ posted_by_user_id: job.recruiter_id })
      .where(eq(jobs.id, job.id))
      .returning({ posted_by_user_id: jobs.posted_by_user_id });
    return updated?.posted_by_user_id ?? job.recruiter_id;
  }

  async createJob(job: InsertJob): Promise<Job> {
    const { generateJobSlug } = await import("./api/utils/slugify.js");
    const recruiterId = job.recruiter_id ?? null;

    return await db.transaction(async (tx) => {
      // Assign a per-employer job number when the job belongs to a recruiter
      let jobNumber: string | null = null;
      if (recruiterId) {
        const [profile] = await tx
          .select({ next_job_number: recruiter_profiles.next_job_number })
          .from(recruiter_profiles)
          .where(eq(recruiter_profiles.user_id, recruiterId))
          .for("update")
          .limit(1);
        if (profile) {
          const num = profile.next_job_number;
          await tx
            .update(recruiter_profiles)
            .set({ next_job_number: num + 1 })
            .where(eq(recruiter_profiles.user_id, recruiterId));
          jobNumber = `J-${String(num).padStart(4, "0")}`;
        }
      }

      const jobToInsert = {
        ...job,
        posted_by_user_id: job.posted_by_user_id ?? recruiterId ?? null,
        job_number: jobNumber,
      };
      const inserted = await tx
        .insert(jobs)
        .values([jobToInsert as any])
        .returning();
      const newJob = inserted[0];
      const slug = generateJobSlug(newJob.title, newJob.location, newJob.id);
      const updated = await tx.update(jobs).set({ slug }).where(eq(jobs.id, newJob.id)).returning();
      return updated[0];
    });
  }

  async updateJob(jobId: number, job: Partial<InsertJob>): Promise<Job | undefined> {
    const updateData: any = { updated_at: new Date() };

    // Only include defined fields
    if (job.title !== undefined) updateData.title = job.title;
    if (job.company !== undefined) updateData.company = job.company;
    if (job.location !== undefined) updateData.location = job.location;
    if ((job as any).country !== undefined) updateData.country = (job as any).country;
    if ((job as any).currency !== undefined) updateData.currency = (job as any).currency;
    if (job.type !== undefined) updateData.type = job.type;
    if (job.rate !== undefined) updateData.rate = job.rate;
    if (job.description !== undefined) updateData.description = job.description;
    if (job.status !== undefined) updateData.status = job.status;
    if (job.contract_type !== undefined) updateData.contract_type = job.contract_type;
    if (job.event_date !== undefined) updateData.event_date = job.event_date;
    if (job.end_date !== undefined) updateData.end_date = job.end_date;
    if (job.duration_type !== undefined) updateData.duration_type = job.duration_type;
    if (job.start_time !== undefined) updateData.start_time = job.start_time;
    if (job.end_time !== undefined) updateData.end_time = job.end_time;
    if (job.days !== undefined) updateData.days = job.days;
    if (job.hours !== undefined) updateData.hours = job.hours;

    const result = await db.update(jobs).set(updateData).where(eq(jobs.id, jobId)).returning();
    return result[0];
  }

  async deleteJob(jobId: number): Promise<void> {
    await db.delete(jobs).where(eq(jobs.id, jobId));

    // Clear cached job and application lists
    cache.clear();
  }

  // Soft delete: mark the job deleted and hide it from all listings, but keep
  // the row so applicants retain their application history (a hard delete
  // cascades job_applications away). Used for the employer/admin delete action;
  // the hard deleteJob above stays for aggregator duplicate cleanup.
  async softDeleteJob(jobId: number): Promise<void> {
    await db
      .update(jobs)
      .set({
        deleted_at: new Date(),
        status: "cancelled",
        is_published: false,
        updated_at: new Date(),
      })
      .where(eq(jobs.id, jobId));

    // Clear cached job and application lists
    cache.clear();
  }

  async getFreelancersMatchingJob(job: Job): Promise<
    {
      userId: number;
      email: string;
      firstName: string | null;
      location: string | null;
      title: string | null;
    }[]
  > {
    // Get all active, email-verified freelancers with a profile
    const rows = await db
      .select({
        userId: users.id,
        email: users.email,
        firstName: freelancer_profiles.first_name,
        location: freelancer_profiles.location,
        title: freelancer_profiles.title,
      })
      .from(users)
      .innerJoin(freelancer_profiles, eq(freelancer_profiles.user_id, users.id))
      .where(
        and(
          eq(users.role, "freelancer"),
          eq(users.email_verified, true),
          eq(users.status, "active")
        )
      );

    // Extract meaningful keywords from job title and location
    const stopWords = new Set([
      "and",
      "or",
      "the",
      "a",
      "an",
      "in",
      "at",
      "of",
      "for",
      "to",
      "with",
    ]);
    const jobTitleWords = job.title
      .toLowerCase()
      .split(/[\s\-/,]+/)
      .filter((w) => w.length > 2 && !stopWords.has(w));
    const jobLocationNorm = (job.location || "").toLowerCase();

    return rows.filter((row) => {
      const freelancerTitleNorm = (row.title || "").toLowerCase();
      const freelancerLocationNorm = (row.location || "").toLowerCase();

      // Role match: any job title keyword appears in freelancer's title
      const roleMatch = jobTitleWords.some((w) => freelancerTitleNorm.includes(w));

      // Location match: job location contains freelancer's location city, or vice versa
      const locationMatch =
        freelancerLocationNorm.length > 0 &&
        (jobLocationNorm.includes(freelancerLocationNorm.split(/[,\s]/)[0]) ||
          freelancerLocationNorm.includes(jobLocationNorm.split(/[,\s]/)[0]));

      return roleMatch || locationMatch;
    });
  }

  async updateJobLastNotifiedAt(jobId: number): Promise<void> {
    await db
      .update(jobs)
      .set({ last_notified_at: new Date(), updated_at: new Date() })
      .where(eq(jobs.id, jobId));
  }

  async searchJobs(filters: {
    keyword?: string;
    location?: string;
    country?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<Job[]> {
    try {
      await this.closeExpiredJobs();
      const { keyword, location, country, startDate, endDate } = filters;

      // Build conditions array
      const conditions = [];

      // Never show soft-deleted jobs
      conditions.push(isNull(jobs.deleted_at));

      // Show published jobs + jobs recently completed/cancelled (within 24h, approved only).
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      conditions.push(
        or(
          eq(jobs.is_published, true),
          isNull(jobs.status),
          and(
            inArray(jobs.status, ["completed", "cancelled"] as const),
            eq(jobs.moderation_status, "approved"),
            sql`${jobs.updated_at} >= ${twentyFourHoursAgo}::timestamptz`
          )
        )
      );

      // Exclude jobs whose event_date has passed
      const today = ukToday();
      conditions.push(or(isNull(jobs.event_date), sql`${jobs.event_date}::date > ${today}::date`));

      // Keyword search: title, description, or company (case-insensitive)
      if (keyword && keyword.trim()) {
        const searchTerm = `%${keyword.toLowerCase()}%`;
        conditions.push(
          or(
            sql`LOWER(${jobs.title}) LIKE ${searchTerm}`,
            sql`LOWER(${jobs.description}) LIKE ${searchTerm}`,
            sql`LOWER(${jobs.company}) LIKE ${searchTerm}`
          )
        );
      }

      // Location filter (case-insensitive partial match)
      if (location && location.trim()) {
        const locationTerm = `%${location.toLowerCase()}%`;
        conditions.push(sql`LOWER(${jobs.location}) LIKE ${locationTerm}`);
      }

      // Country filter: one or more countries and regions ("United Kingdom|
      // region:benelux"), matching any. The UK also takes jobs with no country
      // (see countryCondition).
      if (country?.trim() && country !== "all") {
        const byCountry = countrySelectionCondition(jobs.country, country);
        if (byCountry) conditions.push(byCountry);
      }

      // Date range filter on event_date
      if (startDate || endDate) {
        if (startDate && endDate) {
          // Both dates provided - find jobs within range
          conditions.push(
            and(sql`${jobs.event_date} >= ${startDate}`, sql`${jobs.event_date} <= ${endDate}`)
          );
        } else if (startDate) {
          // Only start date - find jobs on or after this date
          conditions.push(sql`${jobs.event_date} >= ${startDate}`);
        } else if (endDate) {
          // Only end date - find jobs on or before this date
          conditions.push(sql`${jobs.event_date} <= ${endDate}`);
        }
      }

      // Fetch ALL jobs (both EventLink and external) with filters
      const results = await db
        .select()
        .from(jobs)
        .where(and(...conditions));

      // Sort with EventLink jobs first (external_source IS NULL), then external jobs
      // Within each group, sort by posted_date/created_at DESC (most recent first).
      // The comparator must never return NaN: an inconsistent comparator makes
      // Array.sort unstable and can break the EventLink-first grouping.
      const effectiveDate = (job: Job): number => {
        if (job.posted_date) {
          // External feeds send UK-style DD/MM/YYYY, which Date.parse reads as MM/DD
          const ukDate = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(job.posted_date);
          const parsed = ukDate
            ? Date.parse(`${ukDate[3]}-${ukDate[2]}-${ukDate[1]}`)
            : Date.parse(job.posted_date);
          if (!Number.isNaN(parsed)) return parsed;
        }
        const created = new Date(job.created_at).getTime();
        return Number.isNaN(created) ? 0 : created;
      };

      const sortedResults = results.sort((a, b) => {
        const aIsEventLink = !a.external_source;
        const bIsEventLink = !b.external_source;
        if (aIsEventLink !== bIsEventLink) return aIsEventLink ? -1 : 1;
        return effectiveDate(b) - effectiveDate(a);
      });

      return sortedResults;
    } catch (error) {
      console.error("Search jobs error:", error);
      return [];
    }
  }

  async getJobByExternalId(externalId: string): Promise<Job | undefined> {
    const result = await db.select().from(jobs).where(eq(jobs.external_id, externalId)).limit(1);
    return result[0];
  }

  async createExternalJob(job: any): Promise<Job> {
    // external_job_ref carries the third-party system's own reference number/ID
    const result = await db.insert(jobs).values([job]).returning();
    return result[0];
  }

  async getExternalJobs(): Promise<Job[]> {
    return await db
      .select()
      .from(jobs)
      .where(and(isNull(jobs.recruiter_id), eq(jobs.type, "external"))); // External jobs have recruiter_id = null and type = 'external'
  }

  async deleteAllExternalJobs(): Promise<number> {
    // Delete jobs that have an external_source (from Reed/Adzuna)
    const result = await db
      .delete(jobs)
      .where(isNotNull(jobs.external_source))
      .returning({ id: jobs.id });
    return result.length;
  }

  // Job application methods
  async createJobApplication(application: InsertJobApplication): Promise<JobApplication> {
    const result = await db
      .insert(job_applications)
      .values([application as any])
      .returning();

    // Clear cached application lists so new application appears immediately
    cache.clearPattern("freelancer-applications-");
    cache.clearPattern("recruiter-applications-");

    return result[0];
  }

  async getFreelancerApplications(freelancerId: number): Promise<JobApplication[]> {
    const result = await db
      .select({
        id: job_applications.id,
        job_id: job_applications.job_id,
        freelancer_id: job_applications.freelancer_id,
        status: job_applications.status,
        cover_letter: job_applications.cover_letter,
        rejection_message: job_applications.rejection_message,
        applied_at: job_applications.applied_at,
        updated_at: job_applications.updated_at,
        freelancer_deleted: job_applications.freelancer_deleted,
        recruiter_deleted: job_applications.recruiter_deleted,
        job_title: jobs.title,
        job_company: jobs.company,
        invitation_message: job_applications.invitation_message,
        freelancer_response: job_applications.freelancer_response,
        recruiter_id: jobs.recruiter_id,
        location: jobs.location,
        event_date: jobs.event_date,
        rate: jobs.rate,
        company_name: jobs.company,
        job_is_freelancer_posted: jobs.is_freelancer_posted,
        job_posted_by_user_id: jobs.posted_by_user_id,
        rating_id: sql<number>`(SELECT id FROM ratings WHERE ratings.job_application_id = ${job_applications.id} LIMIT 1)`,
        rating: sql<number>`(SELECT rating FROM ratings WHERE ratings.job_application_id = ${job_applications.id} LIMIT 1)`,
        review: sql<string>`(SELECT review FROM ratings WHERE ratings.job_application_id = ${job_applications.id} LIMIT 1)`,
        has_requested_rating: sql<boolean>`EXISTS(SELECT 1 FROM rating_requests WHERE rating_requests.job_application_id = ${job_applications.id} AND rating_requests.freelancer_id = ${freelancerId})`,
        earnings_entry_id: job_applications.earnings_entry_id,
      })
      .from(job_applications)
      .innerJoin(jobs, eq(jobs.id, job_applications.job_id))
      .where(
        and(
          eq(job_applications.freelancer_id, freelancerId),
          eq(job_applications.freelancer_deleted, false)
        )
      )
      .orderBy(desc(job_applications.applied_at));
    return result as unknown as JobApplication[];
  }

  async linkJobApplicationEarning(appId: number, earningsEntryId: number | null): Promise<void> {
    await db
      .update(job_applications)
      .set({ earnings_entry_id: earningsEntryId })
      .where(eq(job_applications.id, appId));
  }

  async getJobApplications(jobId: number): Promise<JobApplication[]> {
    const result = await db
      .select({
        id: job_applications.id,
        job_id: job_applications.job_id,
        freelancer_id: job_applications.freelancer_id,
        status: job_applications.status,
        cover_letter: job_applications.cover_letter,
        rejection_message: job_applications.rejection_message,
        applied_at: job_applications.applied_at,
        updated_at: job_applications.updated_at,
        freelancer_deleted: job_applications.freelancer_deleted,
        recruiter_deleted: job_applications.recruiter_deleted,
        job_title: jobs.title,
        job_company: jobs.company,
        invitation_message: job_applications.invitation_message,
        freelancer_response: job_applications.freelancer_response,
        rating_id: sql<number>`(SELECT id FROM ratings WHERE ratings.job_application_id = ${job_applications.id} LIMIT 1)`,
        rating: sql<number>`(SELECT rating FROM ratings WHERE ratings.job_application_id = ${job_applications.id} LIMIT 1)`,
        review: sql<string>`(SELECT review FROM ratings WHERE ratings.job_application_id = ${job_applications.id} LIMIT 1)`,
      })
      .from(job_applications)
      .innerJoin(jobs, eq(jobs.id, job_applications.job_id))
      .where(
        and(eq(job_applications.job_id, jobId), eq(job_applications.recruiter_deleted, false))
      );
    return result as unknown as JobApplication[];
  }

  async getJobApplicationsByFreelancer(freelancerId: number): Promise<JobApplication[]> {
    return await db
      .select()
      .from(job_applications)
      .where(
        and(
          eq(job_applications.freelancer_id, freelancerId),
          eq(job_applications.freelancer_deleted, false)
        )
      );
  }

  // Soft delete methods for applications
  async softDeleteApplication(
    applicationId: number,
    userRole: "freelancer" | "recruiter"
  ): Promise<void> {
    const fieldToUpdate = userRole === "freelancer" ? "freelancer_deleted" : "recruiter_deleted";
    await db
      .update(job_applications)
      .set({ [fieldToUpdate]: true, updated_at: new Date() })
      .where(eq(job_applications.id, applicationId));

    // Clear cached application lists
    cache.clear();
  }

  async getRecruiterApplications(recruiterId: number): Promise<JobApplication[]> {
    return this.getRecruiterApplicationsInternal(recruiterId, false);
  }

  // Applications the recruiter has hidden (soft-deleted from their view) that
  // still belong to a live (active) job — surfaced under the "Hidden" filter.
  async getRecruiterHiddenApplications(recruiterId: number): Promise<JobApplication[]> {
    return this.getRecruiterApplicationsInternal(recruiterId, true);
  }

  private async getRecruiterApplicationsInternal(
    recruiterId: number,
    onlyHidden: boolean
  ): Promise<JobApplication[]> {
    const conditions = [
      eq(jobs.recruiter_id, recruiterId),
      eq(job_applications.freelancer_deleted, false),
    ];

    if (onlyHidden) {
      // Hidden applications belonging to live (active) jobs only
      conditions.push(eq(job_applications.recruiter_deleted, true));
      conditions.push(eq(jobs.is_published, true));
    } else {
      conditions.push(eq(job_applications.recruiter_deleted, false));
    }

    const result = await db
      .select({
        id: job_applications.id,
        job_id: job_applications.job_id,
        freelancer_id: job_applications.freelancer_id,
        status: job_applications.status,
        cover_letter: job_applications.cover_letter,
        rejection_message: job_applications.rejection_message,
        applied_at: job_applications.applied_at,
        updated_at: job_applications.updated_at,
        freelancer_deleted: job_applications.freelancer_deleted,
        recruiter_deleted: job_applications.recruiter_deleted,
        recruiter_id: jobs.recruiter_id,
        job_title: jobs.title,
        job_company: jobs.company,
        invitation_message: job_applications.invitation_message,
        freelancer_response: job_applications.freelancer_response,
        freelancer_profile: {
          id: freelancer_profiles.id,
          user_id: freelancer_profiles.user_id,
          first_name: freelancer_profiles.first_name,
          last_name: freelancer_profiles.last_name,
          title: freelancer_profiles.title,
          superpower: freelancer_profiles.superpower,
          bio: freelancer_profiles.bio,
          location: freelancer_profiles.location,
          country: freelancer_profiles.country,
          experience_years: freelancer_profiles.experience_years,
          skills: freelancer_profiles.skills,
          linkedin_url: freelancer_profiles.linkedin_url,
          website_url: freelancer_profiles.website_url,
          availability_status: freelancer_profiles.availability_status,
          profile_photo_url: freelancer_profiles.profile_photo_url,
        },
        rating_id: sql<number>`(SELECT id FROM ratings WHERE ratings.job_application_id = ${job_applications.id} AND ratings.recruiter_id = ${recruiterId} LIMIT 1)`,
        rating: sql<number>`(SELECT rating FROM ratings WHERE ratings.job_application_id = ${job_applications.id} AND ratings.recruiter_id = ${recruiterId} LIMIT 1)`,
        review: sql<string>`(SELECT review FROM ratings WHERE ratings.job_application_id = ${job_applications.id} AND ratings.recruiter_id = ${recruiterId} LIMIT 1)`,
      })
      .from(job_applications)
      .innerJoin(jobs, eq(jobs.id, job_applications.job_id))
      .leftJoin(
        freelancer_profiles,
        eq(freelancer_profiles.user_id, job_applications.freelancer_id)
      )
      .where(and(...conditions))
      .orderBy(desc(job_applications.applied_at));
    return result as unknown as JobApplication[];
  }

  async getJobApplicationById(applicationId: number): Promise<JobApplication | undefined> {
    const result = await db
      .select()
      .from(job_applications)
      .where(eq(job_applications.id, applicationId))
      .limit(1);
    return result[0];
  }

  async updateApplicationStatus(
    applicationId: number,
    status: "applied" | "reviewed" | "shortlisted" | "rejected" | "hired" | "invited" | "declined",
    rejectionMessage?: string
  ): Promise<JobApplication> {
    const updateData: any = {
      status: status,
      updated_at: sql`now()`,
    };

    if (status === "rejected" && rejectionMessage) {
      updateData.rejection_message = rejectionMessage;
    }

    // If hiring, un-delete from freelancer's view so they can see they were hired
    if (status === "hired") {
      updateData.freelancer_deleted = false;
    }

    const result = await db
      .update(job_applications)
      .set(updateData)
      .where(eq(job_applications.id, applicationId))
      .returning();

    // Clear cached application lists so refetches get fresh data
    cache.clearPattern("freelancer-applications-");
    cache.clearPattern("recruiter-applications-");

    return result[0];
  }

  async updateInvitationResponse(
    applicationId: number,
    status: "applied" | "declined",
    responseMessage?: string
  ): Promise<JobApplication> {
    const updateData: any = {
      status: status,
      updated_at: sql`now()`,
    };

    if (status === "declined" && responseMessage) {
      updateData.freelancer_response = responseMessage;
    }

    const result = await db
      .update(job_applications)
      .set(updateData)
      .where(eq(job_applications.id, applicationId))
      .returning();

    // Clear cache
    cache.clearPattern("freelancer-applications-");
    cache.clearPattern("recruiter-applications-");

    return result[0];
  }

  // Messaging methods
  async getOrCreateConversation(
    userOneId: number,
    userTwoId: number,
    kind: ConversationKind = "direct"
  ): Promise<Conversation> {
    // Find existing conversation (including soft-deleted ones) of this kind:
    // a pair can have one ordinary conversation and one support thread
    const existing = await db
      .select()
      .from(conversations)
      .where(
        and(
          or(
            and(
              eq(conversations.participant_one_id, userOneId),
              eq(conversations.participant_two_id, userTwoId)
            ),
            and(
              eq(conversations.participant_one_id, userTwoId),
              eq(conversations.participant_two_id, userOneId)
            )
          ),
          kind === "support" ? eq(conversations.kind, "support") : isNull(conversations.kind)
        )
      )
      .limit(1);

    if (existing[0]) {
      // If conversation exists, restore it for the initiating user (userOneId)
      // Keep the deletion timestamp to hide old messages - only clear the flag
      let needsRestore = false;
      const updates: any = { updated_at: sql`now()` };

      if (existing[0].participant_one_id === userOneId && existing[0].participant_one_deleted) {
        updates.participant_one_deleted = false;
        // Keep participant_one_deleted_at intact to filter old messages
        needsRestore = true;
      } else if (
        existing[0].participant_two_id === userOneId &&
        existing[0].participant_two_deleted
      ) {
        updates.participant_two_deleted = false;
        // Keep participant_two_deleted_at intact to filter old messages
        needsRestore = true;
      }

      if (needsRestore) {
        await db.update(conversations).set(updates).where(eq(conversations.id, existing[0].id));

        // Update local object to reflect changes
        Object.assign(existing[0], updates);

        // Clear targeted caches for both participants
        cache.clearPattern(`conversations-${userOneId}`);
        cache.clearPattern(`conversations-${userTwoId}`);
        cache.clearPattern(`unread-messages-${userOneId}`);
        cache.clearPattern(`unread-messages-${userTwoId}`);
      }

      return existing[0];
    }

    // Create new conversation
    const result = await db
      .insert(conversations)
      .values({
        participant_one_id: userOneId,
        participant_two_id: userTwoId,
        kind: kind === "support" ? "support" : null,
      })
      .returning();

    // Clear caches for both participants
    cache.clearPattern(`conversations-${userOneId}`);
    cache.clearPattern(`conversations-${userTwoId}`);

    return result[0];
  }

  async getConversationsByUserId(
    userId: number,
    opts: { kind?: "support" } = {}
  ): Promise<Array<Conversation & { otherUser: MessagingUser }>> {
    const result = await db
      .select({
        id: conversations.id,
        participant_one_id: conversations.participant_one_id,
        participant_two_id: conversations.participant_two_id,
        participant_one_deleted: conversations.participant_one_deleted,
        participant_two_deleted: conversations.participant_two_deleted,
        participant_one_deleted_at: conversations.participant_one_deleted_at,
        participant_two_deleted_at: conversations.participant_two_deleted_at,
        last_message_at: conversations.last_message_at,
        created_at: conversations.created_at,
        kind: conversations.kind,
        otherUserId: sql<number>`CASE
        WHEN ${conversations.participant_one_id} = ${userId} THEN ${conversations.participant_two_id}
        ELSE ${conversations.participant_one_id}
      END`,
        otherUserEmail: users.email,
        otherUserRole: users.role,
        otherUserDeleted: users.deleted_at,
        otherUserPhoto: users.profile_photo_url,
        // Profile data for freelancers
        freelancerFirstName: freelancer_profiles.first_name,
        freelancerLastName: freelancer_profiles.last_name,
        freelancerProfilePhoto: freelancer_profiles.profile_photo_url,
        freelancerTitle: freelancer_profiles.title,
        // Profile data for recruiters
        recruiterCompanyName: recruiter_profiles.company_name,
        // Last message preview
        lastMessagePreview: sql<string | null>`(
          SELECT content FROM messages
          WHERE messages.conversation_id = ${conversations.id}
          ORDER BY messages.created_at DESC
          LIMIT 1
        )`,
        // Unread count (messages from the other user that are unread)
        unreadCount: sql<number>`(
          SELECT COUNT(*) FROM messages
          WHERE messages.conversation_id = ${conversations.id}
          AND messages.sender_id != ${userId}
          AND messages.is_read = false
        )`,
      })
      .from(conversations)
      .leftJoin(
        users,
        sql`${users.id} = CASE
        WHEN ${conversations.participant_one_id} = ${userId} THEN ${conversations.participant_two_id}
        ELSE ${conversations.participant_one_id}
      END`
      )
      .leftJoin(
        freelancer_profiles,
        eq(
          freelancer_profiles.user_id,
          sql`CASE
        WHEN ${conversations.participant_one_id} = ${userId} THEN ${conversations.participant_two_id}
        ELSE ${conversations.participant_one_id}
      END`
        )
      )
      .leftJoin(
        recruiter_profiles,
        eq(
          recruiter_profiles.user_id,
          sql`CASE
        WHEN ${conversations.participant_one_id} = ${userId} THEN ${conversations.participant_two_id}
        ELSE ${conversations.participant_one_id}
      END`
        )
      )
      .where(
        and(
          or(
            eq(conversations.participant_one_id, userId),
            eq(conversations.participant_two_id, userId)
          ),
          // Only show if this user hasn't deleted it (ignore the other participant's status)
          or(
            and(
              eq(conversations.participant_one_id, userId),
              eq(conversations.participant_one_deleted, false)
            ),
            and(
              eq(conversations.participant_two_id, userId),
              eq(conversations.participant_two_deleted, false)
            )
          ),
          opts.kind === "support" ? eq(conversations.kind, "support") : undefined
        )
      )
      .orderBy(desc(conversations.last_message_at));

    return result.map((row) => ({
      id: row.id,
      participant_one_id: row.participant_one_id,
      participant_two_id: row.participant_two_id,
      participant_one_deleted: row.participant_one_deleted,
      participant_two_deleted: row.participant_two_deleted,
      participant_one_deleted_at: row.participant_one_deleted_at,
      participant_two_deleted_at: row.participant_two_deleted_at,
      last_message_at: row.last_message_at,
      created_at: row.created_at,
      kind: row.kind ?? null,
      otherUser: {
        id: row.otherUserId,
        email: row.otherUserEmail || "",
        role: (row.otherUserRole as "freelancer" | "recruiter" | "admin") || "freelancer",
        password: "",
        first_name: row.freelancerFirstName,
        last_name: row.freelancerLastName,
        company_name: row.recruiterCompanyName,
        email_verified: false,
        email_verification_token: null,
        email_verification_expires: null,
        password_reset_token: null,
        password_reset_expires: null,
        auth_provider: "email" as const,
        google_id: null,
        facebook_id: null,
        linkedin_id: null,
        profile_photo_url: row.freelancerProfilePhoto ?? row.otherUserPhoto ?? null,
        title: row.freelancerTitle ?? null,
        last_login_method: null,
        last_login_at: null,
        deleted_at: row.otherUserDeleted,
        status: "pending",
        welcome_email_sent: false,
        marketing_emails_opt_out: false,
        unsubscribe_token: null,
        job_alerts_opt_out: null,
        last_job_alert_sent_at: null,
        job_alert_frequency_preference: "instant" as const,
        created_via: null,
        posting_suspended_at: null,
        stripe_customer_id: null,
        stripe_subscription_id: null,
        subscription_tier: null,
        subscription_expires_at: null,
        stripe_identity_session_id: null,
        id_verified: false,
        created_at: new Date(),
        updated_at: new Date(),
      },
      last_message_preview: row.lastMessagePreview ?? null,
      unread_count: Number(row.unreadCount) || 0,
    }));
  }

  async sendMessage(message: InsertMessage): Promise<Message> {
    // Use transaction to ensure atomic operations:
    // 1. Insert message
    // 2. Update conversation last_message_at
    // 3. Restore soft-deleted conversation ONLY for the sender
    const result = await db.transaction(async (tx) => {
      // Insert the message
      const result = await tx.insert(messages).values(message).returning();

      // Get conversation to determine sender's position
      const conversation = await tx
        .select()
        .from(conversations)
        .where(eq(conversations.id, message.conversation_id))
        .limit(1);

      if (conversation[0] && message.sender_id) {
        const updates: any = { last_message_at: new Date() };

        // Restore the SENDER's deleted flag
        if (conversation[0].participant_one_id === message.sender_id) {
          updates.participant_one_deleted = false;
        } else if (conversation[0].participant_two_id === message.sender_id) {
          updates.participant_two_deleted = false;
        }

        // Also restore the RECEIVER's deleted flag so they can see the new message
        // This ensures that when a message is sent, both participants can see the conversation
        const receiverId =
          conversation[0].participant_one_id === message.sender_id
            ? conversation[0].participant_two_id
            : conversation[0].participant_one_id;

        if (
          conversation[0].participant_one_id === receiverId &&
          conversation[0].participant_one_deleted
        ) {
          updates.participant_one_deleted = false;
        } else if (
          conversation[0].participant_two_id === receiverId &&
          conversation[0].participant_two_deleted
        ) {
          updates.participant_two_deleted = false;
        }

        await tx
          .update(conversations)
          .set(updates)
          .where(eq(conversations.id, message.conversation_id));

        console.log(
          `✅ Conversation ${message.conversation_id} restored for sender ${message.sender_id} and receiver ${receiverId}`,
          updates
        );
      }

      return result[0];
    });

    // Clear caches immediately after message is sent
    // Get conversation to find both participants
    const conversation = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, message.conversation_id))
      .limit(1);

    if (conversation.length > 0) {
      const conv = conversation[0];
      // Clear message cache for this conversation
      cache.clearPattern(`conversation_messages:${message.conversation_id}`);
      // Clear conversations cache for both participants using clearPattern
      cache.clearPattern(`conversations-${conv.participant_one_id}`);
      cache.clearPattern(`conversations-${conv.participant_two_id}`);
      cache.clearPattern(`unread-messages-${conv.participant_one_id}`);
      cache.clearPattern(`unread-messages-${conv.participant_two_id}`);

      console.log(
        `✅ Cache cleared for conversation ${message.conversation_id} and users ${conv.participant_one_id}, ${conv.participant_two_id}`
      );
    }

    return result;
  }

  async getConversationMessages(
    conversationId: number
  ): Promise<Array<Message & { sender: MessagingUser; attachments?: MessageAttachment[] }>> {
    const result = await db
      .select({
        id: messages.id,
        conversation_id: messages.conversation_id,
        sender_id: messages.sender_id,
        content: messages.content,
        is_read: messages.is_read,
        is_system_message: messages.is_system_message,
        created_at: messages.created_at,
        senderEmail: users.email,
        senderRole: users.role,
      })
      .from(messages)
      .leftJoin(users, eq(messages.sender_id, users.id))
      .where(eq(messages.conversation_id, conversationId))
      .orderBy(messages.created_at);

    // Load attachments for each message
    const messagesWithAttachments = await Promise.all(
      result.map(async (row) => {
        const attachments = await this.getMessageAttachments(row.id);
        return {
          id: row.id,
          conversation_id: row.conversation_id,
          sender_id: row.sender_id,
          content: row.content,
          is_read: row.is_read,
          is_system_message: row.is_system_message,
          created_at: row.created_at,
          sender: {
            id: row.sender_id || 0, // Use 0 for system messages with null sender_id
            email: row.senderEmail || "",
            role: row.senderRole || ("freelancer" as const),
            password: "",
            first_name: null,
            last_name: null,
            email_verified: false,
            email_verification_token: null,
            email_verification_expires: null,
            password_reset_token: null,
            password_reset_expires: null,
            auth_provider: "email" as const,
            google_id: null,
            facebook_id: null,
            linkedin_id: null,
            profile_photo_url: null,
            last_login_method: null,
            last_login_at: null,
            deleted_at: null,
            status: "pending",
            welcome_email_sent: false,
            marketing_emails_opt_out: false,
            unsubscribe_token: null,
            job_alerts_opt_out: null,
            last_job_alert_sent_at: null,
            job_alert_frequency_preference: "instant" as const,
            created_via: null,
            posting_suspended_at: null,
            stripe_customer_id: null,
            stripe_subscription_id: null,
            subscription_tier: null,
            subscription_expires_at: null,
            stripe_identity_session_id: null,
            id_verified: false,
            created_at: new Date(),
            updated_at: new Date(),
          },
          attachments: attachments.length > 0 ? attachments : undefined,
        };
      })
    );

    return messagesWithAttachments;
  }

  async getConversationMessagesForUser(
    conversationId: number,
    userId: number
  ): Promise<Array<Message & { sender: MessagingUser; attachments?: MessageAttachment[] }>> {
    // First, get the conversation to check if user deleted it and when
    const conversation = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);

    let deletedAt: Date | null = null;
    if (conversation[0]) {
      // Determine which participant is viewing and get their deletion timestamp
      if (conversation[0].participant_one_id === userId) {
        deletedAt = conversation[0].participant_one_deleted_at;
      } else if (conversation[0].participant_two_id === userId) {
        deletedAt = conversation[0].participant_two_deleted_at;
      }
    }

    // Build the where conditions
    const whereConditions = [
      eq(messages.conversation_id, conversationId),
      isNull(message_user_states.id), // Exclude messages individually deleted by this user
    ];

    // If user deleted the conversation, only show messages created AFTER that deletion
    if (deletedAt) {
      whereConditions.push(gt(messages.created_at, deletedAt));
    }

    const result = await db
      .select({
        id: messages.id,
        conversation_id: messages.conversation_id,
        sender_id: messages.sender_id,
        content: messages.content,
        is_read: messages.is_read,
        is_system_message: messages.is_system_message,
        created_at: messages.created_at,
        senderEmail: users.email,
        senderRole: users.role,
      })
      .from(messages)
      .leftJoin(users, eq(messages.sender_id, users.id))
      .leftJoin(
        message_user_states,
        and(
          eq(message_user_states.message_id, messages.id),
          eq(message_user_states.user_id, userId)
        )
      )
      .where(and(...whereConditions))
      .orderBy(messages.created_at);

    // Load attachments for each message
    const messagesWithAttachments = await Promise.all(
      result.map(async (row) => {
        const attachments = await this.getMessageAttachments(row.id);
        return {
          id: row.id,
          conversation_id: row.conversation_id,
          sender_id: row.sender_id,
          content: row.content,
          is_read: row.is_read,
          is_system_message: row.is_system_message,
          created_at: row.created_at,
          sender: {
            id: row.sender_id || 0, // Use 0 for system messages with null sender_id
            email: row.senderEmail || "",
            role: (row.senderRole as "freelancer" | "recruiter" | "admin") || "freelancer",
            password: "",
            first_name: null,
            last_name: null,
            email_verified: false,
            email_verification_token: null,
            email_verification_expires: null,
            password_reset_token: null,
            password_reset_expires: null,
            auth_provider: "email" as const,
            google_id: null,
            facebook_id: null,
            linkedin_id: null,
            profile_photo_url: null,
            last_login_method: null,
            last_login_at: null,
            deleted_at: null,
            status: "pending",
            welcome_email_sent: false,
            marketing_emails_opt_out: false,
            unsubscribe_token: null,
            job_alerts_opt_out: null,
            last_job_alert_sent_at: null,
            job_alert_frequency_preference: "instant" as const,
            created_via: null,
            posting_suspended_at: null,
            stripe_customer_id: null,
            stripe_subscription_id: null,
            subscription_tier: null,
            subscription_expires_at: null,
            stripe_identity_session_id: null,
            id_verified: false,
            created_at: new Date(),
            updated_at: new Date(),
          },
          attachments: attachments.length > 0 ? attachments : undefined,
        };
      })
    );

    return messagesWithAttachments;
  }

  // Soft delete methods for messages
  async markMessageDeletedForUser(messageId: number, userId: number): Promise<void> {
    await db.insert(message_user_states).values({
      message_id: messageId,
      user_id: userId,
    });

    // Clear cached message lists
    cache.clear();
  }

  async deleteConversation(conversationId: number, userId: number): Promise<void> {
    // Get the conversation to determine which participant is deleting
    const conversation = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);

    if (!conversation[0]) {
      throw new Error("Conversation not found");
    }

    const now = new Date();

    // Determine which field to update based on the user
    // Set both the boolean flag AND the timestamp
    if (conversation[0].participant_one_id === userId) {
      await db
        .update(conversations)
        .set({
          participant_one_deleted: true,
          participant_one_deleted_at: now,
        })
        .where(eq(conversations.id, conversationId));
    } else if (conversation[0].participant_two_id === userId) {
      await db
        .update(conversations)
        .set({
          participant_two_deleted: true,
          participant_two_deleted_at: now,
        })
        .where(eq(conversations.id, conversationId));
    }

    // Clear cached conversation lists
    cache.clear();
  }

  async markMessagesAsRead(conversationId: number, userId: number): Promise<void> {
    await db
      .update(messages)
      .set({ is_read: true })
      .where(
        and(
          eq(messages.conversation_id, conversationId),
          sql`${messages.sender_id} != ${userId}` // Don't mark own messages as read
        )
      );
  }

  // Message attachment methods
  async createMessageAttachment(attachment: InsertMessageAttachment): Promise<MessageAttachment> {
    const attachmentData = {
      ...attachment,
      scan_status: attachment.scan_status as "pending" | "safe" | "unsafe" | "error" | null,
      moderation_status: attachment.moderation_status as
        | "pending"
        | "approved"
        | "rejected"
        | "error"
        | null,
    };
    const result = await db.insert(message_attachments).values([attachmentData]).returning();
    return result[0];
  }

  async getMessageAttachments(messageId: number): Promise<MessageAttachment[]> {
    const result = await db
      .select()
      .from(message_attachments)
      .where(eq(message_attachments.message_id, messageId))
      .orderBy(message_attachments.created_at);
    return result;
  }

  async getAttachmentById(attachmentId: number): Promise<MessageAttachment | undefined> {
    const result = await db
      .select()
      .from(message_attachments)
      .where(eq(message_attachments.id, attachmentId))
      .limit(1);
    return result[0];
  }

  async getMessageById(messageId: number): Promise<Message | undefined> {
    const result = await db.select().from(messages).where(eq(messages.id, messageId)).limit(1);
    return result[0];
  }

  async getMessageAttachmentById(attachmentId: number): Promise<MessageAttachment | undefined> {
    return this.getAttachmentById(attachmentId);
  }

  async getUnreadMessageCount(userId: number): Promise<number> {
    const userConversations = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        or(
          eq(conversations.participant_one_id, userId),
          eq(conversations.participant_two_id, userId)
        )
      );

    if (userConversations.length === 0) return 0;

    const conversationIds = userConversations.map((c) => c.id);

    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(messages)
      .where(
        and(
          inArray(messages.conversation_id, conversationIds),
          eq(messages.is_read, false),
          sql`${messages.sender_id} != ${userId}`
        )
      );

    return Number(result[0]?.count || 0);
  }

  async createNotification(notification: InsertNotification): Promise<Notification> {
    const result = await db
      .insert(notifications)
      .values([
        {
          ...notification,
          type: notification.type as
            | "application_update"
            | "new_message"
            | "job_update"
            | "profile_view"
            | "system",
          priority: notification.priority as
            | "low"
            | "normal"
            | "high"
            | "urgent"
            | null
            | undefined,
        },
      ])
      .returning();

    // Broadcast real-time notification to the user
    const newNotification = result[0];
    if (notification.user_id) {
      // Broadcast asynchronously (non-blocking)
      setImmediate(async () => {
        try {
          const { wsService } = await import("./api/websocket/websocketService");

          // Send new_notification event
          wsService.broadcastNotification(notification.user_id!, newNotification);

          // Also send updated badge counts
          const counts = await this.getCategoryUnreadCounts(notification.user_id!);
          wsService.broadcastBadgeCounts(notification.user_id!, counts);
        } catch (error) {
          console.error("Failed to broadcast notification via WebSocket:", error);
          // Don't fail the notification creation if WebSocket broadcast fails
        }
      });
    }

    return newNotification;
  }

  async getNotification(notificationId: number): Promise<Notification | undefined> {
    const result = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, notificationId))
      .limit(1);
    return result[0];
  }

  async getUserNotifications(userId: number, limit: number = 50): Promise<Notification[]> {
    const result = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.user_id, userId),
          or(isNull(notifications.expires_at), sql`${notifications.expires_at} > NOW()`)
        )
      )
      .orderBy(desc(notifications.created_at))
      .limit(limit);

    return result;
  }

  async getUnreadNotificationCount(userId: number): Promise<number> {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(
        and(
          eq(notifications.user_id, userId),
          eq(notifications.is_read, false),
          or(isNull(notifications.expires_at), sql`${notifications.expires_at} > NOW()`)
        )
      );
    return Number(result[0]?.count || 0);
  }

  async getCategoryUnreadCounts(userId: number): Promise<{
    messages: number;
    applications: number;
    jobs: number;
    ratings: number;
    feedback: number;
    contact_messages: number;
    total: number;
  }> {
    const user = await this.getUser(userId);
    const isRecruiter = user?.role === "recruiter";
    const unreadExpiry = or(
      isNull(notifications.expires_at),
      sql`${notifications.expires_at} > NOW()`
    );
    const baseUnread = and(
      eq(notifications.user_id, userId),
      eq(notifications.is_read, false),
      unreadExpiry
    );

    // Recruiters: application tab = job_update on applications. Freelancers: application_update only.
    // Applications for closed jobs are removed from the Applications tab, so their
    // alerts must not be counted in the Applications badge either.
    const applicationNotForClosedJob = sql`NOT EXISTS (
      SELECT 1 FROM job_applications ja
      JOIN jobs j ON j.id = ja.job_id
      WHERE ja.id = ${notifications.related_entity_id} AND j.status = 'closed'
    )`;
    const applicationsWhere = isRecruiter
      ? and(
          baseUnread,
          eq(notifications.type, "job_update"),
          eq(notifications.related_entity_type, "application"),
          applicationNotForClosedJob
        )
      : and(baseUnread, eq(notifications.type, "application_update"));

    // Recruiters: jobs tab excludes application alerts (those live on Applications tab).
    const jobsWhere = isRecruiter
      ? and(
          baseUnread,
          eq(notifications.type, "job_update"),
          or(
            isNull(notifications.related_entity_type),
            ne(notifications.related_entity_type, "application")
          )
        )
      : and(baseUnread, eq(notifications.type, "job_update"));

    const [
      messagesResult,
      applicationsResult,
      jobsResult,
      ratingsResult,
      feedbackResult,
      contactResult,
    ] = await Promise.all([
      // Messages count
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(
          and(
            eq(notifications.user_id, userId),
            eq(notifications.is_read, false),
            eq(notifications.type, "new_message"),
            or(isNull(notifications.expires_at), sql`${notifications.expires_at} > NOW()`)
          )
        ),

      // Applications count
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(applicationsWhere),

      // Jobs count
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(jobsWhere),

      // Ratings count
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(
          and(
            eq(notifications.user_id, userId),
            eq(notifications.is_read, false),
            inArray(notifications.type, ["rating_received", "rating_request"]),
            or(isNull(notifications.expires_at), sql`${notifications.expires_at} > NOW()`)
          )
        ),

      // Feedback count
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(
          and(
            eq(notifications.user_id, userId),
            eq(notifications.is_read, false),
            eq(notifications.type, "feedback"),
            or(isNull(notifications.expires_at), sql`${notifications.expires_at} > NOW()`)
          )
        ),

      // Contact message count
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(
          and(
            eq(notifications.user_id, userId),
            eq(notifications.is_read, false),
            eq(notifications.type, "contact_message"),
            or(isNull(notifications.expires_at), sql`${notifications.expires_at} > NOW()`)
          )
        ),
    ]);

    const messages = messagesResult[0]?.count || 0;
    const applications = applicationsResult[0]?.count || 0;
    const jobs = jobsResult[0]?.count || 0;
    const ratings = ratingsResult[0]?.count || 0;
    const feedback = feedbackResult[0]?.count || 0;
    const contact_messages = contactResult[0]?.count || 0;
    const total = messages + applications + jobs + ratings + feedback + contact_messages;

    return {
      messages,
      applications,
      jobs,
      ratings,
      feedback,
      contact_messages,
      total,
    };
  }

  async markNotificationAsRead(notificationId: number): Promise<void> {
    await db
      .update(notifications)
      .set({ is_read: true })
      .where(eq(notifications.id, notificationId));
  }

  async markAllNotificationsAsRead(userId: number): Promise<void> {
    await db
      .update(notifications)
      .set({ is_read: true })
      .where(and(eq(notifications.user_id, userId), eq(notifications.is_read, false)));
  }

  async markCategoryNotificationsAsRead(
    userId: number,
    category: "messages" | "applications" | "jobs" | "ratings" | "feedback" | "contact_messages"
  ): Promise<void> {
    const user = await this.getUser(userId);
    const isRecruiter = user?.role === "recruiter";
    const baseUnread = and(eq(notifications.user_id, userId), eq(notifications.is_read, false));

    let notificationTypes: string[] = [];

    switch (category) {
      case "messages":
        notificationTypes = ["new_message"];
        break;
      case "applications": {
        const applicationsWhere = isRecruiter
          ? and(
              baseUnread,
              eq(notifications.type, "job_update"),
              eq(notifications.related_entity_type, "application")
            )
          : and(baseUnread, eq(notifications.type, "application_update"));
        await db.update(notifications).set({ is_read: true }).where(applicationsWhere);
        return;
      }
      case "jobs": {
        const jobsWhere = isRecruiter
          ? and(
              baseUnread,
              eq(notifications.type, "job_update"),
              or(
                isNull(notifications.related_entity_type),
                ne(notifications.related_entity_type, "application")
              )
            )
          : and(baseUnread, eq(notifications.type, "job_update"));
        await db.update(notifications).set({ is_read: true }).where(jobsWhere);
        return;
      }
      case "ratings":
        notificationTypes = ["rating_received", "rating_request"];
        break;
      case "feedback":
        notificationTypes = ["feedback"];
        break;
      case "contact_messages":
        notificationTypes = ["contact_message"];
        break;
    }

    if (notificationTypes.length === 0) return;

    await db
      .update(notifications)
      .set({ is_read: true })
      .where(
        and(
          eq(notifications.user_id, userId),
          eq(notifications.is_read, false),
          or(...notificationTypes.map((type) => eq(notifications.type, type as any)))
        )
      );
  }

  async deleteNotification(notificationId: number): Promise<void> {
    await db.delete(notifications).where(eq(notifications.id, notificationId));

    // Clear cached notification lists
    cache.clear();
  }

  async deleteExpiredNotifications(): Promise<void> {
    await db
      .delete(notifications)
      .where(
        and(sql`${notifications.expires_at} IS NOT NULL`, sql`${notifications.expires_at} < NOW()`)
      );
  }

  async deleteUserAccount(userId: number): Promise<void> {
    try {
      // Start a transaction to ensure all operations succeed or all fail
      await db.transaction(async (tx) => {
        // 1. Get user info before soft deletion
        const user = await tx.select().from(users).where(eq(users.id, userId)).limit(1);
        if (!user.length) {
          throw new Error("User not found");
        }

        // 2. Get all conversations where this user is a participant
        const userConversations = await tx
          .select()
          .from(conversations)
          .where(
            or(
              eq(conversations.participant_one_id, userId),
              eq(conversations.participant_two_id, userId)
            )
          );

        // 3. Add system message to each conversation indicating account deletion
        for (const conversation of userConversations) {
          await tx.insert(messages).values({
            conversation_id: conversation.id,
            sender_id: null, // null for system messages
            content: "Account Deleted",
            is_read: false,
            is_system_message: true,
          });

          // Update conversation's last_message_at timestamp
          await tx
            .update(conversations)
            .set({ last_message_at: new Date() })
            .where(eq(conversations.id, conversation.id));
        }

        // 4. Soft delete user profiles (keep data but mark as deleted)
        await tx.delete(freelancer_profiles).where(eq(freelancer_profiles.user_id, userId));

        await tx.delete(recruiter_profiles).where(eq(recruiter_profiles.user_id, userId));

        // 5. Delete job applications by this user (hard delete as these become invalid)
        await tx.delete(job_applications).where(eq(job_applications.freelancer_id, userId));

        // 6. Delete jobs posted by this user (hard delete as these become invalid)
        await tx.delete(jobs).where(eq(jobs.recruiter_id, userId));

        // 7. Delete notifications for this user (hard delete as they're no longer needed)
        await tx.delete(notifications).where(eq(notifications.user_id, userId));

        // 8. Delete CV parsed data (not covered by FK cascade on soft delete)
        await tx.delete(cv_parsed_data).where(eq(cv_parsed_data.user_id, userId));

        // 8b. Safety records (privacy notice §3.7/§8): reports this person MADE
        // lose the reporter's identity but remain; reports ABOUT them remain as
        // they are; blocks either way are deleted with the account. Done here
        // because the account is soft-deleted, so FK cascades never fire.
        await tx
          .update(user_reports)
          .set({ reporter_id: null, updated_at: new Date() })
          .where(eq(user_reports.reporter_id, userId));
        await tx
          .delete(user_blocks)
          .where(or(eq(user_blocks.blocker_id, userId), eq(user_blocks.blocked_id, userId)));

        // 9. Soft delete the user record (mark as deleted instead of removing)
        await tx
          .update(users)
          .set({
            deleted_at: new Date(),
            email: `deleted_${userId}_${user[0].email}`,
            google_id: null,
            facebook_id: null,
            linkedin_id: null,
          })
          .where(eq(users.id, userId));

        // 10. Create system messages in all conversations where this user was a participant
        const allUserConversations = await tx
          .select()
          .from(conversations)
          .where(
            or(
              eq(conversations.participant_one_id, userId),
              eq(conversations.participant_two_id, userId)
            )
          );

        for (const conversation of allUserConversations) {
          await tx.insert(messages).values({
            conversation_id: conversation.id,
            sender_id: null, // System message
            content: "This user has deleted their account and can no longer receive messages.",
            is_read: false,
            is_system_message: true,
          });
        }
      });

      console.log(`Successfully soft-deleted user account for user ID: ${userId}`);
    } catch (error) {
      console.error("Error during account deletion:", error);
      throw new Error("Failed to delete user account. Please try again.");
    }
  }

  // Live attachments that should stop an account being hard-deleted: active or
  // paused job posts it owns, and bookings (either side) that aren't finished.
  async getAccountDeletionBlockers(
    userId: number
  ): Promise<{ activeJobs: number; openBookings: number }> {
    const [jobRow] = await db
      .select({ n: count() })
      .from(jobs)
      .where(and(eq(jobs.recruiter_id, userId), inArray(jobs.status as any, ["active", "paused"])));
    const [bookingRow] = await db
      .select({ n: count() })
      .from(bookings)
      .where(
        and(
          or(eq(bookings.employerId, userId), eq(bookings.freelancerId, userId)),
          notInArray(bookings.status as any, ["cancelled", "completed"])
        )
      );
    return {
      activeJobs: Number(jobRow?.n ?? 0),
      openBookings: Number(bookingRow?.n ?? 0),
    };
  }

  async adminHardDeleteUser(userId: number): Promise<void> {
    try {
      const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!userRows.length) throw new Error("User not found");
      // Explicitly delete cv_parsed_data first (defensive — don't rely solely on FK cascade)
      await db.delete(cv_parsed_data).where(eq(cv_parsed_data.user_id, userId));
      // Hard delete — remaining related rows cascade via FK constraints
      await db.delete(users).where(eq(users.id, userId));
      console.log(`Admin hard-deleted user ID: ${userId}`);
    } catch (error) {
      console.error("Admin hard delete error:", error);
      throw new Error("Failed to permanently delete account.");
    }
  }

  // User deletion helper methods
  async isUserDeleted(userId: number): Promise<boolean> {
    const user = await db
      .select({ deleted_at: users.deleted_at })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return user.length > 0 && user[0].deleted_at !== null;
  }

  async canSendMessageToUser(
    senderId: number,
    recipientId: number
  ): Promise<{ canSend: boolean; error?: string }> {
    // Check if recipient is deleted
    if (await this.isUserDeleted(recipientId)) {
      return {
        canSend: false,
        error: "This account has been deleted and can no longer receive messages.",
      };
    }

    // Check if sender is deleted (shouldn't happen if auth is working, but for safety)
    if (await this.isUserDeleted(senderId)) {
      return {
        canSend: false,
        error: "You cannot send messages from a deleted account.",
      };
    }

    // A block (either way) stops messages — except while the two have an
    // active booking, so call times and site details still get through.
    const { isBlockedEitherWay, activeBookingsBetween } = await import(
      "./api/services/safety.service"
    );
    if (await isBlockedEitherWay(senderId, recipientId)) {
      const active = await activeBookingsBetween(senderId, recipientId);
      if (!messagingAllowed({ blocked: true, activeBooking: active > 0 })) {
        return { canSend: false, error: "You can't message this person." };
      }
    }

    return { canSend: true };
  }

  // Rating management methods
  async createRating(rating: InsertRating): Promise<Rating> {
    const result = await db
      .insert(ratings)
      .values([rating as any])
      .returning();
    return result[0];
  }

  async createRatingWithNotification(
    rating: InsertRating,
    notification: InsertNotification
  ): Promise<Rating> {
    return await db.transaction(async (tx) => {
      // 1. Create the rating
      const ratingResult = await tx
        .insert(ratings)
        .values([rating as any])
        .returning();
      const newRating = ratingResult[0];

      // 2. Create the notification linked to the rating
      let metadataObj: any = {};
      try {
        if (notification.metadata) {
          metadataObj = JSON.parse(notification.metadata);
        }
      } catch (e) {
        console.warn("Failed to parse notification metadata", e);
      }

      // Inject rating_id
      metadataObj.rating_id = newRating.id;

      const notificationData = {
        ...notification,
        related_entity_id: newRating.id,
        metadata: JSON.stringify(metadataObj),
        type: notification.type as any,
        priority: notification.priority as any,
      };

      const notificationResult = await tx
        .insert(notifications)
        .values([notificationData])
        .returning();
      const newNotification = notificationResult[0];

      // 3. Broadcast notification (side effect, non-blocking)
      if (notification.user_id) {
        setImmediate(async () => {
          try {
            const { wsService } = await import("./api/websocket/websocketService");
            wsService.broadcastNotification(notification.user_id!, newNotification);
            const counts = await this.getCategoryUnreadCounts(notification.user_id!);
            wsService.broadcastBadgeCounts(notification.user_id!, counts);
          } catch (error) {
            console.error("Failed to broadcast notification via WebSocket:", error);
          }
        });
      }

      return newRating;
    });
  }

  async getRatingByJobApplication(jobApplicationId: number): Promise<Rating | undefined> {
    const result = await db
      .select()
      .from(ratings)
      .where(eq(ratings.job_application_id, jobApplicationId))
      .limit(1);
    return result[0];
  }

  async getRatingById(ratingId: number): Promise<Rating | undefined> {
    const result = await db.select().from(ratings).where(eq(ratings.id, ratingId)).limit(1);
    return result[0];
  }

  async getFreelancerRatings(
    freelancerId: number
  ): Promise<Array<Rating & { recruiter: PublicUserSummary; job_title?: string }>> {
    const result = await db
      .select({
        id: ratings.id,
        job_application_id: ratings.job_application_id,
        recruiter_id: ratings.recruiter_id,
        freelancer_id: ratings.freelancer_id,
        rating: ratings.rating,
        review: ratings.review,
        status: ratings.status,
        flag: ratings.flag,
        admin_notes: ratings.admin_notes,
        created_at: ratings.created_at,
        updated_at: ratings.updated_at,
        recruiter: {
          id: users.id,
          role: users.role,
          first_name: users.first_name,
          last_name: users.last_name,
        },
        job_title: jobs.title,
      })
      .from(ratings)
      .leftJoin(users, eq(ratings.recruiter_id, users.id))
      .leftJoin(job_applications, eq(ratings.job_application_id, job_applications.id))
      .leftJoin(jobs, eq(job_applications.job_id, jobs.id))
      .where(
        and(
          eq(ratings.freelancer_id, freelancerId),
          ne(ratings.status, "removed") // Filter out removed reviews
        )
      )
      .orderBy(desc(ratings.created_at));

    return result as Array<Rating & { recruiter: PublicUserSummary; job_title?: string }>;
  }

  async updateRating(ratingId: number, updates: Partial<Rating>): Promise<Rating | undefined> {
    const result = await db
      .update(ratings)
      .set({ ...updates, updated_at: new Date() })
      .where(eq(ratings.id, ratingId))
      .returning();
    return result[0];
  }

  async getAllRatings(filters?: {
    status?: string;
  }): Promise<Array<Rating & { recruiter: SafeUser; job_title?: string }>> {
    const conditions = [];
    if (filters?.status) {
      if (filters.status === "flagged") {
        conditions.push(or(eq(ratings.status, "flagged"), eq(ratings.flag, "reported")));
      } else {
        conditions.push(eq(ratings.status, filters.status as any));
      }
    }

    const result = await db
      .select({
        id: ratings.id,
        job_application_id: ratings.job_application_id,
        recruiter_id: ratings.recruiter_id,
        freelancer_id: ratings.freelancer_id,
        rating: ratings.rating,
        review: ratings.review,
        status: ratings.status,
        flag: ratings.flag,
        admin_notes: ratings.admin_notes,
        created_at: ratings.created_at,
        updated_at: ratings.updated_at,
        recruiter: {
          id: users.id,
          email: users.email,
          role: users.role,
          first_name: users.first_name,
          last_name: users.last_name,
          email_verified: users.email_verified,
          created_at: users.created_at,
          updated_at: users.updated_at,
          status: users.status,
        },
        job_title: jobs.title,
      })
      .from(ratings)
      .leftJoin(users, eq(ratings.recruiter_id, users.id))
      .leftJoin(job_applications, eq(ratings.job_application_id, job_applications.id))
      .leftJoin(jobs, eq(job_applications.job_id, jobs.id))
      .where(and(...conditions))
      .orderBy(desc(ratings.created_at));

    return result as any;
  }

  async getFreelancerAverageRating(
    freelancerId: number
  ): Promise<{ average: number; count: number }> {
    const result = await db
      .select({
        average: sql<number>`ROUND(AVG(${ratings.rating}), 1)`,
        count: sql<number>`count(*)::int`,
      })
      .from(ratings)
      // Direct (invited) ratings are testimonials: shown, but not averaged
      .where(
        and(
          eq(ratings.freelancer_id, freelancerId),
          isNotNull(ratings.job_application_id),
          ne(ratings.status, "removed")
        )
      );

    return {
      average: Number(result[0]?.average || 0),
      count: Number(result[0]?.count || 0),
    };
  }

  async canRecruiterRateFreelancer(
    recruiterId: number,
    freelancerId: number,
    jobApplicationId: number
  ): Promise<boolean> {
    // Check if this is a valid hired job application
    const application = await db
      .select()
      .from(job_applications)
      .leftJoin(jobs, eq(job_applications.job_id, jobs.id))
      .where(
        and(
          eq(job_applications.id, jobApplicationId),
          eq(job_applications.freelancer_id, freelancerId),
          eq(job_applications.status, "hired"),
          eq(jobs.recruiter_id, recruiterId)
        )
      )
      .limit(1);

    if (!application.length) return false;

    // Check if rating already exists
    const existingRating = await this.getRatingByJobApplication(jobApplicationId);
    return !existingRating;
  }

  // Rating request management methods
  async createRatingRequest(request: InsertRatingRequest): Promise<RatingRequest> {
    const result = await db
      .insert(rating_requests)
      .values([request as any])
      .returning();
    return result[0];
  }

  async createRatingRequestWithNotification(
    request: InsertRatingRequest,
    notification: InsertNotification
  ): Promise<RatingRequest> {
    return await db.transaction(async (tx) => {
      // 1. Create the rating request
      const requestResult = await tx
        .insert(rating_requests)
        .values([request as any])
        .returning();
      const newRequest = requestResult[0];

      // 2. Create the notification linked to the request
      let metadataObj: any = {};
      try {
        if (notification.metadata) {
          metadataObj = JSON.parse(notification.metadata);
        }
      } catch (e) {
        console.warn("Failed to parse notification metadata", e);
      }

      // Inject rating_request_id
      metadataObj.rating_request_id = newRequest.id;

      const notificationData = {
        ...notification,
        related_entity_id: newRequest.id,
        metadata: JSON.stringify(metadataObj),
        type: notification.type as any,
        priority: notification.priority as any,
      };

      const notificationResult = await tx
        .insert(notifications)
        .values([notificationData])
        .returning();
      const newNotification = notificationResult[0];

      // 3. Broadcast notification
      if (notification.user_id) {
        setImmediate(async () => {
          try {
            const { wsService } = await import("./api/websocket/websocketService");
            wsService.broadcastNotification(notification.user_id!, newNotification);
            const counts = await this.getCategoryUnreadCounts(notification.user_id!);
            wsService.broadcastBadgeCounts(notification.user_id!, counts);
          } catch (error) {
            console.error("Failed to broadcast notification via WebSocket:", error);
          }
        });
      }

      return newRequest;
    });
  }

  async getRatingRequestByJobApplication(
    jobApplicationId: number
  ): Promise<RatingRequest | undefined> {
    const result = await db
      .select()
      .from(rating_requests)
      .where(eq(rating_requests.job_application_id, jobApplicationId))
      .limit(1);
    return result[0];
  }

  async getRecruiterRatingRequests(
    recruiterId: number
  ): Promise<Array<RatingRequest & { freelancer: PublicUserSummary; job_title?: string }>> {
    const result = await db
      .select({
        id: rating_requests.id,
        job_application_id: rating_requests.job_application_id,
        freelancer_id: rating_requests.freelancer_id,
        recruiter_id: rating_requests.recruiter_id,
        status: rating_requests.status,
        requested_at: rating_requests.requested_at,
        responded_at: rating_requests.responded_at,
        created_at: rating_requests.created_at,
        updated_at: rating_requests.updated_at,
        freelancer: {
          id: users.id,
          role: users.role,
          first_name: users.first_name,
          last_name: users.last_name,
        },
        job_title: jobs.title,
      })
      .from(rating_requests)
      .leftJoin(users, eq(rating_requests.freelancer_id, users.id))
      .leftJoin(job_applications, eq(rating_requests.job_application_id, job_applications.id))
      .leftJoin(jobs, eq(job_applications.job_id, jobs.id))
      .where(eq(rating_requests.recruiter_id, recruiterId))
      .orderBy(desc(rating_requests.requested_at));

    return result as Array<RatingRequest & { freelancer: PublicUserSummary; job_title?: string }>;
  }

  async getFreelancerRatingRequests(
    freelancerId: number
  ): Promise<Array<RatingRequest & { recruiter: PublicUserSummary; job_title?: string }>> {
    const result = await db
      .select({
        id: rating_requests.id,
        job_application_id: rating_requests.job_application_id,
        freelancer_id: rating_requests.freelancer_id,
        recruiter_id: rating_requests.recruiter_id,
        status: rating_requests.status,
        requested_at: rating_requests.requested_at,
        responded_at: rating_requests.responded_at,
        created_at: rating_requests.created_at,
        updated_at: rating_requests.updated_at,
        recruiter: {
          id: users.id,
          role: users.role,
          first_name: users.first_name,
          last_name: users.last_name,
        },
        job_title: jobs.title,
      })
      .from(rating_requests)
      .leftJoin(users, eq(rating_requests.recruiter_id, users.id))
      .leftJoin(job_applications, eq(rating_requests.job_application_id, job_applications.id))
      .leftJoin(jobs, eq(job_applications.job_id, jobs.id))
      .where(eq(rating_requests.freelancer_id, freelancerId))
      .orderBy(desc(rating_requests.requested_at));

    return result as Array<RatingRequest & { recruiter: PublicUserSummary; job_title?: string }>;
  }

  async updateRatingRequestStatus(
    requestId: number,
    status: "completed" | "declined"
  ): Promise<RatingRequest> {
    const result = await db
      .update(rating_requests)
      .set({
        status: status,
        responded_at: new Date(),
        updated_at: sql`now()`,
      })
      .where(eq(rating_requests.id, requestId))
      .returning();
    return result[0];
  }

  // Feedback management methods for admin dashboard
  async createFeedback(feedbackData: InsertFeedback): Promise<Feedback> {
    const result = await db
      .insert(feedback)
      .values([feedbackData as any])
      .returning();
    return result[0];
  }

  async getAllFeedback(
    status?: string,
    type?: string
  ): Promise<Array<Feedback & { user?: SafeUser }>> {
    const conditions = [];

    if (status && status !== "all") {
      conditions.push(eq(feedback.status, status as any));
    }

    if (type && type !== "all") {
      conditions.push(eq(feedback.feedback_type, type as any));
    }

    const query = db
      .select({
        id: feedback.id,
        user_id: feedback.user_id,
        feedback_type: feedback.feedback_type,
        message: feedback.message,
        page_url: feedback.page_url,
        source: feedback.source,
        user_email: feedback.user_email,
        user_name: feedback.user_name,
        status: feedback.status,
        admin_response: feedback.admin_response,
        admin_user_id: feedback.admin_user_id,
        priority: feedback.priority,
        created_at: feedback.created_at,
        updated_at: feedback.updated_at,
        resolved_at: feedback.resolved_at,
        user: {
          id: users.id,
          email: users.email,
          role: users.role,
          first_name: users.first_name,
          last_name: users.last_name,
          email_verified: users.email_verified,
          created_at: users.created_at,
          updated_at: users.updated_at,
          auth_provider: users.auth_provider,
          google_id: users.google_id,
          facebook_id: users.facebook_id,
          linkedin_id: users.linkedin_id,
          profile_photo_url: users.profile_photo_url,
          last_login_method: users.last_login_method,
          last_login_at: users.last_login_at,
        },
      })
      .from(feedback)
      .leftJoin(users, eq(feedback.user_id, users.id));

    if (conditions.length > 0) {
      query.where(and(...conditions));
    }

    const result = await query.orderBy(desc(feedback.created_at));

    return result as Array<Feedback & { user?: SafeUser }>;
  }

  async getFeedbackById(id: number): Promise<Feedback | undefined> {
    const result = await db.select().from(feedback).where(eq(feedback.id, id)).limit(1);
    return result[0];
  }

  async updateFeedbackStatus(
    id: number,
    status: "pending" | "in_review" | "resolved" | "closed",
    adminUserId?: number
  ): Promise<Feedback> {
    const updateData: any = {
      status: status,
      updated_at: sql`now()`,
    };

    if (adminUserId) {
      updateData.admin_user_id = adminUserId;
    }

    if (status === "resolved" || status === "closed") {
      updateData.resolved_at = new Date();
    }

    const result = await db.update(feedback).set(updateData).where(eq(feedback.id, id)).returning();
    return result[0];
  }

  async addAdminResponse(id: number, response: string, adminUserId: number): Promise<Feedback> {
    const result = await db
      .update(feedback)
      .set({
        admin_response: response,
        admin_user_id: adminUserId,
        status: "in_review",
        updated_at: sql`now()`,
      })
      .where(eq(feedback.id, id))
      .returning();
    return result[0];
  }

  async getFeedbackByStatus(
    status: "pending" | "in_review" | "resolved" | "closed"
  ): Promise<Array<Feedback & { user?: SafeUser }>> {
    const result = await db
      .select({
        id: feedback.id,
        user_id: feedback.user_id,
        feedback_type: feedback.feedback_type,
        message: feedback.message,
        page_url: feedback.page_url,
        source: feedback.source,
        user_email: feedback.user_email,
        user_name: feedback.user_name,
        status: feedback.status,
        admin_response: feedback.admin_response,
        admin_user_id: feedback.admin_user_id,
        priority: feedback.priority,
        created_at: feedback.created_at,
        updated_at: feedback.updated_at,
        resolved_at: feedback.resolved_at,
        user: {
          id: users.id,
          email: users.email,
          role: users.role,
          first_name: users.first_name,
          last_name: users.last_name,
          email_verified: users.email_verified,
          created_at: users.created_at,
          updated_at: users.updated_at,
          auth_provider: users.auth_provider,
          google_id: users.google_id,
          facebook_id: users.facebook_id,
          linkedin_id: users.linkedin_id,
          profile_photo_url: users.profile_photo_url,
          last_login_method: users.last_login_method,
          last_login_at: users.last_login_at,
        },
      })
      .from(feedback)
      .leftJoin(users, eq(feedback.user_id, users.id))
      .where(eq(feedback.status, status))
      .orderBy(desc(feedback.created_at));

    return result as Array<Feedback & { user?: SafeUser }>;
  }

  async getFeedbackStats(): Promise<{
    total: number;
    pending: number;
    resolved: number;
    byType: Record<string, number>;
  }> {
    // Get total count and status counts
    const statusStats = await db
      .select({
        total: sql<number>`count(*)::int`,
        pending: sql<number>`count(case when status = 'pending' then 1 end)::int`,
        in_review: sql<number>`count(case when status = 'in_review' then 1 end)::int`,
        resolved: sql<number>`count(case when status = 'resolved' then 1 end)::int`,
        closed: sql<number>`count(case when status = 'closed' then 1 end)::int`,
      })
      .from(feedback);

    // Get type breakdown
    const typeStats = await db
      .select({
        feedback_type: feedback.feedback_type,
        count: sql<number>`count(*)::int`,
      })
      .from(feedback)
      .groupBy(feedback.feedback_type);

    const byType: Record<string, number> = {};
    typeStats.forEach((stat) => {
      if (stat.feedback_type) {
        byType[stat.feedback_type] = Number(stat.count);
      }
    });

    const stats = statusStats[0];
    return {
      total: Number(stats?.total || 0),
      pending: Number(stats?.pending || 0),
      resolved: Number((stats?.resolved || 0) + (stats?.closed || 0)),
      byType,
    };
  }

  // Admin management methods
  async updateUserRole(userId: number, role: "freelancer" | "recruiter" | "admin"): Promise<User> {
    const result = await db.update(users).set({ role }).where(eq(users.id, userId)).returning();

    if (!result[0]) {
      throw new Error("User not found");
    }

    // Clear cache for this user
    cache.delete(`user:${userId}`);
    cache.clearPattern(`user_with_profile:${userId}`);

    // Clear admin users cache when admin roles change
    cache.delete("admin_users");

    return result[0];
  }

  async getAdminUsers(): Promise<User[]> {
    const cacheKey = "admin_users";
    const cached = cache.get<User[]>(cacheKey);
    if (cached) return cached;

    // Get users with admin role from database
    const dbAdmins = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        first_name: users.first_name,
        last_name: users.last_name,
        email_verified: users.email_verified,
        auth_provider: users.auth_provider,
        status: users.status,
        created_at: users.created_at,
        last_login_at: users.last_login_at,
      })
      .from(users)
      .where(eq(users.role, "admin"))
      .orderBy(desc(users.created_at));

    // Get admin emails from environment variable (same as auth.ts)
    const ADMIN_EMAILS = process.env.ADMIN_EMAILS
      ? process.env.ADMIN_EMAILS.split(",").map((email) => email.trim().toLowerCase())
      : [];

    // Get admin users from environment variable list (regardless of their role column)
    // Get admin users from environment variable list (regardless of their role column)
    let hardcodedAdmins: any[] = [];
    if (ADMIN_EMAILS.length > 0) {
      hardcodedAdmins = await db
        .select({
          id: users.id,
          email: users.email,
          role: users.role,
          first_name: users.first_name,
          last_name: users.last_name,
          email_verified: users.email_verified,
          auth_provider: users.auth_provider,
          status: users.status,
          created_at: users.created_at,
          last_login_at: users.last_login_at,
        })
        .from(users)
        .where(
          or(...ADMIN_EMAILS.map((email) => eq(sql`LOWER(${users.email})`, email.toLowerCase())))
        )
        .orderBy(desc(users.created_at));
    }

    // Combine and return unique users
    const allAdmins = [...dbAdmins] as User[];

    // Add env admins if they exist in DB but aren't marked as admin role yet
    // This is a safety check/fallback
    // Add env admins if they exist in DB but aren't marked as admin role yet
    // This is a safety check/fallback
    if (hardcodedAdmins.length > 0) {
      const existingIds = new Set(allAdmins.map((u) => u.id));
      for (const admin of hardcodedAdmins) {
        if (!existingIds.has(admin.id)) {
          allAdmins.push(admin as any);
        }
      }
    }

    cache.set(cacheKey, allAdmins, 60); // Cache for 1 minute
    return allAdmins;
  }

  async getAdminAnalytics() {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    // 1. Total Users
    const [totalUsers] = await db.select({ count: count() }).from(users);
    const [activeUsers] = await db
      .select({ count: count() })
      .from(users)
      .where(eq(users.status, "active"));
    const [newUsersThisMonth] = await db
      .select({ count: count() })
      .from(users)
      .where(gte(users.created_at, startOfMonth));

    // 2. Active Jobs
    const [totalJobs] = await db.select({ count: count() }).from(jobs);
    const [activeJobs] = await db
      .select({ count: count() })
      .from(jobs)
      .where(eq(jobs.is_published, true));

    // 3. Pending Feedback (pending + in_review)
    const [pendingFeedback] = await db
      .select({ count: count() })
      .from(feedback)
      .where(or(eq(feedback.status, "pending"), eq(feedback.status, "in_review")));

    // 4. Applications for Active Jobs
    const [activeApplications] = await db
      .select({ count: count() })
      .from(job_applications)
      .innerJoin(jobs, eq(job_applications.job_id, jobs.id))
      .where(eq(jobs.is_published, true));

    // Hired Applications
    const [hiredApplications] = await db
      .select({ count: count() })
      .from(job_applications)
      .where(eq(job_applications.status, "hired"));

    // Recent Activity
    // Fetch last 1 of each type to combine
    const recentFeedback = await db
      .select({
        id: feedback.id,
        created_at: feedback.created_at,
        type: sql<string>`'feedback'`,
      })
      .from(feedback)
      .orderBy(desc(feedback.created_at))
      .limit(1);

    const recentUsers = await db
      .select({
        id: users.id,
        created_at: users.created_at,
        type: sql<string>`'user'`,
      })
      .from(users)
      .orderBy(desc(users.created_at))
      .limit(1);

    const recentApplications = await db
      .select({
        id: job_applications.id,
        created_at: job_applications.applied_at,
        type: sql<string>`'application'`,
      })
      .from(job_applications)
      .orderBy(desc(job_applications.applied_at))
      .limit(1);

    // Combine and sort
    const allActivity = [
      ...recentFeedback.map((f) => ({
        type: "feedback" as const,
        message: "New feedback submitted",
        time: f.created_at,
      })),
      ...recentUsers.map((u) => ({
        type: "user" as const,
        message: "New user registered",
        time: u.created_at,
      })),
      ...recentApplications.map((a) => ({
        type: "application" as const,
        message: "Job application submitted",
        time: a.created_at,
      })),
    ].sort((a, b) => b.time.getTime() - a.time.getTime());

    return {
      users: {
        total: Number(totalUsers?.count || 0),
        active: Number(activeUsers?.count || 0),
        thisMonth: Number(newUsersThisMonth?.count || 0),
      },
      jobs: {
        total: Number(totalJobs?.count || 0),
        active: Number(activeJobs?.count || 0),
        thisMonth: 0,
      },
      feedback: {
        pending: Number(pendingFeedback?.count || 0),
      },
      applications: {
        total: Number(activeApplications?.count || 0),
        hired: Number(hiredApplications?.count || 0),
        thisMonth: 0,
      },
      recentActivity: allActivity,
    };
  }

  // User ids flagged as internal seed/demo/test records (on freelancer_profiles).
  // Used to keep demo accounts out of broadcasts.
  async getDemoUserIds(): Promise<number[]> {
    const rows = await db
      .select({ userId: freelancer_profiles.user_id })
      .from(freelancer_profiles)
      .where(eq(freelancer_profiles.is_demo, true));
    return rows.map((r) => r.userId);
  }

  // User ids that turned OFF "Platform updates and announcements". The default
  // is on, so only an explicit false row counts. Used to gate announcement
  // broadcasts set-based rather than one canSendEmail call per recipient.
  async getSystemUpdatesOptedOutUserIds(): Promise<number[]> {
    const rows = await db
      .select({ userId: notification_preferences.user_id })
      .from(notification_preferences)
      .where(eq(notification_preferences.email_system_updates, false));
    return rows.map((r) => r.userId);
  }

  async getAllUsers(
    page: number,
    limit: number,
    search?: string,
    role?: string,
    status?: string,
    sortBy?: string,
    sortOrder?: "asc" | "desc",
    profileStatus?: string,
    country?: string
  ): Promise<{ users: (User & { profile_status?: string })[]; total: number }> {
    const offset = (page - 1) * limit;

    const conditions = [];

    if (search) {
      const searchLower = search.toLowerCase();
      conditions.push(
        or(
          ilike(users.first_name, `%${searchLower}%`),
          ilike(users.last_name, `%${searchLower}%`),
          ilike(users.email, `%${searchLower}%`)
        )
      );
    }

    if (role && role !== "all") {
      conditions.push(eq(users.role, role as any));
    }

    if (status && status !== "all") {
      conditions.push(eq(users.status, status));
    }

    if (country && country.trim() !== "") {
      const matchingProfileUserIds = await db
        .select({ user_id: freelancer_profiles.user_id })
        .from(freelancer_profiles)
        .where(ilike(freelancer_profiles.country, `%${country.trim()}%`));
      const ids = matchingProfileUserIds.map((r) => r.user_id);
      conditions.push(ids.length > 0 ? inArray(users.id, ids) : sql`1=0`);
    }

    // Determine sort column and direction
    const sortColumn = (() => {
      switch (sortBy) {
        case "email":
          return users.email;
        case "first_name":
          return users.first_name;
        case "last_name":
          return users.last_name;
        case "role":
          return users.role;
        case "status":
          return users.status;
        case "created_at":
        default:
          return users.created_at;
      }
    })();
    const orderByClause = sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);

    // Helper function to compute profile status for a user
    const computeProfileStatus = (
      userId: number,
      userRole: string,
      profileMap: Map<number, { hasProfile: boolean; isComplete: boolean; country: string | null }>
    ): string | undefined => {
      if (userRole !== "freelancer") return undefined;
      const profileInfo = profileMap.get(userId);
      if (!profileInfo) return "no_profile";
      if (!profileInfo.isComplete) return "incomplete";
      return "complete";
    };

    // Helper to build profile map from profiles
    const buildProfileMap = (
      profiles: {
        user_id: number;
        title: string | null;
        bio: string | null;
        skills: string[] | null;
        country: string | null;
      }[]
    ) => {
      const map: Map<number, { hasProfile: boolean; isComplete: boolean; country: string | null }> =
        new Map();
      for (const profile of profiles) {
        const hasTitle = profile.title && profile.title.trim() !== "";
        const hasBio = profile.bio && profile.bio.trim() !== "";
        const hasSkills = profile.skills && profile.skills.length > 0;
        const isComplete = hasTitle && hasBio && hasSkills;
        map.set(profile.user_id, {
          hasProfile: true,
          isComplete: !!isComplete,
          country: profile.country ?? null,
        });
      }
      return map;
    };

    // If filtering by profile status, we need to get all matching freelancers first, then paginate
    if (profileStatus && profileStatus !== "all") {
      // Force role filter to freelancer since profile status only applies to freelancers
      const freelancerConditions = [...conditions, eq(users.role, "freelancer")];
      const freelancerWhere = and(...freelancerConditions);

      // Get ALL freelancers matching base conditions (no pagination yet)
      const allFreelancers = await db
        .select()
        .from(users)
        .where(freelancerWhere)
        .orderBy(orderByClause);

      // Get all their profiles
      const allFreelancerIds = allFreelancers.map((u) => u.id);
      let profileMap: Map<
        number,
        { hasProfile: boolean; isComplete: boolean; country: string | null }
      > = new Map();

      if (allFreelancerIds.length > 0) {
        const profiles = await db
          .select({
            user_id: freelancer_profiles.user_id,
            title: freelancer_profiles.title,
            bio: freelancer_profiles.bio,
            skills: freelancer_profiles.skills,
            country: freelancer_profiles.country,
          })
          .from(freelancer_profiles)
          .where(inArray(freelancer_profiles.user_id, allFreelancerIds));

        profileMap = buildProfileMap(profiles);
      }

      // Add profile status and filter
      const allWithStatus = allFreelancers.map((user) => ({
        ...user,
        profile_status: computeProfileStatus(user.id, user.role, profileMap),
        profile_country: profileMap.get(user.id)?.country ?? null,
      }));

      const filtered = allWithStatus.filter((u) => u.profile_status === profileStatus);

      // Apply pagination to filtered results
      const paginatedUsers = filtered.slice(offset, offset + limit);

      return {
        users: paginatedUsers,
        total: filtered.length,
      };
    }

    // Standard query without profile status filter
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [usersResult, totalResult] = await Promise.all([
      db.select().from(users).where(whereClause).limit(limit).offset(offset).orderBy(orderByClause),
      db.select({ count: count() }).from(users).where(whereClause),
    ]);

    // Get profile status for freelancer users in the result set
    const freelancerIds = usersResult.filter((u) => u.role === "freelancer").map((u) => u.id);

    let profileMap: Map<
      number,
      { hasProfile: boolean; isComplete: boolean; country: string | null }
    > = new Map();

    if (freelancerIds.length > 0) {
      const profiles = await db
        .select({
          user_id: freelancer_profiles.user_id,
          title: freelancer_profiles.title,
          bio: freelancer_profiles.bio,
          skills: freelancer_profiles.skills,
          country: freelancer_profiles.country,
        })
        .from(freelancer_profiles)
        .where(inArray(freelancer_profiles.user_id, freelancerIds));

      profileMap = buildProfileMap(profiles);
    }

    // Add profile_status and profile_country to each user
    const usersWithProfileStatus = usersResult.map((user) => ({
      ...user,
      profile_status: computeProfileStatus(user.id, user.role, profileMap),
      profile_country: profileMap.get(user.id)?.country ?? null,
    }));

    return {
      users: usersWithProfileStatus,
      total: totalResult[0]?.count || 0,
    };
  }

  // Notification preferences management
  async getNotificationPreferences(userId: number): Promise<NotificationPreferences | undefined> {
    const cacheKey = `notification_preferences:${userId}`;
    const cached = cache.get<NotificationPreferences>(cacheKey);
    if (cached) return cached;

    const result = await db
      .select()
      .from(notification_preferences)
      .where(eq(notification_preferences.user_id, userId))
      .limit(1);

    if (result[0]) {
      cache.set(cacheKey, result[0], 300);
    }
    return result[0];
  }

  async createNotificationPreferences(userId: number): Promise<NotificationPreferences> {
    const result = await db
      .insert(notification_preferences)
      .values({ user_id: userId })
      .returning();

    if (!result[0]) {
      throw new Error("Failed to create notification preferences");
    }

    const cacheKey = `notification_preferences:${userId}`;
    cache.set(cacheKey, result[0], 300);
    return result[0];
  }

  async updateNotificationPreferences(
    userId: number,
    preferences: Partial<InsertNotificationPreferences>
  ): Promise<NotificationPreferences> {
    const updateData: any = { ...preferences, updated_at: new Date() };
    const result = await db
      .update(notification_preferences)
      .set(updateData)
      .where(eq(notification_preferences.user_id, userId))
      .returning();

    if (!result[0]) {
      throw new Error("Failed to update notification preferences");
    }

    const cacheKey = `notification_preferences:${userId}`;
    cache.set(cacheKey, result[0], 300);
    return result[0];
  }

  // Job alert filters management
  async getJobAlertFilters(userId: number): Promise<JobAlertFilter[]> {
    return db
      .select()
      .from(job_alert_filters)
      .where(and(eq(job_alert_filters.user_id, userId), eq(job_alert_filters.is_active, true)))
      .orderBy(desc(job_alert_filters.created_at));
  }

  async createJobAlertFilter(filter: InsertJobAlertFilter): Promise<JobAlertFilter> {
    const result = await db.insert(job_alert_filters).values(filter).returning();

    if (!result[0]) {
      throw new Error("Failed to create job alert filter");
    }

    return result[0];
  }

  async updateJobAlertFilter(
    filterId: number,
    filter: Partial<InsertJobAlertFilter>
  ): Promise<JobAlertFilter> {
    const result = await db
      .update(job_alert_filters)
      .set({ ...filter, updated_at: new Date() })
      .where(eq(job_alert_filters.id, filterId))
      .returning();

    if (!result[0]) {
      throw new Error("Failed to update job alert filter");
    }

    return result[0];
  }

  async deleteJobAlertFilter(filterId: number): Promise<void> {
    await db.delete(job_alert_filters).where(eq(job_alert_filters.id, filterId));
  }

  // Email notification logging
  async logEmailNotification(log: InsertEmailNotificationLog): Promise<EmailNotificationLog> {
    const logData: any = log;
    const result = await db.insert(email_notification_logs).values(logData).returning();

    if (!result[0]) {
      throw new Error("Failed to log email notification");
    }

    return result[0];
  }

  async getEmailNotificationLogs(
    userId: number,
    limit: number = 50
  ): Promise<EmailNotificationLog[]> {
    return db
      .select()
      .from(email_notification_logs)
      .where(eq(email_notification_logs.user_id, userId))
      .orderBy(desc(email_notification_logs.sent_at))
      .limit(limit);
  }

  // Freelancer document/certification management
  async getFreelancerDocuments(freelancerId: number): Promise<FreelancerDocument[]> {
    return db
      .select()
      .from(freelancer_documents)
      .where(eq(freelancer_documents.freelancer_id, freelancerId))
      .orderBy(desc(freelancer_documents.uploaded_at));
  }

  async getFreelancerDocumentById(documentId: number): Promise<FreelancerDocument | undefined> {
    const result = await db
      .select()
      .from(freelancer_documents)
      .where(eq(freelancer_documents.id, documentId))
      .limit(1);
    return result[0];
  }

  async getFreelancerDocumentCount(freelancerId: number): Promise<number> {
    const result = await db
      .select({ count: count() })
      .from(freelancer_documents)
      .where(eq(freelancer_documents.freelancer_id, freelancerId));
    return result[0]?.count ?? 0;
  }

  async createFreelancerDocument(document: InsertFreelancerDocument): Promise<FreelancerDocument> {
    const result = await db.insert(freelancer_documents).values(document).returning();
    if (!result[0]) {
      throw new Error("Failed to create freelancer document");
    }
    return result[0];
  }

  async deleteFreelancerDocument(documentId: number, freelancerId: number): Promise<void> {
    await db
      .delete(freelancer_documents)
      .where(
        and(
          eq(freelancer_documents.id, documentId),
          eq(freelancer_documents.freelancer_id, freelancerId)
        )
      );
  }

  // Credentials belonging to the freelancer that still need an expiry date (the
  // backfill backlog). job_documents never need one, so they're excluded.
  async getIncompleteCredentials(freelancerId: number): Promise<FreelancerDocument[]> {
    const docs = await db
      .select()
      .from(freelancer_documents)
      .where(
        and(
          eq(freelancer_documents.freelancer_id, freelancerId),
          isNull(freelancer_documents.expiry_date),
          isNull(freelancer_documents.archived_at)
        )
      )
      .orderBy(desc(freelancer_documents.uploaded_at));
    // Credentials still needing an expiry date — but not ones explicitly marked
    // as never expiring (expiry_source "not_applicable"), which are complete.
    return docs.filter(
      (d) =>
        DOCUMENT_TYPE_META[d.document_type].class === "credential" &&
        d.expiry_source !== "not_applicable"
    );
  }

  // Backfill: date an existing (already-uploaded) credential. Scoped to the owner.
  async updateCredentialDates(
    documentId: number,
    freelancerId: number,
    dates: { issue_date: string | null; expiry_date: string; expiry_source: "entered" | "derived" }
  ): Promise<FreelancerDocument | undefined> {
    const result = await db
      .update(freelancer_documents)
      .set({
        issue_date: dates.issue_date,
        expiry_date: dates.expiry_date,
        expiry_source: dates.expiry_source,
      })
      .where(
        and(
          eq(freelancer_documents.id, documentId),
          eq(freelancer_documents.freelancer_id, freelancerId)
        )
      )
      .returning();
    return result[0];
  }

  // Admin: every current (non-archived) document with its owner, for the admin
  // documents view. Freelancer name/email included so the table needs no extra lookups.
  async getAdminDocuments(): Promise<
    Array<{
      id: number;
      freelancer_id: number;
      freelancer_name: string;
      freelancer_email: string;
      document_type: string;
      custom_type_name: string | null;
      original_filename: string;
      issue_date: string | null;
      expiry_date: string | null;
      expiry_source: string | null;
      verification_status: string | null;
      uploaded_at: Date;
    }>
  > {
    const rows = await db
      .select({
        id: freelancer_documents.id,
        freelancer_id: freelancer_documents.freelancer_id,
        first_name: users.first_name,
        last_name: users.last_name,
        email: users.email,
        document_type: freelancer_documents.document_type,
        custom_type_name: freelancer_documents.custom_type_name,
        original_filename: freelancer_documents.original_filename,
        issue_date: freelancer_documents.issue_date,
        expiry_date: freelancer_documents.expiry_date,
        expiry_source: freelancer_documents.expiry_source,
        verification_status: freelancer_documents.verification_status,
        uploaded_at: freelancer_documents.uploaded_at,
      })
      .from(freelancer_documents)
      .innerJoin(users, eq(users.id, freelancer_documents.freelancer_id))
      .where(isNull(freelancer_documents.archived_at))
      .orderBy(desc(freelancer_documents.uploaded_at));

    return rows.map((r) => ({
      id: r.id,
      freelancer_id: r.freelancer_id,
      freelancer_name: [r.first_name, r.last_name].filter(Boolean).join(" ") || r.email,
      freelancer_email: r.email,
      document_type: r.document_type,
      custom_type_name: r.custom_type_name,
      original_filename: r.original_filename,
      issue_date: r.issue_date,
      expiry_date: r.expiry_date,
      expiry_source: r.expiry_source,
      verification_status: r.verification_status,
      uploaded_at: r.uploaded_at,
    }));
  }

  // Admin: set a document's dates regardless of owner (admins filling in gaps).
  async adminSetDocumentDates(
    documentId: number,
    dates: {
      issue_date: string | null;
      expiry_date: string | null;
      expiry_source: "entered" | "not_applicable";
    }
  ): Promise<FreelancerDocument | undefined> {
    const [row] = await db
      .update(freelancer_documents)
      .set({
        issue_date: dates.issue_date,
        expiry_date: dates.expiry_date,
        expiry_source: dates.expiry_source,
      })
      .where(eq(freelancer_documents.id, documentId))
      .returning();
    return row;
  }

  // Renewal: keep the old credential as history rather than deleting it.
  async supersedeFreelancerDocument(
    oldDocumentId: number,
    newDocumentId: number,
    freelancerId: number
  ): Promise<void> {
    await db
      .update(freelancer_documents)
      .set({ superseded_by_id: newDocumentId, archived_at: new Date() })
      .where(
        and(
          eq(freelancer_documents.id, oldDocumentId),
          eq(freelancer_documents.freelancer_id, freelancerId)
        )
      );
  }

  clearCache(): void {
    console.log("🧹 Clearing server-side SimpleCache...");
    cache.clear();
    console.log("✅ Server-side cache cleared");
  }

  // Contact Messages
  async createContactMessage(data: {
    name: string;
    email: string;
    subject: string;
    message: string;
    ip_address?: string;
    user_agent?: string;
  }): Promise<ContactMessage> {
    const result = await db.insert(contact_messages).values(data).returning();

    if (!result[0]) {
      throw new Error("Failed to create contact message");
    }

    return result[0];
  }

  async getAllContactMessages(): Promise<ContactMessage[]> {
    return db.select().from(contact_messages).orderBy(desc(contact_messages.created_at));
  }

  async updateContactMessageStatus(
    id: number,
    status: "pending" | "replied" | "resolved"
  ): Promise<void> {
    await db.update(contact_messages).set({ status }).where(eq(contact_messages.id, id));
  }
  // CV Parsed Data Management
  async getCvParsedData(userId: number): Promise<CvParsedData | undefined> {
    const result = await db
      .select()
      .from(cv_parsed_data)
      .where(eq(cv_parsed_data.user_id, userId))
      .limit(1);
    return result[0];
  }

  async createCvParsedData(data: InsertCvParsedData): Promise<CvParsedData> {
    const result = await db
      .insert(cv_parsed_data)
      .values(data as any)
      .returning();
    if (!result[0]) {
      throw new Error("Failed to create CV parsed data");
    }
    return result[0];
  }

  async updateCvParsedData(
    userId: number,
    data: Partial<CvParsedData>
  ): Promise<CvParsedData | undefined> {
    const result = await db
      .update(cv_parsed_data)
      .set({ ...data, updated_at: new Date() })
      .where(eq(cv_parsed_data.user_id, userId))
      .returning();
    return result[0];
  }

  async deleteCvParsedData(userId: number): Promise<void> {
    await db.delete(cv_parsed_data).where(eq(cv_parsed_data.user_id, userId));
  }

  async createJobLinkView(view: InsertJobLinkView): Promise<JobLinkView> {
    const result = await db
      .insert(job_link_views)
      .values(view as any)
      .returning();
    if (!result[0]) {
      throw new Error("Failed to create job link view");
    }
    return result[0];
  }

  async getJobLinkViewCount(jobId: number): Promise<number> {
    const result = await db
      .select({ count: count() })
      .from(job_link_views)
      .where(eq(job_link_views.job_id, jobId));
    return result[0]?.count ?? 0;
  }

  async saveFreelancer(recruiterId: number, freelancerId: number): Promise<SavedFreelancer> {
    const existing = await db
      .select()
      .from(saved_freelancers)
      .where(
        and(
          eq(saved_freelancers.recruiter_id, recruiterId),
          eq(saved_freelancers.freelancer_id, freelancerId)
        )
      );
    if (existing.length > 0) return existing[0];
    const result = await db
      .insert(saved_freelancers)
      .values({ recruiter_id: recruiterId, freelancer_id: freelancerId })
      .returning();
    return result[0];
  }

  async unsaveFreelancer(recruiterId: number, freelancerId: number): Promise<void> {
    await db
      .delete(saved_freelancers)
      .where(
        and(
          eq(saved_freelancers.recruiter_id, recruiterId),
          eq(saved_freelancers.freelancer_id, freelancerId)
        )
      );
  }

  async getSavedFreelancerIds(recruiterId: number): Promise<number[]> {
    const result = await db
      .select({ freelancer_id: saved_freelancers.freelancer_id })
      .from(saved_freelancers)
      .where(eq(saved_freelancers.recruiter_id, recruiterId));
    return result.map((r) => r.freelancer_id);
  }

  async getMyCrewFreelancers(
    recruiterId: number,
    filters?: {
      keyword?: string;
      location?: string;
      tab?: "all" | "saved" | "worked";
    }
  ): Promise<
    Array<
      FreelancerProfile & {
        isSaved: boolean;
        isWorkedWith: boolean;
        average_rating?: number;
        user_email?: string;
      }
    >
  > {
    const savedIds = await this.getSavedFreelancerIds(recruiterId);

    const workedWithRows = await db
      .selectDistinct({ freelancer_id: job_applications.freelancer_id })
      .from(job_applications)
      .innerJoin(jobs, eq(jobs.id, job_applications.job_id))
      .where(and(eq(jobs.recruiter_id, recruiterId), eq(job_applications.status, "hired")));
    const workedWithIds = workedWithRows.map((r) => r.freelancer_id);

    const allIds = Array.from(new Set([...savedIds, ...workedWithIds]));
    if (allIds.length === 0) return [];

    const tab = filters?.tab || "all";
    let targetIds: number[];
    if (tab === "saved") {
      targetIds = savedIds;
    } else if (tab === "worked") {
      targetIds = workedWithIds;
    } else {
      targetIds = allIds;
    }
    if (targetIds.length === 0) return [];

    const conditions: any[] = [inArray(freelancer_profiles.user_id, targetIds)];

    if (filters?.keyword?.trim()) {
      conditions.push(freelancerKeywordCondition(filters.keyword));
    }

    if (filters?.location?.trim()) {
      conditions.push(freelancerLocationCondition(filters.location));
    }

    const profiles = await db
      .select({
        profile: freelancer_profiles,
        average_rating: sql<number>`COALESCE((SELECT AVG("rating")::numeric(3,1) FROM "ratings" WHERE "ratings"."freelancer_id" = ${freelancer_profiles.user_id} AND "ratings"."status" = 'active' AND "ratings"."job_application_id" IS NOT NULL), 0)`,
        user_email: sql<string>`(SELECT "email" FROM "users" WHERE "users"."id" = ${freelancer_profiles.user_id})`,
      })
      .from(freelancer_profiles)
      .where(and(...conditions))
      .orderBy(desc(freelancer_profiles.id));

    return profiles.map((row) => ({
      ...row.profile,
      isSaved: savedIds.includes(row.profile.user_id),
      isWorkedWith: workedWithIds.includes(row.profile.user_id),
      average_rating: Number(row.average_rating) || 0,
      user_email: row.user_email || undefined,
    }));
  }

  // ── Freelancer References ────────────────────────────────────────────────

  async getOrCreateReferenceToken(userId: number): Promise<string> {
    const profile = await this.getFreelancerProfile(userId);
    if (!profile) throw new Error("Freelancer profile not found");
    if (profile.reference_token) return profile.reference_token;
    const { randomUUID } = await import("crypto");
    const token = randomUUID();
    await db
      .update(freelancer_profiles)
      .set({ reference_token: token })
      .where(eq(freelancer_profiles.user_id, userId));
    return token;
  }

  async getFreelancerByReferenceToken(
    token: string
  ): Promise<{ userId: number; firstName: string | null; lastName: string | null } | undefined> {
    const rows = await db
      .select({
        userId: freelancer_profiles.user_id,
        firstName: freelancer_profiles.first_name,
        lastName: freelancer_profiles.last_name,
      })
      .from(freelancer_profiles)
      .where(eq(freelancer_profiles.reference_token, token))
      .limit(1);
    return rows[0];
  }

  async createFreelancerReference(
    data: InsertFreelancerReference & { badge_result: string; is_flagged: boolean }
  ): Promise<FreelancerReference> {
    const rows = await db
      .insert(freelancer_references)
      .values(data as any)
      .returning();
    return rows[0];
  }

  async getPublicReferences(freelancerId: number): Promise<FreelancerReference[]> {
    return db
      .select()
      .from(freelancer_references)
      .where(
        and(
          eq(freelancer_references.freelancer_id, freelancerId),
          eq(freelancer_references.is_flagged, false),
          notInArray(freelancer_references.badge_result, [...NON_PUBLIC_BADGE_RESULTS])
        )
      )
      .orderBy(desc(freelancer_references.created_at));
  }

  async getReferenceById(id: number): Promise<FreelancerReference | undefined> {
    const rows = await db
      .select()
      .from(freelancer_references)
      .where(eq(freelancer_references.id, id))
      .limit(1);
    return rows[0];
  }

  async updateReferenceVerification(
    id: number,
    data: Partial<FreelancerReference>
  ): Promise<FreelancerReference | undefined> {
    const rows = await db
      .update(freelancer_references)
      .set(data)
      .where(eq(freelancer_references.id, id))
      .returning();
    return rows[0];
  }

  async getRecentReferencesByEmail(
    email: string,
    hoursBack: number
  ): Promise<FreelancerReference[]> {
    const cutoff = new Date(Date.now() - hoursBack * 60 * 60 * 1000);
    return db
      .select()
      .from(freelancer_references)
      .where(
        and(
          eq(freelancer_references.referee_email, email),
          gte(freelancer_references.created_at, cutoff)
        )
      );
  }

  async createReferenceRequest(data: InsertReferenceRequest): Promise<ReferenceRequest> {
    const rows = await db.insert(reference_requests).values(data).returning();
    return rows[0];
  }

  async getReferenceRequests(freelancerId: number): Promise<ReferenceRequest[]> {
    return db
      .select()
      .from(reference_requests)
      .where(eq(reference_requests.freelancer_id, freelancerId))
      .orderBy(desc(reference_requests.created_at));
  }

  async getReferenceRequestById(id: number): Promise<ReferenceRequest | undefined> {
    const rows = await db
      .select()
      .from(reference_requests)
      .where(eq(reference_requests.id, id))
      .limit(1);
    return rows[0];
  }

  async updateReferenceRequest(
    id: number,
    data: Partial<ReferenceRequest>
  ): Promise<ReferenceRequest | undefined> {
    const rows = await db
      .update(reference_requests)
      .set(data)
      .where(eq(reference_requests.id, id))
      .returning();
    return rows[0];
  }

  async getPendingReminders(daysSinceRequest: number): Promise<ReferenceRequest[]> {
    const cutoff = new Date(Date.now() - daysSinceRequest * 24 * 60 * 60 * 1000);
    return db
      .select()
      .from(reference_requests)
      .where(
        and(
          eq(reference_requests.status, "pending"),
          eq(reference_requests.reminder_sent, false),
          lte(reference_requests.created_at, cutoff)
        )
      );
  }

  async createReferenceReport(data: InsertReferenceReport): Promise<ReferenceReport> {
    const rows = await db.insert(reference_reports).values(data).returning();
    return rows[0];
  }

  async getReferenceReports(referenceId: number): Promise<ReferenceReport[]> {
    return db
      .select()
      .from(reference_reports)
      .where(eq(reference_reports.reference_id, referenceId))
      .orderBy(desc(reference_reports.created_at));
  }

  async getJobsForBatchWindow(window: "morning" | "afternoon"): Promise<Job[]> {
    return db
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.is_published, true),
          isNull(jobs.deleted_at),
          eq(jobs.notification_batch_window as any, window),
          isNull(jobs.notification_sent_at as any),
          eq(jobs.is_urgent as any, false)
        )
      );
  }

  async updateJobBatchNotification(
    jobId: number,
    batchWindow: string | null,
    sentAt: Date | null
  ): Promise<void> {
    await db
      .update(jobs)
      .set({
        notification_batch_window: batchWindow as any,
        notification_sent_at: sentAt as any,
        updated_at: new Date(),
      })
      .where(eq(jobs.id, jobId));
  }

  async updateJobUrgencyAndBatch(
    jobId: number,
    isUrgent: boolean,
    batchWindow: string | null
  ): Promise<void> {
    await db
      .update(jobs)
      .set({
        is_urgent: isUrgent as any,
        notification_batch_window: batchWindow as any,
        updated_at: new Date(),
      })
      .where(eq(jobs.id, jobId));
  }

  async updateFreelancerLastJobAlertSent(userId: number): Promise<void> {
    await db
      .update(users)
      .set({ last_job_alert_sent_at: new Date() as any, updated_at: new Date() })
      .where(eq(users.id, userId));
  }

  async getFreelancerJobAlertPrefs(userId: number): Promise<{
    jobAlertsOptOut: boolean;
    lastJobAlertSentAt: Date | null;
    jobAlertFrequencyPreference: string;
  }> {
    const result = await db
      .select({
        jobAlertsOptOut: users.job_alerts_opt_out,
        lastJobAlertSentAt: users.last_job_alert_sent_at,
        jobAlertFrequencyPreference: users.job_alert_frequency_preference,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!result[0]) {
      return {
        jobAlertsOptOut: false,
        lastJobAlertSentAt: null,
        jobAlertFrequencyPreference: "instant",
      };
    }
    return {
      jobAlertsOptOut: result[0].jobAlertsOptOut ?? false,
      lastJobAlertSentAt: result[0].lastJobAlertSentAt ?? null,
      jobAlertFrequencyPreference: result[0].jobAlertFrequencyPreference ?? "instant",
    };
  }

  async setJobNotificationSentAt(jobId: number): Promise<void> {
    await db
      .update(jobs)
      .set({
        notification_sent_at: new Date() as any,
        notification_batch_window: null as any,
        updated_at: new Date(),
      })
      .where(eq(jobs.id, jobId));
  }

  async setManualNotificationTimestamps(jobId: number, freelancerUserIds: number[]): Promise<void> {
    const now = new Date();
    await db
      .update(jobs)
      .set({ notification_sent_at: now as any, last_notified_at: now, updated_at: now })
      .where(eq(jobs.id, jobId));

    if (freelancerUserIds.length > 0) {
      await db
        .update(users)
        .set({ last_job_alert_sent_at: now as any, updated_at: now })
        .where(inArray(users.id, freelancerUserIds));
    }
  }

  async getAdminTeams(
    page: number,
    limit: number,
    search?: string,
    sort?: string
  ): Promise<{
    teams: Array<{
      company_user_id: number;
      company_name: string | null;
      owner_email: string;
      owner_first_name: string | null;
      owner_last_name: string | null;
      member_count: number;
      pending_invitations: number;
      active_jobs: number;
      closed_jobs: number;
      total_hired: number;
      created_at: Date;
    }>;
    total: number;
  }> {
    const offset = (page - 1) * limit;

    const conditions: any[] = [eq(users.role, "recruiter"), isNull(users.deleted_at)];

    if (search) {
      conditions.push(
        or(
          ilike(users.email, `%${search}%`),
          ilike(users.first_name, `%${search}%`),
          ilike(users.last_name, `%${search}%`),
          ilike(recruiter_profiles.company_name, `%${search}%`)
        )
      );
    }

    const whereClause = and(...conditions);

    const [totalResult] = await db
      .select({ count: count() })
      .from(users)
      .leftJoin(recruiter_profiles, eq(recruiter_profiles.user_id, users.id))
      .where(whereClause);

    const recruiterRows = await db
      .select({
        user_id: users.id,
        email: users.email,
        first_name: users.first_name,
        last_name: users.last_name,
        created_at: users.created_at,
        company_name: recruiter_profiles.company_name,
      })
      .from(users)
      .leftJoin(recruiter_profiles, eq(recruiter_profiles.user_id, users.id))
      .where(whereClause)
      .orderBy(
        sort === "oldest"
          ? asc(users.created_at)
          : sort === "company"
            ? asc(recruiter_profiles.company_name)
            : sort === "email"
              ? asc(users.email)
              : desc(users.created_at)
      )
      .limit(limit)
      .offset(offset);

    if (recruiterRows.length === 0) {
      return { teams: [], total: totalResult?.count || 0 };
    }

    const recruiterIds = recruiterRows.map((r) => r.user_id);

    const [memberStats, jobStats, hiredStats] = await Promise.all([
      db
        .select({
          company_id: teamMembers.companyId,
          total: count(),
          pending: sql<number>`count(*) filter (where ${teamMembers.inviteAccepted} = false)`,
          accepted: sql<number>`count(*) filter (where ${teamMembers.inviteAccepted} = true)`,
        })
        .from(teamMembers)
        .where(inArray(teamMembers.companyId, recruiterIds))
        .groupBy(teamMembers.companyId),

      db
        .select({
          recruiter_id: jobs.recruiter_id,
          active: sql<number>`count(*) filter (where ${jobs.status} = 'active' or ${jobs.status} = 'paused')`,
          closed: sql<number>`count(*) filter (where ${jobs.status} = 'closed')`,
        })
        .from(jobs)
        .where(inArray(jobs.recruiter_id, recruiterIds))
        .groupBy(jobs.recruiter_id),

      db
        .select({
          recruiter_id: jobs.recruiter_id,
          hired: sql<number>`count(${job_applications.id}) filter (where ${job_applications.status} = 'hired')`,
        })
        .from(jobs)
        .leftJoin(job_applications, eq(job_applications.job_id, jobs.id))
        .where(inArray(jobs.recruiter_id, recruiterIds))
        .groupBy(jobs.recruiter_id),
    ]);

    const memberMap = new Map(memberStats.map((m) => [m.company_id, m]));
    const jobMap = new Map(jobStats.map((j) => [j.recruiter_id, j]));
    const hiredMap = new Map(hiredStats.map((h) => [h.recruiter_id, h]));

    const teams = recruiterRows.map((r) => {
      const m = memberMap.get(r.user_id);
      const j = jobMap.get(r.user_id);
      const h = hiredMap.get(r.user_id);
      return {
        company_user_id: r.user_id,
        company_name: r.company_name ?? null,
        owner_email: r.email,
        owner_first_name: r.first_name ?? null,
        owner_last_name: r.last_name ?? null,
        member_count: m ? Number(m.accepted) : 0,
        pending_invitations: m ? Number(m.pending) : 0,
        active_jobs: j ? Number(j.active) : 0,
        closed_jobs: j ? Number(j.closed) : 0,
        total_hired: h ? Number(h.hired) : 0,
        created_at: r.created_at,
      };
    });

    return { teams, total: totalResult?.count || 0 };
  }

  async getAdminTeamDetail(companyUserId: number): Promise<{
    company: {
      company_user_id: number;
      company_name: string | null;
      owner_email: string;
      owner_first_name: string | null;
      owner_last_name: string | null;
      member_count: number;
      pending_invitations: number;
      active_jobs: number;
      closed_jobs: number;
      total_hired: number;
      created_at: Date;
      website_url: string | null;
      location: string | null;
      company_type: string | null;
    };
    members: Array<{
      id: number;
      user_id: number | null;
      email: string;
      name: string;
      role: string;
      joined_at: Date | null;
      invite_accepted: boolean;
      account_status: string | null;
      jobs_posted: number;
    }>;
    jobs: Array<{
      id: number;
      title: string;
      status: string | null;
      is_published: boolean;
      created_at: Date;
      application_count: number;
      hired_count: number;
      recruiter_name: string;
    }>;
  } | null> {
    const [ownerRow] = await db
      .select({
        user_id: users.id,
        email: users.email,
        first_name: users.first_name,
        last_name: users.last_name,
        created_at: users.created_at,
        company_name: recruiter_profiles.company_name,
        website_url: recruiter_profiles.website_url,
        location: recruiter_profiles.location,
        company_type: recruiter_profiles.company_type,
      })
      .from(users)
      .leftJoin(recruiter_profiles, eq(recruiter_profiles.user_id, users.id))
      .where(and(eq(users.id, companyUserId), isNull(users.deleted_at)))
      .limit(1);

    if (!ownerRow) return null;

    const memberRows = await db
      .select({
        id: teamMembers.id,
        user_id: teamMembers.userId,
        invited_email: teamMembers.invitedEmail,
        role: teamMembers.role,
        joined_at: teamMembers.inviteAcceptedAt,
        invite_accepted: teamMembers.inviteAccepted,
        member_first_name: users.first_name,
        member_last_name: users.last_name,
        member_email: users.email,
        account_status: users.status,
      })
      .from(teamMembers)
      .leftJoin(users, eq(users.id, teamMembers.userId))
      .where(eq(teamMembers.companyId, companyUserId))
      .orderBy(desc(teamMembers.createdAt));

    const memberUserIds = memberRows
      .filter((m) => m.user_id !== null)
      .map((m) => m.user_id as number);

    const allRecruiterIds = [companyUserId, ...memberUserIds];

    const [jobRows, appStats] = await Promise.all([
      db
        .select({
          id: jobs.id,
          title: jobs.title,
          status: jobs.status,
          is_published: jobs.is_published,
          created_at: jobs.created_at,
          recruiter_id: jobs.recruiter_id,
        })
        .from(jobs)
        .where(inArray(jobs.recruiter_id, allRecruiterIds))
        .orderBy(desc(jobs.created_at)),

      db
        .select({
          job_id: job_applications.job_id,
          total: count(),
          hired: sql<number>`count(*) filter (where ${job_applications.status} = 'hired')`,
        })
        .from(job_applications)
        .groupBy(job_applications.job_id),
    ]);

    const appMap = new Map(appStats.map((a) => [a.job_id, a]));

    const recruiterNameMap = new Map<number, string>();
    recruiterNameMap.set(
      companyUserId,
      [ownerRow.first_name, ownerRow.last_name].filter(Boolean).join(" ") || ownerRow.email
    );
    for (const m of memberRows) {
      if (m.user_id) {
        const name =
          [m.member_first_name, m.member_last_name].filter(Boolean).join(" ") ||
          m.member_email ||
          m.invited_email;
        recruiterNameMap.set(m.user_id, name);
      }
    }

    const enrichedJobs = jobRows.map((j) => {
      const app = appMap.get(j.id);
      return {
        id: j.id,
        title: j.title,
        status: j.status,
        is_published: j.is_published ?? false,
        created_at: j.created_at,
        application_count: app ? Number(app.total) : 0,
        hired_count: app ? Number(app.hired) : 0,
        recruiter_name: recruiterNameMap.get(j.recruiter_id ?? 0) ?? "Unknown",
      };
    });

    const memberCount = memberRows.filter((m) => m.invite_accepted).length;
    const pendingCount = memberRows.filter((m) => !m.invite_accepted).length;
    const activeJobs = jobRows.filter(
      (j) => j.status !== "cancelled" && j.status !== "completed"
    ).length;
    const closedJobs = jobRows.filter(
      (j) => j.status === "cancelled" || j.status === "completed"
    ).length;
    const totalHired = jobRows.reduce((sum, j) => {
      const app = appMap.get(j.id);
      return sum + (app ? Number(app.hired) : 0);
    }, 0);

    const membersList = memberRows.map((m) => {
      const name =
        [m.member_first_name, m.member_last_name].filter(Boolean).join(" ") ||
        m.member_email ||
        m.invited_email;
      const memberJobCount = jobRows.filter((j) => j.recruiter_id === m.user_id).length;
      return {
        id: m.id,
        user_id: m.user_id,
        email: m.member_email || m.invited_email,
        name,
        role: m.role,
        joined_at: m.joined_at,
        invite_accepted: m.invite_accepted,
        account_status: m.account_status,
        jobs_posted: memberJobCount,
      };
    });

    return {
      company: {
        company_user_id: ownerRow.user_id,
        company_name: ownerRow.company_name ?? null,
        owner_email: ownerRow.email,
        owner_first_name: ownerRow.first_name ?? null,
        owner_last_name: ownerRow.last_name ?? null,
        member_count: memberCount,
        pending_invitations: pendingCount,
        active_jobs: activeJobs,
        closed_jobs: closedJobs,
        total_hired: totalHired,
        created_at: ownerRow.created_at,
        website_url: ownerRow.website_url ?? null,
        location: ownerRow.location ?? null,
        company_type: ownerRow.company_type ?? null,
      },
      members: membersList,
      jobs: enrichedJobs,
    };
  }

  async updateSubscriptionTier(userId: number, tier: "free" | "pro"): Promise<User | undefined> {
    const result = await db
      .update(users)
      .set({ subscription_tier: tier })
      .where(eq(users.id, userId))
      .returning();
    cache.clearPattern(`user:${userId}`);
    return result[0];
  }

  async updateStripeCustomer(
    userId: number,
    customerId: string,
    subscriptionId: string | null
  ): Promise<void> {
    await db
      .update(users)
      .set({ stripe_customer_id: customerId, stripe_subscription_id: subscriptionId })
      .where(eq(users.id, userId));
    cache.clearPattern(`user:${userId}`);
  }

  async updateIdVerified(userId: number, verified: boolean, sessionId?: string): Promise<void> {
    await db
      .update(users)
      .set({ id_verified: verified, stripe_identity_session_id: sessionId ?? null })
      .where(eq(users.id, userId));
    cache.clearPattern(`user:${userId}`);
  }

  // ── Guest account upgrade ─────────────────────────────────────────────────────

  async upgradeGuestAccount(
    userId: number,
    data: {
      password: string;
      first_name: string;
      last_name: string;
      role: "freelancer" | "recruiter";
      email_verification_token: string;
      email_verification_expires: Date;
    }
  ): Promise<void> {
    await db
      .update(users)
      .set({
        password: data.password,
        first_name: data.first_name,
        last_name: data.last_name,
        role: data.role,
        status: "pending",
        email_verified: false,
        email_verification_token: data.email_verification_token,
        email_verification_expires: data.email_verification_expires,
        created_via: "email",
        updated_at: new Date(),
      })
      .where(eq(users.id, userId));
  }

  // ── Guest job nudge ───────────────────────────────────────────────────────────

  async getDraftsReadyForNudge(minAgeHours: number): Promise<JobDraft[]> {
    const cutoff = new Date(Date.now() - minAgeHours * 3_600_000);
    return db
      .select()
      .from(job_drafts)
      .where(
        and(
          isNull(job_drafts.consumed_at),
          isNull(job_drafts.nudge_sent_at),
          gt(job_drafts.expires_at, new Date()), // not yet expired
          sql`${job_drafts.created_at} <= ${cutoff.toISOString()}`
        )
      );
  }

  async markDraftNudgeSent(draftId: number, newTokenHash: string): Promise<void> {
    await db
      .update(job_drafts)
      .set({ nudge_sent_at: new Date(), token_hash: newTokenHash })
      .where(eq(job_drafts.id, draftId));
  }

  // ── Guest job moderation ─────────────────────────────────────────────────────

  async getPendingGuestJobs(): Promise<(Job & { contact_email: string | null })[]> {
    const rows = await db
      .select({
        job: jobs,
        contact_email: users.email,
      })
      .from(jobs)
      .leftJoin(users, eq(jobs.posted_by_user_id, users.id))
      .where(
        and(
          eq(jobs.poster_type as any, "guest"),
          eq(jobs.moderation_status as any, "pending"),
          // Direct offers are guest + pending too, but they are private
          // messages to one freelancer — never publication candidates. Keep
          // them out of the queue so they can't be approved onto the board.
          ne(jobs.status as any, "private"),
          isNull(jobs.deleted_at)
        )
      )
      .orderBy(asc(jobs.created_at));
    return rows.map((r) => ({ ...r.job, contact_email: r.contact_email ?? null }));
  }

  async moderateJob(
    jobId: number,
    decision: "approved" | "rejected",
    moderatorUserId: number,
    note?: string
  ): Promise<Job> {
    // Defence in depth: moderation couples moderation_status to status, so a
    // private job (e.g. a direct offer) must never be moderated — approving
    // would publish it, rejecting would close a live private arrangement.
    const existing = await this.getJobById(jobId);
    if (existing && !existing.is_published) {
      throw new Error("An unpublished job cannot be moderated for publication");
    }
    const isApproved = decision === "approved";
    const [updated] = await db
      .update(jobs)
      .set({
        moderation_status: decision as any,
        moderated_at: new Date(),
        moderated_by_user_id: moderatorUserId,
        moderation_note: note ?? null,
        is_published: isApproved,
        ...(isApproved ? {} : { status: "cancelled" as const }),
      })
      .where(eq(jobs.id, jobId))
      .returning();
    return updated;
  }

  // Read-only oversight: recent direct offers (a private, guest-posted job with
  // its enquired booking), newest first. No moderation — direct offers are
  // private arrangements, surfaced for visibility and abuse-spotting only.
  async listDirectOffersForAdmin(limit = 100) {
    const freelancerUser = alias(users, "direct_offer_freelancer");
    const rows = await db
      .select({
        bookingId: bookings.id,
        bookingStatus: bookings.status,
        createdAt: bookings.createdAt,
        agreedRate: bookings.agreedRate,
        currency: bookings.currency,
        reportedAt: bookings.reported_at,
        reportReason: bookings.report_reason,
        jobId: jobs.id,
        jobTitle: jobs.title,
        eventDate: jobs.event_date,
        clientFirst: users.first_name,
        clientLast: users.last_name,
        clientEmail: users.email,
        freelancerFirst: freelancerUser.first_name,
        freelancerLast: freelancerUser.last_name,
      })
      .from(bookings)
      .innerJoin(jobs, eq(bookings.jobId, jobs.id))
      .innerJoin(users, eq(bookings.employerId, users.id))
      .innerJoin(freelancerUser, eq(bookings.freelancerId, freelancerUser.id))
      .where(and(eq(jobs.poster_type as any, "guest"), eq(jobs.status as any, "private")))
      // Reported offers first so they can't sink below the limit as new offers
      // arrive. NULLS LAST is explicit: Postgres sorts DESC nulls-first by
      // default, which would otherwise float the unreported offers to the top.
      .orderBy(sql`${bookings.reported_at} desc nulls last`, desc(bookings.createdAt))
      .limit(limit);
    return rows;
  }

  // Admin user ids (by role), for in-app notifications such as a reported offer.
  async listAdminUserIds(): Promise<number[]> {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role as any, "admin"));
    return rows.map((r) => r.id);
  }

  // ── Guest job drafts ────────────────────────────────────────────────────────

  async createJobDraft(data: {
    payload: object;
    contact_name: string;
    contact_email: string;
    token_hash: string;
    ip_address?: string;
    user_agent?: string;
    terms_version: string;
    expires_at: Date;
  }): Promise<JobDraft> {
    const [draft] = await db
      .insert(job_drafts)
      .values({
        payload: data.payload,
        contact_name: data.contact_name,
        contact_email: data.contact_email.toLowerCase(),
        token_hash: data.token_hash,
        ip_address: data.ip_address ?? null,
        user_agent: data.user_agent ?? null,
        terms_version: data.terms_version,
        expires_at: data.expires_at,
      })
      .returning();
    return draft;
  }

  async getJobDraftByTokenHash(tokenHash: string): Promise<JobDraft | undefined> {
    const [draft] = await db
      .select()
      .from(job_drafts)
      .where(eq(job_drafts.token_hash, tokenHash))
      .limit(1);
    return draft;
  }

  async consumeJobDraft(draftId: number, publishedJobId: number): Promise<void> {
    await db
      .update(job_drafts)
      .set({ consumed_at: new Date(), published_job_id: publishedJobId })
      .where(eq(job_drafts.id, draftId));
  }

  async expireJobDraft(draftId: number): Promise<void> {
    await db.update(job_drafts).set({ consumed_at: new Date() }).where(eq(job_drafts.id, draftId));
  }

  async createGuestApplicationToken(data: {
    token_hash: string;
    application_id: number;
    job_id: number;
    guest_email: string;
    expires_at: Date;
  }): Promise<GuestApplicationToken> {
    const [token] = await db.insert(guest_application_tokens).values(data).returning();
    return token;
  }

  async getGuestApplicationToken(tokenHash: string): Promise<GuestApplicationToken | undefined> {
    const [token] = await db
      .select()
      .from(guest_application_tokens)
      .where(eq(guest_application_tokens.token_hash, tokenHash))
      .limit(1);
    return token;
  }

  async markGuestApplicationTokenViewed(tokenHash: string): Promise<void> {
    await db
      .update(guest_application_tokens)
      .set({ viewed_at: new Date() })
      .where(eq(guest_application_tokens.token_hash, tokenHash));
  }

  // ── Billing profiles ─────────────────────────────────────────────────────────

  async getBillingProfile(userId: number): Promise<FreelancerBillingProfile | undefined> {
    const [row] = await db
      .select()
      .from(freelancer_billing_profiles)
      .where(eq(freelancer_billing_profiles.user_id, userId))
      .limit(1);
    return row;
  }

  async upsertBillingProfile(
    userId: number,
    data: Partial<InsertFreelancerBillingProfile>
  ): Promise<FreelancerBillingProfile> {
    const existing = await this.getBillingProfile(userId);
    if (existing) {
      const [updated] = await db
        .update(freelancer_billing_profiles)
        .set({ ...data, updated_at: new Date() })
        .where(eq(freelancer_billing_profiles.user_id, userId))
        .returning();
      return updated;
    }
    const [created] = await db
      .insert(freelancer_billing_profiles)
      .values({ user_id: userId, ...data })
      .returning();
    return created;
  }

  // ── VAT payments ─────────────────────────────────────────────────────────────

  async listVatPayments(freelancerId: number): Promise<VatPayment[]> {
    return db
      .select()
      .from(vat_payments)
      .where(eq(vat_payments.freelancer_id, freelancerId))
      .orderBy(desc(vat_payments.period_end));
  }

  async upsertVatPayment(
    freelancerId: number,
    data: {
      period_start: string;
      period_end: string;
      amount_pence: number;
      paid_date: string;
      notes: string | null;
    }
  ): Promise<VatPayment> {
    const [row] = await db
      .insert(vat_payments)
      .values({ freelancer_id: freelancerId, ...data })
      .onConflictDoUpdate({
        target: [vat_payments.freelancer_id, vat_payments.period_end],
        set: {
          period_start: data.period_start,
          amount_pence: data.amount_pence,
          paid_date: data.paid_date,
          notes: data.notes,
          updated_at: new Date(),
        },
      })
      .returning();
    return row;
  }

  async deleteVatPayment(freelancerId: number, id: number): Promise<boolean> {
    const rows = await db
      .delete(vat_payments)
      .where(and(eq(vat_payments.id, id), eq(vat_payments.freelancer_id, freelancerId)))
      .returning({ id: vat_payments.id });
    return rows.length > 0;
  }

  // ── Invoices ─────────────────────────────────────────────────────────────────

  async getInvoice(id: number): Promise<Invoice | undefined> {
    const [row] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
    return row;
  }

  async getInvoicesByFreelancer(freelancerId: number, status?: string): Promise<Invoice[]> {
    const conditions = [eq(invoices.freelancer_id, freelancerId)];
    if (status) conditions.push(eq(invoices.status as any, status));
    return db
      .select()
      .from(invoices)
      .where(and(...conditions))
      .orderBy(desc(invoices.created_at));
  }

  async getInvoiceByBooking(bookingId: number): Promise<Invoice | undefined> {
    const [row] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.booking_id, bookingId))
      .limit(1);
    return row;
  }

  async getBookingByJobAndFreelancer(
    jobId: number,
    freelancerId: number
  ): Promise<Booking | undefined> {
    const [row] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.jobId, jobId), eq(bookings.freelancerId, freelancerId)))
      .limit(1);
    return row;
  }

  async createInvoice(data: InsertInvoice): Promise<Invoice> {
    const [row] = await db.insert(invoices).values(data).returning();
    if (!row) throw new Error("Failed to create invoice");
    return row;
  }

  async updateInvoice(id: number, data: Partial<InsertInvoice>): Promise<Invoice | undefined> {
    const [row] = await db
      .update(invoices)
      .set({ ...data, updated_at: new Date() })
      .where(eq(invoices.id, id))
      .returning();
    return row;
  }

  async allocateInvoiceNumber(billingProfileId: number): Promise<string> {
    // SELECT ... FOR UPDATE to prevent concurrent duplicates
    const result = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select()
        .from(freelancer_billing_profiles)
        .where(eq(freelancer_billing_profiles.id, billingProfileId))
        .for("update")
        .limit(1);
      if (!profile) throw new Error("Billing profile not found");
      const num = profile.next_invoice_number;
      await tx
        .update(freelancer_billing_profiles)
        .set({ next_invoice_number: num + 1, updated_at: new Date() })
        .where(eq(freelancer_billing_profiles.id, billingProfileId));
      return `${profile.invoice_prefix}-${String(num).padStart(4, "0")}`;
    });
    return result;
  }

  async markInvoiceSent(id: number, messageId: number, external: boolean): Promise<Invoice> {
    const [row] = await db
      .update(invoices)
      .set({
        status: "sent",
        sent_at: new Date(),
        sent_message_id: external ? null : messageId,
        marked_sent_externally: external,
        updated_at: new Date(),
      })
      .where(eq(invoices.id, id))
      .returning();
    if (!row) throw new Error("Invoice not found");
    return row;
  }

  async markInvoicePaid(id: number, amountPence?: number, paidAt?: Date): Promise<Invoice> {
    const [row] = await db
      .update(invoices)
      .set({
        status: "paid",
        paid_at: paidAt ?? new Date(),
        paid_amount_pence: amountPence ?? null,
        updated_at: new Date(),
      })
      .where(eq(invoices.id, id))
      .returning();
    if (!row) throw new Error("Invoice not found");
    return row;
  }

  async flipOverdueInvoices(): Promise<number> {
    const now = ukToday(); // YYYY-MM-DD
    const result = await db
      .update(invoices)
      .set({ status: "overdue", updated_at: new Date() })
      .where(and(eq(invoices.status as any, "sent"), sql`${invoices.due_date} < ${now}`))
      .returning({ id: invoices.id });
    return result.length;
  }

  // ── Invoice reminders ─────────────────────────────────────────────────────────

  async getRemindersForInvoice(invoiceId: number): Promise<InvoiceReminder[]> {
    return db.select().from(invoice_reminders).where(eq(invoice_reminders.invoice_id, invoiceId));
  }

  async recordReminder(data: InsertInvoiceReminder): Promise<InvoiceReminder> {
    const [row] = await db
      .insert(invoice_reminders)
      .values(data)
      .onConflictDoUpdate({
        target: [invoice_reminders.invoice_id, invoice_reminders.stage],
        set: { action: data.action, message_id: data.message_id ?? null, actioned_at: new Date() },
      })
      .returning();
    return row;
  }
  // ── Earnings clients ─────────────────────────────────────────────────────────

  async listEarningsClients(freelancerId: number): Promise<EarningsClient[]> {
    return db
      .select()
      .from(earnings_clients)
      .where(
        and(eq(earnings_clients.freelancer_id, freelancerId), eq(earnings_clients.archived, false))
      )
      .orderBy(asc(earnings_clients.name));
  }

  async listClientsWithStats(
    freelancerId: number
  ): Promise<(EarningsClient & { invoice_count: number; last_invoiced: string | null })[]> {
    const clients = await db
      .select()
      .from(earnings_clients)
      .where(eq(earnings_clients.freelancer_id, freelancerId))
      .orderBy(asc(earnings_clients.name));

    if (clients.length === 0) return [];

    const clientIds = clients.map((c) => c.id);
    const stats = await db
      .select({
        client_id: earnings_entries.client_id,
        invoice_count: count(earnings_entries.invoice_id),
        last_invoiced: sql<
          string | null
        >`max(coalesce(${earnings_entries.invoiced_date}, ${earnings_entries.paid_date}))`,
      })
      .from(earnings_entries)
      .where(
        and(inArray(earnings_entries.client_id, clientIds), isNotNull(earnings_entries.invoice_id))
      )
      .groupBy(earnings_entries.client_id);

    const statsMap = new Map(stats.map((s) => [s.client_id, s]));
    return clients.map((c) => ({
      ...c,
      invoice_count: statsMap.get(c.id)?.invoice_count ?? 0,
      last_invoiced: statsMap.get(c.id)?.last_invoiced ?? null,
    }));
  }

  async getEarningsClient(id: number): Promise<EarningsClient | undefined> {
    const [row] = await db
      .select()
      .from(earnings_clients)
      .where(eq(earnings_clients.id, id))
      .limit(1);
    return row;
  }

  async createEarningsClient(data: InsertEarningsClient): Promise<EarningsClient> {
    const [row] = await db.insert(earnings_clients).values(data).returning();
    return row;
  }

  async updateEarningsClient(
    id: number,
    data: Partial<InsertEarningsClient>
  ): Promise<EarningsClient | undefined> {
    const [row] = await db
      .update(earnings_clients)
      .set({ ...data, updated_at: new Date() })
      .where(eq(earnings_clients.id, id))
      .returning();
    return row;
  }

  async findNearMatchClient(
    freelancerId: number,
    name: string
  ): Promise<{ exact: EarningsClient | null; near: EarningsClient | null }> {
    const norm = normaliseClientName(name);
    const clients = await db
      .select()
      .from(earnings_clients)
      .where(
        and(eq(earnings_clients.freelancer_id, freelancerId), eq(earnings_clients.archived, false))
      );

    // Exact normalised match
    const exact = clients.find((c) => c.normalised_name === norm) ?? null;
    if (exact) return { exact, near: null };

    // Near match: shared token overlap (Jaccard-like on word tokens)
    const tokens = new Set(norm.split(" ").filter(Boolean));
    let bestScore = 0;
    let near: EarningsClient | null = null;
    for (const c of clients) {
      const cTokens = new Set(c.normalised_name.split(" ").filter(Boolean));
      const tokenArr = Array.from(tokens);
      const cTokenArr = Array.from(cTokens);
      const intersection = tokenArr.filter((t) => cTokens.has(t)).length;
      const union = new Set([...tokenArr, ...cTokenArr]).size;
      const score = union > 0 ? intersection / union : 0;
      if (score > 0.5 && score > bestScore) {
        bestScore = score;
        near = c;
      }
    }
    return { exact: null, near };
  }

  async archiveEarningsClient(id: number): Promise<EarningsClient | undefined> {
    const [row] = await db
      .update(earnings_clients)
      .set({ archived: true, updated_at: new Date() })
      .where(eq(earnings_clients.id, id))
      .returning();
    return row;
  }

  async findOrCreateClientByEmployer(
    freelancerId: number,
    employerUserId: number,
    name: string
  ): Promise<EarningsClient> {
    const norm = normaliseClientName(name);
    // Check by employer_user_id first, then fall back to normalised name
    const [byEmployer] = await db
      .select()
      .from(earnings_clients)
      .where(
        and(
          eq(earnings_clients.freelancer_id, freelancerId),
          eq(earnings_clients.employer_user_id, employerUserId)
        )
      )
      .limit(1);
    if (byEmployer) return byEmployer;
    const [byName] = await db
      .select()
      .from(earnings_clients)
      .where(
        and(
          eq(earnings_clients.freelancer_id, freelancerId),
          eq(earnings_clients.normalised_name, norm)
        )
      )
      .limit(1);
    if (byName) return byName;
    return this.createEarningsClient({
      freelancer_id: freelancerId,
      name,
      normalised_name: norm,
      employer_user_id: employerUserId,
    });
  }

  async findOrCreateClientByName(freelancerId: number, name: string): Promise<EarningsClient> {
    const norm = normaliseClientName(name);
    const [existing] = await db
      .select()
      .from(earnings_clients)
      .where(
        and(
          eq(earnings_clients.freelancer_id, freelancerId),
          eq(earnings_clients.normalised_name, norm)
        )
      )
      .limit(1);
    if (existing) return existing;
    return this.createEarningsClient({ freelancer_id: freelancerId, name, normalised_name: norm });
  }

  async backfillClientsFromInvoices(
    freelancerId: number
  ): Promise<{ created: number; updated: number; skipped: number }> {
    const allInvoices = await this.getInvoicesByFreelancer(freelancerId);
    // Group invoices by normalised name, keeping the most recent per name
    const byNorm = new Map<
      string,
      { name: string; details: (typeof allInvoices)[0]["to_details"] }
    >();
    for (const inv of allInvoices) {
      const raw = (inv.to_details as any)?.company || (inv.to_details as any)?.name || "";
      if (!raw?.trim()) continue;
      const norm = normaliseClientName(raw.trim());
      if (!norm) continue;
      if (!byNorm.has(norm)) byNorm.set(norm, { name: raw.trim(), details: inv.to_details });
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const [, { name, details }] of Array.from(byNorm)) {
      const { exact, near } = await this.findNearMatchClient(freelancerId, name);
      if (exact) {
        // Already exists — merge in any fields that are currently null
        const patch: Record<string, unknown> = {};
        const d = details as any;
        if (!exact.contact_name && d?.name) patch.contact_name = d.name;
        if (!exact.contact_email && d?.email) patch.contact_email = d.email;
        if (!exact.address_line1 && d?.address_line1) patch.address_line1 = d.address_line1;
        if (!exact.city && d?.city) patch.city = d.city;
        if (!exact.postcode && d?.postcode) patch.postcode = d.postcode;
        if (!exact.country && d?.country) patch.country = d.country;
        if (Object.keys(patch).length > 0) {
          await this.updateEarningsClient(exact.id, patch as any);
          updated++;
        } else {
          skipped++;
        }
        continue;
      }
      if (near) {
        // Near match — skip to avoid overwriting an existing client name with
        // a variant; the user can merge manually from the Clients screen
        skipped++;
        continue;
      }
      // No match — create
      const d = details as any;
      await this.createEarningsClient({
        freelancer_id: freelancerId,
        name,
        normalised_name: normaliseClientName(name),
        contact_name: d?.name || null,
        contact_email: d?.email || null,
        address_line1: d?.address_line1 || null,
        address_line2: d?.address_line2 || null,
        city: d?.city || null,
        postcode: d?.postcode || null,
        country: d?.country || null,
      });
      created++;
    }

    return { created, updated, skipped };
  }

  // ── Earnings roles ────────────────────────────────────────────────────────────

  async listEarningsRoles(freelancerId: number): Promise<EarningsRole[]> {
    // System roles (freelancer_id IS NULL) + this freelancer's custom roles
    return db
      .select()
      .from(earnings_roles)
      .where(
        and(
          or(isNull(earnings_roles.freelancer_id), eq(earnings_roles.freelancer_id, freelancerId)),
          eq(earnings_roles.archived, false)
        )
      )
      .orderBy(asc(earnings_roles.sort_order), asc(earnings_roles.label));
  }

  async createEarningsRole(data: InsertEarningsRole): Promise<EarningsRole> {
    const [row] = await db.insert(earnings_roles).values(data).returning();
    return row;
  }

  async updateEarningsRole(
    id: number,
    data: Partial<InsertEarningsRole>
  ): Promise<EarningsRole | undefined> {
    const [row] = await db
      .update(earnings_roles)
      .set(data)
      .where(eq(earnings_roles.id, id))
      .returning();
    return row;
  }

  // ── Earnings entries ──────────────────────────────────────────────────────────

  async listEarningsEntries(
    freelancerId: number,
    opts: { status?: string; clientId?: number; roleId?: number; archived?: boolean } = {}
  ): Promise<(EarningsEntry & { client_name: string | null })[]> {
    const conditions = [
      eq(earnings_entries.freelancer_id, freelancerId),
      eq(earnings_entries.archived, opts.archived ?? false),
    ];
    if (opts.status) conditions.push(eq(earnings_entries.status, opts.status as any));
    if (opts.clientId != null) conditions.push(eq(earnings_entries.client_id, opts.clientId));
    if (opts.roleId != null) conditions.push(eq(earnings_entries.role_id, opts.roleId));
    const rows = await db
      .select({
        entry: earnings_entries,
        client_name: earnings_clients.name,
      })
      .from(earnings_entries)
      .leftJoin(earnings_clients, eq(earnings_entries.client_id, earnings_clients.id))
      .where(and(...conditions))
      .orderBy(desc(earnings_entries.work_date));
    return rows.map((r) => ({ ...r.entry, client_name: r.client_name ?? null }));
  }

  async listJobsForSelector(freelancerId: number): Promise<
    {
      id: number;
      description: string;
      work_date: string;
      work_end_date: string | null;
      client_name: string | null;
      booking_id: number | null;
      work_status: string | null;
      job_ref: string | null;
      venue: string | null;
      venue_address: string | null;
      invoice_number: string | null;
    }[]
  > {
    const today = ukToday();
    const rows = await db
      .select({
        id: earnings_entries.id,
        description: earnings_entries.description,
        work_date: earnings_entries.work_date,
        work_end_date: earnings_entries.work_end_date,
        client_name: earnings_clients.name,
        booking_id: earnings_entries.booking_id,
        work_status: earnings_entries.work_status,
        job_ref: earnings_entries.job_ref,
        venue: earnings_entries.venue,
        venue_address: earnings_entries.venue_address,
        invoice_number: invoices.invoice_number,
      })
      .from(earnings_entries)
      .leftJoin(earnings_clients, eq(earnings_entries.client_id, earnings_clients.id))
      .leftJoin(invoices, eq(earnings_entries.invoice_id, invoices.id))
      .where(
        and(eq(earnings_entries.freelancer_id, freelancerId), eq(earnings_entries.archived, false))
      )
      .orderBy(desc(earnings_entries.work_date));

    // Future confirmed work first, then everything else most-recent first
    const future = rows.filter((r) => r.work_date >= today && r.work_status === "confirmed");
    const rest = rows.filter((r) => !(r.work_date >= today && r.work_status === "confirmed"));
    return [...future, ...rest];
  }

  async listEarningsGigs(
    freelancerId: number,
    from: string,
    to: string
  ): Promise<(EarningsEntry & { client_name: string | null })[]> {
    return db
      .select({ ...getTableColumns(earnings_entries), client_name: earnings_clients.name })
      .from(earnings_entries)
      .leftJoin(earnings_clients, eq(earnings_entries.client_id, earnings_clients.id))
      .where(
        and(
          eq(earnings_entries.freelancer_id, freelancerId),
          isNotNull(earnings_entries.work_status),
          eq(earnings_entries.archived, false),
          gte(earnings_entries.work_date, from),
          lte(earnings_entries.work_date, to)
        )
      )
      .orderBy(asc(earnings_entries.work_date));
  }

  async getEarningsEntryWithClient(
    id: number
  ): Promise<(EarningsEntry & { client_name: string | null }) | undefined> {
    const [row] = await db
      .select({ ...getTableColumns(earnings_entries), client_name: earnings_clients.name })
      .from(earnings_entries)
      .leftJoin(earnings_clients, eq(earnings_entries.client_id, earnings_clients.id))
      .where(eq(earnings_entries.id, id))
      .limit(1);
    return row;
  }

  async getEarningsEntry(id: number): Promise<EarningsEntry | undefined> {
    const [row] = await db
      .select()
      .from(earnings_entries)
      .where(eq(earnings_entries.id, id))
      .limit(1);
    return row;
  }

  async getEarningsEntryByBooking(bookingId: number): Promise<EarningsEntry | undefined> {
    const [row] = await db
      .select()
      .from(earnings_entries)
      .where(eq(earnings_entries.booking_id, bookingId))
      .limit(1);
    return row;
  }

  async getEarningsEntryByInvoice(invoiceId: number): Promise<EarningsEntry | undefined> {
    const [row] = await db
      .select()
      .from(earnings_entries)
      .where(eq(earnings_entries.invoice_id, invoiceId))
      .limit(1);
    return row;
  }

  async createEarningsEntry(data: InsertEarningsEntry): Promise<EarningsEntry> {
    // Auto-assign job_ref = JOB-NNN (per freelancer) if not supplied.
    // Wrapped in try/catch so a missing column (pre-migration) never blocks the insert.
    if (!data.job_ref && data.freelancer_id) {
      try {
        const [maxRow] = await db
          .select({ maxRef: sql<string>`MAX(job_ref)` })
          .from(earnings_entries)
          .where(
            and(
              eq(earnings_entries.freelancer_id, data.freelancer_id),
              isNotNull(earnings_entries.job_ref)
            )
          );
        const lastNum = maxRow?.maxRef
          ? parseInt(maxRow.maxRef.replace(/^JOB-0*/, "") || "0", 10)
          : 0;
        data = { ...data, job_ref: `JOB-${String(lastNum + 1).padStart(3, "0")}` };
      } catch {
        // Column not yet migrated — insert without job_ref
      }
    }
    const [row] = await db.insert(earnings_entries).values(normaliseRecordWrite(data)).returning();
    return row;
  }

  async updateEarningsEntry(
    id: number,
    data: Partial<InsertEarningsEntry>
  ): Promise<EarningsEntry | undefined> {
    const [row] = await db
      .update(earnings_entries)
      .set({ ...normaliseRecordWrite(data), updated_at: new Date() })
      .where(eq(earnings_entries.id, id))
      .returning();
    return row;
  }

  async earningsSummary(
    freelancerId: number,
    opts: {
      basis: "cash" | "accruals";
      from: string;
      to: string;
      groupBy?: "client" | "role" | "month";
      currency?: string;
    }
  ): Promise<{
    total_pence: number;
    deductions_pence: number;
    entry_count: number;
    groups: Array<{ key: string; label: string; total_pence: number; entry_count: number }>;
    excluded: {
      needs_review: number;
      needs_review_pence: number;
      unpaid: number;
      unpaid_pence: number;
      other_currency: number;
    };
  }> {
    const currency = opts.currency ?? "GBP";
    const dateCol =
      opts.basis === "cash" ? earnings_entries.paid_date : earnings_entries.invoiced_date;

    // Fetch matching entries in range (SQL-level date filter)
    const rows = await db
      .select()
      .from(earnings_entries)
      .where(
        and(
          eq(earnings_entries.freelancer_id, freelancerId),
          eq(earnings_entries.archived, false),
          sql`${dateCol} >= ${opts.from}`,
          sql`${dateCol} <= ${opts.to}`
        )
      );

    let total_pence = 0;
    let deductions_pence = 0;
    let entry_count = 0;
    const groupMap = new Map<string, { label: string; total_pence: number; entry_count: number }>();
    const excluded = {
      needs_review: 0,
      needs_review_pence: 0,
      unpaid: 0,
      unpaid_pence: 0,
      other_currency: 0,
    };

    for (const row of rows) {
      if (row.needs_review) {
        excluded.needs_review++;
        excluded.needs_review_pence += row.gross_amount_pence ?? 0;
        continue;
      }
      if (row.currency !== currency) {
        excluded.other_currency++;
        continue;
      }

      // On cash basis use paid_amount_pence, falling back to gross when marked paid but amount absent
      const amount =
        opts.basis === "cash"
          ? (row.paid_amount_pence ?? (row.status === "paid" ? row.gross_amount_pence : null))
          : row.gross_amount_pence;
      if (amount == null) {
        // Not yet paid — this is correct cash-basis behaviour, not an error
        excluded.unpaid++;
        excluded.unpaid_pence += row.gross_amount_pence ?? 0;
        continue;
      }

      total_pence += amount;
      deductions_pence += row.deductions_pence ?? 0;
      entry_count++;

      // Grouping
      let gKey: string;
      let gLabel: string;
      if (opts.groupBy === "client") {
        gKey = `client:${row.client_id ?? "none"}`;
        gLabel = "(no client)";
      } else if (opts.groupBy === "role") {
        gKey = `role:${row.role_id ?? "none"}`;
        gLabel = "(no role)";
      } else if (opts.groupBy === "month") {
        const d = (opts.basis === "cash" ? row.paid_date : (row.invoiced_date ?? row.work_date))!;
        gKey = `month:${d.slice(0, 7)}`;
        gLabel = d.slice(0, 7);
      } else {
        gKey = "all";
        gLabel = "All";
      }

      const g = groupMap.get(gKey) ?? { label: gLabel, total_pence: 0, entry_count: 0 };
      g.total_pence += amount;
      g.entry_count++;
      groupMap.set(gKey, g);
    }

    // Resolve client/role labels from DB when needed
    if (opts.groupBy === "client" || opts.groupBy === "role") {
      const ids = Array.from(groupMap.keys())
        .map((k) => parseInt(k.split(":")[1]))
        .filter((n) => !isNaN(n));
      if (ids.length) {
        if (opts.groupBy === "client") {
          const labelRows = await db
            .select({ id: earnings_clients.id, label: earnings_clients.name })
            .from(earnings_clients)
            .where(inArray(earnings_clients.id, ids));
          for (const lr of labelRows) {
            const key = `client:${lr.id}`;
            const g = groupMap.get(key);
            if (g) g.label = lr.label;
          }
        } else {
          const labelRows = await db
            .select({ id: earnings_roles.id, label: earnings_roles.label })
            .from(earnings_roles)
            .where(inArray(earnings_roles.id, ids));
          for (const lr of labelRows) {
            const key = `role:${lr.id}`;
            const g = groupMap.get(key);
            if (g) g.label = lr.label;
          }
        }
      }
    }

    return {
      total_pence,
      deductions_pence,
      entry_count,
      groups: Array.from(groupMap.entries()).map(([key, g]) => ({ key, ...g })),
      excluded,
    };
  }

  // ── Kit items ─────────────────────────────────────────────────────────────────

  async hasBooksRecords(freelancerId: number): Promise<boolean> {
    const [e] = await db
      .select({ id: earnings_entries.id })
      .from(earnings_entries)
      .where(eq(earnings_entries.freelancer_id, freelancerId))
      .limit(1);
    if (e) return true;
    const [x] = await db
      .select({ id: expenses.id })
      .from(expenses)
      .where(eq(expenses.freelancer_id, freelancerId))
      .limit(1);
    return !!x;
  }

  async listKitItems(freelancerId: number, includeDisposed = false): Promise<KitItem[]> {
    const conditions = [eq(kit_items.freelancer_id, freelancerId), eq(kit_items.archived, false)];
    if (!includeDisposed) {
      conditions.push(eq(kit_items.status, "in_service"));
    }
    return db
      .select()
      .from(kit_items)
      .where(and(...conditions))
      .orderBy(asc(kit_items.category), asc(kit_items.name));
  }

  async getKitItem(id: number): Promise<KitItem | undefined> {
    const [row] = await db.select().from(kit_items).where(eq(kit_items.id, id)).limit(1);
    return row;
  }

  async createKitItem(data: InsertKitItem): Promise<KitItem> {
    const [row] = await db.insert(kit_items).values(data).returning();
    return row;
  }

  async updateKitItem(id: number, data: Partial<InsertKitItem>): Promise<KitItem | undefined> {
    const [row] = await db
      .update(kit_items)
      .set({ ...data, updated_at: new Date() })
      .where(eq(kit_items.id, id))
      .returning();
    return row;
  }

  async listKitItemFiles(kitItemId: number): Promise<KitItemFile[]> {
    return db
      .select()
      .from(kit_item_files)
      .where(eq(kit_item_files.kit_item_id, kitItemId))
      .orderBy(asc(kit_item_files.created_at));
  }

  async createKitItemFile(data: Omit<KitItemFile, "id" | "created_at">): Promise<KitItemFile> {
    const [row] = await db.insert(kit_item_files).values(data).returning();
    return row;
  }

  async deleteKitItemFile(id: number): Promise<void> {
    await db.delete(kit_item_files).where(eq(kit_item_files.id, id));
  }

  // ── Expense categories ──────────────────────────────────────────────────────

  async listExpenseCategories(freelancerId: number): Promise<ExpenseCategory[]> {
    return db
      .select()
      .from(expense_categories)
      .where(
        and(
          or(
            isNull(expense_categories.freelancer_id),
            eq(expense_categories.freelancer_id, freelancerId)
          ),
          eq(expense_categories.archived, false)
        )
      )
      .orderBy(asc(expense_categories.sort_order), asc(expense_categories.name));
  }

  async createExpenseCategory(data: InsertExpenseCategory): Promise<ExpenseCategory> {
    const [row] = await db.insert(expense_categories).values(data).returning();
    return row;
  }

  async updateExpenseCategory(
    id: number,
    freelancerId: number,
    data: Partial<InsertExpenseCategory>
  ): Promise<ExpenseCategory | undefined> {
    const [row] = await db
      .update(expense_categories)
      .set({ ...data, updated_at: new Date() })
      .where(and(eq(expense_categories.id, id), eq(expense_categories.freelancer_id, freelancerId)))
      .returning();
    return row;
  }

  // ── Expenses ────────────────────────────────────────────────────────────────

  async listExpenses(
    freelancerId: number,
    opts: {
      from?: string;
      to?: string;
      category_id?: number;
      booking_id?: number;
      earnings_entry_id?: number;
      billable_to_client?: boolean;
      page?: number;
    }
  ): Promise<{ expenses: Expense[]; total: number }> {
    const PAGE_SIZE = 50;
    const offset = ((opts.page ?? 1) - 1) * PAGE_SIZE;

    const conditions = [eq(expenses.freelancer_id, freelancerId), eq(expenses.archived, false)];
    if (opts.from) conditions.push(gte(expenses.expense_date, opts.from));
    if (opts.to) conditions.push(lte(expenses.expense_date, opts.to));
    if (opts.category_id) conditions.push(eq(expenses.category_id, opts.category_id));
    if (opts.booking_id) conditions.push(eq(expenses.booking_id, opts.booking_id));
    if (opts.earnings_entry_id)
      conditions.push(eq(expenses.earnings_entry_id, opts.earnings_entry_id));
    if (opts.billable_to_client !== undefined)
      conditions.push(eq(expenses.billable_to_client, opts.billable_to_client));

    const where = and(...conditions);

    const [rows, [countRow]] = await Promise.all([
      db
        .select()
        .from(expenses)
        .where(where)
        .orderBy(desc(expenses.expense_date), desc(expenses.created_at))
        .limit(PAGE_SIZE)
        .offset(offset),
      db.select({ total: count() }).from(expenses).where(where),
    ]);

    return { expenses: rows, total: Number(countRow?.total ?? 0) };
  }

  async listBillableExpensesForBooking(
    freelancerId: number,
    bookingId: number
  ): Promise<Expense[]> {
    return db
      .select()
      .from(expenses)
      .where(
        and(
          eq(expenses.freelancer_id, freelancerId),
          eq(expenses.booking_id, bookingId),
          eq(expenses.archived, false),
          eq(expenses.billable_to_client, true),
          eq(expenses.rebilled, false)
        )
      )
      .orderBy(expenses.expense_date, expenses.id);
  }

  async getExpense(id: number): Promise<Expense | undefined> {
    const [row] = await db.select().from(expenses).where(eq(expenses.id, id));
    return row;
  }

  async createExpense(data: InsertExpense): Promise<Expense> {
    const [row] = await db.insert(expenses).values(normaliseRecordWrite(data)).returning();
    return row;
  }

  async updateExpense(
    id: number,
    freelancerId: number,
    data: Partial<InsertExpense>
  ): Promise<Expense | undefined> {
    const [row] = await db
      .update(expenses)
      .set({ ...normaliseRecordWrite(data), updated_at: new Date() })
      .where(and(eq(expenses.id, id), eq(expenses.freelancer_id, freelancerId)))
      .returning();
    return row;
  }

  async archiveExpense(id: number, freelancerId: number): Promise<void> {
    await db
      .update(expenses)
      .set({ archived: true, archived_at: new Date(), updated_at: new Date() })
      .where(and(eq(expenses.id, id), eq(expenses.freelancer_id, freelancerId)));
  }

  async listExpensesForExport(
    freelancerId: number,
    from: string,
    to: string
  ): Promise<(Expense & { category_name: string | null })[]> {
    const rows = await db
      .select({
        ...getTableColumns(expenses),
        category_name: expense_categories.name,
      })
      .from(expenses)
      .leftJoin(expense_categories, eq(expenses.category_id, expense_categories.id))
      .where(
        and(
          eq(expenses.freelancer_id, freelancerId),
          eq(expenses.archived, false),
          gte(expenses.expense_date, from),
          lte(expenses.expense_date, to)
        )
      )
      .orderBy(asc(expenses.expense_date));
    return rows as (Expense & { category_name: string | null })[];
  }

  // ── Receipts ────────────────────────────────────────────────────────────────

  async createReceipt(data: InsertReceipt): Promise<Receipt> {
    const [row] = await db.insert(receipts).values(data).returning();
    return row;
  }

  async getReceipt(id: number): Promise<Receipt | undefined> {
    const [row] = await db
      .select()
      .from(receipts)
      .where(and(eq(receipts.id, id), eq(receipts.archived, false)));
    return row;
  }

  async listReceiptsForExpense(expenseId: number, freelancerId: number): Promise<Receipt[]> {
    return db
      .select()
      .from(receipts)
      .where(
        and(
          eq(receipts.expense_id, expenseId),
          eq(receipts.freelancer_id, freelancerId),
          eq(receipts.archived, false)
        )
      )
      .orderBy(asc(receipts.captured_at));
  }

  async listUnattachedReceipts(freelancerId: number): Promise<Receipt[]> {
    return db
      .select()
      .from(receipts)
      .where(
        and(
          eq(receipts.freelancer_id, freelancerId),
          isNull(receipts.expense_id),
          eq(receipts.archived, false)
        )
      )
      .orderBy(desc(receipts.captured_at));
  }

  async countUnattachedReceipts(freelancerId: number): Promise<number> {
    const [row] = await db
      .select({ total: count() })
      .from(receipts)
      .where(
        and(
          eq(receipts.freelancer_id, freelancerId),
          isNull(receipts.expense_id),
          eq(receipts.archived, false)
        )
      );
    return Number(row?.total ?? 0);
  }

  async attachReceipt(
    id: number,
    freelancerId: number,
    expenseId: number | null
  ): Promise<Receipt | undefined> {
    const [row] = await db
      .update(receipts)
      .set({ expense_id: expenseId, updated_at: new Date() })
      .where(and(eq(receipts.id, id), eq(receipts.freelancer_id, freelancerId)))
      .returning();
    return row;
  }

  async archiveReceipt(id: number, freelancerId: number): Promise<void> {
    await db
      .update(receipts)
      .set({ archived: true, updated_at: new Date() })
      .where(and(eq(receipts.id, id), eq(receipts.freelancer_id, freelancerId)));
  }

  // ── Mileage ──────────────────────────────────────────────────────────────────

  async getActiveRates(vehicleType: string, tripDate: string): Promise<MileageRate | undefined> {
    const [row] = await db
      .select()
      .from(mileage_rates)
      .where(
        and(
          eq(mileage_rates.vehicle_type, vehicleType as "car" | "motorcycle" | "bicycle"),
          sql`${mileage_rates.effective_from} <= ${tripDate}::date`
        )
      )
      .orderBy(desc(mileage_rates.effective_from))
      .limit(1);
    return row;
  }

  async listSavedPlaces(freelancerId: number): Promise<SavedPlace[]> {
    return db
      .select()
      .from(saved_places)
      .where(eq(saved_places.freelancer_id, freelancerId))
      .orderBy(asc(saved_places.label));
  }

  async createSavedPlace(data: InsertSavedPlace): Promise<SavedPlace> {
    const [row] = await db.insert(saved_places).values(data).returning();
    return row;
  }

  async deleteSavedPlace(id: number, freelancerId: number): Promise<void> {
    await db
      .delete(saved_places)
      .where(and(eq(saved_places.id, id), eq(saved_places.freelancer_id, freelancerId)));
  }

  async listMileageTrips(
    freelancerId: number,
    from: string,
    to: string,
    opts?: { earnings_entry_id?: number }
  ): Promise<MileageTrip[]> {
    const conditions = [
      eq(mileage_trips.freelancer_id, freelancerId),
      eq(mileage_trips.archived, false),
      sql`${mileage_trips.trip_date} >= ${from}::date`,
      sql`${mileage_trips.trip_date} <= ${to}::date`,
    ];
    if (opts?.earnings_entry_id)
      conditions.push(eq(mileage_trips.earnings_entry_id, opts.earnings_entry_id));
    return db
      .select()
      .from(mileage_trips)
      .where(and(...conditions))
      .orderBy(desc(mileage_trips.trip_date));
  }

  async createMileageTrip(data: InsertMileageTrip): Promise<MileageTrip> {
    const [row] = await db.insert(mileage_trips).values(data).returning();
    return row;
  }

  async updateMileageTrip(
    id: number,
    freelancerId: number,
    data: Partial<InsertMileageTrip>
  ): Promise<MileageTrip | undefined> {
    const [row] = await db
      .update(mileage_trips)
      .set({ ...data, updated_at: new Date() })
      .where(and(eq(mileage_trips.id, id), eq(mileage_trips.freelancer_id, freelancerId)))
      .returning();
    return row;
  }

  async archiveMileageTrip(id: number, freelancerId: number): Promise<void> {
    await db
      .update(mileage_trips)
      .set({ archived: true, updated_at: new Date() })
      .where(and(eq(mileage_trips.id, id), eq(mileage_trips.freelancer_id, freelancerId)));
  }

  async sumMileagePence(freelancerId: number, from: string, to: string): Promise<number> {
    const [row] = await db
      .select({ total: sum(mileage_trips.amount_pence) })
      .from(mileage_trips)
      .where(
        and(
          eq(mileage_trips.freelancer_id, freelancerId),
          eq(mileage_trips.archived, false),
          sql`${mileage_trips.trip_date} >= ${from}::date`,
          sql`${mileage_trips.trip_date} <= ${to}::date`
        )
      );
    return Number(row?.total ?? 0);
  }

  /**
   * Sum miles already logged for a freelancer + vehicle type within a tax year,
   * *before* a given trip (by date, then id) — used to place a new/edited trip
   * correctly relative to the annual threshold.
   * Pass excludeId to omit a trip being edited so it doesn't count itself.
   */
  async ytdMilesBefore(
    freelancerId: number,
    vehicleType: string,
    taxYearFrom: string,
    taxYearTo: string,
    tripDate: string,
    tripId: number | null
  ): Promise<number> {
    const conditions = [
      eq(mileage_trips.freelancer_id, freelancerId),
      eq(mileage_trips.vehicle_type, vehicleType as "car" | "motorcycle" | "bicycle"),
      eq(mileage_trips.archived, false),
      sql`${mileage_trips.trip_date} >= ${taxYearFrom}::date`,
      sql`${mileage_trips.trip_date} <= ${taxYearTo}::date`,
      // Trips strictly before this trip's date, or same date with lower id
      sql`(${mileage_trips.trip_date} < ${tripDate}::date OR (${mileage_trips.trip_date} = ${tripDate}::date AND ${mileage_trips.id} < ${tripId ?? 0}))`,
    ];
    const [row] = await db
      .select({ total: sum(mileage_trips.miles) })
      .from(mileage_trips)
      .where(and(...conditions));
    return Number(row?.total ?? 0);
  }

  // ── Job time entries ─────────────────────────────────────────────────────────

  /**
   * The overtime each job bills (see billableOvertime), for a batch of entries
   * in one query. Entries with no overtime terms, no confirmed figure and no
   * logged time are left out, so callers treat a missing id as "no overtime".
   */
  async overtimeForEntries(
    freelancerId: number,
    entries: Array<
      Pick<
        EarningsEntry,
        "id" | "standard_hours_per_day" | "overtime_rate_pence" | "overtime_hours_confirmed"
      >
    >
  ): Promise<Map<number, BillableOvertime>> {
    const out = new Map<number, BillableOvertime>();
    const relevant = entries.filter(
      (e) => e.standard_hours_per_day != null || e.overtime_hours_confirmed != null
    );
    if (relevant.length === 0) return out;
    const rows = await db
      .select({
        earnings_entry_id: job_time_entries.earnings_entry_id,
        start_time: job_time_entries.start_time,
        finish_time: job_time_entries.finish_time,
        break_minutes: job_time_entries.break_minutes,
      })
      .from(job_time_entries)
      .where(
        and(
          eq(job_time_entries.freelancer_id, freelancerId),
          inArray(
            job_time_entries.earnings_entry_id,
            relevant.map((e) => e.id)
          )
        )
      );
    const byEntry = new Map<number, typeof rows>();
    for (const r of rows) {
      const list = byEntry.get(r.earnings_entry_id) ?? [];
      list.push(r);
      byEntry.set(r.earnings_entry_id, list);
    }
    for (const e of relevant) {
      const ot = billableOvertime(computeOvertime(byEntry.get(e.id) ?? [], e), e);
      if (ot.hours !== null && ot.hours > 0) out.set(e.id, ot);
    }
    return out;
  }

  /**
   * Every job with time logged against it (or a confirmed overtime figure),
   * newest first, with its hours and the overtime it bills — the Time list.
   */
  async listJobsWithTime(freelancerId: number): Promise<
    Array<{
      id: number;
      description: string;
      work_date: string;
      work_end_date: string | null;
      client_name: string | null;
      currency: string;
      days_logged: number;
      worked_minutes: number;
      overtime_hours: number | null;
      overtime_pence: number | null;
      overtime_source: BillableOvertime["source"];
    }>
  > {
    const times = await db
      .select({
        earnings_entry_id: job_time_entries.earnings_entry_id,
        start_time: job_time_entries.start_time,
        finish_time: job_time_entries.finish_time,
        break_minutes: job_time_entries.break_minutes,
      })
      .from(job_time_entries)
      .where(eq(job_time_entries.freelancer_id, freelancerId));
    const byEntry = new Map<number, typeof times>();
    for (const t of times) {
      const list = byEntry.get(t.earnings_entry_id) ?? [];
      list.push(t);
      byEntry.set(t.earnings_entry_id, list);
    }
    const ids = [...byEntry.keys()];
    const entries = await db
      .select({
        id: earnings_entries.id,
        description: earnings_entries.description,
        work_date: earnings_entries.work_date,
        work_end_date: earnings_entries.work_end_date,
        client_name: earnings_clients.name,
        currency: earnings_entries.currency,
        standard_hours_per_day: earnings_entries.standard_hours_per_day,
        overtime_rate_pence: earnings_entries.overtime_rate_pence,
        overtime_hours_confirmed: earnings_entries.overtime_hours_confirmed,
      })
      .from(earnings_entries)
      .leftJoin(earnings_clients, eq(earnings_entries.client_id, earnings_clients.id))
      .where(
        and(
          eq(earnings_entries.freelancer_id, freelancerId),
          eq(earnings_entries.archived, false),
          ids.length > 0
            ? or(
                inArray(earnings_entries.id, ids),
                isNotNull(earnings_entries.overtime_hours_confirmed)
              )
            : isNotNull(earnings_entries.overtime_hours_confirmed)
        )
      )
      .orderBy(desc(earnings_entries.work_date));
    return entries.map((e) => {
      const rows = byEntry.get(e.id) ?? [];
      const calc = computeOvertime(rows, e);
      const ot = billableOvertime(calc, e);
      return {
        id: e.id,
        description: e.description,
        work_date: e.work_date,
        work_end_date: e.work_end_date,
        client_name: e.client_name,
        currency: e.currency,
        days_logged: rows.length,
        worked_minutes: calc.total_worked_minutes,
        overtime_hours: ot.hours !== null && ot.hours > 0 ? ot.hours : null,
        overtime_pence: ot.hours !== null && ot.hours > 0 ? ot.pence : null,
        overtime_source: ot.hours !== null && ot.hours > 0 ? ot.source : null,
      };
    });
  }

  /** The same rows with overtime_hours / overtime_pence added (null when none). */
  async withOvertime<
    T extends Pick<
      EarningsEntry,
      "id" | "standard_hours_per_day" | "overtime_rate_pence" | "overtime_hours_confirmed"
    >,
  >(
    freelancerId: number,
    rows: T[]
  ): Promise<Array<T & { overtime_hours: number | null; overtime_pence: number | null }>> {
    const ot = await this.overtimeForEntries(freelancerId, rows);
    return rows.map((r) => ({
      ...r,
      overtime_hours: ot.get(r.id)?.hours ?? null,
      overtime_pence: ot.get(r.id)?.pence ?? null,
    }));
  }

  async listTimeEntries(freelancerId: number, earningsEntryId: number): Promise<JobTimeEntry[]> {
    return db
      .select()
      .from(job_time_entries)
      .where(
        and(
          eq(job_time_entries.freelancer_id, freelancerId),
          eq(job_time_entries.earnings_entry_id, earningsEntryId)
        )
      )
      .orderBy(asc(job_time_entries.work_date));
  }

  async upsertTimeEntry(
    freelancerId: number,
    earningsEntryId: number,
    workDate: string,
    data: { start_time: string; finish_time: string; break_minutes: number; notes?: string | null }
  ): Promise<JobTimeEntry> {
    const existing = await db
      .select()
      .from(job_time_entries)
      .where(
        and(
          eq(job_time_entries.freelancer_id, freelancerId),
          eq(job_time_entries.earnings_entry_id, earningsEntryId),
          sql`${job_time_entries.work_date} = ${workDate}::date`
        )
      )
      .limit(1);

    if (existing.length > 0) {
      const [row] = await db
        .update(job_time_entries)
        .set({ ...data, updated_at: new Date() })
        .where(eq(job_time_entries.id, existing[0].id))
        .returning();
      return row;
    }

    const [row] = await db
      .insert(job_time_entries)
      .values({
        freelancer_id: freelancerId,
        earnings_entry_id: earningsEntryId,
        work_date: workDate,
        ...data,
      })
      .returning();
    return row;
  }

  async deleteTimeEntry(id: number, freelancerId: number): Promise<void> {
    await db
      .delete(job_time_entries)
      .where(and(eq(job_time_entries.id, id), eq(job_time_entries.freelancer_id, freelancerId)));
  }

  async updateEarningsEntryOvertimeSettings(
    id: number,
    freelancerId: number,
    data: {
      standard_hours_per_day?: number | null;
      overtime_rate_pence?: number | null;
      overtime_hours_confirmed?: string | null;
    }
  ): Promise<boolean> {
    const rows = await db
      .update(earnings_entries)
      .set({ ...data, updated_at: new Date() })
      .where(and(eq(earnings_entries.id, id), eq(earnings_entries.freelancer_id, freelancerId)))
      .returning({ id: earnings_entries.id });
    return rows.length > 0;
  }

  // ── Books audit log ──────────────────────────────────────────────────────────

  async appendAuditLog(data: InsertBooksAuditLog): Promise<BooksAuditLog> {
    const [row] = await db.insert(books_audit_log).values(data).returning();
    return row;
  }

  async listAuditLog(
    freelancerId: number,
    entityType: string,
    entityId: number
  ): Promise<BooksAuditLog[]> {
    return db
      .select()
      .from(books_audit_log)
      .where(
        and(
          eq(books_audit_log.freelancer_id, freelancerId),
          eq(
            books_audit_log.entity_type,
            entityType as "earnings_entry" | "expense" | "mileage_trip"
          ),
          eq(books_audit_log.entity_id, entityId)
        )
      )
      .orderBy(desc(books_audit_log.changed_at));
  }

  // ── Tax rates ────────────────────────────────────────────────────────────────

  async listTaxRates(): Promise<TaxRate[]> {
    return db.select().from(tax_rates).orderBy(asc(tax_rates.effective_from));
  }

  async getTaxRate(taxYear: string): Promise<TaxRate | undefined> {
    const [row] = await db.select().from(tax_rates).where(eq(tax_rates.tax_year, taxYear)).limit(1);
    return row;
  }

  async upsertTaxRate(data: InsertTaxRate): Promise<TaxRate> {
    const [row] = await db
      .insert(tax_rates)
      .values({ ...data, updated_at: new Date() })
      .onConflictDoUpdate({
        target: tax_rates.tax_year,
        set: {
          effective_from: data.effective_from,
          bands: data.bands,
          govuk_etag: data.govuk_etag,
          govuk_checked_at: data.govuk_checked_at,
          stale_flag: data.stale_flag ?? false,
          updated_at: new Date(),
        },
      })
      .returning();
    return row;
  }

  // ── Overdue sync ─────────────────────────────────────────────────────────────

  async countOverdueEntries(
    freelancerId: number,
    from: string,
    to: string
  ): Promise<{ count: number; total_pence: number }> {
    const rows = await db
      .select({
        gross: earnings_entries.gross_amount_pence,
      })
      .from(earnings_entries)
      .where(
        and(
          eq(earnings_entries.freelancer_id, freelancerId),
          eq(earnings_entries.status, "overdue" as const),
          eq(earnings_entries.archived, false),
          sql`${earnings_entries.invoiced_date} >= ${from}`,
          sql`${earnings_entries.invoiced_date} <= ${to}`
        )
      );
    return {
      count: rows.length,
      total_pence: rows.reduce((s, r) => s + (r.gross ?? 0), 0),
    };
  }

  async syncOverdueEntries(freelancerId: number): Promise<number> {
    const today = ukToday(); // YYYY-MM-DD

    // Find invoiced entries where the invoice due_date has passed,
    // OR where invoiced_date + billing profile payment_terms_days < today.
    // We use a raw SQL expression so we can do the date arithmetic in one pass.
    const overdueIds = await db
      .select({ id: earnings_entries.id })
      .from(earnings_entries)
      .leftJoin(invoices, eq(earnings_entries.invoice_id, invoices.id))
      .leftJoin(
        freelancer_billing_profiles,
        eq(freelancer_billing_profiles.user_id, earnings_entries.freelancer_id)
      )
      .where(
        and(
          eq(earnings_entries.freelancer_id, freelancerId),
          eq(earnings_entries.status, "invoiced" as const),
          or(
            // Invoice has an explicit due_date that has passed
            and(isNotNull(invoices.due_date), lt(invoices.due_date, today)),
            // No explicit due_date: fall back to invoiced_date + payment_terms_days
            and(
              isNull(invoices.due_date),
              isNotNull(earnings_entries.invoiced_date),
              sql`${earnings_entries.invoiced_date}::date + COALESCE(${freelancer_billing_profiles.payment_terms_days}, 30) < ${today}::date`
            )
          )
        )
      );

    if (overdueIds.length === 0) return 0;

    const ids = overdueIds.map((r) => r.id);

    await db
      .update(earnings_entries)
      .set({ status: "overdue" as const, updated_at: new Date() })
      .where(inArray(earnings_entries.id, ids));

    // Mirror overdue status onto the linked invoices (sent invoices only)
    await db
      .update(invoices)
      .set({ status: "overdue" as const, updated_at: new Date() })
      .where(
        and(
          inArray(
            invoices.id,
            db
              .select({ id: earnings_entries.invoice_id })
              .from(earnings_entries)
              .where(and(inArray(earnings_entries.id, ids), isNotNull(earnings_entries.invoice_id)))
          ),
          eq(invoices.status, "sent" as const)
        )
      );

    return ids.length;
  }

  async createFileReport(report: {
    attachment_id: number;
    reporter_id: number;
    report_reason: string;
    report_details: string | null;
  }): Promise<any> {
    // For now, just log the report - in production would save to a reports table
    console.log("File report received:", report);
    return {
      id: Date.now(),
      ...report,
      created_at: new Date(),
      status: "pending",
    };
  }

  async createEnquiryWithResponses(data: {
    employerId: number;
    jobId?: number | null;
    eventTitle: string;
    eventDate: string;
    eventEndDate?: string | null;
    callTime?: string | null;
    venueAddress?: string | null;
    roleRequired?: string | null;
    agreedRate?: string | null;
    additionalNotes?: string | null;
    freelancerIds: number[];
    expiresAt?: Date | null;
  }) {
    const { freelancerIds, ...enquiryData } = data;
    const [enquiry] = await db
      .insert(availability_enquiries)
      .values({
        ...enquiryData,
        expiresAt: data.expiresAt ?? new Date(Date.now() + 48 * 60 * 60 * 1000),
      })
      .returning();
    const responseRows = freelancerIds.map((fId) => ({
      enquiryId: enquiry.id,
      freelancerId: fId,
      token: crypto.randomUUID(),
    }));
    const responses = await db.insert(availability_responses).values(responseRows).returning();
    return { enquiry, responses };
  }

  async getEnquiriesForEmployer(employerId: number) {
    const membership = await this.getTeamByMember(employerId);
    let memberIds = [employerId];
    if (membership) {
      const allMembers = await this.getTeamMembers(membership.team.id);
      const ids = allMembers
        .filter((m) => m.member.status === "active")
        .map((m) => m.member.userId)
        .filter((id): id is number => id !== null);
      if (ids.length > 0) memberIds = ids;
    }
    const enquiries = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          memberIds.length === 1
            ? eq(availability_enquiries.employerId, memberIds[0])
            : inArray(availability_enquiries.employerId, memberIds),
          ne(availability_enquiries.status, "archived")
        )
      )
      .orderBy(desc(availability_enquiries.createdAt));
    const withSummary = await Promise.all(
      enquiries.map(async (enq) => {
        const responses = await db
          .select()
          .from(availability_responses)
          .where(eq(availability_responses.enquiryId, enq.id));
        const summary = {
          total: responses.length,
          yes: responses.filter((r) => r.response === "yes").length,
          no: responses.filter((r) => r.response === "no").length,
          maybe: responses.filter((r) => r.response === "maybe").length,
          pending: responses.filter((r) => r.response === null).length,
        };
        return { ...enq, summary };
      })
    );
    return withSummary;
  }

  async getEnquiryResponses(enquiryId: number, employerId: number) {
    const [enquiry] = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          eq(availability_enquiries.id, enquiryId),
          eq(availability_enquiries.employerId, employerId)
        )
      );
    if (!enquiry) return null;
    // Use sequential simple selects to avoid Drizzle join + custom-column issues
    const respRows = await db
      .select()
      .from(availability_responses)
      .where(eq(availability_responses.enquiryId, enquiryId));

    const responses = await Promise.all(
      respRows.map(async (resp) => {
        const [userRow] = await db.select().from(users).where(eq(users.id, resp.freelancerId));
        const [profileRow] = await db
          .select()
          .from(freelancer_profiles)
          .where(eq(freelancer_profiles.user_id, resp.freelancerId));
        const user = userRow
          ? {
              id: userRow.id,
              email: userRow.email,
              firstName: userRow.first_name,
              lastName: userRow.last_name,
            }
          : null;
        const profile = profileRow
          ? {
              first_name: profileRow.first_name,
              last_name: profileRow.last_name,
              profile_photo_url: profileRow.profile_photo_url,
              title: profileRow.title,
            }
          : null;
        return { response: resp, user, profile };
      })
    );
    return { enquiry, responses };
  }

  async recordAvailabilityResponse(token: string, response: "yes" | "no" | "maybe", note?: string) {
    const [existing] = await db
      .select()
      .from(availability_responses)
      .where(eq(availability_responses.token, token));
    if (!existing) return null;
    const [updated] = await db
      .update(availability_responses)
      .set({ response, responseNote: note ?? null, respondedAt: new Date() })
      .where(eq(availability_responses.token, token))
      .returning();
    return updated;
  }

  async getResponseByToken(token: string) {
    // Use sequential simple selects to avoid Drizzle join + custom-column issues
    const [resp] = await db
      .select()
      .from(availability_responses)
      .where(eq(availability_responses.token, token));
    if (!resp) return null;

    const [enquiry] = await db
      .select()
      .from(availability_enquiries)
      .where(eq(availability_enquiries.id, resp.enquiryId));
    if (!enquiry) return null;

    const [userRow] = await db.select().from(users).where(eq(users.id, resp.freelancerId));
    const user = userRow
      ? { firstName: userRow.first_name ?? "there", lastName: userRow.last_name ?? "" }
      : { firstName: "there", lastName: "" };

    return { response: resp, enquiry, user };
  }

  async convertResponseToBooking(responseId: number, employerId: number) {
    const [response] = await db
      .select()
      .from(availability_responses)
      .where(eq(availability_responses.id, responseId));
    if (!response || response.response !== "yes") {
      throw new Error("Response not found or not a yes response");
    }
    const [enquiry] = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          eq(availability_enquiries.id, response.enquiryId),
          eq(availability_enquiries.employerId, employerId)
        )
      );
    if (!enquiry) throw new Error("Enquiry not found or not owned by employer");
    if (response.convertedToBookingId) {
      throw new Error("Already converted to a booking");
    }
    if (!enquiry.jobId) throw new Error("Enquiry has no associated job");
    const [booking] = await db
      .insert(bookings)
      .values({
        jobId: enquiry.jobId,
        employerId,
        freelancerId: response.freelancerId,
        status: "confirmed",
        agreedRate: enquiry.agreedRate,
        callTime: enquiry.callTime,
        venueAddress: enquiry.venueAddress,
        employerNotes: `Converted from availability enquiry #${enquiry.id}`,
      })
      .returning();
    await db
      .update(availability_responses)
      .set({ convertedToBookingId: booking.id, convertedAt: new Date() })
      .where(eq(availability_responses.id, responseId));
    await db.insert(bookingStatusHistory).values({
      bookingId: booking.id,
      fromStatus: null,
      toStatus: "confirmed",
      changedById: employerId,
      note: `Created from availability enquiry #${enquiry.id}`,
    });
    return booking;
  }

  async cancelEnquiry(enquiryId: number, employerId: number) {
    const [enquiry] = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          eq(availability_enquiries.id, enquiryId),
          eq(availability_enquiries.employerId, employerId)
        )
      );
    if (!enquiry) throw new Error("Enquiry not found or not owned by employer");
    if (enquiry.status === "closed") throw new Error("Enquiry already closed");
    const responses = await db
      .select()
      .from(availability_responses)
      .where(eq(availability_responses.enquiryId, enquiryId));
    const [updated] = await db
      .update(availability_enquiries)
      .set({ status: "closed", updatedAt: new Date() })
      .where(eq(availability_enquiries.id, enquiryId))
      .returning();
    return { enquiry: updated, freelancerIds: responses.map((r) => r.freelancerId) };
  }

  async updateEnquiryDetails(
    enquiryId: number,
    employerId: number,
    updates: {
      eventTitle?: string;
      eventDate?: string;
      eventEndDate?: string | null;
      callTime?: string | null;
      venueAddress?: string | null;
      roleRequired?: string | null;
      agreedRate?: string | null;
      additionalNotes?: string | null;
    }
  ) {
    const [enquiry] = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          eq(availability_enquiries.id, enquiryId),
          eq(availability_enquiries.employerId, employerId)
        )
      );
    if (!enquiry) throw new Error("Enquiry not found or not owned by employer");
    if (enquiry.status === "closed") throw new Error("Cannot edit a closed enquiry");
    const SIGNIFICANT_FIELDS = ["eventDate", "eventEndDate", "callTime", "venueAddress"];
    const significantChange = SIGNIFICANT_FIELDS.some(
      (field) =>
        updates[field as keyof typeof updates] !== undefined &&
        updates[field as keyof typeof updates] !== (enquiry as any)[field]
    );
    const [updated] = await db
      .update(availability_enquiries)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(availability_enquiries.id, enquiryId))
      .returning();
    let freelancerIds: number[] = [];
    if (significantChange) {
      const responses = await db
        .select()
        .from(availability_responses)
        .where(eq(availability_responses.enquiryId, enquiryId));
      freelancerIds = responses.map((r) => r.freelancerId);
    }
    return { enquiry: updated, significantChange, freelancerIds };
  }

  async addFreelancersToEnquiry(enquiryId: number, employerId: number, newFreelancerIds: number[]) {
    const [enquiry] = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          eq(availability_enquiries.id, enquiryId),
          eq(availability_enquiries.employerId, employerId)
        )
      );
    if (!enquiry) throw new Error("Enquiry not found or not owned by employer");
    if (enquiry.status === "closed") throw new Error("Cannot add to a closed enquiry");
    const existing = await db
      .select({ freelancerId: availability_responses.freelancerId })
      .from(availability_responses)
      .where(eq(availability_responses.enquiryId, enquiryId));
    const existingIds = new Set(existing.map((r) => r.freelancerId));
    const toAdd = newFreelancerIds.filter((id) => !existingIds.has(id));
    if (toAdd.length === 0) return { enquiry, newResponses: [] };
    const newRows = toAdd.map((fId) => ({
      enquiryId,
      freelancerId: fId,
      token: crypto.randomUUID(),
    }));
    const newResponses = await db.insert(availability_responses).values(newRows).returning();
    return { enquiry, newResponses };
  }

  async removeFreelancerFromEnquiry(enquiryId: number, employerId: number, freelancerId: number) {
    const [enquiry] = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          eq(availability_enquiries.id, enquiryId),
          eq(availability_enquiries.employerId, employerId)
        )
      );
    if (!enquiry) throw new Error("Enquiry not found or not owned by employer");
    if (enquiry.status === "closed") throw new Error("Cannot modify a closed enquiry");
    const [response] = await db
      .select()
      .from(availability_responses)
      .where(
        and(
          eq(availability_responses.enquiryId, enquiryId),
          eq(availability_responses.freelancerId, freelancerId)
        )
      );
    if (!response) throw new Error("Freelancer not on this enquiry");
    if (response.convertedToBookingId) {
      throw new Error("Cannot remove a freelancer who has been booked");
    }
    await db.delete(availability_responses).where(eq(availability_responses.id, response.id));
    return { enquiry, removedResponse: response };
  }

  async archiveEnquiry(enquiryId: number, employerId: number) {
    const [enquiry] = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          eq(availability_enquiries.id, enquiryId),
          eq(availability_enquiries.employerId, employerId)
        )
      );
    if (!enquiry) throw new Error("Enquiry not found or not owned by employer");
    if (enquiry.status === "active") throw new Error("Close the enquiry before archiving");
    if (enquiry.status === "archived") throw new Error("Enquiry already archived");
    const [updated] = await db
      .update(availability_enquiries)
      .set({ status: "archived", updatedAt: new Date() })
      .where(eq(availability_enquiries.id, enquiryId))
      .returning();
    return updated;
  }

  async reactivateEnquiry(enquiryId: number, employerId: number) {
    const [enquiry] = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          eq(availability_enquiries.id, enquiryId),
          eq(availability_enquiries.employerId, employerId)
        )
      );
    if (!enquiry) throw new Error("Enquiry not found or not owned by employer");
    if (enquiry.status !== "archived")
      throw new Error("Only archived enquiries can be reactivated");
    const [updated] = await db
      .update(availability_enquiries)
      .set({ status: "active", updatedAt: new Date() })
      .where(eq(availability_enquiries.id, enquiryId))
      .returning();
    return updated;
  }

  async getArchivedEnquiries(employerId: number) {
    const membership = await this.getTeamByMember(employerId);
    let memberIds = [employerId];
    if (membership) {
      const allMembers = await this.getTeamMembers(membership.team.id);
      const ids = allMembers
        .filter((m) => m.member.status === "active")
        .map((m) => m.member.userId)
        .filter((id): id is number => id !== null);
      if (ids.length > 0) memberIds = ids;
    }
    const enquiries = await db
      .select()
      .from(availability_enquiries)
      .where(
        and(
          memberIds.length === 1
            ? eq(availability_enquiries.employerId, memberIds[0])
            : inArray(availability_enquiries.employerId, memberIds),
          eq(availability_enquiries.status, "archived")
        )
      )
      .orderBy(desc(availability_enquiries.updatedAt));

    const withResponses = await Promise.all(
      enquiries.map(async (enq) => {
        const respRows = await db
          .select()
          .from(availability_responses)
          .where(eq(availability_responses.enquiryId, enq.id));

        const responses = await Promise.all(
          respRows.map(async (resp) => {
            const [userRow] = await db.select().from(users).where(eq(users.id, resp.freelancerId));
            const [profileRow] = await db
              .select()
              .from(freelancer_profiles)
              .where(eq(freelancer_profiles.user_id, resp.freelancerId));
            return {
              response: resp,
              user: userRow
                ? { id: userRow.id, first_name: userRow.first_name, last_name: userRow.last_name }
                : null,
              profile: profileRow
                ? {
                    first_name: profileRow.first_name,
                    last_name: profileRow.last_name,
                    profile_photo_url: profileRow.profile_photo_url,
                    title: profileRow.title,
                  }
                : null,
            };
          })
        );

        const summary = {
          total: responses.length,
          yes: responses.filter((r) => r.response.response === "yes").length,
          no: responses.filter((r) => r.response.response === "no").length,
          maybe: responses.filter((r) => r.response.response === "maybe").length,
          pending: responses.filter((r) => r.response.response === null).length,
        };

        return { ...enq, responses, summary };
      })
    );

    return withResponses;
  }

  // ── Step 8 — Booking helpers ──────────────────────────────

  async getBookingById(bookingId: number) {
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
    return booking ?? null;
  }

  async updateBookingStatus(bookingId: number, status: string, changedById: number, note?: string) {
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
    if (!booking) throw new Error("Booking not found");
    await db.insert(bookingStatusHistory).values({
      bookingId,
      fromStatus: booking.status,
      toStatus: status,
      changedById,
      note: note ?? null,
    });
    const [updated] = await db
      .update(bookings)
      .set({ status, updatedAt: new Date() })
      .where(eq(bookings.id, bookingId))
      .returning();
    return updated;
  }

  async getBookingsForCalendar(employerId: number) {
    const membership = await this.getTeamByMember(employerId);
    let memberIds = [employerId];
    if (membership) {
      const allMembers = await this.getTeamMembers(membership.team.id);
      const ids = allMembers
        .filter((m) => m.member.status === "active")
        .map((m) => m.member.userId)
        .filter((id): id is number => id !== null);
      if (ids.length > 0) memberIds = ids;
    }
    const bookingResults = await db
      .select({
        booking: bookings,
        freelancerFirstName: users.first_name,
        freelancerLastName: users.last_name,
        freelancerPhoto: freelancer_profiles.profile_photo_url,
        freelancerTitle: freelancer_profiles.title,
        jobEventDate: jobs.event_date,
        jobTitle: jobs.title,
      })
      .from(bookings)
      .leftJoin(users, eq(bookings.freelancerId, users.id))
      .leftJoin(freelancer_profiles, eq(freelancer_profiles.user_id, users.id))
      .leftJoin(jobs, eq(bookings.jobId, jobs.id))
      .where(
        memberIds.length === 1
          ? eq(bookings.employerId, memberIds[0])
          : inArray(bookings.employerId, memberIds)
      )
      .orderBy(bookings.createdAt);

    const bookingEvents = bookingResults.map((r) => ({
      ...r.booking,
      calendarType: "booking" as const,
      // Use booking's own event_date first, then fall back to linked job's event_date
      eventDate: r.booking.eventDate ?? r.jobEventDate ?? null,
      freelancerName: `${r.freelancerFirstName ?? ""} ${r.freelancerLastName ?? ""}`.trim(),
      freelancerPhoto: r.freelancerPhoto ?? null,
      freelancerTitle: r.freelancerTitle ?? null,
      jobTitle: r.jobTitle ?? null,
    }));

    // Also fetch jobs for the same employer(s) — exclude closed jobs
    const jobResults = await db
      .select()
      .from(jobs)
      .where(
        and(
          memberIds.length === 1
            ? eq(jobs.recruiter_id, memberIds[0])
            : inArray(jobs.recruiter_id, memberIds),
          ne(jobs.status, "cancelled")
        )
      );

    const jobEvents = jobResults
      .filter((j) => j.event_date) // only jobs with a date appear on the calendar
      .map((j) => ({
        ...j,
        calendarType: "job" as const,
        eventDate: j.event_date,
      }));

    return [...bookingEvents, ...jobEvents];
  }

  // ── Step 3 — Brief storage methods ───────────────────────

  async createBrief(data: {
    bookingId: number;
    employerId: number;
    freelancerId: number;
    eventTitle: string;
    eventDate: string;
    callTime?: string | null;
    venueAddress?: string | null;
    roleRequired?: string | null;
    agreedRate?: string | null;
    details?: string | null;
    dresscode?: string | null;
    parkingInfo?: string | null;
    contactOnDay?: string | null;
    scheduleNotes?: string | null;
  }) {
    const existing = await db.select().from(briefs).where(eq(briefs.bookingId, data.bookingId));
    if (existing.length > 0) {
      throw new Error("A brief has already been sent for this booking");
    }
    const [brief] = await db
      .insert(briefs)
      .values({
        ...data,
        token: crypto.randomUUID(),
        status: "sent",
      })
      .returning();
    return brief;
  }

  async getBriefByBookingId(bookingId: number) {
    const [brief] = await db.select().from(briefs).where(eq(briefs.bookingId, bookingId));
    if (!brief) return null;
    const attachments = await db
      .select()
      .from(brief_attachments)
      .where(eq(brief_attachments.briefId, brief.id));
    return { ...brief, attachments };
  }

  async getBriefByToken(token: string) {
    const [brief] = await db.select().from(briefs).where(eq(briefs.token, token));
    if (!brief) return null;
    const attachments = await db
      .select()
      .from(brief_attachments)
      .where(eq(brief_attachments.briefId, brief.id));
    const employer = await this.getRecruiterProfile(brief.employerId);
    return {
      brief: { ...brief, attachments },
      employerName: employer?.company_name ?? "Your employer",
    };
  }

  async acknowledgeBrief(token: string, note?: string) {
    const [brief] = await db.select().from(briefs).where(eq(briefs.token, token));
    if (!brief) return null;
    if (brief.status === "acknowledged") return brief;
    const [updated] = await db
      .update(briefs)
      .set({
        status: "acknowledged",
        acknowledgedAt: new Date(),
        acknowledgementNote: note ?? null,
        updatedAt: new Date(),
      })
      .where(eq(briefs.token, token))
      .returning();
    return updated;
  }

  async addBriefAttachment(data: {
    briefId: number;
    objectPath: string;
    originalFilename: string;
    fileType: string;
    fileSize: number;
  }) {
    const [attachment] = await db.insert(brief_attachments).values(data).returning();
    return attachment;
  }

  async getBriefTemplates(employerId: number) {
    return db
      .select()
      .from(brief_templates)
      .where(eq(brief_templates.employerId, employerId))
      .orderBy(brief_templates.name);
  }

  async createBriefTemplate(data: {
    employerId: number;
    name: string;
    details?: string | null;
    callTime?: string | null;
    venueAddress?: string | null;
    roleRequired?: string | null;
    dresscode?: string | null;
    parkingInfo?: string | null;
    contactOnDay?: string | null;
    scheduleNotes?: string | null;
  }) {
    const [template] = await db.insert(brief_templates).values(data).returning();
    return template;
  }

  async deleteBriefTemplate(templateId: number, employerId: number) {
    const [deleted] = await db
      .delete(brief_templates)
      .where(and(eq(brief_templates.id, templateId), eq(brief_templates.employerId, employerId)))
      .returning();
    if (!deleted) throw new Error("Template not found or not owned by employer");
    return deleted;
  }

  // ── FMS Phase 6 — Export Methods ──────────────────────────

  async getBookingsForExport(employerId: number, dateFrom?: string, dateTo?: string) {
    const membership = await this.getTeamByMember(employerId);
    let memberIds = [employerId];
    if (membership) {
      const allMembers = await this.getTeamMembers(membership.team.id);
      const ids = allMembers
        .filter((m) => m.member.status === "active")
        .map((m) => m.member.userId)
        .filter((id): id is number => id !== null);
      if (ids.length > 0) memberIds = ids;
    }
    const conditions: any[] = [
      memberIds.length === 1
        ? eq(bookings.employerId, memberIds[0])
        : inArray(bookings.employerId, memberIds),
    ];
    if (dateFrom) conditions.push(gte(bookings.eventDate, dateFrom));
    if (dateTo) conditions.push(lte(bookings.eventDate, dateTo));

    const results = await db
      .select({
        booking: bookings,
        freelancerEmail: users.email,
        freelancerFirstName: users.first_name,
        freelancerLastName: users.last_name,
        freelancerTitle: freelancer_profiles.title,
        jobTitle: jobs.title,
      })
      .from(bookings)
      .leftJoin(users, eq(bookings.freelancerId, users.id))
      .leftJoin(freelancer_profiles, eq(freelancer_profiles.user_id, users.id))
      .leftJoin(jobs, eq(bookings.jobId, jobs.id))
      .where(and(...conditions))
      .orderBy(bookings.eventDate);

    return Promise.all(
      results.map(async (r) => {
        const brief = await db
          .select()
          .from(briefs)
          .where(eq(briefs.bookingId, r.booking.id))
          .then((rows) => rows[0] ?? null);
        const attachments = brief
          ? await db.select().from(brief_attachments).where(eq(brief_attachments.briefId, brief.id))
          : [];
        return { ...r, brief, attachments };
      })
    );
  }

  async getCrewListForExport(employerId: number) {
    const membership = await this.getTeamByMember(employerId);
    let memberIds = [employerId];
    if (membership) {
      const allMembers = await this.getTeamMembers(membership.team.id);
      const ids = allMembers
        .filter((m) => m.member.status === "active")
        .map((m) => m.member.userId)
        .filter((id): id is number => id !== null);
      if (ids.length > 0) memberIds = ids;
    }
    const memberCondition =
      memberIds.length === 1
        ? eq(bookings.employerId, memberIds[0])
        : inArray(bookings.employerId, memberIds);

    const bookedFreelancers = await db
      .selectDistinct({ freelancerId: bookings.freelancerId })
      .from(bookings)
      .where(memberCondition);

    return Promise.all(
      bookedFreelancers.map(async ({ freelancerId }) => {
        const user = await this.getUser(freelancerId);
        const profile = await this.getFreelancerProfile(freelancerId);
        const bookingStats = await db
          .select({
            count: sql<number>`COUNT(*)`,
            lastBooked: sql<string>`MAX(${bookings.createdAt})`,
          })
          .from(bookings)
          .where(and(memberCondition, eq(bookings.freelancerId, freelancerId)));
        const ratingStats = await db
          .select({ avg: sql<number>`AVG(${ratings.rating})` })
          .from(ratings)
          .where(
            and(eq(ratings.freelancer_id, freelancerId), eq(ratings.recruiter_id, employerId))
          );
        return {
          user,
          profile,
          totalBookings: Number(bookingStats[0]?.count ?? 0),
          lastBooked: bookingStats[0]?.lastBooked ?? null,
          avgRating: ratingStats[0]?.avg ? Number(ratingStats[0].avg).toFixed(1) : null,
        };
      })
    );
  }

  async updateBookingIr35Status(
    bookingId: number,
    employerId: number,
    ir35Status: "not_assessed" | "inside" | "outside" | "undetermined",
    ir35Notes?: string | null
  ) {
    const [booking] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), eq(bookings.employerId, employerId)));
    if (!booking) throw new Error("Booking not found or not owned by employer");
    const [updated] = await db
      .update(bookings)
      .set({
        ir35Status,
        ir35Notes: ir35Notes ?? null,
        ir35AssessedAt: ir35Status !== "not_assessed" ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, bookingId))
      .returning();
    return updated;
  }

  async getAvailabilityForExport(employerId: number, dateFrom?: string, dateTo?: string) {
    const conditions: any[] = [eq(availability_enquiries.employerId, employerId)];
    if (dateFrom) conditions.push(gte(availability_enquiries.eventDate, dateFrom));
    if (dateTo) conditions.push(lte(availability_enquiries.eventDate, dateTo));

    const enquiries = await db
      .select()
      .from(availability_enquiries)
      .where(and(...conditions))
      .orderBy(availability_enquiries.eventDate);

    return Promise.all(
      enquiries.map(async (enq) => {
        const responses = await db
          .select()
          .from(availability_responses)
          .where(eq(availability_responses.enquiryId, enq.id));
        return {
          ...enq,
          total: responses.length,
          yes: responses.filter((r) => r.response === "yes").length,
          maybe: responses.filter((r) => r.response === "maybe").length,
          no: responses.filter((r) => r.response === "no").length,
          pending: responses.filter((r) => r.response === null).length,
        };
      })
    );
  }

  async getIr35RegisterForExport(employerId: number, dateFrom?: string, dateTo?: string) {
    const membership = await this.getTeamByMember(employerId);
    let memberIds = [employerId];
    if (membership) {
      const allMembers = await this.getTeamMembers(membership.team.id);
      const ids = allMembers
        .filter((m) => m.member.status === "active")
        .map((m) => m.member.userId)
        .filter((id): id is number => id !== null);
      if (ids.length > 0) memberIds = ids;
    }
    const conditions: any[] = [
      memberIds.length === 1
        ? eq(bookings.employerId, memberIds[0])
        : inArray(bookings.employerId, memberIds),
    ];
    if (dateFrom) conditions.push(gte(bookings.eventDate, dateFrom));
    if (dateTo) conditions.push(lte(bookings.eventDate, dateTo));

    return db
      .select({
        booking: bookings,
        freelancerEmail: users.email,
        freelancerFirstName: users.first_name,
        freelancerLastName: users.last_name,
        freelancerTitle: freelancer_profiles.title,
        jobTitle: jobs.title,
      })
      .from(bookings)
      .leftJoin(users, eq(bookings.freelancerId, users.id))
      .leftJoin(freelancer_profiles, eq(freelancer_profiles.user_id, users.id))
      .leftJoin(jobs, eq(bookings.jobId, jobs.id))
      .where(and(...conditions))
      .orderBy(bookings.ir35AssessedAt, bookings.eventDate);
  }

  // ── FMS Phase 7 — Subscription Methods ────────────────────

  async getSubscription(employerId: number) {
    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.employerId, employerId));
    return sub ?? null;
  }

  async upsertSubscription(data: {
    employerId: number;
    stripeCustomerId: string;
    stripeSubscriptionId?: string;
    tier?: "pro" | "teams";
    interval?: "month" | "year";
    status: "trialing" | "active" | "past_due" | "canceled" | "incomplete";
    trialEndsAt?: Date | null;
    currentPeriodEnd?: Date | null;
    cancelAtPeriodEnd?: boolean;
    pastDueSince?: Date | null;
  }) {
    // Only overwrite the plan when the caller actually knows it. The
    // cancellation path does not pass tier or interval, and must not silently
    // rewrite a Teams-yearly subscriber as Pro-monthly on the way out.
    const set: Record<string, unknown> = {
      stripeCustomerId: data.stripeCustomerId,
      stripeSubscriptionId: data.stripeSubscriptionId ?? null,
      status: data.status,
      trialEndsAt: data.trialEndsAt ?? null,
      currentPeriodEnd: data.currentPeriodEnd ?? null,
      cancelAtPeriodEnd: data.cancelAtPeriodEnd ?? false,
      updatedAt: new Date(),
    };
    if (data.tier) set.tier = data.tier;
    if (data.interval) set.interval = data.interval;
    if ("pastDueSince" in data) set.pastDueSince = data.pastDueSince ?? null;

    await db
      .insert(subscriptions)
      .values({
        ...data,
        tier: data.tier ?? "pro",
        interval: data.interval ?? "month",
      })
      .onConflictDoUpdate({
        target: subscriptions.employerId,
        set,
      });
  }

  async hasActiveSubscription(employerId: number): Promise<boolean> {
    const sub = await this.getSubscription(employerId);
    if (!sub) return false;
    return sub.status === "active" || sub.status === "trialing";
  }

  async getSubscriptionByStripeCustomerId(stripeCustomerId: string) {
    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.stripeCustomerId, stripeCustomerId));
    return sub ?? null;
  }

  // ── FMS Phase 9 — Team Storage Methods ───────────────────

  async getTeamByOwner(ownerId: number): Promise<TeamAccount | null> {
    const [team] = await db.select().from(team_accounts).where(eq(team_accounts.ownerId, ownerId));
    return team ?? null;
  }

  async getTeamByMember(_userId: number): Promise<{ team: { id: number } } | null> {
    return null;
  }

  async getTeamMembers(_teamId: number): Promise<{ member: any; user: any; profile: any }[]> {
    return [];
  }

  async getTeamDelegateAccess(companyId: number): Promise<TeamDelegateAccess[]> {
    return db
      .select()
      .from(team_delegate_access)
      .where(eq(team_delegate_access.companyId, companyId));
  }

  async createTeamAccount(ownerId: number, name: string): Promise<TeamAccount> {
    const existing = await this.getTeamByOwner(ownerId);
    if (existing) return existing;
    const [team] = await db.insert(team_accounts).values({ ownerId, name }).returning();
    await db.insert(teamMembers).values({
      companyId: ownerId,
      userId: ownerId,
      role: "owner",
      invitedEmail: "",
      inviteAccepted: true,
    });
    return team;
  }

  async inviteTeamMember(_data: {
    teamId: number;
    invitedByUserId: number;
    email: string;
    role: "admin" | "manager";
  }): Promise<never> {
    throw new Error("not implemented");
  }

  async acceptTeamInvite(_token: string, _userId: number): Promise<never> {
    throw new Error("not implemented");
  }

  async updateMemberRole(
    _teamId: number,
    _targetUserId: number,
    _newRole: "admin" | "manager",
    _requestingUserId: number
  ): Promise<never> {
    throw new Error("not implemented");
  }

  async removeTeamMember(
    teamId: number,
    targetUserId: number,
    _requestingUserId: number
  ): Promise<void> {
    await db
      .delete(teamMembers)
      .where(and(eq(teamMembers.companyId, teamId), eq(teamMembers.userId, targetUserId)));
  }

  async grantDelegateAccess(data: {
    companyId: number;
    delegatorUserId: number;
    delegateUserId: number;
    grantedByUserId: number;
  }): Promise<TeamDelegateAccess> {
    const existing = await db
      .select()
      .from(team_delegate_access)
      .where(
        and(
          eq(team_delegate_access.companyId, data.companyId),
          eq(team_delegate_access.delegatorUserId, data.delegatorUserId),
          eq(team_delegate_access.delegateUserId, data.delegateUserId)
        )
      );
    if (existing.length > 0) return existing[0];
    const [access] = await db.insert(team_delegate_access).values(data).returning();
    return access;
  }

  async revokeDelegateAccess(companyId: number, delegatorUserId: number, delegateUserId: number) {
    await db
      .delete(team_delegate_access)
      .where(
        and(
          eq(team_delegate_access.companyId, companyId),
          eq(team_delegate_access.delegatorUserId, delegatorUserId),
          eq(team_delegate_access.delegateUserId, delegateUserId)
        )
      );
  }

  async canActOnBehalf(
    teamId: number,
    actingUserId: number,
    targetUserId: number
  ): Promise<boolean> {
    if (actingUserId === targetUserId) return true;
    const [access] = await db
      .select()
      .from(team_delegate_access)
      .where(
        and(
          eq(team_delegate_access.companyId, teamId),
          eq(team_delegate_access.delegatorUserId, targetUserId),
          eq(team_delegate_access.delegateUserId, actingUserId)
        )
      );
    return !!access;
  }

  async upsertFreelancerDateAvailability(
    freelancerId: number,
    date: string,
    status: "available" | "tentative" | "unavailable",
    note?: string
  ): Promise<FreelancerDateAvailability> {
    const [row] = await db
      .insert(freelancer_date_availability)
      .values({
        freelancer_id: freelancerId,
        date,
        status,
        note: note ?? null,
        updated_at: new Date(),
      })
      .onConflictDoUpdate({
        target: [freelancer_date_availability.freelancer_id, freelancer_date_availability.date],
        set: { status, note: note ?? null, updated_at: new Date() },
      })
      .returning();
    return row;
  }

  async getFreelancerDateAvailability(
    freelancerId: number,
    fromDate: string,
    toDate: string
  ): Promise<FreelancerDateAvailability[]> {
    const manual = await db
      .select()
      .from(freelancer_date_availability)
      .where(
        and(
          eq(freelancer_date_availability.freelancer_id, freelancerId),
          gte(freelancer_date_availability.date, fromDate),
          lte(freelancer_date_availability.date, toDate)
        )
      );

    // Job dates (Books entries + EventLink bookings) without a manual entry become synthetic "unavailable"
    const manualDates = new Set(manual.map((r) => r.date));

    const expandDates = (start: string, end: string | null | undefined): string[] => {
      if (!end || end <= start) return [start];
      const dates: string[] = [];
      const cur = new Date(start + "T00:00:00Z");
      const last = new Date(end + "T00:00:00Z");
      while (cur <= last) {
        const y = cur.getUTCFullYear();
        const m = String(cur.getUTCMonth() + 1).padStart(2, "0");
        const d = String(cur.getUTCDate()).padStart(2, "0");
        dates.push(`${y}-${m}-${d}`);
        cur.setUTCDate(cur.getUTCDate() + 1);
      }
      return dates;
    };

    const gigs = await db
      .select({ date: earnings_entries.work_date, endDate: earnings_entries.work_end_date })
      .from(earnings_entries)
      .where(
        and(
          eq(earnings_entries.freelancer_id, freelancerId),
          isNull(earnings_entries.archived_at),
          gte(earnings_entries.work_date, fromDate),
          lte(earnings_entries.work_date, toDate)
        )
      );

    const booked = await db
      .select({ date: jobs.event_date, endDate: jobs.end_date })
      .from(bookings)
      .innerJoin(jobs, eq(jobs.id, bookings.jobId))
      .where(
        and(
          eq(bookings.freelancerId, freelancerId),
          ne(bookings.status, "cancelled"),
          gte(jobs.event_date, fromDate),
          lte(jobs.event_date, toDate)
        )
      );

    const synthetic: FreelancerDateAvailability[] = [];
    const allRanges = [...gigs, ...booked];
    for (const { date, endDate } of allRanges) {
      if (!date) continue;
      for (const d of expandDates(date, endDate)) {
        if (!manualDates.has(d)) {
          synthetic.push({
            id: 0,
            freelancer_id: freelancerId,
            date: d,
            status: "unavailable" as const,
            note: null,
            updated_at: new Date(0),
          });
          manualDates.add(d);
        }
      }
    }

    return [...manual, ...synthetic];
  }

  async getCrewAvailability(
    employerId: number,
    fromDate: string,
    toDate: string
  ): Promise<
    Array<
      FreelancerDateAvailability & { freelancer_name: string; profile_photo_url: string | null }
    >
  > {
    const savedIds = await db
      .select({ freelancer_id: saved_freelancers.freelancer_id })
      .from(saved_freelancers)
      .where(eq(saved_freelancers.recruiter_id, employerId));
    if (savedIds.length === 0) return [];
    const ids = savedIds.map((r) => r.freelancer_id);
    const rows = await db
      .select({
        id: freelancer_date_availability.id,
        freelancer_id: freelancer_date_availability.freelancer_id,
        date: freelancer_date_availability.date,
        status: freelancer_date_availability.status,
        note: freelancer_date_availability.note,
        updated_at: freelancer_date_availability.updated_at,
        freelancer_name: sql<string>`concat(${users.first_name}, ' ', ${users.last_name})`,
        profile_photo_url: users.profile_photo_url,
      })
      .from(freelancer_date_availability)
      .innerJoin(users, eq(users.id, freelancer_date_availability.freelancer_id))
      .where(
        and(
          inArray(freelancer_date_availability.freelancer_id, ids),
          gte(freelancer_date_availability.date, fromDate),
          lte(freelancer_date_availability.date, toDate)
        )
      );

    // Merge in booking dates as synthetic "unavailable" rows
    const manualKeys = new Set(rows.map((r) => `${r.freelancer_id}:${r.date}`));
    const bookedRows = await db
      .select({
        freelancer_id: bookings.freelancerId,
        date: bookings.eventDate,
        freelancer_name: sql<string>`concat(${users.first_name}, ' ', ${users.last_name})`,
        profile_photo_url: users.profile_photo_url,
      })
      .from(bookings)
      .innerJoin(users, eq(users.id, bookings.freelancerId))
      .where(
        and(
          inArray(bookings.freelancerId, ids),
          ne(bookings.status, "cancelled"),
          isNotNull(bookings.eventDate),
          gte(bookings.eventDate, fromDate),
          lte(bookings.eventDate, toDate)
        )
      );

    // Also pull Books earnings entries that are not linked to a booking (same logic as publicAvailabilityForFreelancer)
    const booksRows = await db
      .select({
        freelancer_id: earnings_entries.freelancer_id,
        work_date: earnings_entries.work_date,
        work_end_date: earnings_entries.work_end_date,
        freelancer_name: sql<string>`concat(${users.first_name}, ' ', ${users.last_name})`,
        profile_photo_url: users.profile_photo_url,
      })
      .from(earnings_entries)
      .innerJoin(users, eq(users.id, earnings_entries.freelancer_id))
      .where(
        and(
          inArray(earnings_entries.freelancer_id, ids),
          eq(earnings_entries.archived, false),
          isNull(earnings_entries.booking_id),
          inArray(earnings_entries.work_status, ["confirmed", "completed"] as any),
          lte(earnings_entries.work_date, toDate)
        )
      );

    const syntheticKeys = new Set(manualKeys);
    const syntheticCrew: typeof rows = [];

    const addSynthetic = (
      freelancer_id: number,
      date: string,
      freelancer_name: string,
      profile_photo_url: string | null
    ) => {
      const key = `${freelancer_id}:${date}`;
      if (!syntheticKeys.has(key) && date >= fromDate && date <= toDate) {
        syntheticKeys.add(key);
        syntheticCrew.push({
          id: 0,
          freelancer_id,
          date,
          status: "unavailable",
          note: null,
          updated_at: new Date(0),
          freelancer_name,
          profile_photo_url,
        });
      }
    };

    for (const r of bookedRows) {
      if (r.date) addSynthetic(r.freelancer_id!, r.date, r.freelancer_name, r.profile_photo_url);
    }

    for (const r of booksRows) {
      if (!r.work_date) continue;
      const start = r.work_date;
      const end = r.work_end_date ?? r.work_date;
      // expand multi-day entries using the shared safe helper
      for (const date of datesBetween(start, end)) {
        addSynthetic(r.freelancer_id!, date, r.freelancer_name, r.profile_photo_url);
      }
    }

    return [...rows, ...syntheticCrew];
  }

  // ── Freelancer History Pool ──────────────────────────────────────────────
  async getFreelancerHistoryPool(employerId: number) {
    const rows = await db
      .select({
        freelancerId: bookings.freelancerId,
        bookingCount: count(bookings.id),
        lastBookedAt: sql<string>`max(${bookings.createdAt})`,
      })
      .from(bookings)
      .where(eq(bookings.employerId, employerId))
      .groupBy(bookings.freelancerId)
      .orderBy(sql`max(${bookings.createdAt}) desc`);

    if (!rows.length) return [];

    const freelancerIds = rows.map((r) => r.freelancerId);

    const profiles = await db
      .select()
      .from(freelancer_profiles)
      .where(inArray(freelancer_profiles.user_id, freelancerIds));

    const userRows = await db
      .select({
        id: users.id,
        first_name: users.first_name,
        last_name: users.last_name,
        email: users.email,
      })
      .from(users)
      .where(inArray(users.id, freelancerIds));

    const allBookings = await db
      .select({
        id: bookings.id,
        freelancerId: bookings.freelancerId,
        employerNotes: bookings.employerNotes,
        status: bookings.status,
        createdAt: bookings.createdAt,
        eventDate: bookings.eventDate,
        jobTitle: jobs.title,
      })
      .from(bookings)
      .leftJoin(jobs, eq(jobs.id, bookings.jobId))
      .where(
        and(eq(bookings.employerId, employerId), inArray(bookings.freelancerId, freelancerIds))
      )
      .orderBy(sql`${bookings.eventDate} desc nulls last`);

    const ratingRows = await db
      .select()
      .from(ratings)
      .where(
        and(eq(ratings.recruiter_id, employerId), inArray(ratings.freelancer_id, freelancerIds))
      );

    const savedRows = await db
      .select({ freelancerId: saved_freelancers.freelancer_id })
      .from(saved_freelancers)
      .where(
        and(
          eq(saved_freelancers.recruiter_id, employerId),
          inArray(saved_freelancers.freelancer_id, freelancerIds)
        )
      );
    const savedSet = new Set(savedRows.map((r) => r.freelancerId));

    return rows.map((row) => {
      const profile = profiles.find((p) => p.user_id === row.freelancerId);
      const user = userRows.find((u) => u.id === row.freelancerId);
      const fBookings = allBookings.filter((b) => b.freelancerId === row.freelancerId);
      const fRatings = ratingRows.filter((r) => r.freelancer_id === row.freelancerId);
      const avgRating =
        fRatings.length > 0 ? fRatings.reduce((s, r) => s + r.rating, 0) / fRatings.length : null;
      return {
        freelancerId: row.freelancerId,
        firstName: profile?.first_name ?? user?.first_name ?? "Unknown",
        lastName: profile?.last_name ?? user?.last_name ?? "",
        email: user?.email ?? "",
        title: profile?.title ?? null,
        skills: profile?.skills ?? [],
        profilePhotoUrl: profile?.profile_photo_url ?? null,
        location: profile?.location ?? null,
        bookingCount: Number(row.bookingCount),
        lastBookedAt: row.lastBookedAt,
        isSaved: savedSet.has(row.freelancerId),
        avgRating,
        ratingCount: fRatings.length,
        latestRating: fRatings.sort((a, b) => b.id - a.id)[0] ?? null,
        privateNotes: fBookings
          .filter((b) => b.employerNotes)
          .map((b) => ({ note: b.employerNotes!, date: b.createdAt.toISOString() })),
        statusBreakdown: {
          completed: fBookings.filter((b) => b.status === "completed").length,
          confirmed: fBookings.filter((b) => b.status === "confirmed").length,
          cancelled: fBookings.filter((b) => b.status === "cancelled").length,
        },
        bookingHistory: fBookings.map((b) => ({
          id: b.id,
          status: b.status,
          jobTitle: b.jobTitle ?? null,
          eventDate: b.eventDate ?? null,
          createdAt: b.createdAt.toISOString(),
        })),
      };
    });
  }
}
// ── Helpers ───────────────────────────────────────────────────────────────────

/** Normalise a client name for dedup: lowercase, strip punctuation, strip common suffixes. */
export function normaliseClientName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\w\s]/g, " ") // strip punctuation
    .replace(/\b(ltd|limited|llp|uk|plc|inc|co)\b/g, " ") // strip suffixes
    .replace(/\s+/g, " ")
    .trim();
}

export const storage = new DatabaseStorage();
