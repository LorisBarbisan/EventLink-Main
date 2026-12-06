// ============================================================
// FMS Phase 1 — Booking Routes
// File: server/api/routes/booking.route.ts
// ============================================================

import { Router } from "express";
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
router.get("/:id/work-record", ...fms, getBookingWorkRecord);
router.post("/:id/work-record/:block/approve", ...fms, approveWorkBlock);
router.post("/:id/work-record/:block/query", ...fms, queryWorkBlock);

// ── Freelancer routes ─────────────────────────────────────
router.get("/freelancer", requireRole("freelancer"), getFreelancerBookings);
router.get("/work-queries", requireRole("freelancer"), getMyWorkQueries);
router.post("/:id/report", requireRole("freelancer"), reportBooking);

// ── Shared routes (both parties) ──────────────────────────
router.get("/:id", getBookingById);
router.patch("/:id/status", updateBookingStatus);

export default router;
