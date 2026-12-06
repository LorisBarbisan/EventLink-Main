/**
 * The Books sections, declared once. The rail, the mobile sheet, the
 * ?section= parameter and the remembered section all derive from this list.
 *
 * Order here is rail order: grouped, then within each group as listed.
 */

export type BooksGroup =
  | "home"
  | "in"
  | "out"
  | "records"
  | "business"
  | "utility"
  | "integrations";

export interface BooksSectionDef {
  id: string;
  /** What the user reads in the navigation. */
  label: string;
  group: BooksGroup;
  /** Help registry key shown on hover (client/src/help/registry/books.ts). */
  help: string;
}

export const BOOKS_SECTIONS = [
  { id: "overview", label: "Overview", group: "home", help: "books.section.overview" },
  { id: "earnings", label: "Earnings", group: "in", help: "books.section.earnings" },
  { id: "invoices", label: "Invoices", group: "in", help: "books.section.invoices" },
  { id: "clients", label: "Clients", group: "in", help: "books.section.clients" },
  { id: "expenses", label: "Expenses", group: "out", help: "books.section.expenses" },
  { id: "mileage", label: "Mileage", group: "out", help: "books.section.mileage" },
  { id: "time", label: "Time", group: "records", help: "books.section.time" },
  { id: "kit", label: "Kit register", group: "records", help: "books.section.kit" },
  { id: "calendar", label: "Calendar", group: "records", help: "books.section.calendar" },
  { id: "business", label: "My Business", group: "business", help: "books.section.business" },
  { id: "import", label: "Import", group: "utility", help: "books.section.import" },
  {
    id: "connections",
    label: "Connected apps",
    group: "integrations",
    help: "books.section.connections",
  },
] as const satisfies readonly BooksSectionDef[];

export type BooksSection = (typeof BOOKS_SECTIONS)[number]["id"];

export const BOOKS_SECTION_IDS: readonly BooksSection[] = BOOKS_SECTIONS.map((s) => s.id);

/** The rail's groups, in order. A null heading means the group is shown without one. */
export const BOOKS_GROUPS: ReadonlyArray<{ id: BooksGroup; heading: string | null }> = [
  { id: "home", heading: null },
  { id: "in", heading: "Money in" },
  { id: "out", heading: "Money out" },
  { id: "records", heading: "Records" },
  // One item, labelled "My Business" — a heading of the same name would repeat it
  { id: "business", heading: null },
  { id: "utility", heading: null },
  { id: "integrations", heading: "Integrations" },
];

/** True when the value names a Books section (guards ?section= and sessionStorage). */
export function isBooksSection(value: unknown): value is BooksSection {
  return typeof value === "string" && (BOOKS_SECTION_IDS as readonly string[]).includes(value);
}

export function booksSectionLabel(id: BooksSection): string {
  return BOOKS_SECTIONS.find((s) => s.id === id)?.label ?? id;
}

/** Sections in a group, in rail order. */
export function sectionsInGroup(group: BooksGroup): ReadonlyArray<(typeof BOOKS_SECTIONS)[number]> {
  return BOOKS_SECTIONS.filter((s) => s.group === group);
}
