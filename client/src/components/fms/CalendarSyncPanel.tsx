import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { SiGoogle } from "react-icons/si";
import { CalendarCheck, CalendarX, Mail, RefreshCw, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { PaywallModal } from "./PaywallModal";

interface CalendarStatus {
  connected: boolean;
  provider: "google" | "outlook" | null;
  connectedAt: string | null;
}

interface SyncResult {
  success: boolean;
  synced: number;
  updated: number;
  deleted: number;
  errors: string[];
}

export default function CalendarSyncPanel() {
  const { toast } = useToast();
  const [, _setLocation] = useLocation();
  const [lastSync, setLastSync] = useState<SyncResult | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);

  const { data: subStatus } = useQuery<{ subscribed: boolean }>({
    queryKey: ["/api/subscription/status"],
    queryFn: () => apiRequest("/api/subscription/status"),
  });
  const isSubscribed = subStatus?.subscribed ?? false;

  const { data: status, isLoading } = useQuery<CalendarStatus>({
    queryKey: ["/api/calendar/status"],
  });

  // Handle URL params on mount — feedback from OAuth callback
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const error = params.get("error");

    if (connected === "google") {
      toast({
        title: "Google Calendar connected!",
        description: "Your Google Calendar is now linked to EventLink.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/calendar/status"] });
    } else if (connected === "outlook") {
      toast({
        title: "Outlook Calendar connected!",
        description: "Your Outlook Calendar is now linked to EventLink.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/calendar/status"] });
    } else if (error === "connect_failed") {
      const detail = params.get("detail");
      toast({
        title: "Connection failed",
        description: detail
          ? `Error: ${detail}`
          : "Could not connect your calendar. Please try again.",
        variant: "destructive",
      });
    } else if (error === "auth") {
      toast({
        title: "Authentication error",
        description: "Please sign in and try again.",
        variant: "destructive",
      });
    }

    // Strip params from URL without a full navigation
    if (connected || error) {
      const url = new URL(window.location.href);
      url.searchParams.delete("connected");
      url.searchParams.delete("error");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const syncMutation = useMutation({
    mutationFn: () => apiRequest("/api/calendar/sync", { method: "POST" }),
    onSuccess: async (res) => {
      const data: SyncResult = await res.json();
      setLastSync(data);
      const parts = [];
      if (data.synced) parts.push(`${data.synced} created`);
      if (data.updated) parts.push(`${data.updated} updated`);
      if (data.deleted) parts.push(`${data.deleted} deleted`);
      const summary = parts.length ? parts.join(", ") : "Nothing to sync";
      toast({ title: "Calendar synced", description: summary });
    },
    onError: () => {
      toast({
        title: "Sync failed",
        description: "Could not sync to calendar. Please try again.",
        variant: "destructive",
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: () => apiRequest("/api/calendar/disconnect", { method: "DELETE" }),
    onSuccess: () => {
      toast({ title: "Calendar disconnected" });
      setLastSync(null);
      queryClient.invalidateQueries({ queryKey: ["/api/calendar/status"] });
    },
    onError: () => {
      toast({ title: "Disconnect failed", variant: "destructive" });
    },
  });

  if (isLoading) {
    return (
      <div className="mb-5 h-24 animate-pulse rounded-xl border border-gray-200 bg-white p-5" />
    );
  }

  const providerLabel = status?.provider === "google" ? "Google Calendar" : "Outlook Calendar";

  return (
    <div className="mb-5 rounded-xl border border-gray-200 bg-white p-5">
      {status?.connected ? (
        /* ── Connected state ── */
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-50">
              <CalendarCheck className="h-4 w-4 text-green-600" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-gray-900">
                  Connected to {providerLabel}
                </span>
                <Badge className="border-0 bg-green-100 text-xs text-green-700">Active</Badge>
              </div>
              {status.connectedAt && (
                <p className="mt-0.5 text-xs text-gray-500">
                  Since{" "}
                  {new Date(status.connectedAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              )}
              {lastSync && (
                <p className="mt-0.5 text-xs text-gray-500">
                  Last sync:{" "}
                  {[
                    lastSync.synced ? `${lastSync.synced} created` : "",
                    lastSync.updated ? `${lastSync.updated} updated` : "",
                    lastSync.deleted ? `${lastSync.deleted} deleted` : "",
                  ]
                    .filter(Boolean)
                    .join(", ") || "Nothing to sync"}
                </p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Button
              onClick={() => {
                if (!isSubscribed) {
                  setPaywallOpen(true);
                  return;
                }
                syncMutation.mutate();
              }}
              disabled={syncMutation.isPending}
              className="gap-2 bg-orange-500 text-white hover:bg-orange-600"
              size="sm"
            >
              <RefreshCw className={`h-4 w-4 ${syncMutation.isPending ? "animate-spin" : ""}`} />
              {syncMutation.isPending ? "Syncing…" : "Sync to Calendar"}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button className="flex items-center gap-1 text-xs text-gray-400 transition-colors hover:text-red-500">
                  <Unplug className="h-3 w-3" />
                  Disconnect
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Disconnect calendar?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will remove the calendar connection. Existing calendar events created by
                    EventLink will not be deleted.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => disconnectMutation.mutate()}
                    className="bg-red-600 hover:bg-red-700"
                  >
                    Disconnect
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      ) : (
        /* ── Disconnected state ── */
        <div>
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100">
              <CalendarX className="h-4 w-4 text-gray-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">Sync bookings to your calendar</p>
              <p className="text-xs text-gray-500">
                Connect Google Calendar or Outlook to keep your schedule in sync.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              variant="outline"
              className="gap-2 border-gray-300 text-sm hover:border-gray-400"
              onClick={async () => {
                if (!isSubscribed) {
                  setPaywallOpen(true);
                  return;
                }
                try {
                  const data = await apiRequest("/api/calendar/google/connect");
                  if (data?.url) window.location.href = data.url;
                  else
                    toast({
                      title: "Connection error",
                      description: "No redirect URL returned. Please try again.",
                      variant: "destructive",
                    });
                } catch (err: any) {
                  toast({
                    title: "Connection failed",
                    description: err.message || "Could not start Google Calendar connection.",
                    variant: "destructive",
                  });
                }
              }}
            >
              <SiGoogle className="h-4 w-4 text-[#4285F4]" />
              Connect Google Calendar
            </Button>
            <Button
              variant="outline"
              className="gap-2 border-gray-300 text-sm hover:border-gray-400"
              onClick={async () => {
                if (!isSubscribed) {
                  setPaywallOpen(true);
                  return;
                }
                const data = await apiRequest("/api/calendar/outlook/connect");
                if (data?.url) window.location.href = data.url;
              }}
            >
              <Mail className="h-4 w-4 text-[#0078D4]" />
              Connect Outlook Calendar
            </Button>
          </div>
        </div>
      )}

      <PaywallModal open={paywallOpen} onOpenChange={setPaywallOpen} featureName="Calendar Sync" />
    </div>
  );
}
