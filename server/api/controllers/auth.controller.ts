import { closeAccount, reopenAccount } from "../services/account-closure.service";
import { erasureDate } from "@shared/account-closure";
import { insertUserSchema, teamMembers, users } from "@shared/schema";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import passport from "passport";
import { eq, and } from "drizzle-orm";
import { db } from "../config/db";
import { storage } from "../../storage";
import {
  blacklistToken,
  computeUserRole,
  generateJWTToken,
  getOrigin,
  isTokenBlacklisted,
  verifyJWTToken,
} from "../utils/auth.util";
import { verifyOAuthState } from "../lib/oauth-state";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
  sendWelcomeEmail,
} from "../utils/emailService";
import { resolveTeamContextForUser } from "../utils/team.util";
import { JWT_SECRET } from "../config/env";

const OAUTH_PENDING_SECRET = JWT_SECRET + "-oauth-pending";
const OAUTH_PENDING_EXPIRY = "10m";

function generatePendingOAuthToken(data: {
  email: string;
  first_name: string;
  last_name: string;
  auth_provider: string;
  provider_id: string;
  profile_photo_url: string;
}): string {
  return jwt.sign({ ...data, purpose: "oauth_pending_registration" }, OAUTH_PENDING_SECRET, {
    expiresIn: OAUTH_PENDING_EXPIRY,
  });
}

function verifyPendingOAuthToken(token: string): {
  email: string;
  first_name: string;
  last_name: string;
  auth_provider: string;
  provider_id: string;
  profile_photo_url: string;
} | null {
  try {
    const decoded = jwt.verify(token, OAUTH_PENDING_SECRET) as any;
    if (decoded.purpose !== "oauth_pending_registration") return null;
    return decoded;
  } catch {
    return null;
  }
}

// Google OAuth callback — manual token exchange bypassing passport-oauth2
/**
 * A closed account signing back in within the grace period is reopened.
 * "gone": closed for longer (about to be erased): treat as no account.
 */
async function reopenIfClosed(user: {
  id: number;
  email: string | null;
  deleted_at?: Date | string | null;
}): Promise<"open" | "reopened" | "gone"> {
  if (!user.deleted_at) return "open";
  return (await reopenAccount({ ...user, deleted_at: user.deleted_at })) ? "reopened" : "gone";
}

export async function handleGoogleCallback(req: Request, res: Response) {
  try {
    const code = req.query.code as string;
    const error = req.query.error as string;

    if (error) {
      console.error("Google OAuth error from Google:", error);
      return res.redirect(
        `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(error)}`
      );
    }

    if (!code) {
      return res.redirect(
        "/api/auth/oauth-error?error=server_error&error_description=No authorization code received"
      );
    }

    const { ok } = verifyOAuthState(req, res);
    if (!ok) {
      console.error("Google OAuth state verification failed");
      return res.redirect(
        "/api/auth/oauth-error?error=invalid_state&error_description=" +
          encodeURIComponent("Sign-in could not be verified. Please try again.")
      );
    }
    // payload.role is available from verifyOAuthState if role handling moves here later.

    const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();

    // Step 1: Exchange authorization code for tokens
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: "https://eventlink.one/api/auth/google/callback",
        grant_type: "authorization_code",
      }).toString(),
    });

    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || tokenData.error) {
      console.error("Google token exchange failed:", {
        status: tokenRes.status,
        error: tokenData.error,
        error_description: tokenData.error_description,
      });
      return res.redirect(
        `/api/auth/oauth-error?error=server_error&error_description=${encodeURIComponent(
          tokenData.error_description || "Token exchange failed"
        )}`
      );
    }

    const accessToken = tokenData.access_token;

    // Step 2: Fetch user info from Google
    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!userInfoRes.ok) {
      console.error("Google userinfo fetch failed:", userInfoRes.status);
      return res.redirect(
        "/api/auth/oauth-error?error=server_error&error_description=Failed to fetch user info"
      );
    }

    const userInfo = await userInfoRes.json();
    console.log("Google userinfo received:", { sub: userInfo.sub, email: userInfo.email });

    const email = userInfo.email || "";
    if (!email) {
      return res.redirect(
        "/api/auth/oauth-error?error=access_denied&error_description=Email permission is required"
      );
    }

    const googleId = userInfo.sub;
    const firstName = userInfo.given_name || "";
    const lastName = userInfo.family_name || "";
    const picture = userInfo.picture || "";

    // Step 3: Find or create user
    let user = await storage.getUserBySocialProvider("google", googleId);

    if (!user) {
      const emailUser = await storage.getUserByEmail(email);
      if (emailUser) {
        await storage.linkSocialProvider(emailUser.id, "google", googleId, picture);
        user = emailUser;
      } else {
        // New user — redirect to role selection with signed pending token
        const frontendUrl = getOrigin(req);
        const pendingToken = generatePendingOAuthToken({
          email,
          first_name: firstName,
          last_name: lastName,
          auth_provider: "google",
          provider_id: googleId,
          profile_photo_url: picture,
        });
        const redirectUrl = `${frontendUrl}/auth#needs_role=true&pending_token=${encodeURIComponent(pendingToken)}`;
        console.log("Google OAuth new user — redirecting to role selection:", { email });
        return res.redirect(redirectUrl);
      }
    }

    const closure = await reopenIfClosed(user);
    if (closure === "gone") {
      return res.redirect(
        `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(
          "This account has been closed."
        )}`
      );
    }

    // Check if user is deactivated
    if (user.status === "deactivated") {
      return res.redirect(
        `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(
          "Your account has been deactivated. Please contact support."
        )}`
      );
    }

    // Existing user — generate JWT and redirect
    const userWithRole = computeUserRole(user);
    const jwtToken = generateJWTToken(userWithRole);

    await storage.updateUserLastLogin(user.id, "google");

    req.logIn(user, (loginErr) => {
      if (loginErr) {
        console.warn("Session login warning (non-fatal):", loginErr.message);
      }
    });

    console.log("Google OAuth successful login:", {
      id: user.id,
      email: user.email,
      role: userWithRole.role,
    });

    const frontendUrl = getOrigin(req);
    const redirectUrl = `${frontendUrl}/auth#oauth_success=true${closure === "reopened" ? "&reopened=true" : ""}&token=${encodeURIComponent(jwtToken)}&user=${encodeURIComponent(
      JSON.stringify({
        id: userWithRole.id,
        email: userWithRole.email,
        first_name: userWithRole.first_name,
        last_name: userWithRole.last_name,
        role: userWithRole.role,
        email_verified: userWithRole.email_verified,
        auth_provider: userWithRole.auth_provider || "email",
        subscription_tier: userWithRole.subscription_tier || "free",
        id_verified: userWithRole.id_verified ?? false,
      })
    )}`;

    return res.redirect(redirectUrl);
  } catch (error) {
    console.error("Google OAuth callback processing error:", error);
    return res.redirect(
      "/api/auth/oauth-error?error=server_error&error_description=Authentication processing failed"
    );
  }
}

