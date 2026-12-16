import { describe, expect, it } from "vitest";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import {
  CLOSURE_GRACE_DAYS,
  ERASE_ORDER,
  USER_LINKS,
  canReopen,
  erasedEmail,
  erasureDue,
  isErased,
} from "./account-closure";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 17);

/** Every "table.column" with a foreign key to users.id, read from the schema itself. */
function userLinksInSchema(): string[] {
  const links: string[] = [];
  for (const value of Object.values(schema)) {
    if (!(value instanceof PgTable)) continue;
    const config = getTableConfig(value);
    for (const fk of config.foreignKeys) {
      const ref = fk.reference();
      if (getTableConfig(ref.foreignTable).name !== "users") continue;
      links.push(`${config.name}.${ref.columns[0].name}`);
    }
  }
  return links.sort();
}

/** Tables whose rows erasure keeps: any table with a "keep" link to users. */
function keptTables(): Set<string> {
  return new Set(
    Object.entries(USER_LINKS)
      .filter(([, v]) => v === "keep")
      .map(([k]) => k.split(".")[0])
  );
}

describe("erasing an account covers every link to users", () => {
  it("never cascades from an erased table into a kept one", () => {
    // Deleting rows in an "erase" table must not silently delete rows of a
    // table erasure means to keep (e.g. applications -> ratings).
    const erased = new Set(ERASE_ORDER.map((l) => l.split(".")[0]));
    const kept = keptTables();
    const hits: string[] = [];
    for (const value of Object.values(schema)) {
      if (!(value instanceof PgTable)) continue;
      const config = getTableConfig(value);
      if (!kept.has(config.name) || erased.has(config.name)) continue;
      for (const fk of config.foreignKeys) {
        const target = getTableConfig(fk.reference().foreignTable).name;
        if (erased.has(target) && fk.onDelete === "cascade")
          hits.push(`${config.name} -> ${target}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("classifies every foreign key to users as erase or keep", () => {
    const unclassified = userLinksInSchema().filter((l) => !(l in USER_LINKS));
    // A new table pointing at users: decide whether erasing an account deletes
    // its rows ("erase", and add it to ERASE_ORDER) or keeps them ("keep").
    expect(unclassified).toEqual([]);
  });

  it("has no stale entries", () => {
    const inSchema = new Set(userLinksInSchema());
    expect(Object.keys(USER_LINKS).filter((l) => !inSchema.has(l))).toEqual([]);
  });

  it("deletes every erase link exactly once", () => {
    const erase = Object.keys(USER_LINKS).filter((l) => USER_LINKS[l] === "erase");
    expect([...ERASE_ORDER].sort()).toEqual(erase.sort());
    expect(new Set(ERASE_ORDER).size).toBe(ERASE_ORDER.length);
  });

  it("deletes reference requests before the references they point at", () => {
    expect(ERASE_ORDER.indexOf("reference_requests.freelancer_id")).toBeLessThan(
      ERASE_ORDER.indexOf("freelancer_references.freelancer_id")
    );
  });
});

describe("closing, reopening and erasing", () => {
  const closed = (daysAgo: number, email = "sam@example.com") => ({
    deleted_at: new Date(NOW - daysAgo * DAY),
    email,
  });

  it("reopens within the grace period, not after", () => {
    expect(canReopen(closed(0), NOW)).toBe(true);
    expect(canReopen(closed(CLOSURE_GRACE_DAYS - 1), NOW)).toBe(true);
    expect(canReopen(closed(CLOSURE_GRACE_DAYS), NOW)).toBe(false);
    expect(canReopen({ deleted_at: null, email: "sam@example.com" }, NOW)).toBe(false);
  });

  it("is due for erasure once the grace period is over, and only once", () => {
    expect(erasureDue(closed(CLOSURE_GRACE_DAYS - 1), NOW)).toBe(false);
    expect(erasureDue(closed(CLOSURE_GRACE_DAYS), NOW)).toBe(true);
    expect(erasureDue(closed(400, erasedEmail(7)), NOW)).toBe(false);
    expect(erasureDue({ deleted_at: null, email: "sam@example.com" }, NOW)).toBe(false);
  });

  it("legacy deletions (email mangled, Books kept) are still erased", () => {
    expect(erasureDue(closed(200, "deleted_7_sam@example.com"), NOW)).toBe(true);
  });

  it("an erased email is recognisable and keeps the deleted_ prefix", () => {
    expect(isErased(erasedEmail(42))).toBe(true);
    expect(erasedEmail(42).startsWith("deleted_")).toBe(true);
    expect(isErased("sam@example.com")).toBe(false);
  });
});
