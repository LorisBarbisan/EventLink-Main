import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Calendar,
  Clock,
  MapPin,
  User,
  Briefcase,
  ExternalLink,
  XCircle,
  FileText,
  Users,
  DollarSign,
  CheckCircle,
} from "lucide-react";
import { format } from "date-fns";
import { CancelBookingConfirmModal } from "./CancelBookingConfirmModal";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

interface Props {
  event: any | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const STATUS_COLOURS: Record<string, string> = {
  enquired: "bg-orange-100 text-orange-700 border-orange-200",
  confirmed: "bg-green-100 text-green-700 border-green-200",
  briefed: "bg-blue-100 text-blue-700 border-blue-200",
  completed: "bg-gray-100 text-gray-600 border-gray-200",
  cancelled: "bg-red-100 text-red-700 border-red-200",
  active: "bg-green-100 text-green-700 border-green-200",
  closed: "bg-gray-100 text-gray-600 border-gray-200",
  paused: "bg-yellow-100 text-yellow-700 border-yellow-200",
};

function switchTab(tab: string, extra?: Record<string, any>) {
  window.dispatchEvent(new CustomEvent("dashboard:switch-tab", { detail: { tab, ...extra } }));
}

function openProfile(freelancerId: number) {
  window.dispatchEvent(new CustomEvent("profile:open", { detail: { freelancerId } }));
}

function openJobDetail(jobId: number) {
  window.dispatchEvent(new CustomEvent("job:open-detail", { detail: { jobId } }));
}

const NEXT_BOOKING_STATUS: Record<string, { next: string; label: string }> = {
  confirmed: { next: "briefed", label: "Mark as Briefed" },
  briefed: { next: "completed", label: "Mark as Completed" },
};

export function EventDetailPanel({ event, open, onOpenChange }: Props) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const queryClient = useQueryClient();

