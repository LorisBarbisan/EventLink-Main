import { describe, expect, it, vi, beforeEach } from "vitest";

// Unit tests for api-key.service.ts
// Covers: createApiKey, listApiKeys, revokeApiKey, exchangeApiKey, validateApiToken
// All invariants are security-critical: wrong hash comparison or stale token acceptance
// would expose employer data to unauthenticated callers.

process.env.SESSION_SECRET ??= "test-secret";
process.env.JWT_SECRET ??= "test-secret";
process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";

// ── Mock Drizzle db ────────────────────────────────────────────────────────────

function makeSelectChain(result: unknown[]) {
  const chain: any = {
    select: vi.fn(() => chain),
    from: vi.fn(() => chain),
    where: vi.fn(() => chain),
    innerJoin: vi.fn(() => chain),
    orderBy: vi.fn(() => chain),
    limit: vi.fn(() => Promise.resolve(result)),
    then: (resolve: (v: unknown[]) => void) => resolve(result),
  };
  return chain;
}

function makeInsertChain(result: unknown[]) {
  const chain: any = {
    insert: vi.fn(() => chain),
    values: vi.fn(() => chain),
    returning: vi.fn(() => Promise.resolve(result)),
    // bare insert().values() (no returning) must also be awaitable
    then: (resolve: (v: unknown[]) => void) => resolve(result),
  };
  return chain;
}

function makeUpdateChain(result: unknown[]) {
  const chain: any = {
    update: vi.fn(() => chain),
    set: vi.fn(() => chain),
    where: vi.fn(() => chain),
    returning: vi.fn(() => Promise.resolve(result)),
    then: (resolve: (v: unknown[]) => void) => resolve(result),
  };
  return chain;
}

const selectResults: unknown[][] = [];
const insertResults: unknown[][] = [];
const updateResults: unknown[][] = [];

const mockDb = {
  select: vi.fn(() => {
    const result = selectResults.shift() ?? [];
    return makeSelectChain(result);
  }),
  insert: vi.fn(() => {
    const result = insertResults.shift() ?? [];
    return makeInsertChain(result);
  }),
  update: vi.fn(() => {
    const result = updateResults.shift() ?? [];
    return makeUpdateChain(result);
  }),
};

vi.mock("server/api/config/db", () => ({ db: mockDb }));

const { createApiKey, listApiKeys, revokeApiKey, exchangeApiKey, validateApiToken } = await import(
  "./api-key.service"
);

function reset() {
  selectResults.length = 0;
  insertResults.length = 0;
  updateResults.length = 0;
  mockDb.select.mockClear();
  mockDb.insert.mockClear();
  mockDb.update.mockClear();
}