// Facebook OAuth callback
export function handleFacebookCallback(req: Request, res: Response, next: any) {
  const { ok } = verifyOAuthState(req, res);
  if (!ok) {
    console.error("Facebook OAuth state verification failed");
    return res.redirect(
      "/api/auth/oauth-error?error=invalid_state&error_description=" +
        encodeURIComponent("Sign-in could not be verified. Please try again.")
    );
  }
  passport.authenticate("facebook", async (err: any, user: any, info: any) => {
    try {
      if (err) {
        console.error("Facebook OAuth callback error:", err);
        return res.redirect(
          "/api/auth/oauth-error?error=server_error&error_description=Authentication failed"
        );
      }

      if (!user) {
        const error = info?.message || "Authentication failed";
        console.log("Facebook OAuth - No user returned:", info);
        return res.redirect(
          `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(error)}`
        );
      }

      const closure = await reopenIfClosed(user);
      if (closure === "gone") {
        return res.redirect(
          `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(
            "This account has been closed."
          )}`
        );
      }

      // Check if user is deactivated
      if (user.status === "deactivated") {
        return res.redirect(
          `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(
            "Your account has been deactivated. Please contact support."
          )}`
        );
      }

      // Compute role
      const userWithRole = computeUserRole(user);

      // Generate JWT token for OAuth users
      const jwtToken = generateJWTToken(userWithRole);

      // Update last login
      await storage.updateUserLastLogin(user.id, "facebook");

      // Try to establish session (non-blocking — JWT is primary auth)
      req.logIn(user, (loginErr) => {
        if (loginErr) {
          console.warn("Session login warning (non-fatal):", loginErr.message);
        }
      });

      console.log("Facebook OAuth successful login:", {
        id: user.id,
        email: user.email,
        role: userWithRole.role,
      });

      // Redirect to frontend with JWT token for storage
      const frontendUrl = getOrigin(req);

      const redirectUrl = `${frontendUrl}/auth#oauth_success=true${closure === "reopened" ? "&reopened=true" : ""}&token=${encodeURIComponent(jwtToken)}&user=${encodeURIComponent(
        JSON.stringify({
          id: userWithRole.id,
          email: userWithRole.email,
          first_name: userWithRole.first_name,
          last_name: userWithRole.last_name,
          role: userWithRole.role,
          email_verified: userWithRole.email_verified,
          auth_provider: userWithRole.auth_provider || "email",
          id_verified: userWithRole.id_verified ?? false,
          subscription_tier: userWithRole.subscription_tier || "free",
        })
      )}`;

      return res.redirect(redirectUrl);
    } catch (error) {
      console.error("Facebook OAuth callback processing error:", error);
      return res.redirect(
        "/api/auth/oauth-error?error=server_error&error_description=Authentication processing failed"
      );
    }
  })(req, res, next);
}

