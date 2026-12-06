import type { HelpEntry } from "../types";

// Copy rules: one sentence, say what it does for the user, British English,
// no "click here", never restate the label.
const entries: HelpEntry[] = [
  // ── FMS section headings ─────────────────────────────────────────────────
  // These keys are also used as talking-cloud tips on the FMS rail buttons.
  {
    key: "fms.section.calendar",
    scope: "feature",
    title: "Calendar",
    body: "A monthly view of every booked job, with one-click drill-down to booking details.",
    audience: ["recruiter", "admin"],
    priority: 9,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 8,
    version: 1,
    detail: {
      manualOrder: 0,
      paragraphs: [
        "The calendar pulls every job you have created and places it on the date it runs. Colour coding shows booking status at a glance.",
        "Click any event to see the full booking detail — crew list, brief, pay rates, and status. From there you can cancel individual bookings or send a new brief.",
      ],
      canDo: [
        "Post a new job for a specific date by clicking that date on the calendar.",
        "Drill into a booking to cancel, edit, or send a brief.",
        "Overlay crew availability to spot conflicts before confirming.",
      ],
      cannotDo: ["Edit a job's date by dragging — use the job form to change the event date."],
    },
  },
  {
    key: "fms.section.bookings",
    scope: "feature",
    title: "Bookings",
    body: "Every confirmed crew member across all your jobs, from first enquiry through to completed.",
    audience: ["recruiter", "admin"],
    priority: 8,
    oncePerUser: true,
    minVisits: 2,
    maxVisits: 10,
    version: 1,
    detail: {
      manualOrder: 0,
      paragraphs: [
        "Bookings lists every crew placement across all your jobs in one table. You can filter by status — enquiry, confirmed, completed, cancelled — to focus on what needs action.",
        "Each row shows the freelancer, the job, the agreed rate, and the current status. Click a row to see the full booking record and to update the status or rate.",
      ],
      canDo: [
        "Filter by job, freelancer name, or booking status.",
        "Export the full table to CSV for payroll or reporting.",
        "Cancel a booking from the row detail panel.",
      ],
    },
  },
  {
    key: "fms.section.availability",
    scope: "feature",
    title: "Availability Enquiries",
    body: "Check whether your crew are free before committing to a booking.",
    audience: ["recruiter", "admin"],
    priority: 7,
    oncePerUser: true,
    minVisits: 2,
    maxVisits: 10,
    version: 1,
    detail: {
      manualOrder: 0,
      paragraphs: [
        "Send an availability enquiry to one or more crew members for a given date and job. They reply Yes or No on their dashboard without you needing to call or message each one.",
        "Once you have responses, turn a Yes into a booking in one click. Unanswered enquiries expire after 48 hours.",
      ],
      canDo: [
        "Send enquiries to any freelancer in My Crew.",
        "Convert a positive response into a confirmed booking immediately.",
        "Archive or delete an enquiry once it has served its purpose.",
      ],
      cannotDo: ["Send enquiries to freelancers outside My Crew — save them first."],
    },
  },
  {
    key: "fms.section.history",
    scope: "feature",
    title: "History Pool",
    body: "Every freelancer you have ever hired, searchable by name or role, ready to rebook in one click.",
    audience: ["recruiter", "admin"],
    priority: 6,
    oncePerUser: true,
    minVisits: 3,
    maxVisits: 10,
    version: 1,
    detail: {
      manualOrder: 0,
      paragraphs: [
        "The history pool builds itself automatically from every completed booking. You do not need to maintain it — whenever a job closes, the crew appear here.",
        "Search by name, role, or date range. The booking count and last worked date help you find reliable repeats quickly.",
      ],
      canDo: [
        "Re-hire a past freelancer directly into an availability enquiry.",
        "Save someone from history to My Crew so they appear in future enquiries.",
        "Filter by role or date to find specialists for a specific type of job.",
      ],
    },
  },
  {
    key: "fms.section.ir35",
    scope: "feature",
    title: "IR35 Guidance",
    body: "Record the IR35 status of each booking and get a quick link to the HMRC CEST tool.",
    audience: ["recruiter", "admin"],
    priority: 8,
    oncePerUser: true,
    minVisits: 1,
    maxVisits: 8,
    version: 1,
    detail: {
      manualOrder: 0,
      paragraphs: [
        "Since April 2021 medium and large businesses in the UK must assess whether each engagement falls inside or outside IR35. EventLink lets you record that determination against each booking.",
        "Use the HMRC CEST link to run a formal determination and copy the reference into the booking record for your audit trail.",
      ],
      canDo: [
        "Set each booking to Inside IR35, Outside IR35, or Not determined.",
        "Link to HMRC CEST directly from any booking row.",
        "Filter the table to show only undetermined bookings so none are missed.",
      ],
      cannotDo: [
        "EventLink does not give legal advice — always verify with a qualified accountant or solicitor.",
      ],
      seeAlso: ["fms.section.bookings"],
    },
  },
  {
    key: "fms.section.team",
    scope: "feature",
    title: "Team Management",
    body: "Add colleagues, assign roles, and control who can post jobs or view sensitive data.",
    audience: ["recruiter", "admin"],
    version: 1,
    detail: {
      manualOrder: 0,
      paragraphs: [
        "Team Management is available on the Teams tier. It lets you invite colleagues to your company account and give them one of three roles: Admin (full access), Recruiter (post jobs and manage bookings), or Viewer (read-only).",
        "Invitations are sent by email. Accepted members appear here and can be promoted, demoted, or removed at any time.",
      ],
      canDo: [
        "Invite a new team member by email address.",
        "Change a member's role without removing and re-inviting them.",
        "Remove a member immediately — their access is revoked at once.",
      ],
      cannotDo: ["Transfer the account owner role — contact support for ownership transfers."],
    },
  },

  // ── Booking record field tips ────────────────────────────────────────────
  {
    key: "fms.booking.rate",
    scope: "field",
    body: "The day rate agreed with this freelancer for this specific booking; can differ from their profile rate.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.booking.status",
    scope: "field",
    title: "Booking status",
    body: "Tracks where this placement is — from enquiry sent through to completed or cancelled.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.booking.brief",
    scope: "action",
    body: "Send the job brief PDF to this freelancer so they have everything they need before the day.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.ir35.status",
    scope: "field",
    title: "IR35 determination",
    body: "Whether this engagement is inside or outside IR35; required for medium and large UK businesses.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.availability.enquiry",
    scope: "action",
    body: "Sends an availability request to the selected crew members for this date.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
  {
    key: "fms.company.api-keys",
    scope: "feature",
    title: "API keys",
    body: "Create and manage API keys for machine-to-machine integrations. Each key has a set of scopes that limit what it can access. The secret is shown once — store it securely.",
    audience: ["recruiter", "admin"],
    version: 1,
  },
];

export default entries;
