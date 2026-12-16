import { Request, Response } from "express";
import { storage } from "server/storage";
import { computeUserRole, getOrigin, isTokenBlacklisted, verifyJWTToken } from "../utils/auth.util";

// JWT Authentication Middleware
export const authenticateJWT = async (req: any, res: any, next: any) => {
  try {
    // Check for JWT token in Authorization header or ?token= query param (browser download links)
    const authHeader = req.headers.authorization;
    const token =
      (authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : null) ||
      (req.query?.token as string | undefined) ||
      null;

    if (!token) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Check if token is blacklisted (logged out)
    if (isTokenBlacklisted(token)) {
      return res.status(401).json({ error: "Token has been invalidated" });
    }

    // Verify JWT token
    const decoded = verifyJWTToken(token);
    if (!decoded || typeof decoded !== "object") {
      return res.status(401).json({ error: "Invalid token" });
    }

    // Get fresh user data from database and populate req.user
    const user = await storage.getUser((decoded as any).id);
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }
    // A closed account's tokens stop working at once (it's reopened by
    // signing in again, which issues a new token).
    if (user.deleted_at) {
      return res.status(401).json({ error: "This account has been closed" });
    }

    // Apply role computation and set req.user
    req.user = computeUserRole(user);
    next();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Authentication failed";
    const isTokenError =
      message.includes("jwt expired") ||
      message.includes("jwt malformed") ||
      message.includes("invalid signature") ||
      message.includes("invalid token");

    if (isTokenError) {
      return res.status(401).json({ error: message });
    }

    console.error("JWT authentication error:", error);
    res.status(500).json({ error: "Authentication failed" });
  }
};

// Optional JWT Authentication Middleware
// Does not return 401 if token is missing
export const authenticateOptionalJWT = async (req: any, res: any, next: any) => {
  try {
    // Check for JWT token in Authorization header OR ?token= query param (browser-navigation downloads)
    const authHeader = req.headers.authorization;
    const token =
      (authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : null) ||
      (req.query?.token as string | undefined) ||
      null;

    if (!token) {
      // No token, proceed without user (guest mode)
      return next();
    }

    // A token that's expired, logged out or otherwise unusable makes this a
    // guest request, not a 401. These are public pages: a 401 here broke
    // every profile for someone whose 24-hour sign-in had lapsed (the
    // profile page read it as "Profile Not Yet Set Up").
    if (isTokenBlacklisted(token)) return next();

    let decoded: unknown;
    try {
      decoded = verifyJWTToken(token);
    } catch {
      return next();
    }
    if (!decoded || typeof decoded !== "object") return next();

    // Get fresh user data from database and populate req.user
    const user = await storage.getUser((decoded as any).id);
    if (!user || user.deleted_at) return next();

    // Apply role computation and set req.user
    req.user = computeUserRole(user);
    next();
  } catch (error) {
    // Optional auth must never break a public page. If anything here fails —
    // a transient DB error, or a getUser read — fall through as a guest rather
    // than 500, the same way a lapsed token is treated as a guest above. A 500
    // here is only reachable with a VALID token, so it rendered every profile
    // as "Profile Not Yet Set Up" for signed-in users while guests saw them fine.
    console.error("Optional JWT authentication error (continuing as guest):", error);
    next();
  }
};

// Pro subscription gate middleware — use after authenticateJWT
export function requirePro(req: any, res: Response, next: any) {
  const user = req.user;
  if (!user) return res.status(401).json({ error: "Not authenticated" });
  if (user.subscription_tier !== "pro") {
    return res.status(403).json({ error: "Pro subscription required", code: "PRO_REQUIRED" });
  }
  next();
}

// OAuth configuration endpoint
export function getOAuthConfig(req: Request, res: Response) {
  res.json({
    google: {
      enabled: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      clientId: process.env.GOOGLE_CLIENT_ID,
    },
    facebook: {
      enabled: !!(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET),
      appId: process.env.FACEBOOK_APP_ID,
    },
    apple: {
      enabled: !!(process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET),
      clientId: process.env.APPLE_CLIENT_ID,
    },
    linkedin: {
      enabled: !!(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET),
      clientId: process.env.LINKEDIN_CLIENT_ID,
    },
  });
}

// OAuth error handling for scope denial and token issues
export function handleOAuthError(req: Request, res: Response) {
  const error = req.query.error as string;
  const errorDescription = req.query.error_description as string;

  console.log("OAuth Error Details:", { error, errorDescription });

  let userMessage = "Authentication failed. Please try again.";
  let details = "";

  if (error === "access_denied") {
    userMessage = "Access was denied. You need to allow access to continue.";
    details = "Please grant the necessary permissions and try again.";
  } else if (error === "invalid_scope") {
    userMessage = "Invalid permissions requested.";
    details = "The authentication request included invalid permissions.";
  } else if (error === "server_error") {
    userMessage = "Server error occurred during authentication.";
    details = "Please try again later or contact support if the issue persists.";
  }

  // Return JSON response for API calls
  if (req.headers.accept?.includes("application/json")) {
    return res.status(400).json({
      error: userMessage,
      details: details,
      code: error,
    });
  }

  // For web requests, redirect to frontend with error info
  const redirectUrl = `${getOrigin(req)}/auth?error=${encodeURIComponent(userMessage)}&details=${encodeURIComponent(details)}`;

  res.redirect(redirectUrl);
}
