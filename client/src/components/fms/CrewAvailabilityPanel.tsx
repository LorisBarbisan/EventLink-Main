import { useQuery, useMutation } from "@tanstack/react-query";
import {
  format,
  addDays,
  startOfToday,
  eachDayOfInterval,
  startOfWeek,
  endOfWeek,
  addWeeks,
} from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { Bell, Search, Users } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useState, useMemo, useEffect } from "react";

type Status = "available" | "tentative" | "unavailable";

interface CrewRow {
  id: number;
  freelancerId: number;
  date: string;
  status: Status;
  note: string | null;
  freelancer_name: string;
  profile_photo_url: string | null;
}

interface SavedFreelancer {
  user_id: number;
  first_name: string | null;
  last_name: string | null;
  profile_photo_url: string | null;
}

const STATUS_COLOR: Record<Status, string> = {
  available: "bg-green-500",
  tentative: "bg-amber-400",
  unavailable: "bg-red-500",
};

export function CrewAvailabilityPanel() {
  const { toast } = useToast();
  const today = startOfToday();
  const from = format(today, "yyyy-MM-dd");
  const to = format(addDays(today, 83), "yyyy-MM-dd");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const { data: rows = [], isLoading } = useQuery<CrewRow[]>({
    queryKey: ["/api/availability/crew", from, to],
    queryFn: () => apiRequest(`/api/availability/crew?from=${from}&to=${to}`),
    staleTime: 60_000,
  });

  const { data: savedCrew = [] } = useQuery<SavedFreelancer[]>({
    queryKey: ["/api/my-crew", "saved"],
    queryFn: () => apiRequest("/api/my-crew?tab=saved"),
    staleTime: 60_000,
    enabled: dialogOpen,
  });

  const filteredCrew = useMemo(() => {
    const q = search.toLowerCase();
    return savedCrew.filter((f) => {
      const name = `${f.first_name ?? ""} ${f.last_name ?? ""}`.toLowerCase();
      return name.includes(q);
    });
  }, [savedCrew, search]);

  // Pre-select all when crew data loads after the dialog opens
  useEffect(() => {
    if (dialogOpen && savedCrew.length > 0 && selected.size === 0) {
      setSelected(new Set(savedCrew.map((f) => f.user_id)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialogOpen, savedCrew]);

  function toggleAll() {
    if (selected.size === filteredCrew.length && filteredCrew.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filteredCrew.map((f) => f.user_id)));
    }
  }

  function openDialog() {
    setSearch("");
    setSelected(new Set());
    setDialogOpen(true);
  }

  const inviteMutation = useMutation({
    mutationFn: (freelancerIds: number[]) =>
      apiRequest("/api/availability/invite", {
        method: "POST",
        body: JSON.stringify({ freelancerIds }),
      }),
    onSuccess: (data: { sent: number }) => {
      setDialogOpen(false);
      toast({
        title: "Reminders sent",
        description: `${data.sent} crew member${data.sent !== 1 ? "s" : ""} asked to mark their availability.`,
      });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to send invites";
      toast({ title: msg, variant: "destructive" });
    },
  });

  // Group rows by date → freelancerId → status
  const byDate: Record<string, Record<number, CrewRow>> = {};
  rows.forEach((r) => {
    byDate[r.date] ??= {};
    byDate[r.date][r.freelancerId] = r;
  });

  // Unique freelancers
  const freelancers = Array.from(
    new Map(
      rows.map((r) => [
        r.freelancerId,
        { id: r.freelancerId, name: r.freelancer_name, photo: r.profile_photo_url },
      ])
    ).values()
  );

  // Build 8 weeks
  const weeks: Date[][] = [];
  let weekStart = startOfWeek(today, { weekStartsOn: 1 });
  for (let w = 0; w < 8; w++) {
    weeks.push(
      eachDayOfInterval({ start: weekStart, end: endOfWeek(weekStart, { weekStartsOn: 1 }) })
    );
    weekStart = addWeeks(weekStart, 1);
  }

  const allDays = weeks.flat();

  if (isLoading)
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        Loading crew availability…
      </div>
    );

  return (
    <TooltipProvider delayDuration={200}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h3 className="font-semibold">Crew Availability</h3>
            <p className="text-xs text-muted-foreground">
              Availability your saved crew have marked for the next 8 weeks
            </p>
          </div>
          <Button variant="outline" size="sm" className="gap-2" onClick={openDialog}>
            <Bell className="h-4 w-4" />
            Ask crew to mark availability
          </Button>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Ask crew to mark their availability
              </DialogTitle>
              <DialogDescription>
                Select which crew members to remind. Each person will get a notification asking them
                to mark their available and unavailable dates in their calendar.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search crew…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>

              {savedCrew.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  No saved crew members yet.
                </p>
              ) : (
                <>
                  <div className="flex items-center gap-2 border-b pb-2">
                    <Checkbox
                      id="select-all"
                      checked={filteredCrew.length > 0 && selected.size === filteredCrew.length}
                      onCheckedChange={toggleAll}
                    />
                    <label
                      htmlFor="select-all"
                      className="cursor-pointer select-none text-sm font-medium"
                    >
                      {selected.size === filteredCrew.length && filteredCrew.length > 0
                        ? "Deselect all"
                        : `Select all (${filteredCrew.length})`}
                    </label>
                  </div>

                  <div className="max-h-60 space-y-1 overflow-y-auto">
                    {filteredCrew.map((f) => {
                      const name =
                        [f.first_name, f.last_name].filter(Boolean).join(" ") || "Unknown";
                      return (
                        <div
                          key={f.user_id}
                          className="flex items-center gap-3 rounded-md px-1 py-1.5 hover:bg-muted/50"
                        >
                          <Checkbox
                            id={`crew-${f.user_id}`}
                            checked={selected.has(f.user_id)}
                            onCheckedChange={(checked) => {
                              const next = new Set(selected);
                              if (checked) next.add(f.user_id);
                              else next.delete(f.user_id);
                              setSelected(next);
                            }}
                          />
                          <label
                            htmlFor={`crew-${f.user_id}`}
                            className="flex-1 cursor-pointer select-none text-sm"
                          >
                            {name}
                          </label>
                        </div>
                      );
                    })}
                    {filteredCrew.length === 0 && (
                      <p className="py-2 text-center text-sm text-muted-foreground">No results</p>
                    )}
                  </div>
                </>
              )}
            </div>

            <DialogFooter>
              <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={selected.size === 0 || inviteMutation.isPending}
                onClick={() => inviteMutation.mutate(Array.from(selected))}
                className="gap-2"
              >
                <Bell className="h-4 w-4" />
                {inviteMutation.isPending
                  ? "Sending…"
                  : `Send to ${selected.size} member${selected.size !== 1 ? "s" : ""}`}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {freelancers.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center">
            <p className="text-sm text-muted-foreground">
              No crew availability yet. Click <strong>Invite Crew</strong> to ask your saved
              freelancers to mark their dates.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-max text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-background pr-3 text-left font-medium text-muted-foreground">
                    Freelancer
                  </th>
                  {allDays.map((day) => (
                    <th
                      key={format(day, "yyyy-MM-dd")}
                      className={cn(
                        "w-7 px-0.5 text-center font-normal text-muted-foreground",
                        format(day, "E") === "Sat" || format(day, "E") === "Sun" ? "opacity-50" : ""
                      )}
                    >
                      <div>{format(day, "d")}</div>
                      <div className="text-[9px]">{format(day, "MMM")}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {freelancers.map((f) => (
                  <tr key={f.id} className="border-t">
                    <td className="sticky left-0 z-10 bg-background py-1 pr-3 font-medium">
                      {f.name}
                    </td>
                    {allDays.map((day) => {
                      const dateStr = format(day, "yyyy-MM-dd");
                      const entry = byDate[dateStr]?.[f.id];
                      return (
                        <td key={dateStr} className="px-0.5 py-1 text-center">
                          {entry ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  className={cn(
                                    "inline-block h-5 w-5 rounded-sm",
                                    STATUS_COLOR[entry.status]
                                  )}
                                />
                              </TooltipTrigger>
                              <TooltipContent side="top" className="text-xs">
                                {f.name} — {format(day, "EEE d MMM")}
                                <br />
                                {entry.status.charAt(0).toUpperCase() + entry.status.slice(1)}
                                {entry.note ? `: ${entry.note}` : ""}
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <span className="inline-block h-5 w-5 rounded-sm bg-muted opacity-30" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded-sm bg-green-500" /> Available
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded-sm bg-amber-400" /> Tentative
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded-sm bg-red-500" /> Unavailable
          </span>
        </div>
      </div>
    </TooltipProvider>
  );
}
