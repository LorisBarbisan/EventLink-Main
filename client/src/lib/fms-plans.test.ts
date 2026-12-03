import { describe, it, expect } from "vitest";
import { FMS_PLANS, planName, planPrice, intervalLabel, monthsSavedYearly } from "./fms-plans";

describe("FMS plan prices", () => {
  it("prices every tier for both intervals", () => {
    for (const tier of ["pro", "teams"] as const) {
      for (const interval of ["month", "year"] as const) {
        const price = FMS_PLANS[tier].price[interval];
        expect(price.amount).toBeGreaterThan(0);
        expect(price.display).toMatch(/^£[\d,]+$/);
      }
    }
  });

  it("prices yearly below twelve months", () => {
    for (const tier of ["pro", "teams"] as const) {
      const { month, year } = FMS_PLANS[tier].price;
      expect(year.amount).toBeLessThan(month.amount * 12);
    }
  });

  it("agrees between the display string and the amount", () => {
    for (const tier of ["pro", "teams"] as const) {
      for (const interval of ["month", "year"] as const) {
        const { amount, display } = FMS_PLANS[tier].price[interval];
        expect(display).toBe(`£${amount}`);
      }
    }
  });

  it("reports the months saved by paying yearly", () => {
    expect(monthsSavedYearly("pro")).toBe(2);
    expect(monthsSavedYearly("teams")).toBe(2);
  });

  it("names and prices a plan for display", () => {
    expect(planName("teams")).toBe("Teams");
    expect(planName("pro")).toBe("Pro");
    expect(planName(null)).toBe("Pro");

    expect(planPrice("pro", "month")).toBe("£35");
    expect(planPrice("pro", "year")).toBe("£350");
    expect(planPrice("teams", "month")).toBe("£70");
    expect(planPrice("teams", "year")).toBe("£700");
    // An unknown interval reads as monthly rather than throwing.
    expect(planPrice("pro", null)).toBe("£35");
  });

  it("labels the interval for prose", () => {
    expect(intervalLabel("month")).toBe("per month");
    expect(intervalLabel("year")).toBe("per year");
    expect(intervalLabel(null)).toBe("per month");
  });
});
