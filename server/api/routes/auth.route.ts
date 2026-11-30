import type { Express, Request, Response } from "express";
import rateLimit from "express-rate-limit";
import passport from "passport";
import {
  changePassword,
  completeOAuthRegistration,
  deleteAccount,
  forgotPassword,
  getAdminDiagnostics,
  getSession,
  handleAppleCallback,
  handleFacebookCallback,
  handleGoogleCallback,
  handleLinkedInCallback,
  resendVerification,
  resetPassword,
  signin,
  signout,
  signup,
  updateAccount,
  verifyEmail,
} from "../controllers/auth.controller";
import { authenticateJWT, getOAuthConfig, handleOAuthError } from "../middleware/auth.middleware";
import { createOAuthState } from "../lib/oauth-state";
import { sanitizeAuthInput } from "../middleware/sanitize-auth.middleware";
import { storage } from "../../storage";
import { generateJWTToken } from "../utils/auth.util";

export function registerAuthRoutes(app: Express) {
  // Reasonable rate limiting for password operations
  const passwordRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes (aligned with general rate limiter)
    max: 50, // 50 password attempts per 15 minutes
    message: { error: "Too many password attempts. Please try again in 15 minutes." },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true, // Don't count successful requests
  });

  // Apply strict rate limiting to sensitive routes
  app.use("/api/auth/signin", passwordRateLimit);
  app.use("/api/auth/forgot-password", passwordRateLimit);
  app.use("/api/auth/reset-password", passwordRateLimit);

  // Signup and verification-email limits. Every signup sends an email from our
  // domain, so an unlimited endpoint is an unlimited way to send mail as us.
  // Per address: generous, because a crew signing up together on a venue's
  // wifi share one IP — a short burst allowance plus an hourly cap. Globally:
  // a ceiling that no single network can reach alone.
  const signupBurst = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    message: { error: "Too many sign-ups from this network. Please wait a minute and try again." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  const signupHourly = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 40,
    message: { error: "Too many sign-ups from this network. Please try again later." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  const signupGlobal = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 500,
    keyGenerator: () => "global",
    message: { error: "Sign-ups are busy right now. Please try again shortly." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  const resendLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 10,
    message: { error: "Too many verification emails requested. Please try again later." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use("/api/auth/signup", signupBurst, signupHourly, signupGlobal);
  app.use("/api/auth/resend-verification", resendLimit);

  // Apply input sanitization
  app.use("/api/auth", sanitizeAuthInput);

  // OAuth error handling for scope denial and token issues
  app.get("/api/auth/oauth-error", handleOAuthError);

  // OAuth configuration endpoint
  app.get("/api/oauth-config", getOAuthConfig);

  // OAuth registration completion (role selection for new users)
  app.post("/api/auth/oauth/complete-registration", completeOAuthRegistration);

  // Google OAuth routes — manual implementation bypassing passport-oauth2 token exchange
  app.get("/api/auth/google", (req, res) => {
    const role = req.query.role as string | undefined;
    const state = createOAuthState(res, role ? { role } : {});
    const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: "https://eventlink.one/api/auth/google/callback",
      response_type: "code",
      scope: "openid profile email",
      access_type: "offline",
      prompt: "consent",
      state, // always sent now, never conditional
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get("/api/auth/google/callback", handleGoogleCallback);

  // Facebook OAuth routes
  app.get("/api/auth/facebook", (req, res, next) => {
    const role = req.query.role as string | undefined;
    const state = createOAuthState(res, role ? { role } : {});
    passport.authenticate("facebook", {
      scope: ["email", "public_profile"],
      state,
    })(req, res, next);
  });

  app.get("/api/auth/facebook/callback", handleFacebookCallback);

  // Apple OAuth routes
  app.get("/api/auth/apple", (req, res, next) => {
    const role = req.query.role as string | undefined;
    const state = createOAuthState(res, role ? { role } : {});
    passport.authenticate("apple", { state })(req, res, next);
  });

  app.post("/api/auth/apple/callback", handleAppleCallback);

  // LinkedIn OAuth routes
  app.get("/api/auth/linkedin", (req, res, next) => {
    const role = req.query.role as string | undefined;
    const state = createOAuthState(res, role ? { role } : {});
    passport.authenticate("linkedin", {
      scope: ["openid", "profile", "email"],
      state,
    })(req, res, next);
  });

  app.get("/api/auth/linkedin/callback", handleLinkedInCallback);

  // Get current user session (JWT-based)
  app.get("/api/auth/session", getSession);

  // User signup endpoint
  app.post("/api/auth/signup", signup);

  // User signin endpoint
  app.post("/api/auth/signin", signin);

  // Resend verification email endpoint
  app.post("/api/auth/resend-verification", resendVerification);

  // Email verification endpoint
  app.get("/verify-email", verifyEmail);

  // Sign out endpoint - FIXED for JWT blacklisting
  app.post("/api/auth/signout", signout);

  // Forgot password endpoint
  app.post("/api/auth/forgot-password", forgotPassword);

  // Reset password endpoint
  app.post("/api/auth/reset-password", resetPassword);

  // Change password endpoint (authenticated)
  app.put("/api/auth/change-password", authenticateJWT, changePassword);

  // Update account information endpoint (authenticated)
  app.put("/api/auth/update-account", authenticateJWT, updateAccount);

  // Delete account endpoint (authenticated)
  app.delete("/api/auth/delete-account", authenticateJWT, deleteAccount);

  // Admin diagnostics endpoint
  app.get("/api/admin/diagnostics", authenticateJWT, getAdminDiagnostics);

  // Unsubscribe from marketing emails via token link (PECR compliance)
  app.get("/api/auth/unsubscribe", async (req: Request, res: Response) => {
    const { token, type } = req.query as { token?: string; type?: string };
    if (!token) return res.status(400).json({ error: "Missing unsubscribe token" });

    try {
      const user = await storage.getUserByUnsubscribeToken(token);
      if (!user) return res.status(404).json({ error: "Invalid or expired unsubscribe token" });

      if (type === "credentials") {
        // Credential expiry reminders are a separate preference from marketing.
        await storage.setCredentialRemindersOptOut(user.id);
      } else if (!user.marketing_emails_opt_out) {
        await storage.setMarketingOptOut(user.id);
      }

      return res.json({ success: true });
    } catch (err) {
      console.error("Unsubscribe error:", err);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  // Dev-only: auto-login as admin (never active in production)
  if (process.env.NODE_ENV === "development") {
    app.get("/api/auth/dev-admin-login", async (_req: Request, res: Response) => {
      try {
        const admins = await storage.getAdminUsers();
        const admin = admins.find((u) => u.role === "admin");
        if (!admin) return res.status(404).json({ error: "No admin user found" });
        const token = generateJWTToken(admin);
        res.json({
          token,
          user: {
            id: admin.id,
            email: admin.email,
            role: admin.role,
            first_name: admin.first_name,
            last_name: admin.last_name,
          },
        });
      } catch {
        res.status(500).json({ error: "Dev login failed" });
      }
    });

    // Dev-only: auto-login as a recruiter for FMS testing
    app.get("/api/auth/dev-recruiter-login", async (_req: Request, res: Response) => {
      try {
        const { db } = await import("../config/db.js");
        const { users } = await import("../../../shared/schema.js");
        const { eq } = await import("drizzle-orm");
        const [recruiter] = await db
          .select()
          .from(users)
          .where(eq(users.role, "recruiter"))
          .limit(1);
        if (!recruiter) return res.status(404).json({ error: "No recruiter found" });
        const token = generateJWTToken(recruiter);
        res.json({
          token,
          user: {
            id: recruiter.id,
            email: recruiter.email,
            role: recruiter.role,
            first_name: recruiter.first_name,
            last_name: recruiter.last_name,
          },
        });
      } catch {
        res.status(500).json({ error: "Dev recruiter login failed" });
      }
    });
  }
}
