import { Calendar, dateFnsLocalizer, Views } from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enGB } from "date-fns/locale";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Bell, Check, ChevronDown, Loader2, Users } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import CalendarSyncPanel from "./CalendarSyncPanel";
import { CalendarEventWrapper } from "./CalendarEventWrapper";
import { EventDetailPanel } from "./EventDetailPanel";
import { CancelBookingConfirmModal } from "./CancelBookingConfirmModal";

// Distinct colours for crew overlay events (cycling if more than array length)
const CREW_COLOURS = [
  "#7C3AED", // violet
  "#0891B2", // cyan
  "#D97706", // amber
  "#BE185D", // pink
  "#059669", // emerald
  "#DC2626", // red
  "#1D4ED8", // blue
  "#92400E", // brown
];

const locales = { "en-GB": enGB };
const localizer = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales });

export const STATUS_COLOURS: Record<string, string> = {
  enquired: "#FFA500",
  confirmed: "#1A6B3C",
  briefed: "#1E3A5F",
  completed: "#6B7280",
  cancelled: "#EF4444",
};

// Jobs appear on the calendar in a neutral colour — booking status carries the semantic colour.
const JOB_DEFAULT_COLOUR = "#94A3B8"; // slate-400

const STATUS_LABELS: Record<string, string> = {
  enquired: "Enquired",
  confirmed: "Confirmed",
  briefed: "Briefed",
  completed: "Completed",
  cancelled: "Cancelled",
};

interface BookingCalendarProps {
  onDateClick?: (date: Date) => void;
}

