import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import {
  WORLD_REGIONS,
  decodeCountryFilter,
  describeCountryFilter,
  encodeCountryFilter,
  expandCountrySelections,
  regionFor,
  regionSelection,
} from "./world-regions";

// The names the country picker stores, read from its source so the two can't drift
const PICKER_NAMES = new Set(
  [
    ...readFileSync(
      join(__dirname, "../client/src/components/ui/country-select.tsx"),
      "utf8"
    ).matchAll(/name: "([^"]+)"/g),
  ].map((m) => m[1])
);

describe("WORLD_REGIONS", () => {
  it("uses only country names the picker stores", () => {
    expect(PICKER_NAMES.size).toBeGreaterThan(150);
    for (const r of WORLD_REGIONS) {
      for (const c of r.countries) expect(PICKER_NAMES.has(c), `${r.label}: ${c}`).toBe(true);
    }
  });

  it("has unique keys and no empty region", () => {
    expect(new Set(WORLD_REGIONS.map((r) => r.key)).size).toBe(WORLD_REGIONS.length);
    for (const r of WORLD_REGIONS) expect(r.countries.length).toBeGreaterThan(0);
  });

  it("EMEA covers Europe, the Middle East and Africa", () => {
    const emea = new Set(regionFor(regionSelection("emea"))!.countries);
    for (const key of ["europe", "middle-east", "africa"]) {
      for (const c of regionFor(regionSelection(key))!.countries) expect(emea.has(c)).toBe(true);
    }
    expect(emea.has("United Kingdom")).toBe(true);
    expect(emea.has("United States")).toBe(false);
  });
});

describe("filter encoding", () => {
  it("round-trips selections, including names with commas", () => {
    const sel = ["United Kingdom", "Korea, South", regionSelection("benelux")];
    expect(decodeCountryFilter(encodeCountryFilter(sel))).toEqual(sel);
  });

  it("treats empty and 'all' as no filter, and drops duplicates", () => {
    expect(decodeCountryFilter("")).toEqual([]);
    expect(decodeCountryFilter("all")).toEqual([]);
    expect(decodeCountryFilter(null)).toEqual([]);
    expect(decodeCountryFilter("Germany|Germany| |France")).toEqual(["Germany", "France"]);
  });

  it("an old single-country link still reads as that country", () => {
    expect(decodeCountryFilter("United Kingdom")).toEqual(["United Kingdom"]);
  });
});

describe("expandCountrySelections", () => {
  it("expands regions and merges overlaps", () => {
    expect(
      expandCountrySelections(["United Kingdom", "Germany", regionSelection("benelux")]).sort()
    ).toEqual(["Belgium", "Germany", "Luxembourg", "Netherlands", "United Kingdom"]);
    expect(
      expandCountrySelections([regionSelection("uk-ireland"), "United Kingdom"]).sort()
    ).toEqual(["Ireland", "United Kingdom"]);
  });

  it("drops an unknown region", () => {
    expect(expandCountrySelections([regionSelection("atlantis"), "France"])).toEqual(["France"]);
  });
});

describe("describeCountryFilter", () => {
  it("says what's selected", () => {
    expect(describeCountryFilter([])).toBe("All countries");
    expect(describeCountryFilter(["Germany"])).toBe("Germany");
    expect(describeCountryFilter([regionSelection("emea"), "Japan"])).toBe("EMEA, Japan");
    expect(describeCountryFilter(["United Kingdom", "Germany", "Netherlands", "Ireland"])).toBe(
      "United Kingdom, Germany +2"
    );
  });
});
