import { createHash, randomBytes } from "crypto";
import { db } from "../config/db";
import { api_keys, api_tokens, type ApiScope } from "../../../shared/schema";
import { eq, and, isNull, gt, sql } from "drizzle-orm";

const TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Generate a random secret in the format "elk_<32 hex bytes>". Shown once; never stored. */
function generateSecret(): string {
  return "elk_" + randomBytes(32).toString("hex");
}

/** Generate a random short-lived bearer token. */
function generateBearerToken(): string {
  return randomBytes(32).toString("hex");
}

export interface CreatedKey {
  id: number;
  name: string;
  secret: string; // clear-text, shown once only
  scopes: string[];
}

/** Create a new integration key for a company. Returns the clear-text secret once. */
export async function createApiKey(
  companyId: number,
  name: string,
  scopes: ApiScope[],
  createdBy: number
): Promise<CreatedKey> {
  const secret = generateSecret();
  const secretHash = sha256(secret);

  const [row] = await db
    .insert(api_keys)
    .values({ company_id: companyId, name, secret_hash: secretHash, scopes, created_by: createdBy })
    .returning({ id: api_keys.id, name: api_keys.name, scopes: api_keys.scopes });

  return { id: row.id, name: row.name, secret, scopes: row.scopes };
}

/** List active (non-revoked) keys for a company. Secret hash is never returned. */
export async function listApiKeys(companyId: number) {
  return db
    .select({
      id: api_keys.id,
      name: api_keys.name,
      scopes: api_keys.scopes,
      createdAt: api_keys.created_at,
      lastUsedAt: api_keys.last_used_at,
    })
    .from(api_keys)
    .where(and(eq(api_keys.company_id, companyId), isNull(api_keys.revoked_at)))
    .orderBy(api_keys.created_at);
}

/** Revoke a key. Increments key_version so outstanding tokens fail immediately. */
export async function revokeApiKey(keyId: number, companyId: number): Promise<boolean> {
  const result = await db
    .update(api_keys)
    .set({
      revoked_at: new Date(),
      key_version: sql`${api_keys.key_version} + 1`,
    })
    .where(
      and(eq(api_keys.id, keyId), eq(api_keys.company_id, companyId), isNull(api_keys.revoked_at))
    )
    .returning({ id: api_keys.id });

  return result.length > 0;
}

export interface ExchangeResult {
  token: string; // clear-text bearer token
  expiresAt: Date;
}

/**
 * Exchange a key id + secret for a short-lived bearer token.
 * Returns null if the key is not found, is revoked, or the secret is wrong.
 */
export async function exchangeApiKey(
  keyId: number,
  secret: string
): Promise<ExchangeResult | null> {
  const secretHash = sha256(secret);

  const [key] = await db
    .select({ id: api_keys.id, secretHash: api_keys.secret_hash, keyVersion: api_keys.key_version })
    .from(api_keys)
    .where(and(eq(api_keys.id, keyId), isNull(api_keys.revoked_at)))
    .limit(1);

  if (!key || key.secretHash !== secretHash) return null;

  const token = generateBearerToken();
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  await db.insert(api_tokens).values({
    api_key_id: key.id,
    token_hash: tokenHash,
    key_version: key.keyVersion,
    expires_at: expiresAt,
  });

  // Update last_used_at
  await db.update(api_keys).set({ last_used_at: new Date() }).where(eq(api_keys.id, key.id));

  return { token, expiresAt };
}

export interface AuthenticatedKey {
  companyId: number;
  keyId: number;
  scopes: ApiScope[];
}

/**
 * Validate a bearer token from Authorization: Bearer <token>.
 * Returns the key's company and scopes, or null if invalid/expired/revoked.
 */
export async function validateApiToken(token: string): Promise<AuthenticatedKey | null> {
  const tokenHash = sha256(token);
  const now = new Date();

  const [row] = await db
    .select({
      keyId: api_tokens.api_key_id,
      tokenKeyVersion: api_tokens.key_version,
      keyVersion: api_keys.key_version,
      companyId: api_keys.company_id,
      scopes: api_keys.scopes,
      revokedAt: api_keys.revoked_at,
    })
    .from(api_tokens)
    .innerJoin(api_keys, eq(api_tokens.api_key_id, api_keys.id))
    .where(and(eq(api_tokens.token_hash, tokenHash), gt(api_tokens.expires_at, now)))
    .limit(1);

  if (!row) return null;
  if (row.revokedAt) return null;
  // Key was revoked after this token was issued — version mismatch
  if (row.tokenKeyVersion !== row.keyVersion) return null;

  return {
    companyId: row.companyId,
    keyId: row.keyId,
    scopes: row.scopes as ApiScope[],
  };
}
