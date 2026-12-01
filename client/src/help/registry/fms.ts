import type { HelpEntry } from "../types";

// Copy rules: one sentence, say what it does for the user, British English,
// no "click here", never restate the label.
const entries: HelpEntry[] = [
  // ── FMS section headings (also used as talking-cloud tips on the rail) ─────
  {
    key: "fms.section.calendar",
    scope: "feature",
    title: "Calendar",
    body: "A monthly view of every booked job, with one-click drill-down to booking details.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.section.bookings",
    scope: "feature",
    title: "Bookings",
    body: "Every confirmed crew member across all your jobs, from first enquiry through to completed.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.section.availability",
    scope: "feature",
    title: "Availability Enquiries",
    body: "Check whether your crew are free before committing to a booking.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.section.history",
    scope: "feature",
    title: "History Pool",
    body: "Every freelancer you have ever hired, searchable by name or role, ready to rebook in one click.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.section.ir35",
    scope: "feature",
    title: "IR35 Guidance",
    body: "Record the IR35 status of each booking and get a quick link to the HMRC CEST tool.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.section.team",
    scope: "feature",
    title: "Team Management",
    body: "Add colleagues, assign roles, and control who can post jobs or view sensitive data.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
];

export default entries;
