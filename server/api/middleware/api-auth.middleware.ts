import { Request, Response, NextFunction } from "express";
import { validateApiToken } from "../services/api-key.service";
import type { ApiScope } from "../../../shared/schema";

/**
 * Authenticates a machine-to-machine request using the short-lived bearer token
 * issued by POST /api/api-keys/token.
 *
 * On success: populates req.user (synthetic, role "employer"), req.companyId,
 * and req.apiScopes, then calls next().
 */
export async function authenticateApiToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : null;

  if (!token) {
    res.status(401).json({ error: "API token required" });
    return;
  }

  const auth = await validateApiToken(token);
  if (!auth) {
    res.status(401).json({ error: "Invalid or expired API token" });
    return;
  }

  // Synthesise a minimal req.user so existing middleware (requireFmsAccess, etc.) works
  (req as any).user = { id: auth.companyId, role: "employer" };
  (req as any).companyId = auth.companyId;
  (req as any).apiScopes = auth.scopes;

  next();
}

/**
 * Guards a route to require a specific scope in the API key.
 * Place after authenticateApiToken.
 */
export function requireScope(scope: ApiScope) {
  return (req: Request, res: Response, next: NextFunction) => {
    const scopes: ApiScope[] = (req as any).apiScopes ?? [];
    if (!scopes.includes(scope)) {
      res.status(403).json({
        error: `Insufficient scope. Required: ${scope}`,
        required_scope: scope,
      });
      return;
    }
    next();
  };
}
