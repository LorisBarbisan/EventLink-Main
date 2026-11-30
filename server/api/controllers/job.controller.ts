import {
  insertJobSchema,
  insertFreelancerJobSchema,
  availability_enquiries,
  bookings as bookings_table,
  jobs as users,
} from "@shared/schema";
import {
  completeJobRecords,
  jobsDueForCompletion,
  snoozeJobCompletion,
} from "../services/job-completion.service";
import { filledPositions } from "../services/hire.service";
import type { Request, Response } from "express";
import { storage } from "../../storage";
import { db } from "../config/db";
import { eq, and, ne, inArray, sql } from "drizzle-orm";
import { sendUrgentJobNotification } from "../services/job-notification-scheduler.service";
import { sendJobClosureEmails } from "../services/job-closure-email.service";
import { getEmployerCompanyId, ownsEmployerCompany } from "../utils/team.util";
import { assignBatchWindow } from "../utils/batch-window.util";

// Get job by ID
export async function getJobById(req: Request, res: Response) {
  try {
    const jobId = parseInt(req.params.id);

    if (Number.isNaN(jobId)) {
      return res.status(400).json({ error: "Invalid job ID" });
    }
    const job = await storage.getJobById(jobId);

    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    const currentUser = (req as any).user;

    if (job.status === "private") {
      if (!currentUser) {
        return res.status(403).json({
          error:
            "This job is only accessible via invitation. Please sign in to check if you have been invited.",
        });
      }
      const isOwner =
        currentUser.role === "admin" ||
        ownsEmployerCompany(
          { companyId: (req as any).companyId, user: currentUser },
          job.recruiter_id
        );
      if (!isOwner && currentUser.role === "freelancer") {
        const apps = await storage.getFreelancerApplications(currentUser.id);
        const hasInviteOrApplication = apps.some((app) => app.job_id === jobId);
        // A booking is a stronger claim on a job than an application — a direct
        // offer arrives as an `enquired` booking with no application — so it
        // also proves the freelancer was invited to this private job.
        const hasBooking = hasInviteOrApplication
          ? true
          : Boolean(await storage.getBookingByJobAndFreelancer(jobId, currentUser.id));
        if (!hasInviteOrApplication && !hasBooking) {
          return res.status(403).json({ error: "This job is only accessible via invitation." });
        }
      }
    }

    res.json(job);
  } catch (error) {
    console.error("Get job by ID error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Get job posting presets
export async function getJobPresets(req: Request, res: Response) {
  try {
    // Return common job posting templates
    const presets = [
      {
        id: "av-tech",
        name: "AV Technician",
        description: "Audio/Visual technical support role",
        skills: ["Audio Equipment", "Video Equipment", "Troubleshooting", "Setup"],
      },
      {
        id: "lighting-tech",
        name: "Lighting Technician",
        description: "Event lighting setup and operation",
        skills: ["Lighting Design", "DMX", "Rigging", "Programming"],
      },
      {
        id: "stage-manager",
        name: "Stage Manager",
        description: "Event coordination and stage management",
        skills: ["Event Coordination", "Team Management", "Scheduling", "Communication"],
      },
    ];
    res.json(presets);
  } catch (error) {
    console.error("Get job presets error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Get jobs by recruiter
export async function getJobsByRecruiter(req: Request, res: Response) {
  try {
    const recruiterId = parseInt(req.params.recruiterId);
    const user = (req as any).user;
    // Every status, unpublished included: only the company itself or an admin.
    // 404 rather than 403, so it doesn't confirm which ids exist.
    if (
      Number.isNaN(recruiterId) ||
      (user.role !== "admin" && getEmployerCompanyId(req) !== recruiterId)
    ) {
      return res.status(404).json({ error: "Not found" });
    }
    const jobs = await storage.getJobsByRecruiterId(recruiterId);
    res.set("Cache-Control", "no-store");
    res.json(jobs);
  } catch (error) {
    console.error("Get recruiter jobs error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Create new job
export async function createJob(req: Request, res: Response) {
  try {
    if (!(req as any).user || (req as any).user.role !== "recruiter") {
      return res.status(403).json({ error: "Only employers can create jobs" });
    }

    const result = insertJobSchema.safeParse(req.body);
    if (!result.success) {
      console.error("Job validation failed:", JSON.stringify(result.error.issues, null, 2));
      console.error("Request body:", JSON.stringify(req.body, null, 2));
      return res.status(400).json({ error: "Invalid input", details: result.error.issues });
    }

    const job = await storage.createJob({
      ...result.data,
      recruiter_id: (req as any).companyId ?? (req as any).user.id,
      posted_by_user_id: (req as any).user.id,
      status: result.data.status || "private", // Default to private if not specified
    });

    if (job.type !== "external" && job.status === "active") {
      const { window, isUrgent } = assignBatchWindow(job);
      storage
        .updateJobUrgencyAndBatch(job.id, isUrgent, window)
        .catch((err) => console.error("Failed to assign batch window:", err));
      if (isUrgent) {
        setTimeout(
          () => {
            sendUrgentJobNotification(job).catch((err) =>
              console.error("Failed to send urgent notification:", err)
            );
          },
          15 * 60 * 1000
        );
        console.log(`🚨 Job ${job.id} is urgent — notification scheduled in 15 minutes.`);
      } else {
        console.log(`📋 Job ${job.id} assigned to ${window} batch window.`);
      }
    }

    res.status(201).json(job);
  } catch (error) {
    console.error("Create job error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Get jobs posted by the current freelancer
export async function getMyPostedJobs(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const postedJobs = await storage.getFreelancerPostedJobs(user.id);
    res.set("Cache-Control", "no-store");
    res.json(postedJobs);
  } catch (error) {
    console.error("Get my posted jobs error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Public: get active jobs posted by a specific freelancer (shown on their profile)
export async function getFreelancerPublicPostedJobs(req: Request, res: Response) {
  try {
    const userId = parseInt(req.params.userId);
    if (isNaN(userId)) {
      return res.status(400).json({ error: "Invalid user ID" });
    }
    const all = await storage.getFreelancerPostedJobs(userId);
    const active = all.filter((j) => j.status === "active");
    res.set("Cache-Control", "public, max-age=60");
    res.json(active);
  } catch (error) {
    console.error("Get freelancer public posted jobs error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Create a job posted by a freelancer
export async function createFreelancerJob(req: Request, res: Response) {
  try {
    const user = (req as any).user;

    const profile = await storage.getFreelancerProfile(user.id);
    if (!profile) {
      return res.status(403).json({
        error: "A completed freelancer profile is required to post jobs.",
      });
    }

    const result = insertFreelancerJobSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: "Invalid input", details: result.error.issues });
    }

    const displayName =
      [profile.first_name, profile.last_name].filter(Boolean).join(" ") || "Freelancer";

    const job = await storage.createJob({
      ...result.data,
      company: result.data.company?.trim() || displayName,
      recruiter_id: null as unknown as number,
      posted_by_user_id: user.id,
      is_freelancer_posted: true,
      status: result.data.status || "private",
    });

    if (job.status === "active") {
      const { window, isUrgent } = assignBatchWindow(job);
      storage
        .updateJobUrgencyAndBatch(job.id, isUrgent, window)
        .catch((err) => console.error("Failed to assign batch window:", err));
      if (isUrgent) {
        setTimeout(
          () => {
            sendUrgentJobNotification(job).catch((err) =>
              console.error("Failed to send urgent notification:", err)
            );
          },
          15 * 60 * 1000
        );
      }
    }

    res.status(201).json(job);
  } catch (error) {
    console.error("Create freelancer job error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Update job
export async function updateJob(req: Request, res: Response) {
  try {
    const jobId = Number(req.params.jobId);
    if (!Number.isInteger(jobId) || jobId <= 0) {
      return res.status(400).json({ error: "Invalid job id" });
    }

    // Check if user is authorized to update this job
    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const job = await storage.getJobById(jobId);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    const user = (req as any).user;
    const effectiveId = (req as any).companyId ?? user.id;
    const isFreelancerOwner = job.is_freelancer_posted && job.posted_by_user_id === user.id;
    if (user.role !== "admin" && job.recruiter_id !== effectiveId && !isFreelancerOwner) {
      return res.status(403).json({ error: "Not authorized to update this job" });
    }

    const result = insertJobSchema.partial().safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: "Invalid input", details: result.error.issues });
    }

    // Can't need fewer people than are already hired
    if (result.data.positions !== undefined) {
      const filled = await filledPositions(jobId);
      if (result.data.positions < filled) {
        return res.status(400).json({
          error: `${filled} ${filled === 1 ? "person is" : "people are"} already hired, so the job needs at least ${filled}.`,
        });
      }
    }

    const updatedJob = await storage.updateJob(jobId, result.data);
    if (!updatedJob) {
      return res.status(404).json({ error: "Job not found" });
    }

    // Notify only active applicants about the job update (not rejected or hired)
    const jobApplications = await storage.getJobApplications(jobId);
    const activeApplications = jobApplications.filter(
      (app) => app.status === "applied" || app.status === "reviewed" || app.status === "shortlisted"
    );

    // Parallelize notification creation for performance
    await Promise.all(
      activeApplications.map((application) =>
        storage.createNotification({
          user_id: application.freelancer_id,
          type: "job_update",
          title: "Job Updated",
          message: `The job "${updatedJob.title}" at ${updatedJob.company} that you applied for has been updated. Please review the changes.`,
          priority: "normal",
          related_entity_type: "job",
          related_entity_id: jobId,
          action_url: `/jobs/${jobId}`,
          metadata: JSON.stringify({
            job_id: jobId,
            application_id: application.id,
            job_title: updatedJob.title,
            company: updatedJob.company,
          }),
        })
      )
    );

    // If job is being published (status changing to active), assign batch window
    if (job.status === "private" && updatedJob.status === "active") {
      if (updatedJob.type !== "external") {
        const { window, isUrgent } = assignBatchWindow(updatedJob);
        storage
          .updateJobUrgencyAndBatch(updatedJob.id, isUrgent, window)
          .catch((err) => console.error("Failed to assign batch window:", err));
        if (isUrgent) {
          setTimeout(
            () => {
              sendUrgentJobNotification(updatedJob).catch((err) =>
                console.error("Failed to send urgent notification:", err)
              );
            },
            15 * 60 * 1000
          );
          console.log(`🚨 Job ${updatedJob.id} is urgent — notification scheduled in 15 minutes.`);
        } else {
          console.log(`📋 Job ${updatedJob.id} assigned to ${window} batch window.`);
        }
      }
    }

    res.json(updatedJob);
  } catch (error) {
    console.error("Update job error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Track job link view
export async function trackJobLinkView(req: Request, res: Response) {
  try {
    const jobId = parseInt(req.params.id || req.params.jobId);
    if (isNaN(jobId)) {
      return res.status(400).json({ error: "Invalid job ID" });
    }

    const { source } = req.body;
    const referrer = req.headers.referer || req.headers.referrer || null;
    const userAgent = req.headers["user-agent"] || null;

    await storage.createJobLinkView({
      job_id: jobId,
      source: source || "direct",
      referrer: referrer as string | undefined,
      user_agent: userAgent as string | undefined,
    });

    res.status(201).json({ success: true });
  } catch (error) {
    console.error("Track job link view error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Get job link view count (for recruiter/admin)
export async function getJobLinkViewCount(req: Request, res: Response) {
  try {
    const jobId = parseInt(req.params.id || req.params.jobId);
    if (isNaN(jobId)) {
      return res.status(400).json({ error: "Invalid job ID" });
    }

    const count = await storage.getJobLinkViewCount(jobId);
    res.json({ job_id: jobId, views: count });
  } catch (error) {
    console.error("Get job link view count error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Close job manually
export async function closeJob(req: Request, res: Response) {
  try {
    const jobId = parseInt(req.params.jobId);

    if (Number.isNaN(jobId)) {
      return res.status(400).json({ error: "Invalid job ID" });
    }

    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const job = await storage.getJobById(jobId);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    const effectiveId = (req as any).companyId ?? (req as any).user.id;
    const isFreelancerOwnerClose =
      job.is_freelancer_posted && job.posted_by_user_id === (req as any).user.id;
    if (
      (req as any).user.role !== "admin" &&
      job.recruiter_id !== effectiveId &&
      !isFreelancerOwnerClose
    ) {
      return res.status(403).json({ error: "Not authorized to close this job" });
    }

    if (job.status === "closed") {
      return res.status(400).json({ error: "Job is already closed" });
    }

    const updatedJob = await storage.updateJob(jobId, { status: "closed" });

    // Fire closure emails to unsuccessful applicants — non-blocking
    sendJobClosureEmails(jobId).catch((err) =>
      console.error(`Job closure email error for job ${jobId}:`, err)
    );

    const jobApplications = await storage.getJobApplications(jobId);
    const activeApplications = jobApplications.filter(
      (app) =>
        app.status === "applied" ||
        app.status === "reviewed" ||
        app.status === "shortlisted" ||
        app.status === "invited"
    );

    await Promise.all(
      activeApplications.map((application) =>
        storage.createNotification({
          user_id: application.freelancer_id,
          type: "job_update",
          title: "Job Closed",
          message: `The job "${job.title}" at ${job.company} has been closed by the employer and is no longer accepting applications.`,
          priority: "normal",
          related_entity_type: "job",
          related_entity_id: jobId,
          action_url: `/jobs/${jobId}`,
          metadata: JSON.stringify({
            job_id: jobId,
            application_id: application.id,
            job_title: job.title,
            company: job.company,
          }),
        })
      )
    );

    res.set("Cache-Control", "no-store");
    res.json(updatedJob);
  } catch (error) {
    console.error("Close job error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Crew count for a job: how many it needs, how many are hired (derived)
export async function getJobCrew(req: Request, res: Response) {
  try {
    const jobId = parseInt(req.params.jobId);
    if (Number.isNaN(jobId)) return res.status(400).json({ error: "Invalid job ID" });
    const job = await storage.getJobById(jobId);
    if (!job) return res.status(404).json({ error: "Job not found" });
    const user = (req as any).user;
    const effectiveId = (req as any).companyId ?? user.id;
    const isFreelancerOwner = job.is_freelancer_posted && job.posted_by_user_id === user.id;
    if (user.role !== "admin" && job.recruiter_id !== effectiveId && !isFreelancerOwner) {
      return res.status(403).json({ error: "Not authorized" });
    }
    const filled = await filledPositions(jobId);
    return res.json({
      positions: Math.max(1, Number((job as any).positions ?? 1)),
      filled,
      status: job.status,
    });
  } catch (err) {
    console.error("getJobCrew error:", err);
    return res.status(500).json({ error: "Failed to load crew count" });
  }
}

// The day-after prompt: the employer's finished jobs not yet marked completed
export async function getJobsDueForCompletion(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const effectiveId = (req as any).companyId ?? user.id;
    return res.json(await jobsDueForCompletion(effectiveId));
  } catch (err) {
    console.error("getJobsDueForCompletion error:", err);
    return res.status(500).json({ error: "Failed to load finished jobs" });
  }
}

// "Not yet": don't ask again today (it completes on its own after 7 days)
export async function snoozeCompletion(req: Request, res: Response) {
  try {
    const jobId = parseInt(req.params.jobId);
    if (Number.isNaN(jobId)) return res.status(400).json({ error: "Invalid job ID" });
    const job = await storage.getJobById(jobId);
    if (!job) return res.status(404).json({ error: "Job not found" });
    const effectiveId = (req as any).companyId ?? (req as any).user.id;
    if (job.recruiter_id !== effectiveId) return res.status(403).json({ error: "Not authorized" });
    await snoozeJobCompletion(jobId);
    return res.json({ ok: true });
  } catch (err) {
    console.error("snoozeCompletion error:", err);
    return res.status(500).json({ error: "Failed" });
  }
}

// Mark a job as completed (event happened successfully)
export async function completeJob(req: Request, res: Response) {
  try {
    const jobId = parseInt(req.params.jobId);
    if (Number.isNaN(jobId)) return res.status(400).json({ error: "Invalid job ID" });
    if (!(req as any).user) return res.status(401).json({ error: "Not authenticated" });

    const job = await storage.getJobById(jobId);
    if (!job) return res.status(404).json({ error: "Job not found" });

    const userId = (req as any).user.id;
    const effectiveId = (req as any).companyId ?? userId;
    const isFreelancerOwner = job.is_freelancer_posted && job.posted_by_user_id === userId;

    // Also allow a freelancer who has a hired booking on this job
    let isHiredFreelancer = false;
    if ((req as any).user.role === "freelancer") {
      const applications = await storage.getJobApplications(jobId);
      isHiredFreelancer = applications.some(
        (a) => a.freelancer_id === userId && a.status === "hired"
      );
    }

    if (
      (req as any).user.role !== "admin" &&
      job.recruiter_id !== effectiveId &&
      !isFreelancerOwner &&
      !isHiredFreelancer
    ) {
      return res.status(403).json({ error: "Not authorized" });
    }

    await completeJobRecords(jobId);
    const updatedJob = await storage.getJobById(jobId);

    return res.json(updatedJob);
  } catch (err) {
    console.error("completeJob error:", err);
    return res.status(500).json({ error: "Failed to complete job" });
  }
}

// Reopen a closed job (sets status back to 'private' — not posted until recruiter manually publishes)
export async function reopenJob(req: Request, res: Response) {
  try {
    const jobId = parseInt(req.params.jobId);

    if (Number.isNaN(jobId)) {
      return res.status(400).json({ error: "Invalid job ID" });
    }

    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const job = await storage.getJobById(jobId);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    const effectiveId = (req as any).companyId ?? (req as any).user.id;
    const isFreelancerOwnerReopen =
      job.is_freelancer_posted && job.posted_by_user_id === (req as any).user.id;
    if (
      (req as any).user.role !== "admin" &&
      job.recruiter_id !== effectiveId &&
      !isFreelancerOwnerReopen
    ) {
      return res.status(403).json({ error: "Not authorized to reopen this job" });
    }

    if (job.status !== "closed") {
      return res.status(400).json({ error: "Only closed jobs can be reopened" });
    }

    const updatedJob = await storage.updateJob(jobId, { status: "private" });

    res.set("Cache-Control", "no-store");
    res.json(updatedJob);
  } catch (error) {
    console.error("Reopen job error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Delete job
export async function deleteJob(req: Request, res: Response) {
  try {
    const jobId = parseInt(req.params.jobId);

    if (Number.isNaN(jobId)) {
      return res.status(400).json({ error: "Invalid job ID" });
    }

    // Check if user is authorized to delete this job
    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const job = await storage.getJobById(jobId);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    const effectiveId = (req as any).companyId ?? (req as any).user.id;
    const isFreelancerOwnerDelete =
      job.is_freelancer_posted && job.posted_by_user_id === (req as any).user.id;
    if (
      (req as any).user.role !== "admin" &&
      job.recruiter_id !== effectiveId &&
      !isFreelancerOwnerDelete
    ) {
      return res.status(403).json({ error: "Not authorized to delete this job" });
    }

    // Find all hired freelancers for this job before deletion
    const jobApplications = await storage.getJobApplications(jobId);
    const hiredApplications = jobApplications.filter((app) => app.status === "hired");

    // Create cancellation notifications for hired freelancers
    for (const application of hiredApplications) {
      await storage.createNotification({
        user_id: application.freelancer_id,
        type: "job_update",
        title: "Job Cancelled",
        message: `Unfortunately, the job "${job.title}" at ${job.company} has been cancelled by the employer.`,
        priority: "high",
        related_entity_type: "job",
        related_entity_id: jobId,
        metadata: JSON.stringify({
          reason: "job_deleted",
          application_id: application.id,
          job_title: job.title,
          company: job.company,
        }),
      });
    }

    // Soft delete: hides the job from all listings but keeps the row, so
    // freelancers who applied retain their application history (a hard delete
    // cascades job_applications away).
    await storage.softDeleteJob(jobId);

    res.set("Cache-Control", "no-store");
    res.json({
      success: true,
      jobId: jobId,
      message: "Job deleted successfully",
    });
  } catch (error) {
    console.error("Delete job error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

export async function getJobActivitySummary(req: Request, res: Response) {
  try {
    const employerId = req.user?.id;
    if (!employerId) return res.status(401).json({ error: "Unauthorised" });
    const jobId = parseInt(req.params.id);
    if (isNaN(jobId)) return res.status(400).json({ error: "Invalid job ID" });

    const job = await storage.getJobById(jobId);
    if (!job || job.recruiter_id !== employerId) {
      return res.status(404).json({ error: "Job not found" });
    }

    const [enquiries, confirmedBookings] = await Promise.all([
      db
        .select({ count: sql<number>`COUNT(*)` })
        .from(availability_enquiries)
        .where(
          and(
            eq(availability_enquiries.jobId, jobId),
            ne(availability_enquiries.status, "archived")
          )
        ),
      db
        .select({ id: bookings_table.id, freelancerName: users.first_name })
        .from(bookings_table)
        .leftJoin(users, eq(bookings_table.freelancerId, users.id))
        .where(
          and(
            eq(bookings_table.jobId, jobId),
            inArray(bookings_table.status, ["confirmed", "briefed"])
          )
        ),
    ]);

    return res.json({
      enquiryCount: Number(enquiries[0]?.count ?? 0),
      confirmedBookingCount: confirmedBookings.length,
      confirmedBookings: confirmedBookings.map((b) => ({
        id: b.id,
        freelancerName: b.freelancerName ?? "Unknown",
      })),
    });
  } catch (err: any) {
    console.error("getJobActivitySummary error:", err.message);
    return res.status(500).json({ error: "Internal server error" });
  }
}

export async function cancelAllBookingsForJob(req: Request, res: Response) {
  try {
    const employerId = req.user?.id;
    if (!employerId) return res.status(401).json({ error: "Unauthorised" });
    const jobId = parseInt(req.params.id);
    if (isNaN(jobId)) return res.status(400).json({ error: "Invalid job ID" });

    const activeBookings = await db
      .select()
      .from(bookings_table)
      .where(
        and(
          eq(bookings_table.jobId, jobId),
          eq(bookings_table.employerId, employerId),
          inArray(bookings_table.status, ["confirmed", "briefed"])
        )
      );

    await Promise.allSettled(
      activeBookings.map(async (b) => {
        await storage.updateBookingStatus(
          b.id,
          "cancelled",
          employerId,
          "Job cancelled by employer"
        );
        const user = await storage.getUser(b.freelancerId);
        const employer = await storage.getRecruiterProfile(employerId);
        if (user?.email) {
          const { sendEmail } = await import("../utils/emailService.js");
          await sendEmail({
            to: user.email,
            subject: "Booking cancelled",
            html: `<p>Your booking on ${b.eventDate ?? "the scheduled date"} with ${employer?.company_name ?? "the employer"} has been cancelled.</p>`,
          });
        }
      })
    );

    return res.json({ cancelled: activeBookings.length });
  } catch (err: any) {
    console.error("cancelAllBookingsForJob error:", err.message);
    return res.status(500).json({ error: "Internal server error" });
  }
}

export async function getRecruiterJobDetail(req: Request, res: Response) {
  try {
    const effectiveId = (req as any).companyId ?? (req as any).user?.id;
    const jobId = parseInt(req.params.jobId);
    if (isNaN(jobId)) return res.status(400).json({ error: "Invalid job ID" });

    const result = await storage.getAdminJobDetail(jobId);
    if (!result) return res.status(404).json({ error: "Job not found" });

    const isFreelancerOwnerDetail =
      result.job.is_freelancer_posted && result.job.posted_by_user_id === (req as any).user?.id;
    if (result.job.recruiter_id !== effectiveId && !isFreelancerOwnerDetail) {
      return res.status(403).json({ error: "Forbidden" });
    }

    res.json(result);
  } catch (error) {
    console.error("Get recruiter job detail error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}
