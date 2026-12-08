import {
  Briefcase,
  CalendarDays,
  ClipboardList,
  Clock,
  MessageSquare,
  Scale,
  Users,
  Building2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type EmployerTier = "free" | "pro" | "teams";

export interface EmployerDestination {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Minimum tier required; "free" means always visible */
  tier: EmployerTier;
  help: string;
}

export const EMPLOYER_DESTINATIONS: EmployerDestination[] = [
  // ── Top-level buttons ────────────────────────────────────────────
  {
    id: "jobs",
    label: "My Jobs",
    icon: Briefcase,
    tier: "free",
    help: "dashboard.tab.jobs",
  },
  {
    id: "applications",
    label: "Applications",
    icon: Users,
    tier: "free",
    help: "dashboard.tab.applications",
  },
  {
    id: "messages",
    label: "Messages",
    icon: MessageSquare,
    tier: "free",
    help: "dashboard.tab.messages",
  },
  {
    id: "crew",
    label: "My Crew",
    icon: Users,
    tier: "free",
    help: "dashboard.tab.crew",
  },
  {
    id: "company",
    label: "My Company",
    icon: Building2,
    tier: "free",
    help: "dashboard.tab.company",
  },
  // ── FMS button (Pro+) ────────────────────────────────────────────
  {
    id: "fms",
    label: "FMS",
    icon: CalendarDays,
    tier: "pro",
    help: "dashboard.tab.fms",
  },

  // ── FMS sections (inside the FMS tab) ────────────────────────────
  {
    id: "calendar",
    label: "Calendar",
    icon: CalendarDays,
    tier: "pro",
    help: "fms.section.calendar",
  },
  {
    id: "bookings",
    label: "Bookings",
    icon: ClipboardList,
    tier: "pro",
    help: "fms.section.bookings",
  },
  {
    id: "history",
    label: "History Pool",
    icon: Clock,
    tier: "pro",
    help: "fms.section.history",
  },
  {
    id: "ir35",
    label: "IR35",
    icon: Scale,
    tier: "pro",
    help: "fms.section.ir35",
  },
  {
    id: "team",
    label: "Team",
    icon: Users,
    tier: "teams",
    help: "fms.section.team",
  },
];

/** Top-level tab destinations (button row) */
export const TOP_LEVEL_IDS = ["jobs", "applications", "messages", "crew", "company", "fms"];

/** FMS section destinations (rail) */
export const FMS_SECTION_IDS = ["calendar", "bookings", "history", "ir35", "team"];

/** Legacy section ids that redirect to their canonical destination */
export const FMS_SECTION_REDIRECTS: Record<string, string> = {
  availability: "calendar",
};

/** All valid tab/section ids for URL guard (includes legacy redirect ids) */
export const ALL_VALID_IDS = [
  ...TOP_LEVEL_IDS,
  ...FMS_SECTION_IDS,
  ...Object.keys(FMS_SECTION_REDIRECTS),
];

export function isValidEmployerTab(id: string | null | undefined): boolean {
  return !!id && ALL_VALID_IDS.includes(id);
}

export function isFmsSection(id: string | null | undefined): boolean {
  return !!id && FMS_SECTION_IDS.includes(id);
}

/** Return top-level destinations visible at the given tier */
export function visibleTopLevel(tier: EmployerTier): EmployerDestination[] {
  const rank: Record<EmployerTier, number> = { free: 0, pro: 1, teams: 2 };
  return EMPLOYER_DESTINATIONS.filter(
    (d) => TOP_LEVEL_IDS.includes(d.id) && rank[d.tier] <= rank[tier]
  );
}

/** Return FMS section destinations visible at the given tier */
export function visibleFmsSections(tier: EmployerTier): EmployerDestination[] {
  const rank: Record<EmployerTier, number> = { free: 0, pro: 1, teams: 2 };
  return EMPLOYER_DESTINATIONS.filter(
    (d) => FMS_SECTION_IDS.includes(d.id) && rank[d.tier] <= rank[tier]
  );
}

export function destinationById(id: string): EmployerDestination | undefined {
  return EMPLOYER_DESTINATIONS.find((d) => d.id === id);
}

/** FMS sections that require a subscription; redirect to "jobs" if not subscribed */
export const FMS_GATED_SECTIONS = FMS_SECTION_IDS;

/**
 * Every help key declared in this module. Exported so both the help-key-check
 * script and the help-coverage test can treat these as live references without
 * scanning for a same-file data-help attribute.
 */
export const EMPLOYER_HELP_KEYS: string[] = EMPLOYER_DESTINATIONS.map((d) => d.help);
