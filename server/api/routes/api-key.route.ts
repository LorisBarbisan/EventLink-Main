import { Router } from "express";
import { authenticateJWT } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { resolveCompanyId } from "../middleware/team.middleware";
import { requireFmsAccess } from "../middleware/subscription.middleware";
import { createKey, listKeys, deleteKey, exchangeToken } from "../controllers/api-key.controller";

const router = Router();

// Key exchange is unauthenticated (uses key+secret credentials)
router.post("/token", exchangeToken);

// Key management requires an employer session with FMS access
const fms = [authenticateJWT, requireRole("employer"), resolveCompanyId, requireFmsAccess()];

router.get("/", ...fms, listKeys);
router.post("/", ...fms, createKey);
router.delete("/:id", ...fms, deleteKey);

export default router;
