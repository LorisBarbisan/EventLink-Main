import { useRef, useState, type KeyboardEvent } from "react";
import { ChevronRight } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ManualToggle } from "@/help/ManualPane";
import {
  BOOKS_GROUPS,
  booksSectionLabel,
  sectionsInGroup,
  type BooksSection,
} from "@/lib/books-nav";

/** Where the content starts, so choosing a section can move focus there. */
export const BOOKS_CONTENT_ID = "books-section-content";

/** A line under an item, where its label alone doesn't say what's inside. */
const ITEM_HINT: Partial<Record<BooksSection, string>> = {
  business: "Details · Tax · Invoice template",
};

/**
 * The grouped list of sections. Shared by the rail (lg and up) and the phone
 * sheet, so both always show the same sections in the same order.
 *
 * A navigation list, not a tablist: the content is not a tab panel and the
 * URL changes on activation. Up/Down move between items, Home/End jump to the
 * ends; group headings are skipped because only the buttons take focus.
 */
/** Two looks for the same list: the navy rail, and the light phone sheet. */
const TONES = {
  navy: {
    group: "border-white/10",
    heading: "text-orange-300",
    rule: "bg-white/15",
    nested: "ml-3 border-l border-white/15 pl-2",
    item: "text-white/90 hover:bg-white/10 hover:text-white",
    hint: "text-white/55",
    ring: "focus-visible:ring-white focus-visible:ring-offset-[#192743]",
  },
  light: {
    group: "border-border",
    heading: "text-primary",
    rule: "bg-border",
    nested: "ml-3 border-l border-border pl-2",
    item: "text-foreground hover:bg-secondary",
    hint: "text-muted-foreground",
    ring: "focus-visible:ring-ring focus-visible:ring-offset-background",
  },
} as const;

function SectionList({
  section,
  onSelect,
  idPrefix,
  tone = "light",
}: {
  section: BooksSection;
  onSelect: (id: BooksSection) => void;
  idPrefix: string;
  tone?: keyof typeof TONES;
}) {
  const t = TONES[tone];
  const listRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key)) return;
    const items = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>("[data-books-nav-item]") ?? []
    );
    if (items.length === 0) return;
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = i;
    if (e.key === "ArrowDown") next = i < 0 ? 0 : Math.min(items.length - 1, i + 1);
    if (e.key === "ArrowUp") next = i < 0 ? 0 : Math.max(0, i - 1);
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = items.length - 1;
    e.preventDefault();
    items[next]?.focus();
  };

  return (
    // The handler only moves focus between the buttons inside; the buttons are
    // the interactive elements.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div ref={listRef} className="space-y-3" onKeyDown={onKeyDown}>
      {BOOKS_GROUPS.map((group) => {
        const items = sectionsInGroup(group.id);
        if (items.length === 0) return null;
        const headingId = `${idPrefix}-group-${group.id}`;
        const isUtility = group.id === "utility";
        const grouped = !!group.heading;
        return (
          <div key={group.id} className={isUtility ? `border-t pt-3 ${t.group}` : undefined}>
            {grouped && (
              // A section label, not a page: small, accent-coloured, with a rule
              <div className="mb-1 flex items-center gap-2 px-3 pt-1">
                <h3
                  id={headingId}
                  className={`shrink-0 text-[10.5px] font-bold uppercase tracking-[0.14em] ${t.heading}`}
                >
                  {group.heading}
                </h3>
                <span aria-hidden="true" className={`h-px flex-1 ${t.rule}`} />
              </div>
            )}
            <ul
              className={`space-y-0.5 ${grouped ? t.nested : ""}`}
              aria-labelledby={grouped ? headingId : undefined}
            >
              {items.map((item) => {
                const active = item.id === section;
                const hint = ITEM_HINT[item.id];
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-books-nav-item
                      data-help={item.help}
                      aria-current={active ? "page" : undefined}
                      onClick={() => onSelect(item.id)}
                      className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${t.ring} ${
                        active ? "bg-primary text-primary-foreground shadow-sm" : t.item
                      }`}
                    >
                      <span className="block leading-5">{item.label}</span>
                      {hint && (
                        <span
                          className={`block text-[11px] font-normal leading-4 ${
                            active ? "text-primary-foreground/85" : t.hint
                          }`}
                        >
                          {hint}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/**
 * The rail beside the content, lg and up: a rounded navy panel in the header's
 * colour. Tips and How to sit just below it, where their light controls read
 * clearly. Scrolls with the page.
 */
export function BooksRail({
  section,
  onSelect,
}: {
  section: BooksSection;
  onSelect: (id: BooksSection) => void;
}) {
  return (
    <div className="space-y-3">
      <nav
        aria-label="Books sections"
        className="rounded-2xl bg-[#192743] p-3 shadow-lg ring-1 ring-black/5 dark:ring-white/10"
      >
        <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-[0.14em] text-white/60">
          Books
        </p>
        <SectionList section={section} onSelect={onSelect} idPrefix="books-rail" tone="navy" />
      </nav>
      <div className="px-1">
        <ManualToggle />
      </div>
    </div>
  );
}

/**
 * Below lg: one full-width control naming the current section, opening a sheet
 * with the same grouped list. Choosing closes it and moves focus to the content.
 */
export function BooksMobileNav({
  section,
  onSelect,
}: {
  section: BooksSection;
  onSelect: (id: BooksSection) => void;
}) {
  const [open, setOpen] = useState(false);
  const choose = (id: BooksSection) => {
    onSelect(id);
    setOpen(false);
    // After the sheet has closed and returned focus to its trigger.
    window.setTimeout(() => document.getElementById(BOOKS_CONTENT_ID)?.focus(), 50);
  };
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        data-help="books.nav.mobile"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex h-12 min-w-0 flex-1 items-center justify-between rounded-lg border-2 border-primary bg-primary/5 px-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <span className="min-w-0">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-primary/80">
            Books
          </span>
          <span className="block truncate text-base font-semibold text-primary">
            {booksSectionLabel(section)}
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-primary" />
      </button>
      <ManualToggle />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[18rem] overflow-y-auto sm:max-w-xs">
          <SheetHeader className="mb-4 text-left">
            <SheetTitle>Books</SheetTitle>
            <SheetDescription>Choose a section.</SheetDescription>
          </SheetHeader>
          <nav aria-label="Books sections">
            <SectionList section={section} onSelect={choose} idPrefix="books-sheet" />
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  );
}
