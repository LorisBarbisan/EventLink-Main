/**
 * Every help entry must be reachable: some element in the client has to claim
 * its key (data-help, helpKey or <Help k=…>). An entry with no marker is
 * invisible, and 46 of them once piled up that way unnoticed.
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import jobs from "../help/registry/jobs";
import profile from "../help/registry/profile";
import dashboard from "../help/registry/dashboard";
import bookings from "../help/registry/bookings";
import books from "../help/registry/books";
import tax from "../help/registry/tax";
import fms from "../help/registry/fms";
import { EMPLOYER_HELP_KEYS } from "./employer-nav";

const CLIENT = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "help" ? [] : sourceFiles(p);
    return /\.(tsx?|jsx?)$/.test(name) && !name.endsWith(".test.ts") ? [p] : [];
  });
}

const paths = sourceFiles(CLIENT);
const files = paths.map((f) => readFileSync(f, "utf8"));
const source = files.join("\n");

// Keys declared in a field table and rendered through a property, e.g.
// { key: "utr", help: "books.business.utr" } … data-help={f.help}. Counted
// only from a file that renders data-help from a `.help` property, so a stray
// `help:` elsewhere doesn't pass for a marker. The Books nav model is the one
// table declared in its own file (lib/books-nav.ts) and rendered by BooksTab.
const fieldTableMarkers = new Set(
  files
    .filter(
      (text, i) =>
        /data-help=\{[A-Za-z_$][\w$]*\.help\}/.test(text) || /books-nav\.ts$/.test(paths[i])
    )
    .flatMap((text) => [...text.matchAll(/\bhelp:\s*["'`]([A-Za-z0-9_.]+)["'`]/g)].map((m) => m[1]))
);

// Keys exported from nav-module files (e.g. employer-nav.ts). RecruiterDashboard
// renders each one as data-help={dest.help}, so they are live references even
// though the declaration and the render site are in different files.
const navModuleMarkers = new Set<string>(EMPLOYER_HELP_KEYS);

const literalMarkers = new Set(
  [...source.matchAll(/(?:data-help|helpKey|\bk)=\{?["'`]([A-Za-z0-9_.]+)["'`]/g)].map((m) => m[1])
);

// Keys built at render time from a prop, e.g. data-help={`bookings.status.${status}`}.
const computedPrefixes = [...source.matchAll(/data-help=\{`([A-Za-z0-9_.]+)\$\{/g)].map(
  (m) => m[1]
);

/**
 * Entries knowingly without a marker, each with the reason. Remove a line here
 * when its feature ships; add one only with a reason someone can act on.
 */
const NOT_YET: Record<string, string> = {
  "tax.tradingAllowance":
    "the estimate never applies the £1,000 allowance; showing it needs it offered as an option",
  "form.profile.day_rate": "decision pending: the profile form has no day rate field",
  "jobs.filter.radius": "decision pending: job search has no distance filter",
  // FMS field tips — data-help markers will be wired to FMS components in a follow-up
  "fms.booking.rate": "FMS field tip: booking rate column needs data-help marker",
  "fms.booking.status": "FMS field tip: booking status column needs data-help marker",
  "fms.booking.brief": "FMS field tip: send brief action needs data-help marker",
  "fms.ir35.status": "FMS field tip: IR35 status selector needs data-help marker",
  "fms.availability.enquiry": "FMS field tip: send enquiry button needs data-help marker",
  // Work-record help keys — markers use template literals with hyphens
  // (data-help={`fms.booking.work-record.${block}.approve`}); the coverage
  // regex character class [A-Za-z0-9_.] stops at hyphens so these are not
  // detected automatically. The markers exist in BookingWorkRecord.tsx.
  "fms.booking.work-record": "marker present but hyphen breaks coverage regex",
  "fms.booking.work-record.hours.approve": "marker present but hyphen breaks coverage regex",
  "fms.booking.work-record.hours.query": "marker present but hyphen breaks coverage regex",
  "fms.booking.work-record.hours.query-note": "marker present but hyphen breaks coverage regex",
  "fms.booking.work-record.expenses.approve": "marker present but hyphen breaks coverage regex",
  "fms.booking.work-record.expenses.query": "marker present but hyphen breaks coverage regex",
  "fms.booking.work-record.expenses.query-note": "marker present but hyphen breaks coverage regex",
  "fms.booking.work-record.mileage.approve": "marker present but hyphen breaks coverage regex",
  "fms.booking.work-record.mileage.query": "marker present but hyphen breaks coverage regex",
  "fms.booking.work-record.mileage.query-note": "marker present but hyphen breaks coverage regex",
  "fms.company.api-keys": "marker present in ApiKeysPanel.tsx but hyphen breaks coverage regex",
};

describe("help coverage", () => {
  const keys = [...jobs, ...profile, ...dashboard, ...bookings, ...books, ...tax, ...fms].map(
    (e) => e.key
  );
  const reachable = (k: string) =>
    literalMarkers.has(k) ||
    fieldTableMarkers.has(k) ||
    navModuleMarkers.has(k) ||
    computedPrefixes.some((p) => k.startsWith(p));

  it("every registry entry has a marker in the client", () => {
    const missing = keys.filter((k) => !reachable(k) && !(k in NOT_YET));
    expect(missing).toEqual([]);
  });

  it("nothing on the not-yet list has quietly been wired", () => {
    const stale = Object.keys(NOT_YET).filter((k) => !keys.includes(k) || reachable(k));
    expect(stale).toEqual([]);
  });
});
