import { describe, it, expect } from "vitest";

// parseRatePence turns a free-text job/booking rate into integer pence for the
// earnings entry. A rate with "a clear day rate and duration" (e.g. "£250/day
// for 3 days") used to come out blank because it has two numbers; the day rate
// is now pulled from the number attached to the day unit (the duration comes
// from the booking's event dates, not the rate text). Genuine ranges still bail.

process.env.DATABASE_URL ??= "postgres://test:test@localhost:5432/test";

const { parseRatePence } = await import("./earnings.service");

describe("parseRatePence", () => {
  it("parses a plain single amount", () => {
    expect(parseRatePence("£250")).toEqual({ pence: 25000, needsReview: false });
    expect(parseRatePence("250/day")).toEqual({ pence: 25000, needsReview: false });
    expect(parseRatePence("£1,450")).toEqual({ pence: 145000, needsReview: false });
    expect(parseRatePence("£187.50")).toEqual({ pence: 18750, needsReview: false });
  });

  it("pulls the day rate out of a rate that also states the duration", () => {
    expect(parseRatePence("£250/day for 3 days")).toEqual({ pence: 25000, needsReview: false });
    expect(parseRatePence("£250 per day, 2 days")).toEqual({ pence: 25000, needsReview: false });
    expect(parseRatePence("£300 a day x 4")).toEqual({ pence: 30000, needsReview: false });
    // The day rate wins even when a total is written first.
    expect(parseRatePence("£1500 for 5 days at £300/day")).toEqual({
      pence: 30000,
      needsReview: false,
    });
  });

  it("still flags a genuine range for review", () => {
    expect(parseRatePence("£250-300")).toEqual({ pence: null, needsReview: true });
    expect(parseRatePence("£250 - £300")).toEqual({ pence: null, needsReview: true });
    expect(parseRatePence("250 to 300")).toEqual({ pence: null, needsReview: true });
    expect(parseRatePence("£250-300/day")).toEqual({ pence: null, needsReview: true });
  });

  it("leaves other multi-number rates for review (not a clear day rate)", () => {
    expect(parseRatePence("£25/hr for 8 hours")).toEqual({ pence: null, needsReview: true });
    expect(parseRatePence("£150 travel + £250")).toEqual({ pence: null, needsReview: true });
  });

  it("handles empty/garbage", () => {
    expect(parseRatePence(null)).toEqual({ pence: null, needsReview: false });
    expect(parseRatePence("")).toEqual({ pence: null, needsReview: false });
    expect(parseRatePence("negotiable")).toEqual({ pence: null, needsReview: false });
  });
});