export function BookingCalendar({ onDateClick }: BookingCalendarProps = {}) {
  const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
  const { toast } = useToast();
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [cancelBooking, setCancelBooking] = useState<any>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [selectedCrewIds, setSelectedCrewIds] = useState<number[]>(() => {
    try {
      const stored = localStorage.getItem("fms-overlay-crew");
      return stored ? (JSON.parse(stored) as number[]) : [];
    } catch {
      return [];
    }
  });
  const [nudgedIds, setNudgedIds] = useState<Set<number>>(new Set());

  const nudgeMutation = useMutation({
    mutationFn: (freelancerId: number) =>
      apiRequest("/api/availability/invite", {
        method: "POST",
        body: JSON.stringify({ freelancerIds: [freelancerId] }),
      }),
    onSuccess: (_data, freelancerId) => {
      setNudgedIds((prev) => new Set(prev).add(freelancerId));
      toast({
        title: "Reminder sent",
        description: "They'll receive a notification to fill in their availability.",
      });
    },
    onError: () => {
      toast({ title: "Failed to send reminder", variant: "destructive" });
    },
  });

  const { data: calendarData = [], isLoading } = useQuery({
    queryKey: ["/api/bookings/calendar"],
    queryFn: () => apiRequest("/api/bookings/calendar"),
  });

  const { data: crewList = [] } = useQuery<any[]>({
    queryKey: ["/api/my-crew"],
    queryFn: () => apiRequest("/api/my-crew"),
  });

  const { data: crewAvailability = [] } = useQuery<any[]>({
    queryKey: ["/api/availability/crew"],
    queryFn: () => apiRequest("/api/availability/crew"),
    enabled: selectedCrewIds.length > 0,
    staleTime: 0,
  });

  const toggleCrewMember = (id: number) => {
    setSelectedCrewIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem("fms-overlay-crew", JSON.stringify(next));
      } catch {
        /* ignore — localStorage unavailable */
      }
      return next;
    });
  };

  // Listen for context menu custom events
  useEffect(() => {
    const handleOpenDetail = (e: CustomEvent) => {
      setSelectedEvent(e.detail);
      setDetailOpen(true);
    };
    const handleCancelBooking = (e: CustomEvent) => {
      setCancelBooking(e.detail);
      setCancelOpen(true);
    };
    window.addEventListener("calendar:open-detail", handleOpenDetail as EventListener);
    window.addEventListener("calendar:cancel-booking", handleCancelBooking as EventListener);
    return () => {
      window.removeEventListener("calendar:open-detail", handleOpenDetail as EventListener);
      window.removeEventListener("calendar:cancel-booking", handleCancelBooking as EventListener);
    };
  }, []);

  const bookingEvents = (calendarData as any[]).map((item) => {
    if (item.calendarType === "job") {
      const dateStr = item.eventDate || item.event_date;
      return {
        id: `job-${item.id}`,
        title: item.title || "Untitled Job",
        start: new Date(dateStr),
        end: new Date(dateStr),
        allDay: true,
        resource: item,
        calendarType: "job",
        colour: JOB_DEFAULT_COLOUR,
      };
    }
    return {
      id: `booking-${item.id}`,
      title: item.freelancerName || "Unnamed",
      start: new Date(item.eventDate ?? item.createdAt),
      end: new Date(item.eventDate ?? item.createdAt),
      allDay: true,
      resource: item,
      calendarType: "booking",
      status: item.status,
      colour: STATUS_COLOURS[item.status] ?? "#6B7280",
    };
  });

  // Set of crew user-IDs that have at least one availability row loaded
  const crewIdsWithAvailability = new Set(
    (crewAvailability as any[]).map((r) => r.freelancer_id as number)
  );

  // Build a stable colour map so each selected crew member keeps their colour
  const crewColourMap = Object.fromEntries(
    selectedCrewIds.map((id, i) => [id, CREW_COLOURS[i % CREW_COLOURS.length]])
  );

  const crewOverlayEvents =
    selectedCrewIds.length > 0
      ? (crewAvailability as any[])
          .filter((row) => selectedCrewIds.includes(row.freelancer_id as number))
          .map((row) => {
            const fid = row.freelancer_id as number;
            const avStatus: string = row.status ?? "available";
            const member = (crewList as any[]).find((m) => (m.user_id ?? m.userId) === fid);
            const name = member
              ? `${member.firstName ?? member.first_name ?? ""} ${member.lastName ?? member.last_name ?? ""}`.trim()
              : `Crew #${fid}`;
            const baseColour = crewColourMap[fid] ?? "#7C3AED";
            // Available = crew colour, busy = amber, unavailable = vivid red
            const colour =
              avStatus === "available" ? baseColour : avStatus === "busy" ? "#F59E0B" : "#DC2626";
            return {
              id: `crew-${fid}-${row.date}`,
              title: name,
              start: new Date(row.date),
              end: new Date(row.date),
              allDay: true,
              resource: { ...row, freelancerName: name },
              calendarType: "crew",
              availabilityStatus: avStatus,
              colour,
            };
          })
      : [];

  const events = [...bookingEvents, ...crewOverlayEvents];

  const eventStyleGetter = (event: any) => ({
    style: {
      backgroundColor: event.colour,
      borderRadius: "4px",
      border:
        event.calendarType === "job"
          ? "2px dashed rgba(255,255,255,0.5)"
          : event.calendarType === "crew"
            ? "2px dotted rgba(255,255,255,0.7)"
            : "none",
      color: "#ffffff",
      fontSize: "12px",
      padding: "2px 6px",
      cursor: "pointer",
      opacity:
        event.status === "cancelled"
          ? 0.5
          : event.calendarType === "crew" && event.availabilityStatus !== "available"
            ? 0.65
            : 1,
    },
  });

  const openEventDetail = (event: any) => {
    if (event.calendarType === "job") {
      window.dispatchEvent(
        new CustomEvent("job:open-detail", { detail: { jobId: event.resource.id } })
      );
    } else {
      // booking or crew — open the detail panel directly
      setSelectedEvent({
        ...event.resource,
        calendarType: event.calendarType,
        availabilityStatus: event.availabilityStatus,
      });
      setDetailOpen(true);
    }
  };

  const handleSelectEvent = (event: any) => openEventDetail(event);
  const handleDoubleClickEvent = (event: any) => openEventDetail(event);

  const handleSelectSlot = ({ start }: { start: Date }) => {
    onDateClick?.(start);
  };

  const components = {
    event: (props: any) => (
      <CalendarEventWrapper event={{ ...props.event, resource: props.event.resource }} />
    ),
  };

  return (
    <div className="p-4">
      <CalendarSyncPanel />
      {/* Toolbar: crew overlay dropdown + colour legend */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {/* Crew overlay selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              className="gap-2 border-0 bg-gradient-to-r from-purple-500 to-pink-500 text-xs text-white shadow-md transition-all hover:from-purple-600 hover:to-pink-600"
            >
              <Users className="h-3.5 w-3.5" />
              Overlay crew
              {selectedCrewIds.length > 0 && (
                <span className="ml-1 rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {selectedCrewIds.length}
                </span>
              )}
              <ChevronDown className="h-3 w-3 opacity-80" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-64 w-56 overflow-y-auto">
            {(crewList as any[]).length === 0 ? (
              <div className="px-3 py-2 text-xs text-muted-foreground">No crew members yet</div>
            ) : (
              (crewList as any[]).map((member: any) => {
                const id = (member.user_id ?? member.userId ?? member.id) as number;
                const name =
                  `${member.firstName ?? member.first_name ?? ""} ${member.lastName ?? member.last_name ?? ""}`.trim() ||
                  `#${id}`;
                const selected = selectedCrewIds.includes(id);
                return (
                  <DropdownMenuItem
                    key={id}
                    onSelect={(e) => {
                      e.preventDefault();
                      toggleCrewMember(id);
                    }}
                    className="gap-2"
                  >
                    <div
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor: selected
                          ? (crewColourMap[id] ??
                            CREW_COLOURS[selectedCrewIds.indexOf(id) % CREW_COLOURS.length])
                          : "#d1d5db",
                      }}
                    />
                    <span className="flex-1 truncate text-xs">{name}</span>
                    {selected && !crewIdsWithAvailability.has(id) && (
                      <button
                        title={nudgedIds.has(id) ? "Reminder sent" : "Ask to fill in availability"}
                        disabled={nudgedIds.has(id) || nudgeMutation.isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!nudgedIds.has(id)) nudgeMutation.mutate(id);
                        }}
                        className="ml-auto shrink-0 rounded p-0.5 text-amber-500 hover:bg-amber-50 disabled:opacity-40 dark:hover:bg-amber-950"
                      >
                        <Bell className="h-3 w-3" />
                      </button>
                    )}
                    {selected && <Check className="h-3 w-3 shrink-0 text-primary" />}
                  </DropdownMenuItem>
                );
              })
            )}
            {selectedCrewIds.length > 0 && (
              <>
                <div className="my-1 border-t" />
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setSelectedCrewIds([]);
                  }}
                  className="text-xs text-muted-foreground"
                >
                  Clear all
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="flex items-center gap-1.5">
          <div
            className="h-3 w-3 rounded-sm"
            style={{
              backgroundColor: JOB_DEFAULT_COLOUR,
              border: "2px dashed rgba(0,0,0,0.2)",
            }}
          />
          <span className="text-xs text-muted-foreground">Job</span>
        </div>
        {Object.entries(STATUS_COLOURS).map(([status, colour]) => (
          <div key={status} className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-full" style={{ backgroundColor: colour }} />
            <span className="text-xs text-muted-foreground">{STATUS_LABELS[status]}</span>
          </div>
        ))}
        <span className="ml-auto hidden text-xs text-muted-foreground sm:block">
          Click empty day to create a job • Click event for details • Right-click for options
        </span>
      </div>

      <div className="h-[500px] sm:h-[700px]">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Calendar
            localizer={localizer}
            events={events}
            defaultView={isMobile ? Views.AGENDA : Views.MONTH}
            views={[Views.MONTH, Views.WEEK, Views.AGENDA]}
            style={{ height: "100%" }}
            eventPropGetter={eventStyleGetter}
            onSelectEvent={handleSelectEvent}
            onDoubleClickEvent={handleDoubleClickEvent}
            onSelectSlot={handleSelectSlot}
            selectable
            components={components}
            culture="en-GB"
            formats={{
              monthHeaderFormat: (date: Date) => format(date, "MMMM yyyy"),
              dayHeaderFormat: (date: Date) => format(date, "EEE d MMM"),
              agendaDateFormat: (date: Date) => format(date, "EEE d MMM yyyy"),
            }}
            popup
            tooltipAccessor={(event: any) =>
              event.calendarType === "job"
                ? `Job: ${event.title}`
                : event.calendarType === "crew"
                  ? `${event.title} — ${event.availabilityStatus ?? "available"}`
                  : `${event.title} — ${event.status}`
            }
          />
        )}
      </div>

      <EventDetailPanel
        event={selectedEvent}
        open={detailOpen}
        onOpenChange={(open) => {
          setDetailOpen(open);
          if (!open) setSelectedEvent(null);
        }}
      />

      <CancelBookingConfirmModal
        open={cancelOpen}
        onOpenChange={(open) => {
          setCancelOpen(open);
          if (!open) setCancelBooking(null);
        }}
        booking={cancelBooking}
      />
    </div>
  );
}
