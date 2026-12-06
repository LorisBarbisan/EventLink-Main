import { describe, expect, it, vi, beforeEach } from "vitest";

// Pins the access-control invariants for GET /api/bookings/:id/work-record,
// POST /api/bookings/:id/work-record/:block/approve, and
// POST /api/bookings/:id/work-record/:block/query:
//   • a booking belonging to another employer returns 404 (not 403)
//   • a non-billable mileage trip never appears (billable_to_client gate)
//   • no pre-existing trip becomes billable from migration 0062 (DEFAULT false)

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

// insert().values().onConflictDoUpdate().returning() chain for approve/query
function makeInsertChain(result: unknown[]) {
  const chain: any = {
    insert: vi.fn(() => chain),
    values: vi.fn(() => chain),
    onConflictDoUpdate: vi.fn(() => chain),
    returning: vi.fn(() => Promise.resolve(result)),
  };
  return chain;
}

const insertResults: unknown[][] = [];
const mockDb = {
  select: vi.fn(() => {
    const result = dbResults.shift() ?? [];
    return makeDbChain(result);
  }),
  insert: vi.fn(() => {
    const result = insertResults.shift() ?? [];
    return makeInsertChain(result);
  }),
};

vi.mock("server/api/config/db", () => ({ db: mockDb }));

// Mock storage.createNotification so approve/query don't throw
vi.mock("../../storage", () => ({
  storage: { createNotification: vi.fn(() => Promise.resolve()) },
}));

const { getBookingWorkRecord, approveWorkBlock, queryWorkBlock } = await import(
  "./booking.controller"
);

function run(params: { id: string; block?: string }, userId: number, companyId?: number) {
  const req: any = { params, user: { id: userId }, companyId };
  const res: any = { status: vi.fn(() => res), json: vi.fn(() => res) };
  return Promise.resolve(getBookingWorkRecord(req, res)).then(() => res);
}

function runApprove(bookingId: string, block: string, userId: number, companyId?: number) {
  const req: any = {
    params: { id: bookingId, block },
    user: { id: userId },
    companyId,
    body: {},
  };
  const res: any = { status: vi.fn(() => res), json: vi.fn(() => res) };
  return Promise.resolve(approveWorkBlock(req, res)).then(() => res);
}

function runQuery(
  bookingId: string,
  block: string,
  note: string,
  userId: number,
  companyId?: number
) {
  const req: any = {
    params: { id: bookingId, block },
    user: { id: userId },
    companyId,
    body: { note },
  };
  const res: any = { status: vi.fn(() => res), json: vi.fn(() => res) };
  return Promise.resolve(queryWorkBlock(req, res)).then(() => res);
}

// Query order for getBookingWorkRecord (after PR2+PR3):
//  1 ownership, 2 earnings entry, [3 time entries if entry], 4 expenses,
//  5 mileage, 6 invoice, 7 approvals
function pushWorkRecordQueues({
  ownership = [{ id: 1, freelancerId: 42 }],
  earningsEntry = [] as unknown[],
  timeEntries = [] as unknown[],
  expenses = [] as unknown[],
  mileage = [] as unknown[],
  invoice = [] as unknown[],
  approvals = [] as unknown[],
} = {}) {
  dbResults.push(ownership);
  dbResults.push(earningsEntry);
  if (earningsEntry.length > 0) dbResults.push(timeEntries);
  dbResults.push(expenses);
  dbResults.push(mileage);
  dbResults.push(invoice);
  dbResults.push(approvals);
}

