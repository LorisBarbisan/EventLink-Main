import { describe, expect, it } from "vitest";
import {
  BOOKS_GROUPS,
  BOOKS_SECTION_IDS,
  BOOKS_SECTIONS,
  booksSectionLabel,
  isBooksSection,
  sectionsInGroup,
} from "./books-nav";

// What ?section= accepted before the navigation epic, plus pages added since.
const ACCEPTED_BEFORE = [
  "overview",
  "earnings",
  "expenses",
  "mileage",
  "time",
  "kit",
  "calendar",
  "invoices",
  "clients",
  "import",
  "connections", // Connected apps section added with API key grant feature
];

describe("books navigation model", () => {
  it("has unique ids", () => {
    expect(new Set(BOOKS_SECTION_IDS).size).toBe(BOOKS_SECTION_IDS.length);
  });

  it("gives every section a label and a help key", () => {
    for (const s of BOOKS_SECTIONS) {
      expect(s.label.trim()).not.toBe("");
      expect(s.help).toMatch(/^books\.section\./);
    }
  });

  it("accepts exactly the old section ids plus business", () => {
    expect([...BOOKS_SECTION_IDS].sort()).toEqual([...ACCEPTED_BEFORE, "business"].sort());
  });

  it("isBooksSection rejects unknown, empty and missing values", () => {
    expect(isBooksSection("import")).toBe(true);
    expect(isBooksSection("business")).toBe(true);
    expect(isBooksSection("payroll")).toBe(false);
    expect(isBooksSection("")).toBe(false);
    expect(isBooksSection(undefined)).toBe(false);
    expect(isBooksSection(null)).toBe(false);
    expect(isBooksSection("Overview")).toBe(false);
  });

  it("puts every section in a known group", () => {
    const groups = new Set(BOOKS_GROUPS.map((g) => g.id));
    for (const s of BOOKS_SECTIONS) expect(groups.has(s.group)).toBe(true);
  });

  it("the groups, in order, cover every section exactly once", () => {
    const covered = BOOKS_GROUPS.flatMap((g) => sectionsInGroup(g.id).map((s) => s.id));
    expect(covered).toEqual([...BOOKS_SECTION_IDS]);
  });

  it("labels the new section My Business", () => {
    expect(booksSectionLabel("business")).toBe("My Business");
    expect(booksSectionLabel("kit")).toBe("Kit register");
  });
});
