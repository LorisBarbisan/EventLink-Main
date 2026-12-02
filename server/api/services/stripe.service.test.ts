import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { resolvePlan } from "./stripe.service.js";

const VARS = [
  "STRIPE_PRO_PRICE_ID",
  "STRIPE_PRO_PRICE_ID_MONTHLY",
  "STRIPE_PRO_PRICE_ID_YEARLY",
  "STRIPE_TEAMS_PRICE_ID",
  "STRIPE_TEAMS_PRICE_ID_MONTHLY",
  "STRIPE_TEAMS_PRICE_ID_YEARLY",
];

let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = Object.fromEntries(VARS.map((v) => [v, process.env[v]]));
  for (const v of VARS) delete process.env[v];
});

afterEach(() => {
  for (const v of VARS) {
    if (saved[v] === undefined) delete process.env[v];
    else process.env[v] = saved[v];
  }
});

describe("resolvePlan", () => {
  it("resolves all four tier/interval combinations", () => {
    process.env.STRIPE_PRO_PRICE_ID_MONTHLY = "price_pro_m";
    process.env.STRIPE_PRO_PRICE_ID_YEARLY = "price_pro_y";
    process.env.STRIPE_TEAMS_PRICE_ID_MONTHLY = "price_teams_m";
    process.env.STRIPE_TEAMS_PRICE_ID_YEARLY = "price_teams_y";

    expect(resolvePlan("price_pro_m")).toEqual({ tier: "pro", interval: "month" });
    expect(resolvePlan("price_pro_y")).toEqual({ tier: "pro", interval: "year" });
    expect(resolvePlan("price_teams_m")).toEqual({ tier: "teams", interval: "month" });
    expect(resolvePlan("price_teams_y")).toEqual({ tier: "teams", interval: "year" });
  });

  it("falls back to the original variable names for monthly", () => {
    process.env.STRIPE_PRO_PRICE_ID = "price_legacy_pro";
    process.env.STRIPE_TEAMS_PRICE_ID = "price_legacy_teams";

    expect(resolvePlan("price_legacy_pro")).toEqual({ tier: "pro", interval: "month" });
    expect(resolvePlan("price_legacy_teams")).toEqual({ tier: "teams", interval: "month" });
  });

  it("prefers the explicit monthly variable over the legacy name", () => {
    process.env.STRIPE_PRO_PRICE_ID = "price_legacy_pro";
    process.env.STRIPE_PRO_PRICE_ID_MONTHLY = "price_new_pro";

    expect(resolvePlan("price_new_pro")).toEqual({ tier: "pro", interval: "month" });
    expect(resolvePlan("price_legacy_pro")).toBeNull();
  });

  it("returns null for an unknown price rather than guessing a tier", () => {
    process.env.STRIPE_PRO_PRICE_ID_MONTHLY = "price_pro_m";
    expect(resolvePlan("price_something_else")).toBeNull();
  });

  // The bug this replaced: with the Teams variable unset, PRICE_IDS.teams was ""
  // and an empty price id matched it, recording the subscription as Teams.
  it("never matches an empty price id to an unset variable", () => {
    expect(resolvePlan("")).toBeNull();
    expect(resolvePlan("   ")).toBeNull();
    expect(resolvePlan(null)).toBeNull();
    expect(resolvePlan(undefined)).toBeNull();
  });

  it("does not match when only other tiers are configured", () => {
    process.env.STRIPE_TEAMS_PRICE_ID_YEARLY = "price_teams_y";
    expect(resolvePlan("price_pro_m")).toBeNull();
  });
});
