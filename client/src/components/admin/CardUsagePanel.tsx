import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ExternalLink, Minus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CARD_FEATURES,
  CARD_FEATURE_LABELS,
  type CardFeature,
  type CardUsageResponse,
  type CardUsageRow,
} from "@shared/card-usage";

/** A tile filters the list: everyone customised, one feature, or card contact details. */
type Filter = "customised" | "card_contact" | CardFeature;

type SortKey = "name" | "signed_up" | "profile_updated" | "count";

const featureCount = (r: CardUsageRow) => CARD_FEATURES.filter((f) => r.features[f]).length;

function Tick({ on, label }: { on: boolean; label: string }) {
  return on ? (
    <Check className="mx-auto h-4 w-4 text-green-600" aria-label={label} />
  ) : (
    <Minus className="mx-auto h-3 w-3 text-muted-foreground/50" aria-label={`No ${label}`} />
  );
}

export function CardUsagePanel() {
  const { data, isLoading } = useQuery<CardUsageResponse>({
    queryKey: ["/api/admin/card-usage"],
  });
  const [filter, setFilter] = useState<Filter | null>("customised");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "count", desc: true });

  const rows = useMemo(() => {
    const list = (data?.rows ?? []).filter((r) => {
      if (!filter) return true;
      if (filter === "customised") return r.customised;
      if (filter === "card_contact") return r.card_contact;
      return r.features[filter];
    });
    const v = (r: CardUsageRow): string | number =>
      sort.key === "count" ? featureCount(r) : (r[sort.key] ?? "");
    return [...list].sort((a, b) => {
      const x = v(a);
      const y = v(b);
      const c =
        typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sort.desc ? -c : c;
    });
  }, [data, filter, sort]);

  const pct = (n: number) =>
    data && data.freelancers > 0 ? `${Math.round((n / data.freelancers) * 100)}%` : "";

  const tiles: { key: Filter; label: string; value: number | undefined; hint: string }[] = [
    {
      key: "customised",
      label: "Customised",
      value: data?.customised,
      hint: "Changed anything below",
    },
    ...CARD_FEATURES.map((f) => ({
      key: f as Filter,
      label: CARD_FEATURE_LABELS[f],
      value: data?.by_feature[f],
      hint: "",
    })),
    {
      key: "card_contact",
      label: "Card contact",
      value: data?.card_contact,
      hint: "Phone or email on the card",
    },
  ];

  const th = (key: SortKey, label: string) => (
    <th
      className="cursor-pointer select-none whitespace-nowrap px-2 py-2 text-left font-medium"
      onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }))}
    >
      {label}
      {sort.key === key ? (sort.desc ? " ↓" : " ↑") : ""}
    </th>
  );

  const filterLabel =
    filter === null
      ? "All freelancers"
      : (tiles.find((t) => t.key === filter)?.label ?? "All freelancers");

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Who has customised their digital business card, from the settings on their profile
        {data ? ` — ${data.freelancers} freelancers, not counting demo or deleted accounts` : ""}.
        Sharing isn&apos;t tracked yet, so this can&apos;t show who has sent or shown their card.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {tiles.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={filter === t.key}
            onClick={() => setFilter((f) => (f === t.key ? null : t.key))}
            className={`rounded-lg border p-3 text-left transition-colors ${filter === t.key ? "border-primary ring-1 ring-primary" : "hover:bg-muted/50"}`}
          >
            <div className="text-2xl font-semibold tabular-nums">{t.value ?? "—"}</div>
            <div className="text-sm font-medium">{t.label}</div>
            <div className="text-xs text-muted-foreground">
              {t.value !== undefined ? pct(t.value) : ""}
              {t.hint ? `${t.value !== undefined ? " · " : ""}${t.hint}` : ""}
            </div>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {filterLabel} ({rows.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {isLoading ? (
            <p className="p-4 text-sm text-muted-foreground">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Nobody here yet.</p>
          ) : (
            <table className="w-full text-sm tabular-nums">
              <thead className="border-b bg-muted/40 text-xs">
                <tr>
                  {th("name", "Name")}
                  {th("signed_up", "Signed up")}
                  {CARD_FEATURES.map((f) => (
                    <th key={f} className="px-1 py-2 text-center font-medium">
                      {CARD_FEATURE_LABELS[f]}
                    </th>
                  ))}
                  <th className="px-1 py-2 text-center font-medium">Contact</th>
                  {th("count", "Changes")}
                  {th("profile_updated", "Profile updated")}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.user_id} className="border-b last:border-0">
                    <td className="whitespace-nowrap px-2 py-1.5">
                      <a
                        href={r.card_path}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-primary hover:underline"
                      >
                        {r.name}
                        <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </a>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5">{r.signed_up}</td>
                    {CARD_FEATURES.map((f) => (
                      <td key={f} className="px-1 py-1.5 text-center">
                        <Tick on={r.features[f]} label={CARD_FEATURE_LABELS[f]} />
                      </td>
                    ))}
                    <td className="px-1 py-1.5 text-center">
                      <Tick on={r.card_contact} label="card contact details" />
                    </td>
                    <td className="px-2 py-1.5 text-right">{featureCount(r)}</td>
                    <td className="whitespace-nowrap px-2 py-1.5">{r.profile_updated ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