  const advanceStatus = useMutation({
    mutationFn: ({ bookingId, status }: { bookingId: number; status: string }) =>
      apiRequest(`/api/bookings/${bookingId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bookings/employer"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bookings/fms"] });
      onOpenChange(false);
    },
  });

  if (!event) return null;

  const isJob = event.calendarType === "job";
  const isCrew = event.calendarType === "crew";
  const date = event.eventDate || event.event_date || event.start;
  const formattedDate = date ? format(new Date(date), "EEEE, d MMMM yyyy") : null;

  if (isCrew) {
    const avStatus: string = event.availabilityStatus ?? event.resource?.status ?? "available";
    const statusLabel =
      avStatus === "available" ? "Available" : avStatus === "busy" ? "Busy" : "Unavailable";
    const statusClass =
      avStatus === "available"
        ? "bg-green-100 text-green-700 border-green-200"
        : avStatus === "busy"
          ? "bg-yellow-100 text-yellow-700 border-yellow-200"
          : "bg-red-100 text-red-700 border-red-200";
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              Crew Availability
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-semibold leading-tight">
                {event.title ?? event.resource?.freelancerName ?? "Crew member"}
              </h3>
            </div>
            {formattedDate && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Calendar className="h-4 w-4 shrink-0" />
                {formattedDate}
              </div>
            )}
            <Badge className={`border text-xs ${statusClass}`} variant="outline">
              {statusLabel}
            </Badge>
            {event.resource?.note && (
              <div className="rounded-md bg-muted p-3 text-sm">{event.resource.note}</div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (isJob) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-muted-foreground" />
              Job Event
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-semibold leading-tight">{event.title}</h3>
              {event.company_name && (
                <p className="mt-0.5 text-sm text-muted-foreground">{event.company_name}</p>
              )}
            </div>

            <Badge
              className={`border text-xs ${STATUS_COLOURS[event.status] ?? "bg-gray-100 text-gray-600"}`}
              variant="outline"
            >
              {(event.status ?? "unknown").charAt(0).toUpperCase() + (event.status ?? "").slice(1)}
            </Badge>

            <Separator />

            <div className="space-y-3 text-sm">
              {formattedDate && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="h-4 w-4 flex-shrink-0" />
                  <span>{formattedDate}</span>
                </div>
              )}
              {event.location && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="h-4 w-4 flex-shrink-0" />
                  <span>{event.location}</span>
                </div>
              )}
              {event.rate && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <DollarSign className="h-4 w-4 flex-shrink-0" />
                  <span>{event.rate}</span>
                </div>
              )}
              {(event.start_time || event.end_time) && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="h-4 w-4 flex-shrink-0" />
                  <span>
                    {event.start_time}
                    {event.end_time ? ` – ${event.end_time}` : ""}
                  </span>
                </div>
              )}
              {(event.application_count != null || event.hired_count != null) && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Users className="h-4 w-4 flex-shrink-0" />
                  <span>
                    {event.application_count ?? 0} application
                    {event.application_count !== 1 ? "s" : ""}
                    {event.hired_count > 0 && ` · ${event.hired_count} hired`}
                  </span>
                </div>
              )}
            </div>

            {event.description && (
              <>
                <Separator />
                <div>
                  <p className="mb-1 text-xs font-medium text-muted-foreground">Description</p>
                  <p className="whitespace-pre-wrap text-sm">{event.description}</p>
                </div>
              </>
            )}

            <Separator />

            <div className="flex flex-col gap-2">
              <Button
                variant="default"
                size="sm"
                className="w-full"
                onClick={() => {
                  if (event.id) openJobDetail(event.id);
                  onOpenChange(false);
                }}
              >
                <FileText className="mr-1.5 h-3.5 w-3.5" />
                View Job Details
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  switchTab("applications");
                  onOpenChange(false);
                }}
              >
                <Users className="mr-1.5 h-3.5 w-3.5" />
                View Applications
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  switchTab("jobs");
                  onOpenChange(false);
                }}
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                Go to My Jobs
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // Booking event
  const freelancerId = event.freelancerId || event.freelancer_id;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              Booking Details
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-5">
            <div>
              {freelancerId ? (
                <button
                  className="group text-left"
                  onClick={() => {
                    openProfile(freelancerId);
                    onOpenChange(false);
                  }}
                >
                  <h3 className="text-lg font-semibold text-blue-600 group-hover:underline">
                    {event.freelancerName || "Unnamed Freelancer"}
                  </h3>
                </button>
              ) : (
                <h3 className="text-lg font-semibold">
                  {event.freelancerName || "Unnamed Freelancer"}
                </h3>
              )}
              {event.freelancerTitle && (
                <p className="text-sm text-muted-foreground">{event.freelancerTitle}</p>
              )}
            </div>

            <Badge
              className={`border text-xs ${STATUS_COLOURS[event.status] ?? "bg-gray-100 text-gray-600"}`}
              variant="outline"
            >
              {(event.status ?? "unknown").charAt(0).toUpperCase() + (event.status ?? "").slice(1)}
            </Badge>

            <Separator />

            <div className="space-y-3 text-sm">
              {formattedDate && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="h-4 w-4 flex-shrink-0" />
                  <span>{formattedDate}</span>
                </div>
              )}
              {event.callTime && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="h-4 w-4 flex-shrink-0" />
                  <span>Call time: {event.callTime}</span>
                </div>
              )}
              {event.venueAddress && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="h-4 w-4 flex-shrink-0" />
                  <span>{event.venueAddress}</span>
                </div>
              )}
              {event.agreedRate && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <DollarSign className="h-4 w-4 flex-shrink-0" />
                  <span>{event.agreedRate}</span>
                </div>
              )}
              {event.jobTitle && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Briefcase className="h-4 w-4 flex-shrink-0" />
                  {event.jobId ? (
                    <button
                      className="text-left text-blue-600 hover:underline"
                      onClick={() => {
                        openJobDetail(event.jobId);
                        onOpenChange(false);
                      }}
                    >
                      {event.jobTitle}
                    </button>
                  ) : (
                    <span>{event.jobTitle}</span>
                  )}
                </div>
              )}
            </div>

            {event.employerNotes && (
              <>
                <Separator />
                <div>
                  <p className="mb-1 text-xs font-medium text-muted-foreground">Notes</p>
                  <p className="text-sm">{event.employerNotes}</p>
                </div>
              </>
            )}

            <Separator />

            <div className="flex flex-col gap-2">
              {freelancerId && (
                <Button
                  variant="default"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    openProfile(freelancerId);
                    onOpenChange(false);
                  }}
                >
                  <User className="mr-1.5 h-3.5 w-3.5" />
                  View Freelancer Profile
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  switchTab("bookings");
                  onOpenChange(false);
                }}
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                Go to Bookings
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  switchTab("crew");
                  onOpenChange(false);
                }}
              >
                <Users className="mr-1.5 h-3.5 w-3.5" />
                Go to My Crew
              </Button>
              {NEXT_BOOKING_STATUS[event.status] && (
                <Button
                  size="sm"
                  className="w-full bg-[#192743] text-white hover:bg-[#1e3157]"
                  disabled={advanceStatus.isPending}
                  onClick={() =>
                    advanceStatus.mutate({
                      bookingId: event.id,
                      status: NEXT_BOOKING_STATUS[event.status].next,
                    })
                  }
                >
                  <CheckCircle className="mr-1.5 h-3.5 w-3.5" />
                  {NEXT_BOOKING_STATUS[event.status].label}
                </Button>
              )}
              {event.status !== "cancelled" && event.status !== "completed" && (
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    onOpenChange(false);
                    setCancelOpen(true);
                  }}
                >
                  <XCircle className="mr-1.5 h-3.5 w-3.5" />
                  Cancel Booking
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <CancelBookingConfirmModal open={cancelOpen} onOpenChange={setCancelOpen} booking={event} />
    </>
  );
}