// Apple OAuth callback
export function handleAppleCallback(req: Request, res: Response, next: any) {
  const { ok } = verifyOAuthState(req, res);
  if (!ok) {
    console.error("Apple OAuth state verification failed");
    return res.redirect(
      "/api/auth/oauth-error?error=invalid_state&error_description=" +
        encodeURIComponent("Sign-in could not be verified. Please try again.")
    );
  }
  passport.authenticate("apple", async (err: any, user: any, info: any) => {
    try {
      if (err) {
        console.error("Apple OAuth callback error:", err);
        return res.redirect(
          "/api/auth/oauth-error?error=server_error&error_description=Authentication failed"
        );
      }

      if (!user) {
        const error = info?.message || "Authentication failed";
        console.log("Apple OAuth - No user returned:", info);
        return res.redirect(
          `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(error)}`
        );
      }

      const closure = await reopenIfClosed(user);
      if (closure === "gone") {
        return res.redirect(
          `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(
            "This account has been closed."
          )}`
        );
      }

      // Check if user is deactivated
      if (user.status === "deactivated") {
        return res.redirect(
          `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(
            "Your account has been deactivated. Please contact support."
          )}`
        );
      }

      // Compute role
      const userWithRole = computeUserRole(user);

      // Generate JWT token for OAuth users
      const jwtToken = generateJWTToken(userWithRole);

      // Update last login
      await storage.updateUserLastLogin(user.id, "apple");

      // Try to establish session (non-blocking — JWT is primary auth)
      req.logIn(user, (loginErr) => {
        if (loginErr) {
          console.warn("Session login warning (non-fatal):", loginErr.message);
        }
      });

      console.log("Apple OAuth successful login:", {
        id: user.id,
        email: user.email,
        role: userWithRole.role,
      });

      // Redirect to frontend with JWT token for storage
      const frontendUrl = getOrigin(req);

      const redirectUrl = `${frontendUrl}/auth#oauth_success=true${closure === "reopened" ? "&reopened=true" : ""}&token=${encodeURIComponent(jwtToken)}&user=${encodeURIComponent(
        JSON.stringify({
          id: userWithRole.id,
          email: userWithRole.email,
          first_name: userWithRole.first_name,
          last_name: userWithRole.last_name,
          role: userWithRole.role,
          email_verified: userWithRole.email_verified,
          id_verified: userWithRole.id_verified ?? false,
          auth_provider: userWithRole.auth_provider || "email",
          subscription_tier: userWithRole.subscription_tier || "free",
        })
      )}`;

      return res.redirect(redirectUrl);
    } catch (error) {
      console.error("Apple OAuth callback processing error:", error);
      return res.redirect(
        "/api/auth/oauth-error?error=server_error&error_description=Authentication processing failed"
      );
    }
  })(req, res, next);
}

// LinkedIn OAuth callback
export function handleLinkedInCallback(req: Request, res: Response, next: any) {
  const { ok } = verifyOAuthState(req, res);
  if (!ok) {
    console.error("LinkedIn OAuth state verification failed");
    return res.redirect(
      "/api/auth/oauth-error?error=invalid_state&error_description=" +
        encodeURIComponent("Sign-in could not be verified. Please try again.")
    );
  }
  passport.authenticate("linkedin", async (err: any, user: any, info: any) => {
    try {
      if (err) {
        console.error("LinkedIn OAuth callback error:", err);
        return res.redirect(
          "/api/auth/oauth-error?error=server_error&error_description=Authentication failed"
        );
      }

      if (!user) {
        const error = info?.message || "Authentication failed";
        console.log("LinkedIn OAuth - No user returned:", info);
        return res.redirect(
          `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(error)}`
        );
      }

      // Check if this is a new user needing role selection
      if (user._isNewOAuthUser) {
        const frontendUrl = getOrigin(req);
        const pendingToken = generatePendingOAuthToken({
          email: user.email,
          first_name: user.first_name,
          last_name: user.last_name,
          auth_provider: user.auth_provider,
          provider_id: user.provider_id,
          profile_photo_url: user.profile_photo_url,
        });
        const redirectUrl = `${frontendUrl}/auth#needs_role=true&pending_token=${encodeURIComponent(pendingToken)}`;
        console.log("LinkedIn OAuth new user — redirecting to role selection:", {
          email: user.email,
        });
        return res.redirect(redirectUrl);
      }

      const closure = await reopenIfClosed(user);
      if (closure === "gone") {
        return res.redirect(
          `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(
            "This account has been closed."
          )}`
        );
      }

      // Check if user is deactivated
      if (user.status === "deactivated") {
        return res.redirect(
          `/api/auth/oauth-error?error=access_denied&error_description=${encodeURIComponent(
            "Your account has been deactivated. Please contact support."
          )}`
        );
      }

      // Existing user — generate JWT and redirect
      const userWithRole = computeUserRole(user);
      const jwtToken = generateJWTToken(userWithRole);

      await storage.updateUserLastLogin(user.id, "linkedin");

      req.logIn(user, (loginErr) => {
        if (loginErr) {
          console.warn("Session login warning (non-fatal):", loginErr.message);
        }
      });

      console.log("LinkedIn OAuth successful login:", {
        id: user.id,
        email: user.email,
        role: userWithRole.role,
      });

      const frontendUrl = getOrigin(req);
      const redirectUrl = `${frontendUrl}/auth#oauth_success=true${closure === "reopened" ? "&reopened=true" : ""}&token=${encodeURIComponent(jwtToken)}&user=${encodeURIComponent(
        JSON.stringify({
          id: userWithRole.id,
          email: userWithRole.email,
          first_name: userWithRole.first_name,
          last_name: userWithRole.last_name,
          role: userWithRole.role,
          id_verified: userWithRole.id_verified ?? false,
          email_verified: userWithRole.email_verified,
          auth_provider: userWithRole.auth_provider || "email",
          subscription_tier: userWithRole.subscription_tier || "free",
        })
      )}`;

      return res.redirect(redirectUrl);
    } catch (error) {
      console.error("LinkedIn OAuth callback processing error:", error);
      return res.redirect(
        "/api/auth/oauth-error?error=server_error&error_description=Authentication processing failed"
      );
    }
  })(req, res, next);
}

