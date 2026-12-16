import { describe, expect, it } from "vitest";
import { MAX_BULK_DAYS, parseBulkAvailability } from "./bulk-availability";

describe("parseBulkAvailability", () => {
  it("accepts days and a status, de-duplicated and sorted", () => {
    expect(
      parseBulkAvailability({
        dates: ["2026-12-20", "2026-12-18", "2026-12-20"],
        status: "unavailable",
        note: "  Panto run ",
      })
    ).toEqual({
      ok: true,
      dates: ["2026-12-18", "2026-12-20"],
      status: "unavailable",
      note: "Panto run",
    });
  });

  it("accepts clear, and an empty note as none", () => {
    const r = parseBulkAvailability({ dates: ["2027-01-02"], status: "clear", note: " " });
    expect(r).toEqual({ ok: true, dates: ["2027-01-02"], status: "clear", note: null });
  });

  it("refuses no days, an unknown status, or too many days", () => {
    expect(parseBulkAvailability({ dates: [], status: "available" }).ok).toBe(false);
    expect(parseBulkAvailability({ status: "available" }).ok).toBe(false);
    expect(parseBulkAvailability({ dates: ["2026-12-18"], status: "busy" }).ok).toBe(false);
    const many = Array.from({ length: MAX_BULK_DAYS + 1 }, (_, i) =>
      new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
    );
    expect(parseBulkAvailability({ dates: many, status: "available" }).ok).toBe(false);
  });

  it("refuses the whole request if any day isn't a real date", () => {
    for (const bad of ["2026-02-30", "18/12/2026", "2026-13-01", "nonsense"]) {
      const r = parseBulkAvailability({ dates: ["2026-12-18", bad], status: "available" });
      expect(r.ok).toBe(false);
    }
  });
});
