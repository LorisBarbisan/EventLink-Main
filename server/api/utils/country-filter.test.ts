import { describe, expect, it } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { jobs } from "@shared/schema";
import { countryCondition, countryFilterValues, countrySelectionCondition } from "./country-filter";

describe("countryFilterValues", () => {
  it("counts blank countries and other UK spellings under the UK", () => {
    const uk = countryFilterValues("United Kingdom");
    expect(uk.includeBlank).toBe(true);
    for (const v of ["united kingdom", "uk", "gb", "england", "scotland", "wales"]) {
      expect(uk.values).toContain(v);
    }
    expect(countryFilterValues(" uk ").includeBlank).toBe(true);
  });

  it("matches other countries exactly, ignoring case, and never includes blanks", () => {
    expect(countryFilterValues("Ireland")).toEqual({ values: ["ireland"], includeBlank: false });
    expect(countryFilterValues(" Germany ").values).toEqual(["germany"]);
  });
});

describe("countrySelectionCondition", () => {
  // Render to SQL text + params, to see which countries a condition matches
  const dialect = new PgDialect();
  const render = (filter: string) => {
    const cond = countrySelectionCondition(jobs.country, filter);
    return cond ? dialect.sqlToQuery(cond) : null;
  };

  it("selects nothing for an empty or 'all' filter", () => {
    expect(render("")).toBeNull();
    expect(render("all")).toBeNull();
  });

  it("a single country is the same condition as before", () => {
    const one = render("Germany")!;
    expect(one.params).toEqual(["germany"]);
    expect(one).toEqual(dialect.sqlToQuery(countryCondition(jobs.country, "Germany")));
  });

  it("several countries match any of them, UK spellings and blanks included", () => {
    const q = render("United Kingdom|Germany|Netherlands")!;
    expect(q.params).toEqual(expect.arrayContaining(["uk", "england", "germany", "netherlands"]));
    expect(q.sql).toMatch(/ or /i);
    expect(q.sql).toMatch(/is null/i);
  });

  it("a region expands to its countries", () => {
    const q = render("region:benelux")!;
    expect([...q.params].sort()).toEqual(["belgium", "luxembourg", "netherlands"]);
  });
});
