import { describe, expect, it } from "vitest";
import { CREW_LANDING_PAGES } from "./crewLandingPages";

// Google shows roughly 155–160 characters of a description before cutting it
const MAX_DESCRIPTION = 155;

describe("crew landing pages: search wording", () => {
  it("exist for every city and role", () => {
    expect(CREW_LANDING_PAGES.length).toBeGreaterThanOrEqual(9);
  });

  it("every description fits Google's limit", () => {
    for (const p of CREW_LANDING_PAGES) {
      expect(p.metaDescription.length, p.slug).toBeLessThanOrEqual(MAX_DESCRIPTION);
    }
  });

  it("make no claim EventLink can't stand behind", () => {
    // EventLink doesn't vet crew, not every profile is verified or has ratings
    // yet, and nobody can promise how an individual turns up
    const banned = [/vetted/i, /verified profiles/i, /show up ready/i, /every profile/i];
    for (const p of CREW_LANDING_PAGES) {
      for (const text of [p.metaDescription, p.howItWorks]) {
        for (const re of banned) expect(text, `${p.slug}: ${re}`).not.toMatch(re);
      }
    }
  });

  it("says what a profile can show", () => {
    const london = CREW_LANDING_PAGES.find((p) => p.slug === "event-crew-london")!;
    expect(london.metaDescription).toBe(
      "Find freelance event crew in London. See ratings, credential badges and work history, check availability and book directly, with no agency."
    );
    expect(london.howItWorks.startsWith("Profiles can show reference checks")).toBe(true);
  });
});
