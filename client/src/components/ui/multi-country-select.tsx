import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Globe2, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { COUNTRIES, DEFAULT_COUNTRY_CODE } from "@/components/ui/country-select";
import { filterOptions } from "@/lib/search";
import { cn } from "@/lib/utils";
import { WORLD_REGIONS, describeCountryFilter, regionSelection } from "@shared/world-regions";

interface Option {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string[];
  icon?: ReactNode;
  group: "region" | "country";
}

function flag(code: string): string {
  return code
    .toUpperCase()
    .split("")
    .map((c) => String.fromCodePoint(0x1f1e6 - 65 + c.charCodeAt(0)))
    .join("");
}

const REGION_OPTIONS: Option[] = WORLD_REGIONS.map((r) => ({
  value: regionSelection(r.key),
  label: r.label,
  sublabel: r.countries.length <= 5 ? r.countries.join(", ") : `${r.countries.length} countries`,
  // Searching "germany" also offers the regions Germany is in
  keywords: [...r.countries],
  icon: <Globe2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />,
  group: "region",
}));

// The UK first, then the alphabetical rest, as in the single-country picker
const COUNTRY_OPTIONS: Option[] = [
  ...COUNTRIES.filter((c) => c.code === DEFAULT_COUNTRY_CODE),
  ...COUNTRIES.filter((c) => c.code !== DEFAULT_COUNTRY_CODE),
].map((c) => ({
  value: c.name,
  label: c.name,
  keywords: [c.code],
  icon: <span className="text-base leading-none">{flag(c.code)}</span>,
  group: "country",
}));

const ALL_OPTIONS = [...REGION_OPTIONS, ...COUNTRY_OPTIONS];

/**
 * Pick any number of countries and regions (EMEA, DACH, Benelux…). Choices
 * toggle and the list stays open; Done closes it, Clear empties it. The value
 * is a list of selections: country names and "region:<key>" (see
 * shared/world-regions.ts).
 */
export function MultiCountrySelect({
  value,
  onChange,
  id,
  className,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const items = useMemo(() => filterOptions(ALL_OPTIONS, search), [search]);
  const chosen = new Set(value);

  useEffect(() => {
    if (open) {
      setSearch("");
      setActive(0);
    }
  }, [open]);
  useEffect(() => setActive(0), [search]);
  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const toggle = (v: string) =>
    onChange(chosen.has(v) ? value.filter((x) => x !== v) : [...value, v]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(items.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = items[active];
      if (item) toggle(item.value);
    }
  };

  const optionId = (i: number) => `${listId}-opt-${i}`;
  const summary = describeCountryFilter(value);

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`Countries and regions: ${summary}`}
          onKeyDown={(e) => {
            if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              setOpen(true);
            }
          }}
          className={cn(
            "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-left text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
            value.length === 0 && "text-muted-foreground",
            className
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Globe2 className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
            <span className="truncate">{summary}</span>
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[18rem] p-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          searchRef.current?.focus();
        }}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center border-b px-3 py-2">
          <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={searchRef}
            role="searchbox"
            aria-controls={listId}
            aria-activedescendant={items[active] ? optionId(active) : undefined}
            className="flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            placeholder="Search countries or regions…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-multiselectable="true"
          tabIndex={-1}
          className="max-h-80 overflow-y-auto py-1 outline-none"
        >
          {items.map((o, i) => {
            const isChosen = chosen.has(o.value);
            const startsGroup = i === 0 || items[i - 1].group !== o.group;
            return (
              <li key={o.value} role="presentation">
                {startsGroup && (
                  <div
                    role="presentation"
                    className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    {o.group === "region" ? "Regions" : "Countries"}
                  </div>
                )}
                {/* A combobox option: keyboard toggling is handled by the input (arrows + Enter) */}
                {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events */}
                <div
                  id={optionId(i)}
                  data-index={i}
                  role="option"
                  aria-selected={isChosen}
                  tabIndex={-1}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggle(o.value)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm",
                    i === active && "bg-accent text-accent-foreground"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                      isChosen
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input"
                    )}
                  >
                    {isChosen && <Check className="h-3 w-3" />}
                  </span>
                  {o.icon}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{o.label}</span>
                    {o.sublabel && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {o.sublabel}
                      </span>
                    )}
                  </span>
                </div>
              </li>
            );
          })}
          {items.length === 0 && (
            <li className="px-3 py-2 text-sm text-muted-foreground">
              No countries or regions found.
            </li>
          )}
        </ul>
        <div className="flex items-center justify-between gap-2 border-t px-3 py-2">
          <span className="text-xs text-muted-foreground">
            {value.length === 0 ? "Showing all countries" : `${value.length} selected`}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={value.length === 0}
              onClick={() => onChange([])}
            >
              Clear
            </Button>
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