// Complete OAuth registration with chosen role (for new users)
// Security: Requires a signed pending_token generated server-side during OAuth callback
export async function completeOAuthRegistration(req: Request, res: Response) {
  try {
    const { pending_token, role } = req.body;

    if (!pending_token) {
      return res.status(400).json({ error: "Missing pending token" });
    }

    if (role !== "freelancer" && role !== "recruiter") {
      return res.status(400).json({ error: "Invalid role. Must be 'freelancer' or 'recruiter'" });
    }

    // Verify the server-signed pending OAuth token
    const oauthData = verifyPendingOAuthToken(pending_token);
    if (!oauthData) {
      return res
        .status(401)
        .json({ error: "Invalid or expired registration token. Please sign in again." });
    }

    const { email, first_name, last_name, auth_provider, provider_id, profile_photo_url } =
      oauthData;

    if (!["google", "linkedin", "facebook"].includes(auth_provider)) {
      return res.status(400).json({ error: "Invalid auth provider" });
    }

    // Check if user already exists (race condition guard)
    const existingUser = await storage.getUserBySocialProvider(auth_provider as any, provider_id);
    if (existingUser) {
      if (existingUser.status === "deactivated") {
        return res
          .status(403)
          .json({ error: "Your account has been deactivated. Please contact support." });
      }
      const userWithRole = computeUserRole(existingUser);
      const jwtToken = generateJWTToken(userWithRole);
      return res.json({
        token: jwtToken,
        user: {
          id: userWithRole.id,
          email: userWithRole.email,
          first_name: userWithRole.first_name,
          last_name: userWithRole.last_name,
          role: userWithRole.role,
          email_verified: userWithRole.email_verified,
          auth_provider: userWithRole.auth_provider || "email",
          subscription_tier: userWithRole.subscription_tier || "free",
          id_verified: userWithRole.id_verified ?? false,
        },
      });
    }

    const existingEmailUser = await storage.getUserByEmail(email);
    if (existingEmailUser) {
      if ((await reopenIfClosed(existingEmailUser)) === "gone") {
        return res.status(403).json({ error: "This account has been closed." });
      }
      if (existingEmailUser.status === "deactivated") {
        return res
          .status(403)
          .json({ error: "Your account has been deactivated. Please contact support." });
      }
      await storage.linkSocialProvider(
        existingEmailUser.id,
        auth_provider as any,
        provider_id,
        profile_photo_url
      );
      await storage.updateUserLastLogin(existingEmailUser.id, auth_provider as any);
      const userWithRole = computeUserRole(existingEmailUser);
      const jwtToken = generateJWTToken(userWithRole);
      return res.json({
        token: jwtToken,
        user: {
          id: userWithRole.id,
          email: userWithRole.email,
          first_name: userWithRole.first_name,
          last_name: userWithRole.last_name,
          role: userWithRole.role,
          email_verified: userWithRole.email_verified,
          auth_provider: userWithRole.auth_provider || "email",
          subscription_tier: userWithRole.subscription_tier || "free",
          id_verified: userWithRole.id_verified ?? false,
        },
      });
    }

    const providerIdField =
      auth_provider === "google"
        ? "google_id"
        : auth_provider === "linkedin"
          ? "linkedin_id"
          : "facebook_id";

    const newUser = await storage.createSocialUser({
      email,
      first_name,
      last_name,
      auth_provider: auth_provider as any,
      [providerIdField]: provider_id,
      profile_photo_url,
      email_verified: true,
      role,
    });

    await storage.updateUserLastLogin(newUser.id, auth_provider as any);

    // Send welcome email (fire-and-forget)
    sendWelcomeEmail({
      userId: newUser.id,
      email: newUser.email,
      firstName: newUser.first_name || "",
      role: newUser.role as "freelancer" | "recruiter" | "admin",
      unsubscribeToken: newUser.unsubscribe_token ?? null,
      welcomeEmailSent: newUser.welcome_email_sent ?? false,
      marketingOptOut: newUser.marketing_emails_opt_out ?? false,
    }).catch((err) => console.error("Welcome email error (OAuth):", err));

    const userWithRole = computeUserRole(newUser);
    const jwtToken = generateJWTToken(userWithRole);

    console.log("OAuth registration completed:", {
      id: newUser.id,
      email: newUser.email,
      role: userWithRole.role,
      provider: auth_provider,
    });

    return res.json({
      token: jwtToken,
      user: {
        id: userWithRole.id,
        email: userWithRole.email,
        first_name: userWithRole.first_name,
        last_name: userWithRole.last_name,
        id_verified: userWithRole.id_verified ?? false,
        role: userWithRole.role,
        email_verified: userWithRole.email_verified,
        auth_provider: userWithRole.auth_provider || "email",
        subscription_tier: userWithRole.subscription_tier || "free",
      },
    });
  } catch (error) {
    console.error("OAuth registration error:", error);
    return res.status(500).json({ error: "Registration failed" });
  }
}

