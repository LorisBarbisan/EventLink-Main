import { Router } from "express";
import { authenticateJWT } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { resolveCompanyId } from "../middleware/team.middleware";
import { requireFmsAccess } from "../middleware/subscription.middleware";
import type { Request, Response } from "express";
import { WEBHOOK_EVENTS } from "../../../shared/schema";
import type { WebhookEvent } from "../../../shared/schema";
import {
  createWebhook,
  listWebhooks,
  deleteWebhook,
  setWebhookActive,
} from "../services/webhook.service";

const router = Router();
const fms = [authenticateJWT, requireRole("employer"), resolveCompanyId, requireFmsAccess()];

router.get("/", ...fms, async (req: Request, res: Response) => {
  try {
    const companyId = req.companyId ?? req.user!.id;
    const rows = await listWebhooks(companyId);
    return res.json(rows);
  } catch (err) {
    console.error("GET /api/webhooks error:", err);
    return res.status(500).json({ error: "Failed to list webhooks" });
  }
});

router.post("/", ...fms, async (req: Request, res: Response) => {
  try {
    const companyId = req.companyId ?? req.user!.id;
    const { url, events } = req.body;

    if (!url || typeof url !== "string") return res.status(400).json({ error: "url is required" });
    if (!Array.isArray(events) || events.length === 0) {
      return res.status(400).json({ error: "events must be a non-empty array" });
    }
    const invalid = events.filter(
      (e: string) => !(WEBHOOK_EVENTS as readonly string[]).includes(e)
    );
    if (invalid.length > 0) {
      return res.status(400).json({
        error: `Unknown event types: ${invalid.join(", ")}`,
        valid_events: WEBHOOK_EVENTS,
      });
    }

    const { id, secret } = await createWebhook(companyId, url, events as WebhookEvent[]);
    return res.status(201).json({ id, url, events, is_active: true, secret });
  } catch (err) {
    console.error("POST /api/webhooks error:", err);
    return res.status(500).json({ error: "Failed to create webhook" });
  }
});

router.patch("/:id", ...fms, async (req: Request, res: Response) => {
  try {
    const companyId = req.companyId ?? req.user!.id;
    const webhookId = parseInt(req.params.id);
    if (isNaN(webhookId)) return res.status(400).json({ error: "Invalid webhook ID" });
    const { is_active } = req.body;
    if (typeof is_active !== "boolean")
      return res.status(400).json({ error: "is_active (boolean) is required" });
    const updated = await setWebhookActive(webhookId, companyId, is_active);
    if (!updated) return res.status(404).json({ error: "Webhook not found" });
    return res.json({ id: webhookId, is_active });
  } catch (err) {
    console.error("PATCH /api/webhooks error:", err);
    return res.status(500).json({ error: "Failed to update webhook" });
  }
});

router.delete("/:id", ...fms, async (req: Request, res: Response) => {
  try {
    const companyId = req.companyId ?? req.user!.id;
    const webhookId = parseInt(req.params.id);
    if (isNaN(webhookId)) return res.status(400).json({ error: "Invalid webhook ID" });
    const deleted = await deleteWebhook(webhookId, companyId);
    if (!deleted) return res.status(404).json({ error: "Webhook not found" });
    return res.status(204).send();
  } catch (err) {
    console.error("DELETE /api/webhooks error:", err);
    return res.status(500).json({ error: "Failed to delete webhook" });
  }
});

export default router;
