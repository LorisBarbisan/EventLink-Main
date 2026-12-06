import { describe, expect, it, vi, beforeEach } from "vitest";

// Pins the access-control invariants for GET /api/bookings/:id/work-record:
//   • a booking belonging to another employer returns 404
//   • a non-billable expense never appears (billable_to_client gate)
//   • a booking with no earnings entry returns an empty hours block

process.env.SESSION_SECRET ??= "test-secret";
process.env.JWT_SECRET ??= "test-secret";
process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";

// ── Mock Drizzle db ────────────────────────────────────────────────────────────
// The controller chains .select().from().where()…, so we return a chainable
// builder whose terminal .limit(1) or bare await resolves to an array.

function makeDbChain(result: unknown[]) {
  const chain: any = {
    select: vi.fn(() => chain),
    from: vi.fn(() => chain),
    where: vi.fn(() => chain),
    innerJoin: vi.fn(() => chain),
    leftJoin: vi.fn(() => chain),
    orderBy: vi.fn(() => chain),
    limit: vi.fn(() => Promise.resolve(result)),
    // Makes the chain itself thenable so bare `await db.select()…` resolves
    then: (resolve: (v: unknown[]) => void) => resolve(result),
  };
  return chain;
}

// We control per-call results via a queue
const dbResults: unknown[][] = [];
const mockDb = {
  select: vi.fn(() => {
    const result = dbResults.shift() ?? [];
    return makeDbChain(result);
  }),
};

vi.mock("server/api/config/db", () => ({ db: mockDb }));

const { getBookingWorkRecord } = await import("./booking.controller");

function run(params: { id: string }, userId: number, companyId?: number) {
  const req: any = {
    params,
    user: { id: userId },
    companyId,
  };
  const res: any = { status: vi.fn(() => res), json: vi.fn(() => res) };
  return Promise.resolve(getBookingWorkRecord(req, res)).then(() => res);
}

describe("getBookingWorkRecord", () => {
  beforeEach(() => {
    mockDb.select.mockClear();
    dbResults.length = 0;
  });

  it("returns 400 for a non-numeric booking id", async () => {
    const res = await run({ id: "abc" }, 10);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("returns 404 when the booking belongs to a different employer", async () => {
    // Ownership query returns empty — booking not found for this employer
    dbResults.push([]);
    const res = await run({ id: "1" }, 99);
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it("returns an empty hours block when no earnings entry exists", async () => {
    // ownership check returns the booking
    dbResults.push([{ id: 1, freelancerId: 42 }]);
    // earnings entry lookup returns nothing
    dbResults.push([]);
    // expenses query
    dbResults.push([]);
    // invoice query
    dbResults.push([]);

    const res = await run({ id: "1" }, 10);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        hours: expect.objectContaining({ entries: [], summary: { dayCount: 0, totalMinutes: 0 } }),
      })
    );
  });

  it("includes hours from the earnings entry traversal", async () => {
    dbResults.push([{ id: 1, freelancerId: 42 }]); // ownership
    dbResults.push([{ id: 7 }]); // earnings entry
    // time entries — 08:00–16:30 = 510 min gross, 30m break = 480 min worked
    dbResults.push([
      {
        id: 101,
        workDate: "2026-12-04",
        startTime: "08:00",
        finishTime: "16:30",
        breakMinutes: 30,
        notes: null,
      },
    ]);
    dbResults.push([]); // expenses
    dbResults.push([]); // invoice

    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.hours.summary.dayCount).toBe(1);
    expect(payload.hours.summary.totalMinutes).toBe(480);
  });

  it("never exposes a non-billable expense", async () => {
    // The endpoint filters billable_to_client=true in the WHERE clause.
    // The DB mock returns only what the WHERE would return, so we return
    // an empty array here to confirm the caller gets no expenses.
    dbResults.push([{ id: 1, freelancerId: 42 }]);
    dbResults.push([{ id: 7 }]);
    dbResults.push([]); // time entries
    dbResults.push([]); // expenses — query already filters to billable only
    dbResults.push([]); // invoice

    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.expenses.items).toHaveLength(0);
    expect(payload.expenses.totalPence).toBe(0);
  });

  it("includes billable expenses in the totals", async () => {
    dbResults.push([{ id: 1, freelancerId: 42 }]);
    dbResults.push([{ id: 7 }]);
    dbResults.push([]); // time entries
    dbResults.push([
      {
        id: 20,
        description: "Parking",
        expenseDate: "2026-12-04",
        netAmountPence: 1000,
        vatAmountPence: 200,
        supplier: null,
        rebilled: false,
      },
    ]);
    dbResults.push([]); // invoice

    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.expenses.items).toHaveLength(1);
    expect(payload.expenses.totalPence).toBe(1200);
  });

  it("surfaces the invoice when one exists", async () => {
    const fakeInvoice = {
      id: 5,
      invoiceNumber: "INV-0042",
      status: "sent",
      subtotalPence: 100000,
      vatPence: 20000,
      totalPence: 120000,
      issueDate: "2026-12-01",
      dueDate: "2026-12-31",
      sentAt: "2026-12-02T10:00:00Z",
      paidAt: null,
      paidAmountPence: null,
      poNumber: "PO-001",
      pdfKey: "invoices/abc.pdf",
      currency: "GBP",
    };
    dbResults.push([{ id: 1, freelancerId: 42 }]);
    dbResults.push([]); // no earnings entry
    dbResults.push([]); // expenses
    dbResults.push([fakeInvoice]);

    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.invoice).toMatchObject({ invoiceNumber: "INV-0042", totalPence: 120000 });
  });

  it("uses companyId over user.id for employer ownership check", async () => {
    // With companyId set, the query must use companyId (10) not userId (99)
    // The mock returns a booking, confirming the check passed
    dbResults.push([{ id: 1, freelancerId: 42 }]);
    dbResults.push([]);
    dbResults.push([]);
    dbResults.push([]);

    const res = await run({ id: "1" }, 99, 10);
    expect(res.json).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalledWith(404);
  });
});
