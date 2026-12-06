import { describe, expect, it, vi, beforeEach } from "vitest";

// Unit tests for api-auth.middleware.ts
// Covers: authenticateApiToken, requireScope
// Security invariants:
//   • missing / malformed header → 401
//   • invalid/expired token     → 401
//   • valid token               → populates req.user (role "employer"), req.companyId, req.apiScopes
//   • requireScope missing      → 403 with machine-readable required_scope field
//   • requireScope present      → calls next()

process.env.SESSION_SECRET ??= "test-secret";
process.env.JWT_SECRET ??= "test-secret";
process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";

// ── Mock the service so we don't touch DB ─────────────────────────────────────

const mockValidateApiToken = vi.fn<
  [string],
  Promise<import("./api-key.service").AuthenticatedKey | null>
>();
vi.mock("../services/api-key.service", () => ({
  validateApiToken: mockValidateApiToken,
}));

const { authenticateApiToken, requireScope } = await import("./api-auth.middleware");

function makeReq(authHeader?: string): any {
  return { headers: { authorization: authHeader } };
}

function makeRes(): any {
  const res: any = { status: vi.fn(() => res), json: vi.fn(() => res) };
  return res;
}

beforeEach(() => mockValidateApiToken.mockReset());

describe("authenticateApiToken", () => {
  it("returns 401 when Authorization header is missing", async () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();
    await authenticateApiToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 when header does not start with 'Bearer '", async () => {
    const req = makeReq("Token abc123");
    const res = makeRes();
    const next = vi.fn();
    await authenticateApiToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 when validateApiToken returns null (invalid/expired)", async () => {
    mockValidateApiToken.mockResolvedValue(null);
    const req = makeReq("Bearer bad-token");
    const res = makeRes();
    const next = vi.fn();
    await authenticateApiToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("populates req.user, req.companyId and req.apiScopes on success, then calls next()", async () => {
    mockValidateApiToken.mockResolvedValue({
      companyId: 42,
      keyId: 7,
      scopes: ["fms:read"],
    });
    const req = makeReq("Bearer valid-token");
    const res = makeRes();
    const next = vi.fn();
    await authenticateApiToken(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
    expect(req.user).toEqual({ id: 42, role: "employer" });
    expect(req.companyId).toBe(42);
    expect(req.apiScopes).toEqual(["fms:read"]);
  });

  it("extracts the token from the Authorization header correctly", async () => {
    mockValidateApiToken.mockResolvedValue({
      companyId: 1,
      keyId: 1,
      scopes: [],
    });
    const req = makeReq("Bearer my-secret-token-value");
    const res = makeRes();
    await authenticateApiToken(req, res, vi.fn());
    expect(mockValidateApiToken).toHaveBeenCalledWith("my-secret-token-value");
  });
});

describe("requireScope", () => {
  function makeAuthReq(scopes: string[]): any {
    return { apiScopes: scopes };
  }

  it("calls next() when the required scope is present", () => {
    const req = makeAuthReq(["fms:read", "fms:write"]);
    const res = makeRes();
    const next = vi.fn();
    requireScope("fms:read" as any)(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("returns 403 with required_scope when the scope is missing", () => {
    const req = makeAuthReq(["fms:read"]);
    const res = makeRes();
    const next = vi.fn();
    requireScope("fms:write" as any)(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
    const body = res.json.mock.calls[0][0];
    expect(body.required_scope).toBe("fms:write");
  });

  it("returns 403 when apiScopes is absent (unauthenticated request reaching scope guard)", () => {
    const req: any = {}; // no apiScopes
    const res = makeRes();
    const next = vi.fn();
    requireScope("fms:read" as any)(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});
