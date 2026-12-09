// ============================================================
// FMS Phase 1 — Booking Routes
// File: server/api/routes/booking.route.ts
// ============================================================

import { Router, type Request, type Response, type NextFunction } from "express";
import { authenticateJWT } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { resolveCompanyId } from "../middleware/team.middleware";
import { requireFmsAccess } from "../middleware/subscription.middleware";
import {
  createBooking,
  getEmployerBookings,
  getFreelancerBookings,
  getBookingById,
  updateBookingStatus,
  updateBookingDetails,
  reportBooking,
  getBookingsByJob,
  getBookingsSummary,
  getCalendarBookings,
  getBookingWorkRecord,
  approveWorkBlock,
  queryWorkBlock,
  getMyWorkQueries,
  updateIr35,
  getIr35Summary,
} from "../controllers/booking.controller";

const router = Router();

router.use(authenticateJWT);

// ── Employer routes (require active FMS subscription) ─────
const fms = [requireRole("employer"), resolveCompanyId, requireFmsAccess()];

router.get("/employer", ...fms, getEmployerBookings);
router.get("/employer/summary", ...fms, getBookingsSummary);
router.get("/calendar", requireRole("employer"), resolveCompanyId, getCalendarBookings);
router.get("/job/:jobId", ...fms, getBookingsByJob);
router.post("/", ...fms, createBooking);
router.patch("/:id/details", ...fms, updateBookingDetails);
router.patch("/:id/ir35", ...fms, updateIr35);
router.get("/ir35-summary", ...fms, getIr35Summary);
router.get("/:id/work-record", ...fms, getBookingWorkRecord);
router.post("/:id/work-record/:block/approve", ...fms, approveWorkBlock);
router.post("/:id/work-record/:block/query", ...fms, queryWorkBlock);

// ── Freelancer routes ─────────────────────────────────────
router.get("/freelancer", requireRole("freelancer"), getFreelancerBookings);
router.get("/work-queries", requireRole("freelancer"), getMyWorkQueries);
router.post("/:id/report", requireRole("freelancer"), reportBooking);

// ── Shared routes (both parties) ──────────────────────────
// Status updates by an employer require an active FMS subscription;
// freelancers (who can only cancel) are exempt from the subscription check.
const fmsIfEmployer = (req: Request, res: Response, next: NextFunction) =>
  req.user?.role === "recruiter" ? requireFmsAccess()(req, res, next) : next();

router.get("/:id", getBookingById);
router.patch("/:id/status", fmsIfEmployer, updateBookingStatus);

export default router;