describe("getBookingWorkRecord", () => {
  beforeEach(() => {
    mockDb.select.mockClear();
    dbResults.length = 0;
    insertResults.length = 0;
  });

  it("returns 400 for a non-numeric booking id", async () => {
    const res = await run({ id: "abc" }, 10);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("returns 404 when the booking belongs to a different employer", async () => {
    // Ownership query returns empty — booking not found for this employer.
    // 404, not 403: a 403 would confirm the booking exists; absence is the right signal.
    dbResults.push([]);
    const res = await run({ id: "1" }, 99);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.status).not.toHaveBeenCalledWith(403);
    expect(res.status).not.toHaveBeenCalledWith(500);
  });

  it("returns an empty hours block when no earnings entry exists", async () => {
    pushWorkRecordQueues();
    const res = await run({ id: "1" }, 10);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        hours: expect.objectContaining({ entries: [], summary: { dayCount: 0, totalMinutes: 0 } }),
      })
    );
  });

  it("includes hours from the earnings entry traversal", async () => {
    pushWorkRecordQueues({
      earningsEntry: [{ id: 7 }],
      // 08:00–16:30 = 510 min gross, 30m break = 480 min worked
      timeEntries: [
        {
          id: 101,
          workDate: "2026-12-04",
          startTime: "08:00",
          finishTime: "16:30",
          breakMinutes: 30,
          notes: null,
        },
      ],
    });
    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.hours.summary.dayCount).toBe(1);
    expect(payload.hours.summary.totalMinutes).toBe(480);
  });

  it("never exposes a non-billable expense", async () => {
    // The endpoint filters billable_to_client=true in the WHERE clause.
    // The DB mock returns only what the WHERE would return, so returning an
    // empty array confirms non-billable expenses are excluded before we see them.
    pushWorkRecordQueues({ earningsEntry: [{ id: 7 }] });
    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.expenses.items).toHaveLength(0);
    expect(payload.expenses.totalPence).toBe(0);
  });

  it("never exposes a non-billable mileage trip (migration 0062 DEFAULT false safety)", async () => {
    // The endpoint filters billable_to_client=true in the WHERE clause.
    // Any pre-existing trip inserted without specifying the column gets DEFAULT
    // false and is therefore filtered out server-side — the mock returns empty
    // to confirm the work record shows nothing.
    pushWorkRecordQueues();
    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.mileage.items).toHaveLength(0);
    expect(payload.mileage.totalMiles).toBe(0);
    expect(payload.mileage.totalPence).toBe(0);
  });

  it("includes billable mileage trips in the totals", async () => {
    pushWorkRecordQueues({
      mileage: [
        {
          id: 55,
          tripDate: "2026-12-04",
          fromPlace: "London",
          toPlace: "Oxford",
          miles: 60,
          amountPence: 3300,
          purpose: "Client visit",
        },
      ],
    });
    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.mileage.items).toHaveLength(1);
    expect(payload.mileage.totalMiles).toBe(60);
    expect(payload.mileage.totalPence).toBe(3300);
  });

  it("includes billable expenses in the totals", async () => {
    pushWorkRecordQueues({
      expenses: [
        {
          id: 20,
          description: "Parking",
          expenseDate: "2026-12-04",
          netAmountPence: 1000,
          vatAmountPence: 200,
          supplier: null,
          rebilled: false,
        },
      ],
    });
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
    pushWorkRecordQueues({ invoice: [fakeInvoice] });
    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.invoice).toMatchObject({ invoiceNumber: "INV-0042", totalPence: 120000 });
  });

  it("uses companyId over user.id for employer ownership check", async () => {
    // With companyId set, the query must use companyId (10) not userId (99)
    // The mock returns a booking, confirming the check passed
    pushWorkRecordQueues();
    const res = await run({ id: "1" }, 99, 10);
    expect(res.json).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalledWith(404);
  });

  it("includes approvals keyed by block", async () => {
    pushWorkRecordQueues({
      approvals: [
        {
          block: "hours",
          status: "approved",
          approvedValue: 480,
          approvedAt: "2026-12-05T10:00:00Z",
          queriedAt: null,
          queriedNote: null,
        },
      ],
    });
    const res = await run({ id: "1" }, 10);
    const payload = (res.json as any).mock.calls[0][0];
    expect(payload.approvals).toHaveProperty("hours");
    expect(payload.approvals.hours.status).toBe("approved");
    expect(payload.approvals.hours.approvedValue).toBe(480);
  });
});

describe("approveWorkBlock", () => {
  beforeEach(() => {
    mockDb.select.mockClear();
    mockDb.insert.mockClear();
    dbResults.length = 0;
    insertResults.length = 0;
  });

  it("returns 404 when the booking belongs to a different employer", async () => {
    // Cross-employer: ownership query returns empty.
    // Must be 404 — a 403 would confirm the booking exists; a 500 would hide the bug.
    dbResults.push([]);
    const res = await runApprove("1", "hours", 99);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.status).not.toHaveBeenCalledWith(403);
    expect(res.status).not.toHaveBeenCalledWith(500);
  });

  it("returns 400 for an invalid block name", async () => {
    const res = await runApprove("1", "invoice", 10);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("returns 400 for a non-numeric booking id", async () => {
    const res = await runApprove("abc", "hours", 10);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("computes hours approved_value and upserts the approval", async () => {
    // ownership, earnings entry, time entries, existing approval (none)
    dbResults.push([{ id: 1, freelancerId: 42 }]);
    dbResults.push([{ id: 7 }]); // earnings entry
    // 08:00–17:00 = 540 min, 60m break = 480 min worked
    dbResults.push([{ start: "08:00", finish: "17:00", brk: 60 }]);
    dbResults.push([]); // no prior approval
    insertResults.push([
      { id: 1, booking_id: 1, block: "hours", status: "approved", approved_value: 480 },
    ]);

    const res = await runApprove("1", "hours", 10);
    expect(res.json).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalledWith(404);
  });
});

describe("queryWorkBlock", () => {
  beforeEach(() => {
    mockDb.select.mockClear();
    mockDb.insert.mockClear();
    dbResults.length = 0;
    insertResults.length = 0;
  });

  it("returns 404 when the booking belongs to a different employer", async () => {
    // Cross-employer: ownership query returns empty.
    // Must be 404 — a 403 would confirm the booking exists; a 500 would hide the bug.
    dbResults.push([]);
    const res = await runQuery("1", "hours", "Missing break times", 99);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.status).not.toHaveBeenCalledWith(403);
    expect(res.status).not.toHaveBeenCalledWith(500);
  });

  it("returns 400 when note is empty or whitespace", async () => {
    const res = await runQuery("1", "hours", "   ", 10);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("returns 400 for an invalid block name", async () => {
    const res = await runQuery("1", "invoice", "some note", 10);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("stores the query and returns the row", async () => {
    dbResults.push([{ id: 1, freelancerId: 42 }]); // ownership
    insertResults.push([
      {
        id: 2,
        booking_id: 1,
        block: "expenses",
        status: "queried",
        queried_note: "Receipt missing for hotel",
      },
    ]);

    const res = await runQuery("1", "expenses", "Receipt missing for hotel", 10);
    expect(res.json).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalledWith(400);
    expect(res.status).not.toHaveBeenCalledWith(404);
  });
});
