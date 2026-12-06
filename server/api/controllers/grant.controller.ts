import { Request, Response } from "express";
import { db } from "../config/db";
import {
  freelancer_grants,
  users,
  recruiter_profiles,
  API_SCOPES,
  type ApiScope,
} from "../../../shared/schema";
import { eq, and, isNull } from "drizzle-orm";

/** GET /api/grants — list all active grants for the signed-in freelancer */
export async function listGrants(req: Request, res: Response) {
  try {
    const freelancerId = req.user!.id;

    const rows = await db
      .select({
        id: freelancer_grants.id,
        companyId: freelancer_grants.company_id,
        scopes: freelancer_grants.scopes,
        grantedAt: freelancer_grants.granted_at,
        revokedAt: freelancer_grants.revoked_at,
        companyName: recruiter_profiles.company_name,
        companyFirstName: users.first_name,
        companyLastName: users.last_name,
      })
      .from(freelancer_grants)
      .innerJoin(users, eq(freelancer_grants.company_id, users.id))
      .leftJoin(recruiter_profiles, eq(recruiter_profiles.user_id, users.id))
      .where(
        and(eq(freelancer_grants.freelancer_id, freelancerId), isNull(freelancer_grants.revoked_at))
      );

    return res.json(
      rows.map((r) => ({
        id: r.id,
        company_id: r.companyId,
        company_name:
          r.companyName || `${r.companyFirstName ?? ""} ${r.companyLastName ?? ""}`.trim(),
        scopes: r.scopes,
        granted_at: r.grantedAt,
      }))
    );
  } catch (error) {
    console.error("listGrants error:", error);
    return res.status(500).json({ error: "Failed to list grants" });
  }
}

/** PUT /api/grants/:companyId — create or update a grant for a company */
export async function upsertGrant(req: Request, res: Response) {
  try {
    const freelancerId = req.user!.id;
    const companyId = parseInt(req.params.companyId);
    const { scopes } = req.body as { scopes?: string[] };

    if (isNaN(companyId)) {
      return res.status(400).json({ error: "Invalid company ID" });
    }

    if (!Array.isArray(scopes)) {
      return res.status(400).json({ error: "scopes must be an array" });
    }

    const invalid = scopes.filter((s) => !(API_SCOPES as readonly string[]).includes(s));
    if (invalid.length > 0) {
      return res.status(400).json({ error: `Unknown scopes: ${invalid.join(", ")}` });
    }

    // Verify the company exists
    const [company] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, companyId))
      .limit(1);

    if (!company) {
      return res.status(404).json({ error: "Company not found" });
    }

    // Upsert: if a grant exists (even revoked), update it; otherwise insert
    const existing = await db
      .select({ id: freelancer_grants.id })
      .from(freelancer_grants)
      .where(
        and(
          eq(freelancer_grants.freelancer_id, freelancerId),
          eq(freelancer_grants.company_id, companyId)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(freelancer_grants)
        .set({ scopes: scopes as ApiScope[], granted_at: new Date(), revoked_at: null })
        .where(eq(freelancer_grants.id, existing[0].id));
    } else {
      await db.insert(freelancer_grants).values({
        freelancer_id: freelancerId,
        company_id: companyId,
        scopes: scopes as ApiScope[],
      });
    }

    return res.status(204).send();
  } catch (error) {
    console.error("upsertGrant error:", error);
    return res.status(500).json({ error: "Failed to update grant" });
  }
}

/** DELETE /api/grants/:companyId — revoke a grant */
export async function revokeGrant(req: Request, res: Response) {
  try {
    const freelancerId = req.user!.id;
    const companyId = parseInt(req.params.companyId);

    if (isNaN(companyId)) {
      return res.status(400).json({ error: "Invalid company ID" });
    }

    const result = await db
      .update(freelancer_grants)
      .set({ revoked_at: new Date() })
      .where(
        and(
          eq(freelancer_grants.freelancer_id, freelancerId),
          eq(freelancer_grants.company_id, companyId),
          isNull(freelancer_grants.revoked_at)
        )
      )
      .returning({ id: freelancer_grants.id });

    if (result.length === 0) {
      return res.status(404).json({ error: "Grant not found or already revoked" });
    }

    return res.status(204).send();
  } catch (error) {
    console.error("revokeGrant error:", error);
    return res.status(500).json({ error: "Failed to revoke grant" });
  }
}
