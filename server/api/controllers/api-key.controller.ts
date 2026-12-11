import { Request, Response } from "express";
import { API_SCOPES, type ApiScope } from "../../../shared/schema";
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
  exchangeApiKey,
} from "../services/api-key.service";

/** POST /api/api-keys — create a new integration key */
export async function createKey(req: Request, res: Response) {
  try {
    const companyId = (req as any).companyId ?? req.user!.id;
    const { name, scopes } = req.body as { name?: string; scopes?: string[] };

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return res.status(400).json({ error: "name is required" });
    }

    if (!Array.isArray(scopes) || scopes.length === 0) {
      return res.status(400).json({ error: "scopes must be a non-empty array" });
    }

    const invalid = scopes.filter((s) => !(API_SCOPES as readonly string[]).includes(s));
    if (invalid.length > 0) {
      return res.status(400).json({ error: `Unknown scopes: ${invalid.join(", ")}` });
    }

    const key = await createApiKey(companyId, name.trim(), scopes as ApiScope[], req.user!.id);

    // The secret is returned here and never again
    return res.status(201).json(key);
  } catch (error) {
    console.error("createKey error:", error);
    return res.status(500).json({ error: "Failed to create API key" });
  }
}

/** GET /api/api-keys — list active keys for this company */
export async function listKeys(req: Request, res: Response) {
  try {
    const companyId = (req as any).companyId ?? req.user!.id;
    const keys = await listApiKeys(companyId);
    return res.json(
      keys.map((k) => ({
        id: k.id,
        name: k.name,
        // Provide a stable display prefix so the UI can show something before the "…"
        key_prefix: `key_${k.id}`,
        scopes: k.scopes,
        created_at: k.createdAt,
        last_used_at: k.lastUsedAt ?? null,
        is_active: true, // listApiKeys already filters to non-revoked rows
      }))
    );
  } catch (error) {
    console.error("listKeys error:", error);
    return res.status(500).json({ error: "Failed to list API keys" });
  }
}

/** DELETE /api/api-keys/:id — revoke a key */
export async function deleteKey(req: Request, res: Response) {
  try {
    const companyId = (req as any).companyId ?? req.user!.id;
    const keyId = parseInt(req.params.id);

    if (isNaN(keyId)) {
      return res.status(400).json({ error: "Invalid key ID" });
    }

    const revoked = await revokeApiKey(keyId, companyId);
    if (!revoked) {
      return res.status(404).json({ error: "Key not found or already revoked" });
    }

    return res.status(204).send();
  } catch (error) {
    console.error("deleteKey error:", error);
    return res.status(500).json({ error: "Failed to revoke API key" });
  }
}

/** POST /api/api-keys/token — exchange key id + secret for a bearer token */
export async function exchangeToken(req: Request, res: Response) {
  try {
    const { key_id, secret } = req.body as { key_id?: number; secret?: string };

    if (!key_id || typeof key_id !== "number") {
      return res.status(400).json({ error: "key_id is required" });
    }
    if (!secret || typeof secret !== "string") {
      return res.status(400).json({ error: "secret is required" });
    }

    const result = await exchangeApiKey(key_id, secret);
    if (!result) {
      // Deliberately vague: don't reveal whether the key exists
      return res.status(401).json({ error: "Invalid credentials" });
    }

    return res.json({ token: result.token, expires_at: result.expiresAt.toISOString() });
  } catch (error) {
    console.error("exchangeToken error:", error);
    return res.status(500).json({ error: "Failed to exchange token" });
  }
}