describe("createApiKey", () => {
  beforeEach(reset);

  it("returns a secret in elk_ format and the row's id", async () => {
    insertResults.push([{ id: 7, name: "My Key", scopes: ["fms:read"] }]);
    const result = await createApiKey(1, "My Key", ["fms:read"], 42);
    expect(result.id).toBe(7);
    expect(result.name).toBe("My Key");
    expect(result.secret).toMatch(/^elk_[0-9a-f]{64}$/);
    expect(result.scopes).toEqual(["fms:read"]);
  });

  it("never stores the clear-text secret (insert receives a hash, not the secret)", async () => {
    insertResults.push([{ id: 1, name: "K", scopes: [] }]);
    const result = await createApiKey(1, "K", [], 1);
    const insertCall = mockDb.insert.mock.results[0].value;
    const valuesArg = insertCall.values.mock.calls[0][0];
    // The hash must differ from the secret
    expect(valuesArg.secret_hash).not.toBe(result.secret);
    // The hash must be a 64-char hex string (SHA-256)
    expect(valuesArg.secret_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("listApiKeys", () => {
  beforeEach(reset);

  it("returns active keys for the company", async () => {
    selectResults.push([
      { id: 1, name: "Key A", scopes: ["fms:read"], createdAt: new Date(), lastUsedAt: null },
    ]);
    const keys = await listApiKeys(10);
    expect(keys).toHaveLength(1);
    expect(keys[0].name).toBe("Key A");
  });

  it("returns empty array when company has no active keys", async () => {
    selectResults.push([]);
    const keys = await listApiKeys(99);
    expect(keys).toHaveLength(0);
  });
});

describe("revokeApiKey", () => {
  beforeEach(reset);

  it("returns true when the key was found and revoked", async () => {
    updateResults.push([{ id: 5 }]);
    const ok = await revokeApiKey(5, 10);
    expect(ok).toBe(true);
  });

  it("returns false when the key belongs to a different company (empty update result)", async () => {
    updateResults.push([]);
    const ok = await revokeApiKey(5, 99);
    expect(ok).toBe(false);
  });

  it("returns false when the key is already revoked (empty update result)", async () => {
    // The WHERE clause includes isNull(revoked_at), so an already-revoked key
    // matches zero rows and returns empty.
    updateResults.push([]);
    const ok = await revokeApiKey(5, 10);
    expect(ok).toBe(false);
  });
});

describe("exchangeApiKey", () => {
  beforeEach(reset);

  it("returns null when the key does not exist", async () => {
    selectResults.push([]);
    const result = await exchangeApiKey(1, "elk_" + "a".repeat(64));
    expect(result).toBeNull();
  });

  it("returns null when the secret hash does not match", async () => {
    // DB returns a row whose secretHash differs from sha256(secret)
    selectResults.push([{ id: 1, secretHash: "0".repeat(64), keyVersion: 1 }]);
    const result = await exchangeApiKey(1, "elk_" + "b".repeat(64));
    expect(result).toBeNull();
  });

  it("returns a token and expiresAt when the secret is correct", async () => {
    // We need the actual sha256 of the secret we'll pass
    const { createHash } = await import("crypto");
    const secret = "elk_" + "c".repeat(64);
    const hash = createHash("sha256").update(secret).digest("hex");

    selectResults.push([{ id: 2, secretHash: hash, keyVersion: 1 }]);
    insertResults.push([]); // token insert
    updateResults.push([]); // last_used_at update

    const result = await exchangeApiKey(2, secret);
    expect(result).not.toBeNull();
    expect(result!.token).toMatch(/^[0-9a-f]{64}$/);
    expect(result!.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });
});

describe("validateApiToken", () => {
  beforeEach(reset);

  it("returns null when the token is not found or is expired", async () => {
    selectResults.push([]);
    const result = await validateApiToken("unknown-token");
    expect(result).toBeNull();
  });

  it("returns null when the key is revoked (revokedAt set)", async () => {
    selectResults.push([
      {
        keyId: 1,
        tokenKeyVersion: 1,
        keyVersion: 2,
        companyId: 10,
        scopes: ["fms:read"],
        revokedAt: new Date(),
      },
    ]);
    const result = await validateApiToken("some-token");
    expect(result).toBeNull();
  });

  it("returns null when key_version mismatch (token issued before revoke)", async () => {
    // tokenKeyVersion 1, keyVersion 2 → key was revoked/rotated after token was issued
    selectResults.push([
      {
        keyId: 1,
        tokenKeyVersion: 1,
        keyVersion: 2,
        companyId: 10,
        scopes: ["fms:read"],
        revokedAt: null,
      },
    ]);
    const result = await validateApiToken("some-token");
    expect(result).toBeNull();
  });

  it("returns companyId, keyId, and scopes for a valid token", async () => {
    selectResults.push([
      {
        keyId: 3,
        tokenKeyVersion: 5,
        keyVersion: 5,
        companyId: 10,
        scopes: ["fms:read", "fms:write"],
        revokedAt: null,
      },
    ]);
    const result = await validateApiToken("valid-token");
    expect(result).toEqual({ companyId: 10, keyId: 3, scopes: ["fms:read", "fms:write"] });
  });
});
