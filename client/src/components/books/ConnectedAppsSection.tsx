import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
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
import { Plug, Unplug, ShieldCheck } from "lucide-react";

interface Grant {
  id: number;
  company_id: number;
  company_name: string;
  scopes: string[];
  granted_at: string;
}

const SCOPE_LABELS: Record<string, string> = {
  "bookings.read": "View your bookings",
  "crew.read": "See you in their crew list",
  "crew.personal.read": "Read your contact details",
  "availability.read": "See your availability calendar",
  "invoices.read": "View invoices",
  "documents.read": "Read your documents",
  "time.read": "View your time records",
  "expenses.read": "View expenses",
  "mileage.read": "View mileage trips",
  "profile.read": "Read your public profile",
  "notifications.write": "Send you notifications",
};

function ScopeTag({ scope }: { scope: string }) {
  return (
    <Badge variant="secondary" className="text-xs font-normal">
      {SCOPE_LABELS[scope] ?? scope}
    </Badge>
  );
}

function GrantCard({ grant, onRevoke }: { grant: Grant; onRevoke: () => void }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Plug className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate text-sm font-semibold">{grant.company_name}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Connected{" "}
            {new Date(grant.granted_at).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {grant.scopes.map((s) => (
              <ScopeTag key={s} scope={s} />
            ))}
          </div>
        </div>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 gap-1.5 text-destructive hover:text-destructive"
            >
              <Unplug className="h-3.5 w-3.5" />
              Disconnect
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Disconnect {grant.company_name}?</AlertDialogTitle>
              <AlertDialogDescription>
                This will immediately revoke their access. They will no longer be able to sync your
                bookings, availability or crew data. You can reconnect at any time.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={onRevoke}
              >
                Disconnect
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

export function ConnectedAppsSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setRevokingId] = useState<number | null>(null);

  const { data: grants = [], isLoading } = useQuery<Grant[]>({
    queryKey: ["grants"],
    queryFn: () => apiRequest("/api/grants") as Promise<Grant[]>,
  });

  const revokeMutation = useMutation({
    mutationFn: (companyId: number) => apiRequest(`/api/grants/${companyId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["grants"] });
      toast({ title: "App disconnected" });
    },
    onError: () => {
      toast({ title: "Could not disconnect app", variant: "destructive" });
    },
    onSettled: () => setRevokingId(null),
  });

  return (
    <div data-help="books.section.connections" className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Connected apps</h2>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">
          Crew management systems like Rentman, Liveforce and TeamTrack can connect to EventLink to
          sync your bookings and availability. Each connection is authorised by the company you work
          for — not by us. You can disconnect any app at any time and it will lose access
          immediately.
        </p>
      </div>

      {isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}

      {!isLoading && grants.length === 0 && (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <ShieldCheck className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <p className="mt-3 text-sm font-medium">No apps connected</p>
          <p className="mt-1 text-xs text-muted-foreground">
            When a company connects their crew management system, it will appear here.
          </p>
        </div>
      )}

      {grants.length > 0 && (
        <div className="space-y-3">
          {grants.map((grant) => (
            <GrantCard
              key={grant.id}
              grant={grant}
              onRevoke={() => {
                setRevokingId(grant.company_id);
                revokeMutation.mutate(grant.company_id);
              }}
            />
          ))}
        </div>
      )}

      <div className="space-y-1 rounded-lg bg-muted/50 p-4 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">What can connected apps see?</p>
        <p>
          Each app only sees what the company&apos;s integration requested. Personal contact details
          (email, phone) are never shared unless the app specifically requested that permission and
          you are in their active crew list.
        </p>
        <p>
          Financial data — invoices, pay rates, expenses — is never accessible via integrations.
        </p>
      </div>
    </div>
  );
}
