import { insertJobApplicationSchema, type JobApplication } from "@shared/schema";
import type { Request, Response } from "express";
import { storage } from "../../storage";
import { hireApplication } from "../services/hire.service";
import { sendJobClosureEmails } from "../services/job-closure-email.service";
import { cache } from "../utils/cache.util";
import {
  notifyJobPosterInApp,
  notifyJobPosterOfNewApplication,
} from "../utils/jobApplicationNotifications";
import { getEmployerCompanyId, ownsEmployerCompany } from "../utils/team.util";
import { getJobDocumentsWithUrls } from "./job-document.controller";
import { emailService } from "../utils/emailService";
import {
  syncBookingForApplication,
  removeBookingFromPipeline,
} from "../services/booking-lifecycle.service";

// Apply to job
export async function applyToJob(req: Request, res: Response) {
  try {
    // Extract numeric ID from job ID (handles both "123" and "real-123" formats)
    const jobIdStr = req.params.jobId;
    const jobId = parseInt(jobIdStr.replace(/^real-/, ""));

    if (!(req as any).user) {
      return res.status(401).json({ error: "Please log in to apply for jobs" });
    }

    if ((req as any).user.role !== "freelancer") {
      return res.status(403).json({
        error: `You are logged in as a ${(req as any).user.role}. Only freelancers can apply to jobs. Please log in with a freelancer account.`,
      });
    }

    // Check that the freelancer has created a profile
    const freelancerProfile = await storage.getFreelancerProfile((req as any).user.id);
    if (!freelancerProfile) {
      return res.status(403).json({
        error: "You need to create a profile before applying for jobs.",
        code: "NO_PROFILE",
      });
    }

    // Check if job exists
    const job = await storage.getJobById(jobId);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    if (job.status === "cancelled" || job.status === "completed") {
      return res.status(400).json({ error: "This job is no longer accepting applications" });
    }

    if (job.is_freelancer_posted && job.posted_by_user_id === (req as any).user.id) {
      return res.status(400).json({ error: "You cannot apply to your own job posting" });
    }

    // Check if already applied
    let existingApplications: JobApplication[] = [];
    try {
      existingApplications = await storage.getFreelancerApplications((req as any).user.id);
    } catch (appError) {
      console.error("Error fetching existing applications:", appError);
      // Continue with empty array if fetch fails - allow application to proceed
    }

    const alreadyApplied = existingApplications.some((app) => app.job_id === jobId);

    if (alreadyApplied) {
      return res.status(400).json({ error: "You have already applied to this job" });
    }

    const applicationData = {
      job_id: jobId,
      freelancer_id: (req as any).user.id,
      cover_letter: req.body.cover_letter || "",
      status: "applied" as const,
    };

    const result = insertJobApplicationSchema.safeParse(applicationData);
    if (!result.success) {
      return res.status(400).json({ error: "Invalid input", details: result.error.issues });
    }

    // The unique (job_id, freelancer_id) index catches a double submit that
    // slips past the check above (two tabs, a retry)
    let application;
    try {
      application = await storage.createJobApplication(result.data);
    } catch (err) {
      if ((err as { code?: string })?.code === "23505") {
        return res.status(409).json({ error: "You have already applied to this job." });
      }
      throw err;
    }

    try {
      await notifyJobPosterOfNewApplication({
        job,
        applicationId: application.id,
        freelancerUserId: (req as any).user.id,
      });
    } catch (notifError) {
      console.error("Failed to notify job poster of new application (non-critical):", notifError);
    }

    res.status(201).json(application);
  } catch (error) {
    console.error("Apply to job error:", error);
    console.error("Error details:", error instanceof Error ? error.message : String(error));
    console.error("Error stack:", error instanceof Error ? error.stack : "No stack trace");

    // Return more detailed error in development
    if (process.env.NODE_ENV === "development") {
      res.status(500).json({
        error: "Internal server error",
        details: error instanceof Error ? error.message : String(error),
      });
    } else {
      res.status(500).json({ error: "Internal server error" });
    }
  }
}

