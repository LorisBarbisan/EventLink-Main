import { Router } from "express";
import { authenticateJWT } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { requireFmsAccess } from "../middleware/subscription.middleware.js";
import { resolveCompanyId } from "../middleware/team.middleware.js";
import { getHistoryPool } from "../controllers/historyPool.controller.js";

const historyPoolRouter = Router();

historyPoolRouter.get(
  "/history-pool",
  authenticateJWT,
  requireRole("recruiter"),
  resolveCompanyId,
  requireFmsAccess(),
  getHistoryPool
);

export default historyPoolRouter;
