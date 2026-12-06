import { Router } from "express";
import { authenticateJWT } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { listGrants, upsertGrant, revokeGrant } from "../controllers/grant.controller";

const router = Router();

const freelancer = [authenticateJWT, requireRole("freelancer")];

router.get("/", ...freelancer, listGrants);
router.put("/:companyId", ...freelancer, upsertGrant);
router.delete("/:companyId", ...freelancer, revokeGrant);

export default router;
