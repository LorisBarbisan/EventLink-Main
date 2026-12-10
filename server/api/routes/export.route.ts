import express from "express";
import { authenticateJWT } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { requireFmsAccess } from "../middleware/subscription.middleware.js";
import {
  exportBookingsExcel,
  exportBookingsCsv,
  exportCrewExcel,
  exportCrewCsv,
  exportIr35Excel,
  exportIr35Csv,
} from "../controllers/export.controller.js";

const exportRouter = express.Router();

const auth = [authenticateJWT, requireRole("recruiter"), requireFmsAccess()];

exportRouter.get("/bookings/excel", ...auth, exportBookingsExcel);
exportRouter.get("/bookings/csv", ...auth, exportBookingsCsv);
exportRouter.get("/crew/excel", ...auth, exportCrewExcel);
exportRouter.get("/crew/csv", ...auth, exportCrewCsv);
exportRouter.get("/ir35/excel", ...auth, exportIr35Excel);
exportRouter.get("/ir35/csv", ...auth, exportIr35Csv);

export default exportRouter;
