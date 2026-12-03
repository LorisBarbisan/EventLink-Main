import express from "express";
import { authenticateJWT } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import {
  createCheckout,
  openPortal,
  getSubscriptionStatus,
  listInvoices,
  handleWebhook,
} from "../controllers/subscription.controller.js";

const subscriptionRouter = express.Router();

subscriptionRouter.get("/status", authenticateJWT, requireRole("recruiter"), getSubscriptionStatus);
subscriptionRouter.get("/invoices", authenticateJWT, requireRole("recruiter"), listInvoices);
subscriptionRouter.post("/checkout", authenticateJWT, requireRole("recruiter"), createCheckout);
subscriptionRouter.post("/portal", authenticateJWT, requireRole("recruiter"), openPortal);
subscriptionRouter.post("/webhook", express.raw({ type: "application/json" }), handleWebhook);

export default subscriptionRouter;
