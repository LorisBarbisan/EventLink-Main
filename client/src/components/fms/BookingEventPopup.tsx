import { useLocation } from "wouter";
import { format } from "date-fns";
import { Calendar, Clock, MapPin, PoundSterling, CheckCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

const NEXT_BOOKING_STATUS: Record<string, { next: string; label: string }> = {
  confirmed: { next: "briefed", label: "Mark as Briefed" },
  briefed: { next: "completed", label: "Mark as Completed" },
};

const STATUS_COLOURS: Record<string, { bg: string; label: string }> = {
  enquired: { bg: "#FFF3E0", label: "#E65100" },
  confirmed: { bg: "#E8F5E9", label: "#1A6B3C" },
  briefed: { bg: "#E8EAF6", label: "#1E3A5F" },
  completed: { bg: "#F3F4F6", label: "#374151" },
  cancelled: { bg: "#FEE2E2", label: "#DC2626" },
};

interface Booking {
  id: number;
  status: string;
  freelancerName: string;
  freelancerPhoto: string | null;
  freelancerTitle: string | null;
  eventDate?: string | null;
  callTime?: string | null;
  venueAddress?: string | null;
  agreedRate?: string | null;
  employerNotes?: string | null;
  jobId?: number | null;
}

interface Props {
  booking: Booking;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function DetailRow({ icon: Icon, value }: { icon: any; value: string }) {
  return (
    <div className="flex items-start gap-2.5 text-sm">
      <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground" />
      <span className="text-gray-700">{value}</span>
    </div>
  );
}

function Avatar({ name, photo }: { name: string; photo: string | null }) {
  if (photo) {
    return (
      <img src={photo} alt={name} className="h-10 w-10 flex-shrink-0 rounded-full object-cover" />
    );
  }
  const initials = name
    .split(" ")
    .map((p) => p[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-200 text-sm font-semibold text-gray-600">
      {initials}
    </div>
  );
}

export function BookingEventPopup({ booking, open, onOpenChange }: Props) {
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const colours = STATUS_COLOURS[booking.status] ?? STATUS_COLOURS.completed;

  const advanceStatus = useMutation({
    mutationFn: (status: string) =>
      apiRequest(`/api/bookings/${booking.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bookings/employer"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bookings/fms"] });
      onOpenChange(false);
    },
  });

  const nextStep = NEXT_BOOKING_STATUS[booking.status];

  const formatDate = (d: string) => {
    try {
      return format(new Date(d), "EEE d MMMM yyyy");
    } catch {
      return d;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <Avatar name={booking.freelancerName || "?"} photo={booking.freelancerPhoto} />
            <div className="min-w-0">
              <DialogTitle className="text-base leading-tight">
                {booking.freelancerName || "Unnamed freelancer"}
              </DialogTitle>
              {booking.freelancerTitle && (
                <p className="mt-0.5 text-xs text-muted-foreground">{booking.freelancerTitle}</p>
              )}
            </div>
            <span
              className="ml-auto flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold capitalize"
              style={{ background: colours.bg, color: colours.label }}
            >
              {booking.status}
            </span>
          </div>
        </DialogHeader>

        <div className="space-y-2.5 py-1">
          {booking.eventDate && <DetailRow icon={Calendar} value={formatDate(booking.eventDate)} />}
          {booking.callTime && <DetailRow icon={Clock} value={`Call time: ${booking.callTime}`} />}
          {booking.venueAddress && <DetailRow icon={MapPin} value={booking.venueAddress} />}
          {booking.agreedRate && <DetailRow icon={PoundSterling} value={booking.agreedRate} />}
        </div>

        {booking.employerNotes && (
          <div className="rounded-md bg-gray-50 px-3 py-2.5 text-sm">
            <p className="mb-1 text-xs font-medium text-muted-foreground">Notes</p>
            <p className="text-gray-700">{booking.employerNotes}</p>
          </div>
        )}

        <DialogFooter className="flex-col gap-2 sm:flex-col">
          {nextStep && (
            <Button
              className="w-full bg-[#192743] text-white hover:bg-[#1e3157]"
              disabled={advanceStatus.isPending}
              onClick={() => advanceStatus.mutate(nextStep.next)}
            >
              <CheckCircle className="mr-1.5 h-4 w-4" />
              {nextStep.label}
            </Button>
          )}
          <div className="flex w-full gap-2">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button
              className="flex-1 bg-orange-500 hover:bg-orange-600"
              onClick={() => {
                navigate(`/dashboard?tab=bookings&booking=${booking.id}`);
                onOpenChange(false);
              }}
            >
              Open booking
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