// Get current user session (JWT-based)
export async function getSession(req: Request, res: Response) {
  try {
    // Check for JWT token in Authorization header
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : null;

    if (!token) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Use local JWT utilities (duplicated from auth.ts)

    // CRITICAL FIX: Check if token is blacklisted (logged out)
    if (isTokenBlacklisted(token)) {
      return res.status(401).json({ error: "Token has been invalidated" });
    }

    // Verify JWT token
    const decoded = verifyJWTToken(token);
    if (!decoded || typeof decoded !== "object") {
      return res.status(401).json({ error: "Invalid token" });
    }

    // Get fresh user data from database
    const user = await storage.getUser((decoded as any).id);
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }

    // Apply role computation to fresh user data
    const userWithRole = computeUserRole(user);

    // Fetch profile-level photo (freelancer_profiles or recruiter_profiles) to use
    // in preference over the OAuth user-level photo stored on the users table
    let profilePhotoUrl: string | null = userWithRole.profile_photo_url ?? null;
    if (userWithRole.role === "freelancer") {
      const fp = await storage.getFreelancerProfile(userWithRole.id);
      if (fp?.profile_photo_url) profilePhotoUrl = fp.profile_photo_url;
    }

    // Check team membership for employer users
    let companyId = userWithRole.id;
    let teamRole: string | null = null;
    let isTeamMember = false;
    if (userWithRole.role === "recruiter") {
      const [membership] = await db
        .select({
          companyId: teamMembers.companyId,
          role: teamMembers.role,
          inviteAccepted: teamMembers.inviteAccepted,
        })
        .from(teamMembers)
        .where(and(eq(teamMembers.userId, userWithRole.id), eq(teamMembers.inviteAccepted, true)))
        .limit(1);
      const teamCtx = resolveTeamContextForUser(userWithRole.id, membership ?? undefined);
      companyId = teamCtx.companyId;
      teamRole = teamCtx.teamRole;
      isTeamMember = teamCtx.isTeamMember;
    }

    res.json({
      user: {
        id: userWithRole.id,
        email: userWithRole.email,
        first_name: userWithRole.first_name,
        id_verified: userWithRole.id_verified ?? false,
        last_name: userWithRole.last_name,
        role: userWithRole.role,
        email_verified: userWithRole.email_verified,
        auth_provider: userWithRole.auth_provider || "email",
        subscription_tier: userWithRole.subscription_tier || "free",
        profile_photo_url: profilePhotoUrl,
        companyId,
        teamRole,
        isTeamMember,
      },
    });
  } catch (error) {
    console.error("Session check error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// User signup endpoint
export async function signup(req: Request, res: Response) {
  try {
    const result = insertUserSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: "Invalid input",
        details: result.error.issues,
      });
    }

    const { email, password, first_name, last_name, role } = result.data;
    const company_name =
      typeof req.body?.company_name === "string" ? req.body.company_name.trim() : "";

    if (!first_name || !first_name.trim()) {
      return res.status(400).json({ error: "Name is required" });
    }
    if (!last_name || !last_name.trim()) {
      return res.status(400).json({ error: "Surname is required" });
    }
    if (role === "recruiter" && !company_name) {
      return res.status(400).json({ error: "Company Name is required" });
    }

    // Check if user already exists
    const existingUser = await storage.getUserByEmail(email);
    if (existingUser) {
      // Guest upgrade: account was created by a guest job post (no real password yet)
      if (existingUser.created_via === "guest_job_post" && !existingUser.password) {
        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        const emailVerificationToken = randomBytes(32).toString("hex");
        const emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

        await storage.upgradeGuestAccount(existingUser.id, {
          password: hashedPassword,
          first_name,
          last_name,
          role: (role === "recruiter" ? "recruiter" : "freelancer") as "freelancer" | "recruiter",
          email_verification_token: emailVerificationToken,
          email_verification_expires: emailVerificationExpires,
        });

        // If upgrading to recruiter and company name supplied, ensure recruiter profile exists
        if ((role === "recruiter" || existingUser.role === "recruiter") && company_name) {
          try {
            const existingProfile = await storage.getRecruiterProfile(existingUser.id);
            if (!existingProfile) {
              await storage.createRecruiterProfile({
                user_id: existingUser.id,
                company_name,
                contact_name: `${first_name ?? ""} ${last_name ?? ""}`.trim() || null,
              } as any);
            }
          } catch (profileError) {
            console.error(
              "Failed to create/check recruiter profile during guest upgrade:",
              profileError
            );
          }
        }

        try {
          const baseUrl = getOrigin(req);
          await sendVerificationEmail(email, emailVerificationToken, baseUrl);
        } catch (emailError) {
          console.error("Failed to send verification email during guest upgrade:", emailError);
        }

        const upgradedUser = await storage.getUserByEmail(email);
        return res.status(201).json({
          message:
            "Account created successfully. Please check your email to verify your account. Your previously posted jobs are linked to this account.",
          user: {
            id: upgradedUser!.id,
            email: upgradedUser!.email,
            first_name: upgradedUser!.first_name,
            last_name: upgradedUser!.last_name,
            role: upgradedUser!.role,
            email_verified: upgradedUser!.email_verified,
            auth_provider: upgradedUser!.auth_provider || "email",
          },
        });
      }

      if (existingUser.deleted_at) {
        return res.status(409).json({
          error:
            "This email belongs to an account that was closed. Sign in with it to reopen your account.",
          code: "ACCOUNT_CLOSED",
        });
      }
      return res.status(409).json({ error: "User already exists" });
    }

    // Hash password (optimized for performance)
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Generate email verification token
    const emailVerificationToken = randomBytes(32).toString("hex");
    const emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Create user with verification token
    const user = await storage.createUser({
      email,
      password: hashedPassword,
      first_name,
      last_name,
      role: role || "freelancer",
      email_verification_token: emailVerificationToken,
      email_verification_expires: emailVerificationExpires,
    });

    // For recruiters, create the recruiter profile immediately with the company name.
    // If profile creation fails, roll back the user so the signup can be retried cleanly.
    if (role === "recruiter" && company_name) {
      try {
        await storage.createRecruiterProfile({
          user_id: user.id,
          company_name,
          contact_name: `${first_name ?? ""} ${last_name ?? ""}`.trim() || null,
        } as any);
      } catch (profileError) {
        console.error("Failed to create recruiter profile on signup:", profileError);
        try {
          // Brand-new and empty: remove it outright so the signup can be retried.
          await storage.adminHardDeleteUser(user.id);
        } catch (rollbackError) {
          console.error("Failed to roll back user after recruiter profile failure:", rollbackError);
        }
        return res.status(500).json({ error: "Failed to create recruiter profile" });
      }
    }

    // Send verification email
    try {
      const baseUrl = getOrigin(req);
      await sendVerificationEmail(email, emailVerificationToken, baseUrl);
    } catch (emailError) {
      console.error("Failed to send verification email:", emailError);
      // Don't fail signup if email fails
    }

    // Send welcome email (fire-and-forget — never block signup)
    sendWelcomeEmail({
      userId: user.id,
      email: user.email,
      firstName: user.first_name || first_name || "",
      role: user.role as "freelancer" | "recruiter" | "admin",
      unsubscribeToken: user.unsubscribe_token ?? null,
      welcomeEmailSent: user.welcome_email_sent ?? false,
      marketingOptOut: user.marketing_emails_opt_out ?? false,
    }).catch((err) => console.error("Welcome email error:", err));

    // Apply role computation
    const userWithRole = computeUserRole(user);

    res.status(201).json({
      message: "User created successfully. Please check your email to verify your account.",
      user: {
        id: userWithRole.id,
        email: userWithRole.email,
        id_verified: userWithRole.id_verified ?? false,
        first_name: userWithRole.first_name,
        last_name: userWithRole.last_name,
        role: userWithRole.role,
        email_verified: userWithRole.email_verified,
        auth_provider: userWithRole.auth_provider || "email",
        subscription_tier: userWithRole.subscription_tier || "free",
      },
    });
  } catch (error) {
    console.error("Signup error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// User signin endpoint
export async function signin(req: Request, res: Response) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    // Fresh read: the password must be checked against the database, never a
    // cached copy that predates a reset.
    const user = await storage.getUserByEmail(email.toLowerCase().trim(), { fresh: true });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // Check if user is deactivated
    if (user.status === "deactivated") {
      return res.status(403).json({
        error: "Your account has been deactivated. Please contact support.",
        code: "ACCOUNT_DEACTIVATED",
      });
    }

    // Check if user has a password (not a social auth user)
    if (!user.password) {
      return res.status(400).json({
        error: "This account uses social login. Please sign in with your social provider.",
      });
    }

    const validPassword = await bcrypt.compare(password, user.password!);
    if (!validPassword) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // Closed within the grace period: signing in reopens it.
    const closure = await reopenIfClosed(user);
    if (closure === "gone") {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // Check if email is verified (pending team invitees may sign in to accept on /join-team)
    if (!user.email_verified) {
      const normalizedEmail = email.toLowerCase().trim();
      const [pendingTeamInvite] = await db
        .select({ id: teamMembers.id })
        .from(teamMembers)
        .where(
          and(eq(teamMembers.invitedEmail, normalizedEmail), eq(teamMembers.inviteAccepted, false))
        )
        .limit(1);

      if (pendingTeamInvite) {
        await db
          .update(users)
          .set({
            email_verified: true,
            email_verification_token: null,
            email_verification_expires: null,
            updated_at: new Date(),
          })
          .where(eq(users.id, user.id));
        user.email_verified = true;
      } else {
        return res.status(403).json({
          error: "Please verify your email address before signing in",
          code: "EMAIL_NOT_VERIFIED",
        });
      }
    }

    // Apply role computation
    const userWithRole = computeUserRole(user);

    // Generate JWT token instead of session
    const token = generateJWTToken(userWithRole);

    // Update last login
    await storage.updateUserLastLogin(user.id, "email");

    // Check team membership for employer users
    let companyId = userWithRole.id;
    let teamRole: string | null = null;
    let isTeamMember = false;
    if (userWithRole.role === "recruiter") {
      const [membership] = await db
        .select({
          companyId: teamMembers.companyId,
          role: teamMembers.role,
          inviteAccepted: teamMembers.inviteAccepted,
        })
        .from(teamMembers)
        .where(and(eq(teamMembers.userId, userWithRole.id), eq(teamMembers.inviteAccepted, true)))
        .limit(1);
      const teamCtx = resolveTeamContextForUser(userWithRole.id, membership ?? undefined);
      companyId = teamCtx.companyId;
      teamRole = teamCtx.teamRole;
      isTeamMember = teamCtx.isTeamMember;
    }

    res.json({
      message: "Sign in successful",
      reopened: closure === "reopened",
      token: token,
      user: {
        id: (userWithRole as any).id,
        email: (userWithRole as any).email,
        first_name: (userWithRole as any).first_name,
        last_name: (userWithRole as any).last_name,
        role: (userWithRole as any).role,
        email_verified: (userWithRole as any).email_verified,
        companyId,
        teamRole,
        isTeamMember,
      },
    });
  } catch (error) {
    console.error("Signin error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Resend verification email endpoint
export async function resendVerification(req: Request, res: Response) {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    const user = await storage.getUserByEmail(email.toLowerCase().trim());
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    if (user.email_verified) {
      return res.status(400).json({ error: "Email is already verified" });
    }

    // Generate new verification token
    const emailVerificationToken = randomBytes(32).toString("hex");
    const emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Update user with new verification token
    await storage.updateUserVerificationToken(
      user.id,
      emailVerificationToken,
      emailVerificationExpires
    );

    // Send verification email
    try {
      const baseUrl = getOrigin(req);
      await sendVerificationEmail(email, emailVerificationToken, baseUrl);
      console.log(`✅ Resent verification email to: ${email}`);

      res.json({
        message: "Verification email resent successfully. Please check your email and spam folder.",
        success: true,
      });
    } catch (emailError) {
      console.error("Failed to resend verification email:", emailError);
      res.status(500).json({ error: "Failed to send verification email. Please try again later." });
    }
  } catch (error) {
    console.error("Resend verification error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Email verification endpoint
export async function verifyEmail(req: Request, res: Response) {
  try {
    const { token } = req.query;

    if (!token || typeof token !== "string") {
      // Redirect to frontend with error
      const frontendUrl = getOrigin(req);
      return res.redirect(
        `${frontendUrl}/auth?error=${encodeURIComponent("Invalid verification token")}`
      );
    }

    const verified = await storage.verifyEmail(token);

    const frontendUrl = getOrigin(req);

    if (verified) {
      res.redirect(`${frontendUrl}/auth?verified=true`);
    } else {
      res.redirect(
        `${frontendUrl}/auth?error=${encodeURIComponent("Invalid or expired verification token")}`
      );
    }
  } catch (error) {
    console.error("Email verification error:", error);
    const frontendUrl = getOrigin(req);
    res.redirect(`${frontendUrl}/auth?error=${encodeURIComponent("Verification failed")}`);
  }
}

// Sign out endpoint - FIXED for JWT blacklisting
export function signout(req: Request, res: Response) {
  try {
    // Use local blacklistToken (duplicated from auth.ts)

    // Extract JWT token from Authorization header
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : null;

    if (token) {
      blacklistToken(token);
      console.log("✅ JWT token blacklisted on signout");
    }

    const finishSignout = () => {
      res.clearCookie("eventlink.sid");
      res.json({ message: "Signed out successfully" });
    };

    const destroySession = () => {
      const session = (req as any).session;
      if (session?.destroy) {
        session.destroy((sessionErr: unknown) => {
          if (sessionErr) {
            console.error("Session destruction error:", sessionErr);
          }
          finishSignout();
        });
        return;
      }
      finishSignout();
    };

    if (typeof req.logout === "function") {
      req.logout((err: unknown) => {
        if (err) {
          console.warn("Passport logout warning (non-fatal):", err);
        }
        destroySession();
      });
      return;
    }

    destroySession();
  } catch (error) {
    console.error("Signout error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Forgot password endpoint
export async function forgotPassword(req: Request, res: Response) {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    const user = await storage.getUserByEmail(email.toLowerCase().trim());
    if (!user) {
      // Don't reveal if user exists for security
      return res.json({
        message: "If an account with that email exists, a password reset link has been sent.",
      });
    }

    // Generate reset token
    const resetToken = randomBytes(32).toString("hex");
    const resetTokenExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    // Save reset token to user
    const tokenSaved = await storage.setPasswordResetToken(email, resetToken, resetTokenExpires);
    if (!tokenSaved) {
      return res.status(500).json({ error: "Failed to generate reset token" });
    }

    // Send password reset email
    try {
      const baseUrl =
        process.env.NODE_ENV === "production"
          ? `https://${req.get("host")}`
          : `http://localhost:3000`;
      await sendPasswordResetEmail(email, resetToken, baseUrl, user.first_name);
    } catch (emailError) {
      console.error("Failed to send password reset email:", emailError);
      return res.status(500).json({ error: "Failed to send reset email" });
    }

    res.json({
      message: "If an account with that email exists, a password reset link has been sent.",
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Reset password endpoint
export async function resetPassword(req: Request, res: Response) {
  try {
    const { token, password, role } = req.body;

    if (!token || !password) {
      return res.status(400).json({ error: "Token and new password are required" });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters long" });
    }

    // Validate reset token
    const tokenValidation = await storage.validatePasswordResetToken(token);
    if (!tokenValidation.isValid || !tokenValidation.userId) {
      return res.status(400).json({ error: "Invalid or expired reset token" });
    }

    // Hash new password (optimized for performance)
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Update user password and clear reset token
    // Only allow role override for guest accounts (created_via = 'guest_job_post')
    let resolvedRole: "freelancer" | "recruiter" | undefined;
    if (role === "freelancer" || role === "recruiter") {
      const user = await storage.getUser(tokenValidation.userId);
      if (user && (user as any).created_via === "guest_job_post") {
        resolvedRole = role as "freelancer" | "recruiter";
      }
    }
    const resetSuccessful = await storage.resetPassword(
      tokenValidation.userId,
      hashedPassword,
      resolvedRole
    );
    if (!resetSuccessful) {
      return res.status(500).json({ error: "Failed to reset password" });
    }

    res.json({ message: "Password reset successful", role: resolvedRole });
  } catch (error) {
    console.error("Reset password error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Change password endpoint (authenticated)
export async function changePassword(req: Request, res: Response) {
  try {
    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // oldPassword: the name the settings form sent before this was fixed, so a
    // tab still running the old bundle can change the password too
    const { newPassword } = req.body;
    const currentPassword = req.body.currentPassword ?? req.body.oldPassword;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current password and new password are required" });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: "New password must be at least 8 characters long" });
    }

    const user = await storage.getUser((req as any).user.id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Verify current password
    if (!user.password) {
      return res.status(400).json({ error: "Account does not have a password set" });
    }
    const validPassword = await bcrypt.compare(currentPassword, user.password);
    if (!validPassword) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }

    // Hash new password (optimized for performance)
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    // Update password
    await storage.updateUserPassword(user.id, hashedPassword);

    res.json({ message: "Password changed successfully" });
  } catch (error) {
    console.error("Change password error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Update account information endpoint (authenticated)
export async function updateAccount(req: Request, res: Response) {
  try {
    const { first_name, last_name, role } = req.body;
    const user = (req as any).user;

    await storage.updateUserAccount(user.id, {
      first_name,
      last_name,
      role,
    });

    // Get updated user and apply role computation
    const updatedUser = await storage.getUser(user.id);
    if (!updatedUser) {
      return res.status(404).json({ error: "User not found" });
    }

    const userWithRole = computeUserRole(updatedUser);

    res.json({
      user: {
        id: userWithRole.id,
        id_verified: userWithRole.id_verified ?? false,
        email: userWithRole.email,
        first_name: userWithRole.first_name,
        last_name: userWithRole.last_name,
        role: userWithRole.role,
        email_verified: userWithRole.email_verified,
        auth_provider: userWithRole.auth_provider || "email",
        subscription_tier: userWithRole.subscription_tier || "free",
      },
    });
  } catch (error) {
    console.error("Update account error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Delete account endpoint (authenticated)
export async function deleteAccount(req: Request, res: Response) {
  try {
    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { password, confirmPhrase } = req.body;

    const user = await storage.getUser((req as any).user.id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const isOAuthUser = user.auth_provider && user.auth_provider !== "email" && !user.password;

    if (isOAuthUser) {
      if (confirmPhrase !== "DELETE") {
        return res.status(400).json({ error: "Please type DELETE to confirm account deletion" });
      }
    } else {
      if (!password) {
        return res.status(400).json({ error: "Password is required to delete account" });
      }
      if (!user.password) {
        return res.status(400).json({ error: "Account has no password set" });
      }
      const validPassword = await bcrypt.compare(password, user.password);
      if (!validPassword) {
        return res.status(400).json({ error: "Incorrect password" });
      }
    }

    // Close, don't delete: everything is kept for the grace period so the
    // person can sign back in and reopen it, then erased by the nightly job
    // (services/account-closure).
    await closeAccount(user.id);

    // Destroy session
    req.logout((err: any) => {
      if (err) {
        console.error("Logout error during account deletion:", err);
      }

      (req as any).session.destroy((sessionErr: any) => {
        if (sessionErr) {
          console.error("Session destruction error during account deletion:", sessionErr);
        }

        res.clearCookie("eventlink.sid");
        res.json({
          message: "Account closed",
          erasureDate: erasureDate(new Date()).toISOString(),
        });
      });
    });
  } catch (error) {
    console.error("Delete account error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Admin diagnostics endpoint
export async function getAdminDiagnostics(req: Request, res: Response) {
  try {
    if (!(req as any).user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Check if user is admin
    const userWithRole = computeUserRole((req as any).user);
    if (userWithRole.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const adminEmails = process.env.ADMIN_EMAILS
      ? process.env.ADMIN_EMAILS.split(",").map((email) => email.trim().toLowerCase())
      : [];

    const diagnostics = {
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || "development",
      adminEmails: adminEmails,
      currentUser: {
        id: userWithRole.id,
        email: userWithRole.email,
        role: userWithRole.role,
        is_admin: userWithRole.is_admin,
      },
      databaseUrl: process.env.DATABASE_URL ? "configured" : "missing",
      nuclearCleanupAllowed: process.env.ALLOW_NUCLEAR_CLEANUP === "true",
    };

    res.json(diagnostics);
  } catch (error) {
    console.error("Diagnostics error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}