// Get freelancer applications
export async function getFreelancerApplications(req: Request, res: Response) {
  try {
    const freelancerId = Number(req.params.freelancerId);
    if (!Number.isInteger(freelancerId) || freelancerId <= 0) {
      return res.status(400).json({ error: "Invalid freelancer id" });
    }

    // Check authorization
    if (
      !(req as any).user ||
      ((req as any).user.id !== freelancerId && (req as any).user.role !== "admin")
    ) {
      return res.status(403).json({ error: "Not authorized to view these applications" });
    }

    const applications = await storage.getFreelancerApplications(freelancerId);
    res.set("Cache-Control", "no-store");
    res.json(applications);
  } catch (error) {
    console.error("Get freelancer applications error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Get applications for a job
export async function getJobApplications(req: Request, res: Response) {
  try {
    const jobId = Number(req.params.jobId);
    if (!Number.isInteger(jobId) || jobId <= 0) {
      return res.status(400).json({ error: "Invalid job id" });
    }

    // Check if user is authorized to view applications for this job
    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const job = await storage.getJobById(jobId);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    const isFreelancerOwner =
      job.is_freelancer_posted && job.posted_by_user_id === (req as any).user?.id;
    if (!ownsEmployerCompany(req, job.recruiter_id) && !isFreelancerOwner) {
      return res.status(403).json({ error: "Not authorized to view applications for this job" });
    }

    const applications = await storage.getJobApplications(jobId);
    res.json(applications);
  } catch (error) {
    console.error("Get job applications error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Get recruiter applications
export async function getRecruiterApplications(req: Request, res: Response) {
  try {
    const recruiterId = Number(req.params.recruiterId);
    if (!Number.isInteger(recruiterId) || recruiterId <= 0) {
      return res.status(400).json({ error: "Invalid recruiter id" });
    }

    // Check authorization — allow admin, the owner themselves, or a team member whose companyId matches
    const reqUser = (req as any).user;
    const effectiveCompanyId = (req as any).companyId ?? reqUser?.id;
    if (
      !reqUser ||
      (reqUser.id !== recruiterId && effectiveCompanyId !== recruiterId && reqUser.role !== "admin")
    ) {
      return res.status(403).json({ error: "Not authorized to view these applications" });
    }

    // Use the proper storage method that includes job details
    const applications = await storage.getRecruiterApplications(recruiterId);

    res.set("Cache-Control", "no-store");
    res.json(applications);
  } catch (error) {
    console.error("Get recruiter applications error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Get applications the recruiter has hidden (soft-deleted) for live jobs
export async function getRecruiterHiddenApplications(req: Request, res: Response) {
  try {
    const recruiterId = Number(req.params.recruiterId);
    if (!Number.isInteger(recruiterId) || recruiterId <= 0) {
      return res.status(400).json({ error: "Invalid recruiter id" });
    }

    const reqUser = (req as any).user;
    const effectiveCompanyId = (req as any).companyId ?? reqUser?.id;
    if (
      !reqUser ||
      (reqUser.id !== recruiterId && effectiveCompanyId !== recruiterId && reqUser.role !== "admin")
    ) {
      return res.status(403).json({ error: "Not authorized to view these applications" });
    }

    const applications = await storage.getRecruiterHiddenApplications(recruiterId);

    res.set("Cache-Control", "no-store");
    res.json(applications);
  } catch (error) {
    console.error("Get recruiter hidden applications error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Accept application
export async function acceptApplication(req: Request, res: Response) {
  try {
    const applicationId = Number(req.params.applicationId);
    if (!Number.isInteger(applicationId) || applicationId <= 0) {
      return res.status(400).json({ error: "Invalid application id" });
    }

    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Check if user is authorized to accept this application
    const application = await storage.getJobApplicationById(applicationId);
    if (!application) {
      return res.status(404).json({ error: "Application not found" });
    }

    const job = await storage.getJobById(application.job_id);
    const isFreelancerOwnerAccept =
      job?.is_freelancer_posted && job.posted_by_user_id === (req as any).user?.id;
    if (!job || (!ownsEmployerCompany(req, job.recruiter_id) && !isFreelancerOwnerAccept)) {
      return res.status(403).json({ error: "Not authorized to accept this application" });
    }

    // One atomic hire: guard, mark hired, confirm the booking, close the job
    // when the last position fills — all or nothing. Nothing is sent until
    // it has committed.
    const result = await hireApplication({
      applicationId,
      jobId: application.job_id,
      freelancerId: application.freelancer_id,
      changedById: (req as any).user.id,
    });
    cache.clearPattern("freelancer-applications-");
    cache.clearPattern("recruiter-applications-");
    cache.clearPattern("job");

    if (result.kind === "not_found") {
      return res.status(404).json({ error: "Application not found" });
    }
    if (result.kind === "refused") {
      return res.status(409).json({
        error:
          result.reason === "fully_crewed"
            ? "This job is already fully crewed."
            : "This job is closed, so no one else can be hired.",
        code: result.reason,
      });
    }
    if (result.kind === "already_hired") {
      // Idempotent: already done, and nothing is sent again
      return res.json({
        message: "Already hired",
        filled: result.filled,
        positions: result.positions,
        jobClosed: false,
      });
    }

    // The last position just filled and the job closed: tell everyone else
    if (result.jobClosed) {
      sendJobClosureEmails(application.job_id).catch((err) =>
        console.error(`Job closure email error for job ${application.job_id}:`, err)
      );
    }

    // Create notification for freelancer
    await storage.createNotification({
      user_id: application.freelancer_id,
      type: "application_update",
      title: "Application Accepted!",
      message: `Congratulations! Your application for "${job.title}" at ${job.company} has been accepted. The employer will contact you soon.`,
      priority: "high",
      related_entity_type: "application",
      related_entity_id: applicationId,
      action_url: "/dashboard?tab=jobs",
      metadata: JSON.stringify({
        application_id: applicationId,
        job_id: job.id,
        status: "hired",
      }),
    });

    // Send email notification (non-blocking)
    try {
      const freelancer = await storage.getUser(application.freelancer_id);
      if (freelancer) {
        let freelancerDisplayName = freelancer.email;
        const freelancerProfile = await storage.getFreelancerProfile(application.freelancer_id);
        if (freelancerProfile?.first_name || freelancerProfile?.last_name) {
          const firstName = freelancerProfile.first_name || "";
          const lastName = freelancerProfile.last_name || "";
          freelancerDisplayName = `${firstName} ${lastName}`.trim() || freelancer.email;
        }

        // Fetch any documents attached to this job
        let jobDocs: Array<{ fileName: string; downloadUrl: string | null; documentType: string }> =
          [];
        try {
          const baseUrl = `${req.protocol}://${req.get("host")}`;
          const docs = await getJobDocumentsWithUrls(application.job_id, baseUrl);
          jobDocs = docs.map((d) => ({
            fileName: d.fileName,
            downloadUrl: d.downloadUrl,
            documentType: d.documentType,
          }));
        } catch (docErr) {
          console.error("Failed to fetch job documents for hire email:", docErr);
        }

        emailService
          .sendApplicationUpdateNotification({
            recipientId: application.freelancer_id,
            recipientEmail: freelancer.email,
            recipientName: freelancerDisplayName,
            jobTitle: job.title,
            companyName: job.company,
            status: "Accepted",
            applicationId: applicationId,
            documents: jobDocs.length > 0 ? jobDocs : undefined,
          })
          .catch((error) => {
            console.error("Failed to send application update email:", error);
          });
      }
    } catch (error) {
      console.error("Error preparing application update email:", error);
    }

    // Broadcast live notification to freelancer if connected
    if ((global as any).broadcastToUser) {
      (global as any).broadcastToUser(application.freelancer_id, {
        type: "application_update",
        application: {
          id: applicationId,
          job_title: job.title,
          company: job.company,
        },
        status: "hired",
      });
    }

    res.json({
      message: "Application accepted successfully",
      filled: result.filled,
      positions: result.positions,
      jobClosed: result.jobClosed,
    });
  } catch (error) {
    console.error("Accept application error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Reject application
export async function rejectApplication(req: Request, res: Response) {
  try {
    const applicationId = Number(req.params.applicationId);
    if (!Number.isInteger(applicationId) || applicationId <= 0) {
      return res.status(400).json({ error: "Invalid application id" });
    }

    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Check if user is authorized to reject this application
    const application = await storage.getJobApplicationById(applicationId);
    if (!application) {
      return res.status(404).json({ error: "Application not found" });
    }

    const job = await storage.getJobById(application.job_id);
    const isFreelancerOwnerReject =
      job?.is_freelancer_posted && job.posted_by_user_id === (req as any).user?.id;
    if (!job || (!ownsEmployerCompany(req, job.recruiter_id) && !isFreelancerOwnerReject)) {
      return res.status(403).json({ error: "Not authorized to reject this application" });
    }

    await storage.updateApplicationStatus(applicationId, "declined", req.body.message);

    // Remove any employer booking for this applicant from the pipeline
    await removeBookingFromPipeline({
      jobId: application.job_id,
      freelancerId: application.freelancer_id,
    });

    // Create notification for freelancer
    await storage.createNotification({
      user_id: application.freelancer_id,
      type: "application_update",
      title: "Application Update",
      message: `Your application for "${job.title}" at ${job.company} was not selected this time. ${req.body.message ? "The employer left you feedback." : ""}`,
      priority: "normal",
      related_entity_type: "application",
      related_entity_id: applicationId,
      action_url: "/dashboard?tab=jobs",
      metadata: JSON.stringify({
        application_id: applicationId,
        job_id: job.id,
        status: "declined",
        has_feedback: !!req.body.message,
      }),
    });

    // Send email notification (non-blocking)
    try {
      const freelancer = await storage.getUser(application.freelancer_id);
      if (freelancer) {
        let freelancerDisplayName = freelancer.email;
        const freelancerProfile = await storage.getFreelancerProfile(application.freelancer_id);
        if (freelancerProfile?.first_name || freelancerProfile?.last_name) {
          const firstName = freelancerProfile.first_name || "";
          const lastName = freelancerProfile.last_name || "";
          freelancerDisplayName = `${firstName} ${lastName}`.trim() || freelancer.email;
        }

        emailService
          .sendApplicationUpdateNotification({
            recipientId: application.freelancer_id,
            recipientEmail: freelancer.email,
            recipientName: freelancerDisplayName,
            jobTitle: job.title,
            companyName: job.company,
            status: "Not Selected",
            applicationId: applicationId,
          })
          .catch((error) => {
            console.error("Failed to send application update email:", error);
          });
      }
    } catch (error) {
      console.error("Error preparing application update email:", error);
    }

    // Broadcast live notification to freelancer if connected
    if ((global as any).broadcastToUser) {
      (global as any).broadcastToUser(application.freelancer_id, {
        type: "application_update",
        application: {
          id: applicationId,
          job_title: job.title,
          company: job.company,
        },
        status: "declined",
      });
    }

    res.json({ message: "Application declined successfully" });
  } catch (error) {
    console.error("Reject application error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Shortlist application
export async function shortlistApplication(req: Request, res: Response) {
  try {
    const applicationId = Number(req.params.applicationId);
    if (!Number.isInteger(applicationId) || applicationId <= 0) {
      return res.status(400).json({ error: "Invalid application id" });
    }

    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const application = await storage.getJobApplicationById(applicationId);
    if (!application) {
      return res.status(404).json({ error: "Application not found" });
    }

    const job = await storage.getJobById(application.job_id);
    const isFreelancerOwner =
      job?.is_freelancer_posted && job.posted_by_user_id === (req as any).user?.id;
    if (!job || (!ownsEmployerCompany(req, job.recruiter_id) && !isFreelancerOwner)) {
      return res.status(403).json({ error: "Not authorized to shortlist this application" });
    }

    await storage.updateApplicationStatus(applicationId, "shortlisted");

    await storage.createNotification({
      user_id: application.freelancer_id,
      type: "application_update",
      title: "You've been shortlisted!",
      message: `Great news! Your application for "${job.title}" at ${job.company} has been shortlisted.`,
      priority: "high",
      related_entity_type: "application",
      related_entity_id: applicationId,
      action_url: "/dashboard?tab=jobs",
      metadata: JSON.stringify({
        application_id: applicationId,
        job_id: job.id,
        status: "shortlisted",
      }),
    });

    if ((global as any).broadcastToUser) {
      (global as any).broadcastToUser(application.freelancer_id, {
        type: "application_update",
        application: { id: applicationId, job_title: job.title, company: job.company },
        status: "shortlisted",
      });
    }

    // Send email notification (non-blocking)
    try {
      const freelancer = await storage.getUser(application.freelancer_id);
      if (freelancer) {
        let displayName = freelancer.email;
        const freelancerProfile = await storage.getFreelancerProfile(application.freelancer_id);
        if (freelancerProfile?.first_name || freelancerProfile?.last_name) {
          displayName =
            `${freelancerProfile.first_name || ""} ${freelancerProfile.last_name || ""}`.trim() ||
            freelancer.email;
        }
        emailService
          .sendApplicationUpdateNotification({
            recipientId: application.freelancer_id,
            recipientEmail: freelancer.email,
            recipientName: displayName,
            jobTitle: job.title,
            companyName: job.company,
            status: "Shortlisted",
            applicationId,
          })
          .catch((err) => console.error("Failed to send shortlist email:", err));
      }
    } catch (err) {
      console.error("Error preparing shortlist email:", err);
    }

    res.json({ message: "Application shortlisted successfully" });
  } catch (error) {
    console.error("Shortlist application error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Delete application (soft delete with role-based permissions)
export async function deleteApplication(req: Request, res: Response) {
  try {
    const applicationId = parseInt(req.params.applicationId);

    if (Number.isNaN(applicationId)) {
      return res.status(400).json({ error: "Invalid application ID" });
    }

    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Get the application
    const application = await storage.getJobApplicationById(applicationId);
    if (!application) {
      return res.status(404).json({ error: "Application not found" });
    }

    // Check authorization and determine delete type
    let userRole: "freelancer" | "recruiter";

    if (
      (req as any).user.role === "freelancer" &&
      application.freelancer_id === (req as any).user.id
    ) {
      // Freelancer can delete their own applications
      userRole = "freelancer";
    } else if (
      (req as any).user.role === "recruiter" ||
      (req as any).user.role === "admin" ||
      (req as any).user.role === "freelancer"
    ) {
      // Recruiter/admin/freelancer-poster can hide applications from jobs they own
      const job = await storage.getJobById(application.job_id);
      if (!job) {
        return res.status(404).json({ error: "Job not found" });
      }

      const isFreelancerOwnerDelete =
        job.is_freelancer_posted && job.posted_by_user_id === (req as any).user.id;
      if (ownsEmployerCompany(req, job.recruiter_id) || isFreelancerOwnerDelete) {
        userRole = "recruiter";
      } else {
        return res.status(403).json({ error: "Not authorized to delete this application" });
      }
    } else {
      return res.status(403).json({ error: "Not authorized to delete this application" });
    }

    // Perform soft delete
    await storage.softDeleteApplication(applicationId, userRole);

    res.set("Cache-Control", "no-store");
    res.json({
      success: true,
      deletedFor: userRole,
      applicationId: applicationId,
      message: `Application ${userRole === "freelancer" ? "removed" : "hidden"} successfully`,
    });
  } catch (error) {
    console.error("Delete application error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}
// Invite freelancer to job
export async function inviteFreelancer(req: Request, res: Response) {
  try {
    const { jobId, freelancerId, message } = req.body;

    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    if ((req as any).user.role !== "recruiter" && (req as any).user.role !== "admin") {
      return res.status(403).json({ error: "Only employers can invite freelancers" });
    }

    // Check if job exists and user owns it
    const job = await storage.getJobById(jobId);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    if (!ownsEmployerCompany(req, job.recruiter_id)) {
      return res.status(403).json({ error: "Not authorized to invite to this job" });
    }

    if (job.status === "cancelled" || job.status === "completed") {
      return res
        .status(400)
        .json({ error: "This job is closed and no longer accepting invitations" });
    }

    // Check if already applied/invited
    const existingApplications = await storage.getFreelancerApplications(freelancerId);
    const alreadyApplied = existingApplications.some((app) => app.job_id === jobId);

    if (alreadyApplied) {
      return res
        .status(400)
        .json({ error: "Freelancer has already applied or been invited to this job" });
    }

    const applicationData = {
      job_id: jobId,
      freelancer_id: freelancerId,
      status: "invited" as const,
      invitation_message: message,
      cover_letter: "", // No cover letter for invites initially
    };

    const result = insertJobApplicationSchema.safeParse(applicationData);
    if (!result.success) {
      return res.status(400).json({ error: "Invalid input", details: result.error.issues });
    }

    // The unique (job_id, freelancer_id) index catches a double submit that
    // slips past the check above (two tabs, a retry)
    let application;
    try {
      application = await storage.createJobApplication(result.data);
    } catch (err) {
      if ((err as { code?: string })?.code === "23505") {
        return res.status(409).json({
          error: "This freelancer already has an application or invitation for this job.",
        });
      }
      throw err;
    }

    // Add the invited freelancer to the employer booking pipeline as Enquired
    await syncBookingForApplication({
      jobId,
      freelancerId,
      targetStatus: "enquired",
      changedById: (req as any).user.id,
      note: "Invitation sent",
    });

    // Create notification for freelancer
    await storage.createNotification({
      user_id: freelancerId,
      type: "application_update", // Using application_update or maybe 'system' for invites
      title: "Job Invitation",
      message: `${(req as any).user.first_name || "An employer"} invited you to apply for "${job.title}" at ${job.company}`,
      priority: "high",
      related_entity_type: "application",
      related_entity_id: application.id,
      action_url: "/dashboard?tab=jobs",
      metadata: JSON.stringify({
        application_id: application.id,
        job_id: jobId,
        type: "invitation",
      }),
    });

    // Send email notification to freelancer
    try {
      const freelancer = await storage.getUser(freelancerId);
      const companyId = getEmployerCompanyId(req);
      const recruiter = await storage.getUser((req as any).user.id);
      const recruiterProfile = await storage.getRecruiterProfile(companyId);

      if (freelancer && recruiter) {
        let recruiterDisplayName = recruiterProfile?.company_name || recruiter.email;
        if (
          (!recruiterDisplayName || recruiterDisplayName === recruiter.email) &&
          (recruiter.first_name || recruiter.last_name)
        ) {
          recruiterDisplayName =
            `${recruiter.first_name || ""} ${recruiter.last_name || ""}`.trim();
        }

        let freelancerDisplayName = freelancer.email;
        const freelancerProfile = await storage.getFreelancerProfile(freelancerId);
        if (freelancerProfile && (freelancerProfile.first_name || freelancerProfile.last_name)) {
          freelancerDisplayName =
            `${freelancerProfile.first_name || ""} ${freelancerProfile.last_name || ""}`.trim();
        }

        await emailService.sendInvitationNotification({
          recipientId: freelancerId,
          recipientEmail: freelancer.email,
          recipientName: freelancerDisplayName,
          recruiterName: recruiterDisplayName,
          jobTitle: job.title,
          message: message || "I'd like to invite you to apply for my job.",
          jobId: jobId,
        });
      }
    } catch (emailError) {
      console.error("Failed to send invitation email:", emailError);
      // Continue, don't fail the request
    }

    res.status(201).json(application);
  } catch (error) {
    console.error("Invite freelancer error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Withdraw an invitation (employer only, only when status is still "invited")
export async function withdrawInvitation(req: Request, res: Response) {
  try {
    const applicationId = parseInt(req.params.applicationId);
    if (Number.isNaN(applicationId))
      return res.status(400).json({ error: "Invalid application ID" });
    if (!(req as any).user) return res.status(401).json({ error: "Not authenticated" });

    const application = await storage.getJobApplicationById(applicationId);
    if (!application) return res.status(404).json({ error: "Application not found" });

    if (application.status !== "invited") {
      return res.status(400).json({ error: "Can only withdraw pending invitations" });
    }

    const job = await storage.getJobById(application.job_id);
    if (!job || !ownsEmployerCompany(req, job.recruiter_id)) {
      return res.status(403).json({ error: "Not authorised" });
    }

    // Delete the invitation application record
    await storage.softDeleteApplication(applicationId, "recruiter");

    // Remove the withdrawn invitation from the employer booking pipeline
    await removeBookingFromPipeline({
      jobId: application.job_id,
      freelancerId: application.freelancer_id,
    });

    // In-app notification to freelancer
    await storage.createNotification({
      user_id: application.freelancer_id,
      type: "application_update",
      title: "Invitation Withdrawn",
      message: `Your invitation for "${job.title}" at ${job.company} has been withdrawn by the employer.`,
      priority: "normal",
      related_entity_type: "application",
      related_entity_id: applicationId,
      action_url: "/dashboard?tab=jobs",
      metadata: JSON.stringify({
        application_id: applicationId,
        job_id: job.id,
        type: "invitation_withdrawn",
      }),
    });

    // Email notification (non-blocking)
    try {
      const freelancer = await storage.getUser(application.freelancer_id);
      if (freelancer) {
        let freelancerName = freelancer.email;
        const fp = await storage.getFreelancerProfile(application.freelancer_id);
        if (fp?.first_name || fp?.last_name)
          freelancerName = `${fp.first_name || ""} ${fp.last_name || ""}`.trim();

        await emailService.sendApplicationUpdateNotification({
          recipientId: application.freelancer_id,
          recipientEmail: freelancer.email,
          recipientName: freelancerName,
          jobTitle: job.title,
          companyName: job.company,
          status: "Invitation Withdrawn",
          applicationId,
        });
      }
    } catch (emailErr) {
      console.error("Failed to send invitation withdrawal email:", emailErr);
    }

    if ((global as any).broadcastToUser) {
      (global as any).broadcastToUser(application.freelancer_id, {
        type: "application_update",
        application: { id: applicationId, job_title: job.title, company: job.company },
        status: "invitation_withdrawn",
      });
    }

    return res.json({ success: true });
  } catch (error) {
    console.error("withdrawInvitation error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Respond to invitation (Accept/Decline)
export async function respondToInvitation(req: Request, res: Response) {
  try {
    const applicationId = Number(req.params.applicationId);
    if (!Number.isInteger(applicationId) || applicationId <= 0) {
      return res.status(400).json({ error: "Invalid application id" });
    }
    const { status, responseMessage } = req.body; // status: 'applied' (accept) or 'declined'

    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const application = await storage.getJobApplicationById(applicationId);
    if (!application) {
      return res.status(404).json({ error: "Application not found" });
    }

    if (application.freelancer_id !== (req as any).user.id) {
      return res.status(403).json({ error: "Not authorized to respond to this invitation" });
    }

    if (application.status !== "invited") {
      return res
        .status(400)
        .json({ error: "This application is not an invitation or already responded to" });
    }

    if (status !== "applied" && status !== "declined") {
      return res.status(400).json({ error: "Invalid status response" });
    }

    // Update status
    // If declined, save response message key
    // We need to update storage method or use direct db update if schema supports it
    // Our updateApplicationStatus handles status, but not extra fields like responseMessage easily
    // without schema change I made.

    // I need to use db directly or extend storage method.
    // For now I'll use storage.updateApplicationStatus but I need to handle freelancer_response.
    // Actually I can't update freelancer_response with updateApplicationStatus.
    // I should create a specific method in storage or extend updateApplicationStatus?
    // Let's modify storage first? or just use db import here?
    // I'll stick to 'storage' abstraction but since I can't edit storage in this tool call...
    // I will wait.

    // WAIT: I can't edit storage.ts in this tool call.
    // I should have updated storage.ts to support updating freelancer_response.

    // Let's implement what we can here and I'll do a separate fix for storage if needed.
    // Actually, I can allow db usage here since it is available in imports?
    // 'db' is NOT imported in applications.controller.ts currently.
    // So I should stick to storage interface.

    // I will use updateApplicationStatus for now, and handle the message separately or update storage later.
    // BETTER: I'll finish this controller method assuming `updateInvitationResponse` exists,
    // then I'll go add it to storage.ts. It's safer.

    // Or I can just import 'db' and 'job_applications', 'eq' from schema/db config.
    // Let's rely on adding a method to storage.ts

    // Accept → the freelancer is hired automatically. An invitation is the
    // employer already choosing this person, so there is no separate confirm
    // step: run the same hire path (booking, earnings, close-when-full).
    if (status === "applied") {
      const result = await hireApplication({
        applicationId,
        jobId: application.job_id,
        freelancerId: application.freelancer_id,
        changedById: (req as any).user.id,
      });
      cache.clearPattern("freelancer-applications-");
      cache.clearPattern("recruiter-applications-");
      cache.clearPattern("job");

      if (result.kind === "not_found") {
        return res.status(404).json({ error: "Application not found" });
      }
      if (result.kind === "refused") {
        return res.status(409).json({
          error:
            result.reason === "fully_crewed"
              ? "This job is already fully crewed."
              : "This job is closed, so the invitation can no longer be accepted.",
          code: result.reason,
        });
      }

      const job = await storage.getJobById(application.job_id);
      if (job) {
        await notifyJobPosterInApp({
          job,
          applicationId,
          title: "Invitation accepted — crew confirmed",
          message: `A freelancer accepted your invitation for "${job.title}" and is now confirmed.`,
          metadata: { kind: "invitation_response", status: "hired", response: responseMessage },
        });
        await storage
          .createNotification({
            user_id: application.freelancer_id,
            type: "application_update",
            title: "You're confirmed",
            message: `You accepted the invitation for "${job.title}" at ${job.company} — you're confirmed.`,
            priority: "high",
            related_entity_type: "application",
            related_entity_id: applicationId,
            action_url: "/dashboard?tab=jobs",
          } as any)
          .catch((err) => console.error("Invite-hire freelancer notification failed:", err));
      }

      if (result.kind === "hired" && result.jobClosed) {
        sendJobClosureEmails(application.job_id).catch((err) =>
          console.error(`Job closure email error for job ${application.job_id}:`, err)
        );
      }

      return res.json({ success: true, hired: true });
    }

    // Decline → record it and drop the pending booking from the employer pipeline.
    await storage.updateInvitationResponse(applicationId, status, responseMessage);
    await removeBookingFromPipeline({
      jobId: application.job_id,
      freelancerId: application.freelancer_id,
    });
    const job = await storage.getJobById(application.job_id);
    if (job) {
      await notifyJobPosterInApp({
        job,
        applicationId,
        title: "Invitation Declined",
        message: `Freelancer declined your invitation for "${job.title}"`,
        metadata: { kind: "invitation_response", status, response: responseMessage },
      });
    }

    return res.json({ success: true });
  } catch (error) {
    console.error("Respond invitation error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}
